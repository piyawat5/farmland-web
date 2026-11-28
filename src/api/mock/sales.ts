import { ApiError, type ApiClient } from '../contract'
import type { CrabType, ElectricDevice, ElectricSetup, LedgerRow, LotProfit, ManualCat, SaleDetail, SaleItemInput, SaleRow, SaleStatus } from '../types'
import { farmDb, farmMut, lastOf, setSalePriceProvider, setSaleProvider } from './farm'
import { feedBuys } from './feed'
import { boxLabel } from '@/lib/farm'
import { CATEGORY_GROUP, addMonths, electricMonthly, monthKey, monthStart, monthsBetween, shareCosts, type Stay } from '@/lib/profit'
import { CATEGORY_META } from '@/lib/ledger'
import { priceOf } from '@/lib/sale'

// ════════════════════════════════════════════════════════════════════
//  Demo: ขาย & บัญชี — กติกาเดียวกับ backend services/sales/* (แก้ที่หนึ่งต้องแก้อีกที่)
//  ฟาร์มตัวอย่าง: ล็อตเก่าขายหมดแล้ว (2 ใบ) · ใบจองคุณสมชาย 2 ตัว · ค่าไฟจากตัวช่วย 3 เดือน · รายจ่ายที่ลงเอง
// ════════════════════════════════════════════════════════════════════

const wait = (ms = 150) => new Promise((r) => setTimeout(r, ms))
const clone = <T>(x: T): T => structuredClone(x)
const DAY = 86_400_000
const daysAgo = (d: number, hour = 10) => {
  const x = new Date()
  x.setDate(x.getDate() - d)
  x.setHours(hour, 0, 0, 0)
  return x.toISOString()
}
const r2 = (n: number) => Math.round(n * 100) / 100

type MItem = { crabId: number; price: number; pricePerKg: number | null; name: string; place: string; type: CrabType; weightG: number | null; pct: number | null; photoUrl: string | null }
type MSale = {
  id: number
  no: number
  systemId: number
  status: SaleStatus
  customerId: number | null
  total: number
  reservedAt: string | null
  soldAt: string | null
  cancelledAt: string | null
  note: string | null
  createdAt: string
  items: (MItem & { id: number })[]
}
type MEntry = { id: number; category: ManualCat; amount: number; at: string; note: string | null; autoMonth: string | null; edited: boolean; hidden: boolean }
type MElectric = { devices: ElectricDevice[]; rate: number; active: boolean; startMonth: string }

const sdb = {
  sales: [] as MSale[],
  entries: [] as MEntry[],
  electric: null as MElectric | null,
  seq: { sale: 0, item: 0, entry: 0 },
}

const customerName = (id: number | null) => farmDb.contacts.find((c) => c.id === id)?.name ?? null
setSaleProvider((saleId) => {
  const s = sdb.sales.find((x) => x.id === saleId)
  return s ? { id: s.id, no: s.no, status: s.status, customer: customerName(s.customerId) } : null
})

// หน้าประวัติปู (P7): ปูที่ขายแล้วขายได้เท่าไร
setSalePriceProvider((crabId) => sdb.sales.find((x) => x.status === 'DONE' && x.items.some((i) => i.crabId === crabId))?.items.find((i) => i.crabId === crabId)?.price ?? null)

const crabOf = (id: number) => farmDb.crabs.find((c) => c.id === id && !c.deleted)
function snapshot(crabId: number) {
  const c = crabOf(crabId)!
  const box = farmDb.boxes.find((b) => b.id === c.boxId)
  const sys = farmDb.systems.find((s) => s.id === c.systemId)!
  const last = lastOf(c.id)
  return {
    name: c.name,
    place: box ? boxLabel(sys.layout, box.side, box.code) : '',
    type: c.type,
    weightG: last.lastWeightG,
    pct: last.lastPct,
    photoUrl: last.lastPhotoUrl,
  }
}

function assertItems(systemId: number, items: SaleItemInput[]) {
  if (!items.length) throw new ApiError('เลือกปูอย่างน้อย 1 ตัว', 400)
  if (new Set(items.map((i) => i.crabId)).size !== items.length) throw new ApiError('เลือกปูตัวเดียวกันซ้ำ', 400)
  if (items.some((i) => i.price < 0)) throw new ApiError('ราคาต้องไม่ติดลบ', 400)
  for (const i of items) {
    const c = crabOf(i.crabId)
    if (!c) throw new ApiError('ไม่พบปูบางตัว โหลดหน้าใหม่แล้วเลือกใหม่', 400)
    if (c.systemId !== systemId) throw new ApiError('ปูในใบเดียวกันต้องอยู่ระบบเดียวกัน', 400)
  }
}
/** ล็อก: ต้องว่าง + ยังเลี้ยงอยู่ (เช็คครบก่อนค่อยแก้ — เหมือน transaction ย้อนกลับ) */
function lockCrabs(saleId: number, ids: number[]) {
  const crabs = ids.map((id) => crabOf(id))
  if (crabs.some((c) => !c || c.status !== 'ALIVE' || c.saleId != null)) {
    throw new ApiError('ปูบางตัวถูกจอง/ขายไปแล้ว หรือไม่อยู่ในฟาร์มแล้ว โหลดหน้าใหม่แล้วเลือกใหม่', 400)
  }
  crabs.forEach((c) => (c!.saleId = saleId))
}
function releaseCrabs(saleId: number, ids?: number[]) {
  for (const c of farmDb.crabs) {
    if (c.saleId !== saleId || (ids && !ids.includes(c.id))) continue
    c.saleId = null
    if (c.status === 'SOLD') c.status = 'ALIVE'
    c.soldAt = null
  }
}
function markSold(saleId: number, ids: number[], at: string) {
  const crabs = ids.map((id) => farmDb.crabs.find((c) => c.id === id && c.saleId === saleId && c.status === 'ALIVE' && !c.deleted))
  if (crabs.some((c) => !c)) throw new ApiError('ปูบางตัวในใบนี้ตายหรือถูกลบไปแล้ว เอาออกจากใบก่อน', 400)
  crabs.forEach((c) => {
    c!.status = 'SOLD'
    c!.soldAt = at
  })
}
const findSale = (id: number) => {
  const s = sdb.sales.find((x) => x.id === id)
  if (!s) throw new ApiError('ไม่พบใบขายนี้', 404)
  return s
}

function detail(id: number): SaleDetail {
  const s = findSale(id)
  const sys = farmDb.systems.find((x) => x.id === s.systemId)!
  const cust = farmDb.contacts.find((c) => c.id === s.customerId)
  return clone({
    id: s.id,
    no: s.no,
    status: s.status,
    system: { id: sys.id, name: sys.name },
    customer: cust ? { id: cust.id, name: cust.name, phone: cust.phone } : null,
    total: s.total,
    reservedAt: s.reservedAt,
    soldAt: s.soldAt,
    cancelledAt: s.cancelledAt,
    note: s.note,
    createdAt: s.createdAt,
    items: s.items.map((i) => {
      const c = farmDb.crabs.find((x) => x.id === i.crabId)!
      const lot = farmDb.lots.find((l) => l.id === c.lotId)!
      return { ...i, cost: c.allocatedCost, crabStatus: c.status, lot: { id: lot.id, receivedAt: lot.receivedAt, costMissing: lot.totalCost == null } }
    }),
  })
}

function rowOf(s: MSale): SaleRow {
  const d = detail(s.id)
  return {
    id: d.id,
    no: d.no,
    status: d.status,
    system: d.system,
    customer: d.customer,
    total: d.total,
    count: d.items.length,
    weightG: r2(d.items.reduce((a, i) => a + (i.weightG ?? 0), 0)),
    photos: d.items.filter((i) => i.photoUrl).slice(0, 4).map((i) => i.photoUrl!),
    reservedAt: d.reservedAt,
    soldAt: d.soldAt,
    cancelledAt: d.cancelledAt,
    createdAt: d.createdAt,
  }
}

function createSale(input: { systemId: number; status: 'RESERVED' | 'DONE'; customerId?: number | null; soldAt?: string; note?: string | null; items: SaleItemInput[]; createdAt?: string }) {
  if (!farmDb.systems.some((x) => x.id === input.systemId)) throw new ApiError('ไม่พบระบบปูนี้', 404)
  assertItems(input.systemId, input.items)
  if (input.status === 'RESERVED' && !input.customerId) throw new ApiError('จองไว้ให้ใคร? เลือกลูกค้าก่อน', 400)
  const now = input.createdAt ?? new Date().toISOString()
  const s: MSale = {
    id: ++sdb.seq.sale,
    no: Math.max(0, ...sdb.sales.map((x) => x.no)) + 1,
    systemId: input.systemId,
    status: input.status,
    customerId: input.customerId ?? null,
    total: r2(input.items.reduce((a, i) => a + i.price, 0)),
    reservedAt: input.status === 'RESERVED' ? now : null,
    soldAt: input.status === 'DONE' ? (input.soldAt ?? now) : null,
    cancelledAt: null,
    note: input.note?.trim() || null,
    createdAt: now,
    items: [],
  }
  lockCrabs(s.id, input.items.map((i) => i.crabId))
  if (s.soldAt) markSold(s.id, input.items.map((i) => i.crabId), s.soldAt)
  s.items = input.items.map((i) => ({ id: ++sdb.seq.item, crabId: i.crabId, price: i.price, pricePerKg: i.pricePerKg ?? null, ...snapshot(i.crabId) }))
  sdb.sales.push(s)
  return s
}

// ── บัญชี ──

function postElectric(now = new Date()) {
  const e = sdb.electric
  if (!e?.active) return
  const amount = electricMonthly(e.devices, e.rate)
  for (const m of monthsBetween(e.startMonth, monthKey(now))) {
    if (sdb.entries.some((x) => x.autoMonth === m)) continue
    sdb.entries.push({ id: ++sdb.seq.entry, category: 'ELECTRIC', amount, at: monthStart(m).toISOString(), note: 'ประมาณจากตัวช่วยค่าไฟ', autoMonth: m, edited: false, hidden: false })
  }
}
function electricOut(): ElectricSetup | null {
  const e = sdb.electric
  return e ? clone({ ...e, monthly: electricMonthly(e.devices, e.rate) }) : null
}
const parseDay = (s: string) => {
  const [y, m, d] = s.split('-').map(Number)
  return new Date(y, m - 1, d)
}
const fmtQty = (n: number) => (Number.isInteger(n) ? String(n) : n.toFixed(1))

function ledgerRows(from: Date, to: Date): LedgerRow[] {
  postElectric()
  const inRange = (iso: string | Date) => {
    const t = new Date(iso).getTime()
    return t >= from.getTime() && t < to.getTime()
  }
  const sysName = (id: number) => farmDb.systems.find((s) => s.id === id)?.name ?? null
  const rows: LedgerRow[] = [
    ...farmDb.lots
      .filter((l) => l.totalCost != null && inRange(l.receivedAt))
      .map<LedgerRow>((l) => ({
        key: `lot:${l.id}`,
        source: 'LOT',
        category: 'CRAB',
        group: 'DIRECT',
        amount: l.totalCost!,
        at: l.receivedAt,
        title: `ซื้อปู ${farmDb.crabs.filter((c) => c.lotId === l.id && !c.deleted).length} ตัว`,
        detail: customerName(l.sellerId) ? `จาก${customerName(l.sellerId)}` : null,
        refId: l.id,
        systemName: sysName(l.systemId),
      })),
    ...feedBuys()
      .filter((b) => inRange(b.at))
      .map<LedgerRow>((b) => ({
        key: `feed:${b.id}`,
        source: 'FEED',
        category: 'FEED',
        group: 'DIRECT',
        amount: b.priceTHB,
        at: b.at.toISOString(),
        title: b.kg != null ? `ซื้อ${b.itemName} ${fmtQty(b.kg)} กก.` : `ซื้อ${b.itemName} ${fmtQty(b.qty)} ${b.unit}`,
        detail: b.note,
        refId: b.id,
        systemName: null,
      })),
    ...sdb.sales
      .filter((s) => s.status === 'DONE' && inRange(s.soldAt!))
      .map<LedgerRow>((s) => ({
        key: `sale:${s.id}`,
        source: 'SALE',
        category: 'SALE',
        group: 'INCOME',
        amount: s.total,
        at: s.soldAt!,
        title: `ขายปู ${s.items.length} ตัว`,
        detail: [`ใบที่ ${s.no}`, customerName(s.customerId)].filter(Boolean).join(' · '),
        refId: s.id,
        systemName: sysName(s.systemId),
      })),
    ...sdb.entries
      .filter((e) => !e.hidden && inRange(e.at))
      .map<LedgerRow>((e) => ({
        key: `m:${e.id}`,
        source: e.autoMonth ? 'ELECTRIC' : 'MANUAL',
        category: e.category,
        group: CATEGORY_GROUP[e.category],
        amount: e.amount,
        at: e.at,
        title: CATEGORY_META[e.category].label,
        detail: e.note,
        refId: e.id,
        systemName: null,
      })),
  ]
  return clone(rows.sort((a, b) => b.at.localeCompare(a.at) || a.key.localeCompare(b.key)))
}

function lotProfits(now = new Date()): LotProfit[] {
  postElectric(now)
  const lots = [...farmDb.lots].sort((a, b) => b.receivedAt.localeCompare(a.receivedAt))
  if (!lots.length) return []
  const since = monthStart(monthKey(new Date(Math.min(...lots.map((l) => new Date(l.receivedAt).getTime())))))
  const pool = new Map<string, number>()
  const add = (at: Date, amt: number) => {
    if (at.getTime() < since.getTime() || at.getTime() >= now.getTime()) return
    pool.set(monthKey(at), (pool.get(monthKey(at)) ?? 0) + amt)
  }
  feedBuys().forEach((b) => add(b.at, b.priceTHB))
  sdb.entries.filter((e) => !e.hidden && e.category !== 'INCOME').forEach((e) => add(new Date(e.at), e.amount))

  const crabsOf = (lotId: number) => farmDb.crabs.filter((c) => c.lotId === lotId && !c.deleted)
  const stays: Stay[] = []
  for (const l of lots) {
    for (const c of crabsOf(l.id)) {
      const end = c.status === 'SOLD' ? c.soldAt : c.status === 'DEAD' ? c.diedAt : null
      const to = end && new Date(end).getTime() < now.getTime() ? new Date(end) : now
      stays.push({ lotId: l.id, from: new Date(l.receivedAt), to })
    }
  }
  const shares = shareCosts(stays, pool)
  const priceByCrab = new Map<number, number>()
  sdb.sales.filter((s) => s.status === 'DONE').forEach((s) => s.items.forEach((i) => priceByCrab.set(i.crabId, i.price)))

  return clone(
    lots.map((l) => {
      const crabs = crabsOf(l.id)
      const revenue = r2(crabs.reduce((s, c) => s + (c.status === 'SOLD' ? (priceByCrab.get(c.id) ?? 0) : 0), 0))
      const shared = Math.round(shares.get(l.id) ?? 0)
      const alive = crabs.filter((c) => c.status === 'ALIVE').length
      return {
        lotId: l.id,
        systemId: l.systemId,
        systemName: farmDb.systems.find((s) => s.id === l.systemId)?.name ?? '',
        receivedAt: l.receivedAt,
        seller: customerName(l.sellerId),
        crabs: crabs.length,
        sold: crabs.filter((c) => c.status === 'SOLD').length,
        dead: crabs.filter((c) => c.status === 'DEAD').length,
        alive,
        reserved: crabs.filter((c) => c.status === 'ALIVE' && c.saleId != null && sdb.sales.find((s) => s.id === c.saleId)?.status === 'RESERVED').length,
        cost: l.totalCost,
        costMissing: l.totalCost == null,
        revenue,
        shared,
        profit: r2(revenue - (l.totalCost ?? 0) - shared),
        finished: alive === 0,
      }
    }),
  )
}

// ── ข้อมูลตั้งต้น ──
function seed() {
  const sys = farmDb.systems[0]
  if (!sys) return
  const somchai = { id: farmMut.next('contact'), type: 'CUSTOMER' as const, name: 'คุณสมชาย ร้านอาหารทะเล', phone: '089-765-4321', note: null }
  const daeng = { id: farmMut.next('contact'), type: 'CUSTOMER' as const, name: 'เจ๊แดง ตลาดสด', phone: null, note: null }
  farmMut.db.contacts.push(somchai, daeng)

  const crabAt = (row: number, col: number) => {
    const box = farmDb.boxes.find((b) => b.systemId === sys.id && b.side === 'FRONT' && b.row === row && b.col === col)
    return farmDb.crabs.find((c) => c.boxId === box?.id && c.status === 'ALIVE' && !c.deleted)!
  }
  const priced = (c: { id: number; type: CrabType }, perKg: number) => {
    const w = lastOf(c.id).lastWeightG
    return { crabId: c.id, price: priceOf(w, perKg) ?? 0, pricePerKg: perKg }
  }
  // ล็อตเก่า: ใบที่ 1 (20 วันก่อน) 7 ตัว · ใบที่ 2 (8 วันก่อน) 4 ตัว → ล็อตนี้ขายหมด (ตาย 1)
  const egg = (c: { id: number; type: CrabType }) => priced(c, c.type === 'EGG' ? 850 : 550)
  createSale({ systemId: sys.id, status: 'DONE', customerId: somchai.id, soldAt: daysAgo(20, 14), createdAt: daysAgo(20, 14), items: [0, 1, 2, 3, 4, 5, 6].map((col) => egg(crabAt(3, col))) })
  createSale({
    systemId: sys.id,
    status: 'DONE',
    customerId: daeng.id,
    soldAt: daysAgo(8, 9),
    createdAt: daysAgo(8, 9),
    items: [crabAt(3, 7), crabAt(1, 3), crabAt(1, 4), crabAt(1, 5)].map(egg),
  })
  // ใบจอง: คุณสมชาย 2 ตัวที่ไข่เต็มแล้ว (A3 · B2)
  createSale({
    systemId: sys.id,
    status: 'RESERVED',
    customerId: somchai.id,
    note: 'มารับวันเสาร์',
    createdAt: daysAgo(1, 16),
    items: [crabAt(0, 2), crabAt(1, 1)].map((c) => priced(c, 750)),
  })

  // ตัวช่วยค่าไฟ (ตั้งไว้เดือนก่อน) + รายการที่ลงเอง
  sdb.electric = {
    devices: [
      { key: 'water_pump', name: 'ปั๊มน้ำ', watts: 40, qty: 1, hours: 24 },
      { key: 'air_pump', name: 'ปั๊มลม', watts: 35, qty: 1, hours: 24 },
      { key: 'uv', name: 'ไฟ UV', watts: 18, qty: 1, hours: 24 },
    ],
    rate: 4.5,
    active: true,
    startMonth: addMonths(monthKey(new Date()), -1),
  }
  const entry = (category: ManualCat, amount: number, at: string, note: string | null) => sdb.entries.push({ id: ++sdb.seq.entry, category, amount, at, note, autoMonth: null, edited: false, hidden: false })
  entry('EQUIPMENT', 350, daysAgo(30), 'สายยาง + ข้อต่อ')
  entry('INCOME', 300, daysAgo(18), 'ขายกล่องคอนโดเก่า')
  entry('SUBSTANCE', 180, daysAgo(12), 'จุลินทรีย์ 1 ขวด')
  entry('WATER', 120, daysAgo(4), 'ค่าน้ำประปา')
  postElectric()
}

export const mockSales: Pick<ApiClient, 'sales' | 'ledger'> = {
  sales: {
    list: async (q) => {
      await wait()
      const from = parseDay(q.from).getTime()
      const to = parseDay(q.to).getTime() + DAY
      const inRange = (iso: string | null) => !!iso && new Date(iso).getTime() >= from && new Date(iso).getTime() < to
      return clone(
        sdb.sales
          .filter((s) => s.status === 'RESERVED' || (s.status === 'DONE' && inRange(s.soldAt)) || (s.status === 'CANCELLED' && inRange(s.cancelledAt)))
          .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
          .map(rowOf),
      )
    },
    get: async (id) => {
      await wait()
      return detail(id)
    },
    create: async (input) => {
      await wait(300)
      return detail(createSale(input).id)
    },
    update: async (id, input) => {
      await wait(250)
      const s = findSale(id)
      if (s.status === 'CANCELLED') throw new ApiError('ใบนี้ยกเลิกไปแล้ว แก้ไม่ได้', 400)
      if (input.customerId !== undefined && s.status === 'RESERVED' && !input.customerId) throw new ApiError('ใบจองต้องมีลูกค้า', 400)
      if (input.items) {
        assertItems(s.systemId, input.items)
        const oldIds = s.items.map((i) => i.crabId)
        const newIds = input.items.map((i) => i.crabId)
        const added = newIds.filter((c) => !oldIds.includes(c))
        const removed = oldIds.filter((c) => !newIds.includes(c))
        // เช็คตัวที่เพิ่มก่อนแตะอะไร (เหมือน transaction)
        if (added.some((cid) => { const c = crabOf(cid); return !c || c.status !== 'ALIVE' || c.saleId != null })) {
          throw new ApiError('ปูบางตัวถูกจอง/ขายไปแล้ว หรือไม่อยู่ในฟาร์มแล้ว โหลดหน้าใหม่แล้วเลือกใหม่', 400)
        }
        releaseCrabs(id, removed)
        lockCrabs(id, added)
        if (s.status === 'DONE') markSold(id, added, input.soldAt ?? s.soldAt!)
        s.items = input.items.map((i) => {
          const old = s.items.find((x) => x.crabId === i.crabId)
          return old ? { ...old, price: i.price, pricePerKg: i.pricePerKg ?? null } : { id: ++sdb.seq.item, crabId: i.crabId, price: i.price, pricePerKg: i.pricePerKg ?? null, ...snapshot(i.crabId) }
        })
        s.total = r2(input.items.reduce((a, i) => a + i.price, 0))
      }
      if (input.customerId !== undefined) s.customerId = input.customerId
      if (input.note !== undefined) s.note = input.note?.trim() || null
      if (input.soldAt && s.status === 'DONE') {
        s.soldAt = input.soldAt
        farmDb.crabs.filter((c) => c.saleId === id && c.status === 'SOLD').forEach((c) => (c.soldAt = input.soldAt!))
      }
      return detail(id)
    },
    done: async (id, soldAt) => {
      await wait(250)
      const s = findSale(id)
      if (s.status !== 'RESERVED') throw new ApiError(s.status === 'DONE' ? 'ใบนี้ขายไปแล้ว' : 'ใบนี้ยกเลิกไปแล้ว', 400)
      const at = soldAt ?? new Date().toISOString()
      markSold(id, s.items.map((i) => i.crabId), at)
      s.status = 'DONE'
      s.soldAt = at
      s.items = s.items.map((i) => ({ ...i, ...snapshot(i.crabId) }))
      return detail(id)
    },
    cancel: async (id) => {
      await wait(250)
      const s = findSale(id)
      if (s.status === 'CANCELLED') throw new ApiError('ใบนี้ยกเลิกไปแล้ว', 400)
      s.status = 'CANCELLED'
      s.cancelledAt = new Date().toISOString()
      releaseCrabs(id)
      return detail(id)
    },
  },

  ledger: {
    list: async (q) => {
      await wait()
      const from = parseDay(q.from)
      const to = new Date(parseDay(q.to).getTime() + DAY)
      if (to.getTime() - from.getTime() > 400 * DAY) throw new ApiError('ดูได้ทีละไม่เกิน 13 เดือน', 400)
      return ledgerRows(from, to)
    },
    create: async (input) => {
      await wait()
      const e: MEntry = { id: ++sdb.seq.entry, category: input.category, amount: input.amount, at: input.at, note: input.note?.trim() || null, autoMonth: null, edited: false, hidden: false }
      sdb.entries.push(e)
      return { id: e.id }
    },
    update: async (id, input) => {
      await wait()
      const e = sdb.entries.find((x) => x.id === id && !x.hidden)
      if (!e) throw new ApiError('ไม่พบรายการนี้', 404)
      if (e.autoMonth && input.category && input.category !== 'ELECTRIC') throw new ApiError('ค่าไฟจากตัวช่วยเปลี่ยนหมวดไม่ได้', 400)
      if (input.category) e.category = input.category
      if (input.amount != null) e.amount = input.amount
      if (input.at) e.at = input.at
      if (input.note !== undefined) e.note = input.note?.trim() || null
      if (e.autoMonth) e.edited = true
    },
    remove: async (id) => {
      await wait()
      const e = sdb.entries.find((x) => x.id === id)
      if (!e) throw new ApiError('ไม่พบรายการนี้', 404)
      if (e.autoMonth) e.hidden = true
      else sdb.entries = sdb.entries.filter((x) => x.id !== id)
    },
    lots: async () => {
      await wait()
      return lotProfits()
    },
    electric: async () => {
      await wait()
      return electricOut()
    },
    saveElectric: async (input) => {
      await wait()
      const cur = monthKey(new Date())
      const old = sdb.electric
      const startMonth = !old || (!old.active && input.active) ? cur : old.startMonth
      sdb.electric = { devices: input.devices.map((d) => ({ ...d, name: d.name.trim() })), rate: input.rate, active: input.active, startMonth }
      const curEntry = sdb.entries.find((e) => e.autoMonth === cur && !e.edited && !e.hidden)
      if (input.active) {
        if (curEntry) curEntry.amount = electricMonthly(input.devices, input.rate)
        postElectric()
      } else if (curEntry) {
        sdb.entries = sdb.entries.filter((e) => e !== curEntry)
      }
      return electricOut()!
    },
  },
}

seed()
