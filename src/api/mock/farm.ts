import { ApiError, type ApiClient } from '../contract'
import type {
  AttentionItem,
  BoxSide,
  CheckInput,
  Contact,
  CrabBox,
  CrabCompare,
  CrabDetail,
  CrabHistoryRow,
  CrabGrade,
  CrabSex,
  CrabStatus,
  CrabSystem,
  CrabType,
  HistoryStatus,
  SaleStatus,
  SystemLayout,
} from '../types'
import { boxLabel, colsOfRow, normShape, sideBoxCode, splitByWeight, type GridShape } from '@/lib/farm'
import { ymd } from '@/lib/schedule'

// ════════════════════════════════════════════════════════════════════
//  Demo: ฟาร์มตัวอย่างในหน่วยความจำ — กติกาเดียวกับ backend (services/farm/*)
//  ⚠️ แก้กติกาฝั่ง backend แล้วต้องแก้ตรงนี้ด้วย ไม่งั้น demo จะทำตัวต่างจากของจริง
// ════════════════════════════════════════════════════════════════════

const wait = (ms = 150) => new Promise((r) => setTimeout(r, ms))
const clone = <T>(x: T): T => structuredClone(x)
const daysAgo = (d: number, hour = 9) => {
  const x = new Date()
  x.setDate(x.getDate() - d)
  x.setHours(hour, 0, 0, 0)
  return x.toISOString()
}

type MSystem = Omit<CrabSystem, 'aliveCrabs'>
type MBox = CrabBox & { systemId: number; active: boolean }
type MLot = { id: number; systemId: number; sellerId: number | null; receivedAt: string; totalCost: number | null; costEnteredAt: string | null; note: string | null; createdAt: string }
type MCheck = { id: number; crabId: number; checkedAt: string; weightG: number | null; pct: number | null; aiPct: number | null; photoUrl: string | null; note: string | null; createdAt: string }
type MCrab = {
  id: number
  systemId: number
  boxId: number | null
  lotId: number
  code: string
  name: string
  type: CrabType
  sex: CrabSex | null
  grade: CrabGrade | null
  cableTieColor: string | null
  status: CrabStatus
  allocatedCost: number | null
  diedAt: string | null
  /** ใบจอง/ใบขายที่ถือปูตัวนี้อยู่ (P6 — mock/sales.ts ดูแล) */
  saleId: number | null
  soldAt: string | null
  note: string | null
  deleted: boolean
  /** วันที่ลบ (บันทึกผิด) — หน้าประวัติปู (P7) */
  deletedAt?: string | null
  createdAt: string
}

const db = {
  systems: [] as MSystem[],
  boxes: [] as MBox[],
  contacts: [] as Contact[],
  lots: [] as MLot[],
  crabs: [] as MCrab[],
  checks: [] as MCheck[],
  seq: { system: 0, box: 0, contact: 0, lot: 0, crab: 0, check: 0 },
}
const next = (k: keyof typeof db.seq) => ++db.seq[k]

/** ให้ mock แจ้งเตือนอ่านข้อมูลฟาร์ม (อ่านอย่างเดียว) */
export const farmDb = db as Readonly<typeof db>
/** mock ขาย (P6) แก้สถานะปู/เพิ่มลูกค้าได้ */
export const farmMut = { db, next }

/** ใบขายที่ถือปู (mock/sales.ts ตั้งค่านี้ — ไม่ import กลับ กัน import วน) */
type SaleRef = { id: number; no: number; status: SaleStatus; customer: string | null }
let saleOf: (saleId: number) => SaleRef | null = () => null
export function setSaleProvider(fn: (saleId: number) => SaleRef | null) {
  saleOf = fn
}
function assertNotHeld(c: MCrab, what: string) {
  const s = c.saleId ? saleOf(c.saleId) : null
  if (!s) return
  const kind = s.status === 'DONE' ? 'ขายไปแล้วในใบที่' : 'จองไว้ในใบที่'
  throw new ApiError(`ปูตัวนี้${kind} ${s.no} ${what}ไม่ได้ เอาออกจากใบก่อน`, 400)
}

/** ราคาที่ขายได้ของปู (ใบที่ขายแล้ว) — mock/sales.ts ตั้งค่านี้ · ใช้ในหน้าประวัติปู (P7) */
let salePriceOf: (crabId: number) => number | null = () => null
export function setSalePriceProvider(fn: (crabId: number) => number | null) {
  salePriceOf = fn
}

/** รอบเช็คปูของระบบ — mock แจ้งเตือนตั้งค่านี้ (ไม่ import กลับ กัน import วน) */
let checkDaysOf: (systemId: number) => number | null = () => 21
export function setCheckDaysProvider(fn: (systemId: number) => number | null) {
  checkDaysOf = fn
}

/** รูปส่องไข่จำลอง (SVG) — กระดองเรืองแสง + ก้อนไข่สีส้มใหญ่ตาม % */
function candlePhoto(pct: number, seed: number): string {
  const r = 18 + (pct / 100) * 52
  const hue = 18 + (seed % 5) * 3
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="320" height="240" viewBox="0 0 320 240"><rect width="320" height="240" fill="#0b0b0f"/><ellipse cx="160" cy="125" rx="120" ry="80" fill="#fff4d6" opacity=".92"/><ellipse cx="160" cy="125" rx="${(r * 1.6).toFixed(0)}" ry="${r.toFixed(0)}" fill="hsl(${hue},85%,45%)" opacity=".85"/><circle cx="${140 + (seed % 7) * 4}" cy="118" r="${(r / 4).toFixed(0)}" fill="hsl(${hue},90%,35%)" opacity=".6"/><text x="12" y="228" font-size="13" fill="#9ca3af" font-family="sans-serif">demo</text></svg>`
  return `data:image/svg+xml;utf8,${encodeURIComponent(svg)}`
}

/** เหมือน backend wantedBoxes: ชั้นไม่เท่ากัน = ชั้นนั้นมีกล่องตั้งแต่ซ้ายสุดเท่าจำนวนของชั้น · ด้านหลังใช้ชุดเดียวกับด้านหน้า */
function createBoxes(systemId: number, layout: SystemLayout, shape: GridShape) {
  const sides: BoxSide[] = layout === 'CONDO_DOUBLE' ? ['FRONT', 'BACK'] : ['FRONT']
  for (const side of sides) {
    for (let row = 0; row < shape.rows; row++) {
      for (let col = 0; col < colsOfRow(shape, row); col++) {
        const old = db.boxes.find((b) => b.systemId === systemId && b.side === side && b.row === row && b.col === col)
        if (old) old.active = true
        else db.boxes.push({ id: next('box'), systemId, side, row, col, code: sideBoxCode(side, shape.rows, row, col), active: true })
      }
    }
  }
  // เหมือน backend: เปลี่ยนจำนวนชั้น → รหัสด้านหลังเลื่อนตาม (หน้า A-D หลัง E-H)
  for (const b of db.boxes) if (b.systemId === systemId && b.side === 'BACK') b.code = sideBoxCode('BACK', shape.rows, b.row, b.col)
}

/** เหมือน backend: ชื่อระบบซ้ำไม่ได้ */
function assertNameFree(name: string, exceptId?: number) {
  if (db.systems.some((s) => s.name === name && s.id !== exceptId)) throw new ApiError(`มีระบบชื่อ "${name}" แล้ว ตั้งชื่ออื่น`, 400)
}

/**
 * mock/water ลงทะเบียนไว้: เปลี่ยนปริมาณน้ำ → คิดจำนวนสารในกฎมาตรฐานใหม่ (เหมือน backend recalcAutoDoses · ไม่ import ไขว้กัน)
 * created: สร้างระบบใหม่ → mock/feed ใส่แผนเริ่มต้น · mock/water จดว่าเกณฑ์รอตรวจ (L4 · เดโมเปิดสวิตช์ starter)
 */
export const systemHooks: { litersChanged?: (systemId: number, liters: number | null) => void; created: ((systemId: number) => void)[] } = { created: [] }

// ── ข้อมูลตั้งต้น ──
function seed() {
  const sys: MSystem = { id: next('system'), name: 'ระบบหน้าบ้าน', layout: 'CONDO_SINGLE', rows: 4, cols: 8, rowCols: null, sortOrder: 1, waterLiters: 400 }
  db.systems.push(sys)
  createBoxes(sys.id, sys.layout, sys)
  const s1: Contact = { id: next('contact'), type: 'SELLER', name: 'พี่หนึ่ง ตลาดมหาชัย', phone: '081-234-5678', note: null }
  const s2: Contact = { id: next('contact'), type: 'SELLER', name: 'ป้าศรี แพปู', phone: null, note: null }
  db.contacts.push(s1, s2)

  // ล็อตเก่า (60 วันก่อน) — mock/sales.ts ขายไปแล้ว 11 ตัว ตาย 1 → ดูกำไรรายล็อตที่ "ขายหมดแล้ว" ได้
  const lot0: MLot = { id: next('lot'), systemId: sys.id, sellerId: s1.id, receivedAt: daysAgo(60), totalCost: 1200, costEnteredAt: daysAgo(60), note: null, createdAt: daysAgo(60) }
  db.lots.push(lot0)
  const lot1: MLot = { id: next('lot'), systemId: sys.id, sellerId: s1.id, receivedAt: daysAgo(35), totalCost: 1300, costEnteredAt: daysAgo(35), note: null, createdAt: daysAgo(35) }
  const lot2: MLot = { id: next('lot'), systemId: sys.id, sellerId: s2.id, receivedAt: daysAgo(8), totalCost: null, costEnteredAt: null, note: null, createdAt: daysAgo(8) }
  db.lots.push(lot1, lot2)

  const boxAt = (row: number, col: number) => db.boxes.find((b) => b.systemId === sys.id && b.row === row && b.col === col)!
  const add = (lot: MLot, row: number, col: number, type: CrabType, weights: number[], pcts: number[], gaps: number[]) => {
    const box = boxAt(row, col)
    const crab: MCrab = {
      id: next('crab'),
      systemId: sys.id,
      boxId: box.id,
      lotId: lot.id,
      code: `C${String(db.seq.crab).padStart(4, '0')}`,
      name: box.code,
      type,
      sex: type === 'EGG' ? 'FEMALE' : 'MALE',
      grade: 'A',
      cableTieColor: null,
      status: 'ALIVE',
      allocatedCost: null,
      diedAt: null,
      saleId: null,
      soldAt: null,
      note: null,
      deleted: false,
      createdAt: lot.receivedAt,
    }
    db.crabs.push(crab)
    // นับเป็นวันตามปฏิทิน (เดิมปัดจากชั่วโมง → เปิดเดโมหลัง 3 ทุ่ม รอบรับเข้าตกไปวันก่อนรับล็อต 1 วัน)
    const r0 = new Date(lot.receivedAt)
    r0.setHours(0, 0, 0, 0)
    const t0 = new Date()
    t0.setHours(0, 0, 0, 0)
    const intakeDays = Math.round((t0.getTime() - r0.getTime()) / 86_400_000)
    weights.forEach((w, i) => {
      const day = intakeDays - gaps[i]
      const pct = pcts[i]
      db.checks.push({
        id: next('check'),
        crabId: crab.id,
        checkedAt: daysAgo(Math.max(0, day), 10 + i),
        weightG: w,
        pct: type === 'SOFT' ? null : pct,
        aiPct: null,
        photoUrl: type === 'EGG' && i > 0 ? candlePhoto(pct, crab.id) : null,
        note: null,
        createdAt: daysAgo(Math.max(0, day)),
      })
    })
    return crab
  }
  // ล็อต 1 (35 วันก่อน) — แถว A-B
  const l1: [number, number, CrabType, number[], number[], number[]][] = [
    [0, 0, 'EGG', [320, 340, 355], [30, 55, 80], [0, 14, 30]],
    [0, 1, 'EGG', [280, 300], [25, 50], [0, 12]],
    [0, 2, 'EGG', [350, 370, 380], [35, 60, 90], [0, 15, 31]],
    [0, 3, 'MEAT', [400, 430], [40, 70], [0, 20]],
    [0, 4, 'EGG', [260, 275, 290], [20, 45, 65], [0, 13, 29]],
    [0, 5, 'EGG', [300], [30], [0]],
    [0, 6, 'MEAT', [450, 470], [45, 75], [0, 22]],
    [0, 7, 'EGG', [310, 330, 345], [30, 55, 85], [0, 15, 32]],
    [1, 0, 'EGG', [290, 305], [25, 50], [0, 14]],
    [1, 1, 'EGG', [330, 350, 360], [35, 60, 95], [0, 16, 33]],
    [1, 2, 'MEAT', [380], [40], [0]],
  ]
  l1.forEach(([r, c, t, w, p, g]) => add(lot1, r, c, t, w, p, g))
  const dead = add(lot1, 1, 3, 'EGG', [270], [20], [0])
  dead.status = 'DEAD'
  dead.diedAt = daysAgo(20)
  // ล็อต 2 (8 วันก่อน, ยังไม่ใส่ราคา) — แถว C
  const l2: [number, number, CrabType, number[], number[], number[]][] = [
    [2, 0, 'EGG', [250, 265], [20, 35], [0, 6]],
    [2, 1, 'EGG', [270, 280], [25, 40], [0, 6]],
    [2, 2, 'EGG', [240], [15], [0]],
    [2, 3, 'SOFT', [180], [0], [0]],
    [2, 4, 'EGG', [300, 310], [30, 45], [0, 7]],
    [2, 5, 'MEAT', [420], [35], [0]],
  ]
  l2.forEach(([r, c, t, w, p, g]) => add(lot2, r, c, t, w, p, g))
  // ล็อตเก่า — แถว D + B4–B7 (ขายออกไปแล้ว กล่องเลยว่าง)
  const l0: [number, number, CrabType, number[], number[], number[]][] = [
    [3, 0, 'EGG', [330, 360, 380], [30, 60, 90], [0, 20, 40]],
    [3, 1, 'EGG', [300, 330, 350], [25, 55, 85], [0, 20, 40]],
    [3, 2, 'EGG', [360, 390, 410], [35, 65, 95], [0, 22, 40]],
    [3, 3, 'EGG', [310, 340, 360], [30, 60, 90], [0, 20, 40]],
    [3, 4, 'EGG', [280, 310, 330], [25, 50, 80], [0, 20, 40]],
    [3, 5, 'MEAT', [420, 450, 480], [40, 70, 90], [0, 20, 40]],
    [3, 6, 'EGG', [320, 345, 365], [30, 60, 90], [0, 20, 40]],
    [3, 7, 'EGG', [300, 325, 350], [25, 55, 85], [0, 20, 50]],
    [1, 3, 'EGG', [310, 335, 355], [30, 55, 85], [0, 20, 50]],
    [1, 4, 'MEAT', [400, 430, 455], [35, 65, 85], [0, 20, 50]],
    [1, 5, 'EGG', [290, 320, 340], [25, 55, 80], [0, 20, 50]],
  ]
  l0.forEach(([r, c, t, w, p, g]) => add(lot0, r, c, t, w, p, g))
  const dead0 = add(lot0, 1, 6, 'EGG', [290], [20], [0])
  dead0.status = 'DEAD'
  dead0.diedAt = daysAgo(45)
  // รับปูผิดกล่อง แล้วลบทิ้ง (บันทึกผิด) — ซ่อนจากทุกหน้า ยกเว้นประวัติปู
  const wrong = add(lot2, 2, 6, 'EGG', [250], [20], [0])
  wrong.deleted = true
  wrong.deletedAt = daysAgo(8, 11)
  allocate(lot0.id)
  allocate(lot1.id)
  allocate(lot2.id)
}

// ── กติกา (เหมือน backend) ──
function checksOf(crabId: number) {
  return db.checks
    .filter((c) => c.crabId === crabId)
    .sort((a, b) => b.checkedAt.localeCompare(a.checkedAt) || b.id - a.id)
}
/**
 * เปลี่ยนวันรับล็อต → เลื่อน "รอบรับเข้า" ตาม (เหมือน backend lot.service shiftIntakeChecks)
 * รอบเช็คแรกของปูแต่ละตัวที่อยู่วันเดียวกับวันรับเดิม · คงเวลาเดิม · ไม่เลยตอนนี้ · ข้ามรอบถัดไป = ไม่เลื่อน
 */
function shiftIntakeChecks(lotId: number, oldAt: string, newAt: string) {
  const oldDay = ymd(new Date(oldAt))
  const n = new Date(newAt)
  for (const c of db.crabs.filter((x) => x.lotId === lotId && !x.deleted)) {
    const [first, second] = checksOf(c.id).reverse()
    if (!first || ymd(new Date(first.checkedAt)) !== oldDay) continue
    const at = new Date(first.checkedAt)
    at.setFullYear(n.getFullYear(), n.getMonth(), n.getDate())
    if (at.getTime() > Date.now()) at.setTime(Date.now())
    if (second && at.toISOString() > second.checkedAt) continue
    first.checkedAt = at.toISOString()
  }
}

export function lastOf(crabId: number) {
  const cs = checksOf(crabId)
  return {
    lastCheckedAt: cs[0]?.checkedAt ?? null,
    lastWeightG: cs.find((c) => c.weightG != null)?.weightG ?? null,
    lastPct: cs.find((c) => c.pct != null)?.pct ?? null,
    lastPhotoUrl: cs.find((c) => c.photoUrl)?.photoUrl ?? null,
  }
}
function allocate(lotId: number) {
  const lot = db.lots.find((l) => l.id === lotId)!
  const crabs = db.crabs.filter((c) => c.lotId === lotId && !c.deleted).sort((a, b) => a.id - b.id)
  if (lot.totalCost == null) {
    crabs.forEach((c) => (c.allocatedCost = null))
    return
  }
  const weights = crabs.map((c) => {
    const first = db.checks.filter((k) => k.crabId === c.id && k.weightG != null).sort((a, b) => a.checkedAt.localeCompare(b.checkedAt))[0]
    return first?.weightG ?? lastOf(c.id).lastWeightG
  })
  const shares = splitByWeight(lot.totalCost, weights)
  crabs.forEach((c, i) => (c.allocatedCost = shares[i]))
}
function assertCheck(type: CrabType, c: CheckInput) {
  if (c.weightG == null && c.pct == null && !c.photoUrl && !c.note?.trim()) throw new ApiError('ใส่อย่างน้อย 1 อย่าง: น้ำหนัก, %, รูป หรือโน้ต', 400)
  if (c.photoUrl && type !== 'SOFT' && c.pct == null) throw new ApiError(type === 'EGG' ? 'มีรูปใหม่แล้ว ใส่ % ไข่ด้วย' : 'มีรูปใหม่แล้ว ใส่ % เนื้อด้วย', 400)
  // เหมือน backend zod weightG positive().max(5000)
  if (c.weightG != null && (c.weightG <= 0 || c.weightG > 5000)) throw new ApiError('ข้อมูลไม่ถูกต้อง', 400)
}
const findCrab = (id: number) => {
  const c = db.crabs.find((x) => x.id === id && !x.deleted)
  if (!c) throw new ApiError('ไม่พบปูตัวนี้', 404)
  return c
}
const findSystem = (id: number) => {
  const s = db.systems.find((x) => x.id === id)
  if (!s) throw new ApiError('ไม่พบระบบปูนี้', 404)
  return s
}
const sellerOf = (id: number | null) => {
  const s = db.contacts.find((c) => c.id === id)
  return s ? { id: s.id, name: s.name, phone: s.phone } : null
}

function detail(id: number): CrabDetail {
  const c = findCrab(id)
  const box = db.boxes.find((b) => b.id === c.boxId)
  const sys = findSystem(c.systemId)
  const lot = db.lots.find((l) => l.id === c.lotId)!
  const seller = sellerOf(lot.sellerId)
  const sale = c.saleId ? saleOf(c.saleId) : null
  return clone({
    id: c.id,
    code: c.code,
    name: c.name,
    type: c.type,
    sex: c.sex,
    grade: c.grade,
    cableTieColor: c.cableTieColor,
    status: c.status,
    allocatedCost: c.allocatedCost,
    ...lastOf(c.id),
    diedAt: c.diedAt,
    soldAt: c.soldAt,
    note: c.note,
    createdAt: c.createdAt,
    systemId: c.systemId,
    sale,
    box: box ? { id: box.id, side: box.side, code: box.code } : null,
    system: { id: sys.id, name: sys.name, layout: sys.layout },
    lot: { id: lot.id, receivedAt: lot.receivedAt, totalCost: lot.totalCost, seller: seller ? { id: seller.id, name: seller.name } : null },
    checks: checksOf(c.id).map(({ crabId: _c, ...k }) => k),
  })
}

function lotSummary(l: MLot) {
  const crabs = db.crabs.filter((c) => c.lotId === l.id && !c.deleted)
  return {
    id: l.id,
    systemId: l.systemId,
    receivedAt: l.receivedAt,
    totalCost: l.totalCost,
    costEnteredAt: l.costEnteredAt,
    note: l.note,
    createdAt: l.createdAt,
    seller: sellerOf(l.sellerId),
    crabCount: crabs.length,
    aliveCount: crabs.filter((c) => c.status === 'ALIVE').length,
    soldCount: crabs.filter((c) => c.status === 'SOLD').length,
    deadCount: crabs.filter((c) => c.status === 'DEAD').length,
  }
}

/** ป้าย ⚠ ส่วนฟาร์ม (ตรงกับ attention.service ของ backend) */
export function farmAttention(): AttentionItem[] {
  const items: AttentionItem[] = []
  const crabs = db.crabs.filter((c) => !c.deleted)
  if (!db.systems.length) {
    items.push({ key: 'system_missing', level: 'setup', menu: 'crabs', target: 'crabs-add-system', title: 'ยังไม่ได้สร้างระบบปู', cta: 'สร้างระบบปู' })
  } else if (!crabs.length) {
    items.push({ key: 'first_lot_missing', level: 'setup', menu: 'crabs', target: 'crabs-intake', title: 'ยังไม่มีปูในระบบ รับปูล็อตแรกเข้ามาเลย', cta: 'รับปูเข้า' })
  }
  const noCost = db.lots.filter((l) => l.totalCost == null && crabs.some((c) => c.lotId === l.id)).length
  if (noCost) {
    items.push({ key: 'lot_cost_missing', level: 'warn', menu: 'crabs', target: 'crabs-lots', title: noCost === 1 ? 'มี 1 ล็อตที่ยังไม่ใส่ราคา' : `มี ${noCost} ล็อตที่ยังไม่ใส่ราคา`, cta: 'ใส่ราคา', count: noCost })
  }
  return items
}

/** crabs.deathFacts อยู่ mock/tips.ts (ต้องอ่านค่าน้ำ) แล้วรวมกันใน mock/index.ts */
export const mockFarm: Pick<ApiClient, 'systems' | 'contacts' | 'lots' | 'eggAi'> & { crabs: Omit<ApiClient['crabs'], 'deathFacts'> } = {
  systems: {
    list: async () => {
      await wait()
      return clone(
        db.systems.map((s) => ({ ...s, aliveCrabs: db.crabs.filter((c) => c.systemId === s.id && c.status === 'ALIVE' && !c.deleted).length })),
      )
    },
    create: async (input) => {
      await wait()
      assertNameFree(input.name.trim())
      if (input.waterLiters != null && (input.waterLiters < 10 || input.waterLiters > 100_000)) throw new ApiError('น้ำในระบบต้องอยู่ระหว่าง 10-100,000 ลิตร', 400)
      const shape = normShape(input.rows, input.cols, input.rowCols)
      const s: MSystem = { id: next('system'), name: input.name.trim(), layout: input.layout, ...shape, sortOrder: db.systems.length + 1, waterLiters: input.waterLiters ?? null }
      db.systems.push(s)
      createBoxes(s.id, s.layout, shape)
      systemHooks.created.forEach((f) => f(s.id))
      return clone({ ...s, aliveCrabs: 0 })
    },
    update: async (id, input) => {
      await wait()
      const s = findSystem(id)
      if (input.name?.trim()) assertNameFree(input.name.trim(), id)
      // เหมือน backend: ส่ง rowCols = ตั้งทีละชั้น · null = ทุกชั้นเท่ากัน · ไม่ส่ง + rows/cols เท่าเดิม = คงผังเดิม
      const rows = input.rows ?? s.rows
      const cols = input.cols ?? s.cols
      const shape: GridShape =
        input.rowCols !== undefined ? normShape(rows, cols, input.rowCols) : rows === s.rows && cols === s.cols ? { rows, cols, rowCols: s.rowCols } : normShape(rows, cols)
      const leaving = db.boxes.filter((b) => b.systemId === id && b.active && (b.row >= shape.rows || b.col >= colsOfRow(shape, b.row)))
      const busy = leaving.filter((b) => db.crabs.some((c) => c.boxId === b.id && c.status === 'ALIVE' && !c.deleted))
      if (busy.length) throw new ApiError(`ย่อผังไม่ได้ กล่อง ${[...new Set(busy.map((b) => b.code))].join(', ')} ยังมีปูอยู่ ย้ายปูออกก่อน`, 400)
      leaving.forEach((b) => (b.active = false))
      createBoxes(id, s.layout, shape)
      if (input.waterLiters != null && (input.waterLiters < 10 || input.waterLiters > 100_000)) throw new ApiError('น้ำในระบบต้องอยู่ระหว่าง 10-100,000 ลิตร', 400)
      const litersChanged = input.waterLiters !== undefined && input.waterLiters !== s.waterLiters
      Object.assign(s, { name: input.name?.trim() || s.name, ...shape }, input.waterLiters !== undefined ? { waterLiters: input.waterLiters } : {})
      if (litersChanged) systemHooks.litersChanged?.(id, s.waterLiters)
      return clone(s)
    },
    remove: async (id) => {
      await wait()
      if (db.crabs.some((c) => c.systemId === id && !c.deleted)) throw new ApiError('ระบบนี้มีประวัติปูอยู่ ลบไม่ได้', 400)
      db.systems = db.systems.filter((s) => s.id !== id)
    },
    grid: async (id) => {
      await wait()
      const s = findSystem(id)
      const boxes = db.boxes
        .filter((b) => b.systemId === id && b.active)
        .sort((a, b) => (a.side === b.side ? 0 : a.side === 'FRONT' ? -1 : 1) || a.row - b.row || a.col - b.col)
        .map(({ systemId: _s, active: _a, ...b }) => b)
      const crabs = db.crabs
        .filter((c) => c.systemId === id && c.status === 'ALIVE' && !c.deleted)
        .map((c) => {
          const lot = db.lots.find((l) => l.id === c.lotId)!
          return {
            id: c.id,
            boxId: c.boxId,
            name: c.name,
            type: c.type,
            sex: c.sex,
            grade: c.grade,
            cableTieColor: c.cableTieColor,
            ...lastOf(c.id),
            lot: { id: lot.id, receivedAt: lot.receivedAt, costMissing: lot.totalCost == null },
            sale: (() => {
              const sl = c.saleId ? saleOf(c.saleId) : null
              return sl && sl.status === 'RESERVED' ? { id: sl.id, no: sl.no, customer: sl.customer } : null
            })(),
          }
        })
      return clone({ system: s, checkEveryDays: checkDaysOf(id), boxes, crabs })
    },
  },

  contacts: {
    list: async (type) => clone(db.contacts.filter((c) => !type || c.type === type)),
    create: async (input) => {
      await wait()
      const c: Contact = { id: next('contact'), type: input.type, name: input.name.trim(), phone: input.phone?.trim() || null, note: input.note ?? null }
      db.contacts.unshift(c)
      return clone(c)
    },
  },

  lots: {
    list: async (q) => {
      await wait()
      return clone(
        db.lots
          .filter((l) => (!q.systemId || l.systemId === q.systemId) && (!q.costMissing || l.totalCost == null))
          .sort((a, b) => b.receivedAt.localeCompare(a.receivedAt))
          .map(lotSummary),
      )
    },
    get: async (id) => {
      await wait()
      const l = db.lots.find((x) => x.id === id)
      if (!l) throw new ApiError('ไม่พบล็อตนี้', 404)
      const { crabCount: _a, aliveCount: _b, soldCount: _c, deadCount: _d, ...rest } = lotSummary(l)
      return clone({
        ...rest,
        crabs: db.crabs
          .filter((c) => c.lotId === id && !c.deleted)
          .sort((a, b) => a.id - b.id)
          .map((c) => {
            const box = db.boxes.find((b) => b.id === c.boxId)
            const last = lastOf(c.id)
            return { id: c.id, name: c.name, type: c.type, status: c.status, lastWeightG: last.lastWeightG, lastPct: last.lastPct, allocatedCost: c.allocatedCost, box: box ? { code: box.code, side: box.side } : null }
          }),
      })
    },
    update: async (id, input) => {
      await wait()
      const l = db.lots.find((x) => x.id === id)
      if (!l) throw new ApiError('ไม่พบล็อตนี้', 404)
      if (input.receivedAt && ymd(new Date(input.receivedAt)) > ymd(new Date())) throw new ApiError('วันที่รับปูต้องไม่เกินวันนี้', 400)
      if (input.sellerId !== undefined) l.sellerId = input.sellerId
      if (input.receivedAt && ymd(new Date(input.receivedAt)) !== ymd(new Date(l.receivedAt))) shiftIntakeChecks(l.id, l.receivedAt, input.receivedAt)
      if (input.receivedAt) l.receivedAt = input.receivedAt
      if (input.note !== undefined) l.note = input.note
      if (input.totalCost !== undefined && input.totalCost !== l.totalCost) {
        l.totalCost = input.totalCost
        l.costEnteredAt = input.totalCost != null ? new Date().toISOString() : null
        allocate(id)
      }
      return clone(lotSummary(l))
    },
    remove: async (id) => {
      await wait()
      if (db.crabs.some((c) => c.lotId === id && !c.deleted)) throw new ApiError('ล็อตนี้มีปูอยู่ ลบไม่ได้', 400)
      db.lots = db.lots.filter((l) => l.id !== id)
    },
  },

  crabs: {
    create: async (input) => {
      await wait(250)
      const box = db.boxes.find((b) => b.id === input.boxId && b.active)
      if (!box) throw new ApiError('ไม่พบกล่องนี้', 400)
      const sys = findSystem(box.systemId)
      if (input.check) assertCheck(input.type, input.check)
      let lotId = input.lotId
      if (!lotId) {
        const nl = input.newLot ?? {}
        const lot: MLot = {
          id: next('lot'),
          systemId: sys.id,
          sellerId: nl.sellerId ?? null,
          receivedAt: nl.receivedAt ?? new Date().toISOString(),
          totalCost: nl.totalCost ?? null,
          costEnteredAt: nl.totalCost != null ? new Date().toISOString() : null,
          note: null,
          createdAt: new Date().toISOString(),
        }
        db.lots.push(lot)
        lotId = lot.id
      }
      const crab: MCrab = {
        id: next('crab'),
        systemId: sys.id,
        boxId: box.id,
        lotId,
        code: `C${String(db.seq.crab).padStart(4, '0')}`,
        name: input.name?.trim() || boxLabel(sys.layout, box.side, box.code),
        type: input.type,
        sex: input.sex ?? null,
        grade: input.grade ?? null,
        cableTieColor: input.cableTieColor ?? null,
        status: 'ALIVE',
        allocatedCost: null,
        diedAt: null,
        saleId: null,
        soldAt: null,
        note: input.note ?? null,
        deleted: false,
        createdAt: new Date().toISOString(),
      }
      db.crabs.push(crab)
      const k = input.check
      if (k && (k.weightG != null || k.pct != null || k.photoUrl || k.note)) {
        db.checks.push({ id: next('check'), crabId: crab.id, checkedAt: k.checkedAt ?? new Date().toISOString(), weightG: k.weightG ?? null, pct: k.pct ?? null, aiPct: k.aiPct ?? null, photoUrl: k.photoUrl ?? null, note: k.note?.trim() || null, createdAt: new Date().toISOString() })
      }
      allocate(lotId)
      return detail(crab.id)
    },
    get: async (id) => {
      await wait()
      return detail(id)
    },
    update: async (id, input) => {
      await wait()
      const c = findCrab(id)
      const oldLot = c.lotId
      if (input.boxId) {
        const box = db.boxes.find((b) => b.id === input.boxId && b.active)
        if (!box) throw new ApiError('ไม่พบกล่องนี้', 400)
        if (box.systemId !== c.systemId) assertNotHeld(c, 'ย้ายไปอีกระบบ')
        c.boxId = box.id
        c.systemId = box.systemId
      }
      if (input.name !== undefined) c.name = input.name.trim() || c.name
      if (input.type) c.type = input.type
      if (input.sex !== undefined) c.sex = input.sex
      if (input.grade !== undefined) c.grade = input.grade
      if (input.cableTieColor !== undefined) c.cableTieColor = input.cableTieColor
      if (input.note !== undefined) c.note = input.note
      if (input.lotId && input.lotId !== oldLot) {
        c.lotId = input.lotId
        allocate(oldLot)
        allocate(input.lotId)
      }
      return detail(id)
    },
    setDead: async (id, dead) => {
      await wait()
      const c = findCrab(id)
      assertNotHeld(c, dead ? 'บันทึกว่าตาย' : 'เปลี่ยนสถานะ')
      c.status = dead ? 'DEAD' : 'ALIVE'
      c.diedAt = dead ? new Date().toISOString() : null
      return detail(id)
    },
    remove: async (id) => {
      await wait()
      const c = findCrab(id)
      assertNotHeld(c, 'ลบ')
      c.deleted = true
      c.deletedAt = new Date().toISOString()
      allocate(c.lotId)
    },
    addCheck: async (id, input) => {
      await wait(250)
      const c = findCrab(id)
      assertCheck(c.type, input)
      db.checks.push({ id: next('check'), crabId: id, checkedAt: input.checkedAt ?? new Date().toISOString(), weightG: input.weightG ?? null, pct: input.pct ?? null, aiPct: input.aiPct ?? null, photoUrl: input.photoUrl ?? null, note: input.note?.trim() || null, createdAt: new Date().toISOString() })
      return detail(id)
    },
    updateCheck: async (checkId, input) => {
      await wait()
      const k = db.checks.find((x) => x.id === checkId)
      if (!k) throw new ApiError('ไม่พบรอบเช็คนี้', 404)
      const c = findCrab(k.crabId)
      const merged = { ...k, ...Object.fromEntries(Object.entries(input).filter(([, v]) => v !== undefined)) } as MCheck
      assertCheck(c.type, merged)
      Object.assign(k, merged)
      allocate(c.lotId)
      return detail(c.id)
    },
    removeCheck: async (checkId) => {
      await wait()
      const k = db.checks.find((x) => x.id === checkId)
      if (!k) throw new ApiError('ไม่พบรอบเช็คนี้', 404)
      db.checks = db.checks.filter((x) => x.id !== checkId)
      const c = findCrab(k.crabId)
      allocate(c.lotId)
      return detail(c.id)
    },
    history: async (q) => {
      await wait()
      if (q.systemId) findSystem(q.systemId)
      const text = q.q?.trim().toLowerCase()
      const boxOf = (c: MCrab) => db.boxes.find((b) => b.id === c.boxId)
      const statusOf = (c: MCrab): HistoryStatus => (c.deleted ? 'DELETED' : c.status)
      const base = db.crabs.filter(
        (c) =>
          (!q.systemId || c.systemId === q.systemId) &&
          (!q.type || c.type === q.type) &&
          (!text || c.name.toLowerCase().includes(text) || boxOf(c)?.code === text.toUpperCase()),
      )
      const counts: Record<HistoryStatus, number> = { ALIVE: 0, SOLD: 0, DEAD: 0, DELETED: 0 }
      for (const c of base) counts[statusOf(c)]++
      const lotAt = (c: MCrab) => db.lots.find((l) => l.id === c.lotId)!.receivedAt
      const rows = base.filter((c) => !q.status || statusOf(c) === q.status).sort((a, b) => lotAt(b).localeCompare(lotAt(a)) || a.id - b.id)
      const skip = q.skip ?? 0
      const take = q.take ?? 15
      const items = rows.slice(skip, skip + take).map((c): CrabHistoryRow => {
        const box = boxOf(c)
        const sale = c.saleId ? saleOf(c.saleId) : null
        return {
          id: c.id,
          name: c.name,
          type: c.type,
          status: statusOf(c),
          systemId: c.systemId,
          allocatedCost: c.allocatedCost,
          ...lastOf(c.id),
          diedAt: c.diedAt,
          soldAt: c.soldAt,
          deletedAt: c.deleted ? (c.deletedAt ?? c.createdAt) : null,
          checks: db.checks.filter((k) => k.crabId === c.id).length,
          box: box ? { code: box.code, side: box.side } : null,
          lot: { id: c.lotId, receivedAt: lotAt(c) },
          sale,
          salePrice: c.status === 'SOLD' ? salePriceOf(c.id) : null,
        }
      })
      return clone({ total: rows.length, counts, items })
    },
    compare: async (systemId) => {
      await wait()
      findSystem(systemId)
      const sideOrder = (s?: BoxSide) => (s === 'BACK' ? 1 : 0)
      return clone(
        db.crabs
          .filter((c) => c.systemId === systemId && c.status === 'ALIVE' && !c.deleted)
          .map((c) => ({ c, box: db.boxes.find((b) => b.id === c.boxId), cs: checksOf(c.id).slice().reverse() }))
          .filter((x) => x.cs.length >= 2)
          .sort(
            (a, b) =>
              sideOrder(a.box?.side) - sideOrder(b.box?.side) || (a.box?.row ?? 999) - (b.box?.row ?? 999) || (a.box?.col ?? 999) - (b.box?.col ?? 999) || a.c.id - b.c.id,
          )
          .map(({ c, box, cs }): CrabCompare => {
            const pick = (k: MCheck) => ({ id: k.id, checkedAt: k.checkedAt, weightG: k.weightG, pct: k.pct, photoUrl: k.photoUrl })
            return {
              id: c.id,
              name: c.name,
              type: c.type,
              box: box ? { code: box.code, side: box.side } : null,
              lotReceivedAt: db.lots.find((l) => l.id === c.lotId)!.receivedAt,
              checks: cs.length,
              first: pick(cs[0]),
              prev: pick(cs[cs.length - 2]),
              last: pick(cs[cs.length - 1]),
            }
          }),
      )
    },
  },

  eggAi: {
    status: async () => ({ enabled: true }),
    estimate: async (input) => {
      await wait(1200)
      const prev = input.crabId ? lastOf(input.crabId).lastPct : null
      const pct = Math.min(100, Math.round(((prev ?? 40) + 15) / 5) * 5)
      return {
        usable: true,
        pct,
        confidence: 'medium',
        reason: 'ตัวอย่างในเดโม ระบบจริงให้ AI ดูรูปส่องไข่จริง',
        referenceCount: 12,
        previousPct: prev,
        model: 'demo',
      }
    },
  },
}

seed()
