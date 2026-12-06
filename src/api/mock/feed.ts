import { ApiError, type ApiClient } from '../contract'
import type { AttentionItem, EatResult, FeedCurrent, FeedForecast, FeedItem, FeedPattern, FeedRoundRow, PlanData, StockMove, StockQtyInput } from '../types'
import { farmDb, systemHooks } from './farm'
import { DEFAULT_PLAN, pickDefaultItems } from '@/lib/feed'
import { addDays, dayPlan, feedTimeOn, startOfDay, ymd, type DayOverride } from '@/lib/feedCycle'
import { analyzeFeeding, type AnCheck, type AnEntry } from '@/lib/feedAnalysis'

// ════════════════════════════════════════════════════════════════════
//  Demo: อาหารปู — กติกาเดียวกับ backend services/feed/* (แก้ที่หนึ่งต้องแก้อีกที่)
//  ฟาร์มตัวอย่าง: แผนทุกวัน 08:00 สลับปลา/หอย · มีประวัติ 1 สัปดาห์ · เมื่อวานระบบปิดให้ (รอยืนยัน) · หอยใกล้หมด
// ════════════════════════════════════════════════════════════════════

const wait = (ms = 150) => new Promise((r) => setTimeout(r, ms))
const clone = <T>(x: T): T => structuredClone(x)

type MItem = { id: number; name: string; emoji: string | null; unit: string; qty: number; stockSet: boolean; active: boolean; sortOrder: number; piecesPerKg?: number | null }
type MMove = { id: number; itemId: number; kind: 'BUY' | 'USE' | 'ADJUST'; qty: number; kg?: number | null; priceTHB: number | null; roundId: number | null; note: string | null; at: Date }
type MPlan = { id: number; systemId: number; active: boolean; onDays: number; offDays: number; anchorDate: string; timeOfDay: string; pattern: FeedPattern; itemId: number | null; altItemId: number | null; piecesPerCrab: number; confirmNeeded?: boolean; createdAt: Date }
type MRound = { id: number; systemId: number; feedDate: string; dueAt: Date; status: 'OPEN' | 'DONE' | 'SKIPPED'; fedAt: Date | null; closedAt: Date | null; autoClosed: boolean; reviewPending: boolean }
type MEntry = { roundId: number; crabId: number; boxId: number | null; itemId: number | null; pieces: number; result: EatResult }

const fdb = {
  items: [] as MItem[],
  moves: [] as MMove[],
  plans: [] as MPlan[],
  days: [] as { planId: number; date: string; skip: boolean; itemId: number | null }[],
  rounds: [] as MRound[],
  entries: [] as MEntry[],
  seq: { item: 0, move: 0, plan: 0, round: 0 },
  seeded: false,
}

function ensureItems() {
  if (fdb.items.length) return
  fdb.items.push(
    { id: ++fdb.seq.item, name: 'ปลา', emoji: '🐟', unit: 'ชิ้น', qty: 0, stockSet: false, active: true, sortOrder: 1 },
    { id: ++fdb.seq.item, name: 'หอย', emoji: '🐚', unit: 'ชิ้น', qty: 0, stockSet: false, active: true, sortOrder: 2 },
  )
}

const aliveCrabs = (systemId: number) => farmDb.crabs.filter((c) => c.systemId === systemId && c.status === 'ALIVE' && !c.deleted)
const overridesOf = (planId: number) => new Map<string, DayOverride>(fdb.days.filter((d) => d.planId === planId).map((d) => [d.date, { skip: d.skip, itemId: d.itemId }]))

function snapshot(roundId: number, systemId: number, itemId: number | null, pieces: number) {
  for (const c of aliveCrabs(systemId)) fdb.entries.push({ roundId, crabId: c.id, boxId: c.boxId, itemId, pieces, result: 'ATE' })
}

function applyStock(roundId: number) {
  const r = fdb.rounds.find((x) => x.id === roundId)
  if (!r) return
  const want = new Map<number, number>()
  if (r.status === 'DONE') for (const e of fdb.entries.filter((x) => x.roundId === roundId)) if (e.itemId) want.set(e.itemId, (want.get(e.itemId) ?? 0) + e.pieces)
  const had = new Map<number, number>()
  for (const m of fdb.moves.filter((x) => x.roundId === roundId && x.kind === 'USE')) had.set(m.itemId, (had.get(m.itemId) ?? 0) - m.qty)
  for (const id of new Set([...want.keys(), ...had.keys()])) {
    const it = fdb.items.find((i) => i.id === id)
    if (!it) continue
    const w = it.stockSet ? (want.get(id) ?? 0) : 0
    const h = had.get(id) ?? 0
    if (Math.abs(w - h) < 1e-9) continue
    fdb.moves = fdb.moves.filter((m) => !(m.roundId === roundId && m.itemId === id && m.kind === 'USE'))
    if (w > 0) fdb.moves.push({ id: ++fdb.seq.move, itemId: id, kind: 'USE', qty: -w, priceTHB: null, roundId, note: null, at: r.closedAt ?? new Date() })
    it.qty -= w - h
  }
}

function closeRound(r: MRound, auto: boolean, now: Date) {
  if (r.status !== 'OPEN') return false
  Object.assign(r, { status: 'DONE', closedAt: now, autoClosed: auto, reviewPending: auto, fedAt: r.fedAt ?? (auto ? r.dueAt : now) })
  applyStock(r.id)
  return true
}

/** ฟาร์มตัวอย่าง: แผน + ประวัติ 6 วัน + เมื่อวานระบบปิดให้ */
function seed() {
  if (fdb.seeded) return
  fdb.seeded = true
  ensureItems()
  const sys = farmDb.systems[0]
  if (!sys) return
  const [fish, shell] = fdb.items
  const today = startOfDay(new Date())
  const plan: MPlan = {
    id: ++fdb.seq.plan,
    systemId: sys.id,
    active: true,
    onDays: 1,
    offDays: 0,
    anchorDate: ymd(addDays(today, -20)),
    timeOfDay: '08:00',
    pattern: 'ALTERNATE',
    itemId: fish.id,
    altItemId: shell.id,
    piecesPerCrab: 1,
    createdAt: addDays(today, -30),
  }
  fdb.plans.push(plan)
  fish.qty = 150
  fish.stockSet = true
  shell.qty = 80
  shell.stockSet = true
  fdb.moves.push(
    // ซื้อเก่าๆ (บัญชี P6 จะเห็นค่าอาหารย้อนหลัง)
    { id: ++fdb.seq.move, itemId: fish.id, kind: 'BUY', qty: 150, priceTHB: 180, roundId: null, note: null, at: addDays(today, -38) },
    { id: ++fdb.seq.move, itemId: shell.id, kind: 'BUY', qty: 80, priceTHB: 160, roundId: null, note: null, at: addDays(today, -38) },
    { id: ++fdb.seq.move, itemId: fish.id, kind: 'BUY', qty: 150, priceTHB: 180, roundId: null, note: null, at: addDays(today, -23) },
    { id: ++fdb.seq.move, itemId: fish.id, kind: 'BUY', qty: 150, priceTHB: 180, roundId: null, note: null, at: addDays(today, -8) },
    { id: ++fdb.seq.move, itemId: shell.id, kind: 'BUY', qty: 80, priceTHB: 160, roundId: null, note: null, at: addDays(today, -8) },
  )
  const crabs = aliveCrabs(sys.id)
  for (let back = 6; back >= 1; back--) {
    const day = addDays(today, -back)
    const d = dayPlan(plan, new Map(), day)
    const r: MRound = { id: ++fdb.seq.round, systemId: sys.id, feedDate: d.date, dueAt: feedTimeOn(plan, day), status: 'OPEN', fedAt: null, closedAt: null, autoClosed: false, reviewPending: false }
    fdb.rounds.push(r)
    snapshot(r.id, sys.id, d.itemId, 1)
    // ตัวที่กินน้อย/ไม่กินบ้าง (ปูไข่ใกล้แก่มักไม่กินหอย)
    crabs.forEach((c, i) => {
      const e = fdb.entries.find((x) => x.roundId === r.id && x.crabId === c.id)!
      if ((i + back) % 7 === 0) e.result = 'NONE'
      else if ((i * 3 + back) % 5 === 0) e.result = 'LITTLE'
    })
    r.fedAt = r.dueAt
    closeRound(r, back === 1, back === 1 ? addDays(r.dueAt, 1) : new Date(+r.dueAt + 14 * 3600_000))
  }
}

/**
 * วิเคราะห์อาหาร (P7): ประวัติให้อาหารย้อนหลัง 2 เดือนของฟาร์มตัวอย่าง (ก่อนแผนสลับปลา/หอยปัจจุบัน)
 * ช่วงนั้นแบ่งกล่องทดลอง แถว A = หอยเป็นหลัก · แถว B, D = ปลาเป็นหลัก · แถว C = สลับ
 * → demo สรุปได้ว่า "ปูที่กินหอยเป็นหลัก ไข่ขึ้นเร็วกว่า" (จาก % ไข่ที่เช็คจริงในฟาร์มตัวอย่าง)
 * สร้างครั้งเดียว ใช้เฉพาะการวิเคราะห์ ไม่โชว์ในรายการรอบ
 */
let pastEntries: AnEntry[] | null = null
function demoPastEntries(): AnEntry[] {
  if (pastEntries) return pastEntries
  const out: AnEntry[] = []
  const [fish, shell] = fdb.items
  if (!fish || !shell) return out
  const today = startOfDay(new Date())
  for (const c of farmDb.crabs) {
    if (c.deleted) continue
    const row = farmDb.boxes.find((b) => b.id === c.boxId)?.row ?? 0
    const lot = farmDb.lots.find((l) => l.id === c.lotId)!
    const inFarm = startOfDay(new Date(lot.receivedAt))
    const left = c.soldAt ?? c.diedAt
    for (let back = 62; back >= 7; back--) {
      const day = addDays(today, -back)
      if (day < inFarm || (left && day >= startOfDay(new Date(left)))) continue
      const itemId = row === 0 ? shell.id : row === 2 ? (back % 2 ? fish.id : shell.id) : fish.id
      const h = (c.id * 7 + back * 13) % 100
      const result: EatResult = itemId === shell.id ? (h < 9 ? 'NONE' : h < 19 ? 'LITTLE' : 'ATE') : h < 3 ? 'NONE' : h < 7 ? 'LITTLE' : 'ATE'
      out.push({ crabId: c.id, day: ymd(day), itemId, result })
    }
  }
  pastEntries = out
  return out
}

/** การซื้ออาหารที่ใส่ราคา — บัญชี (mock/sales.ts) อ่านไปลงเป็น "ต้นทุนปู: อาหาร" */
export function feedBuys() {
  seed()
  return fdb.moves
    .filter((m) => m.kind === 'BUY' && m.priceTHB != null)
    .map((m) => {
      const it = fdb.items.find((i) => i.id === m.itemId)
      return { id: m.id, at: m.at, qty: m.qty, kg: m.kg ?? null, priceTHB: m.priceTHB!, note: m.note, itemName: it?.name ?? '', unit: it?.unit ?? '' }
    })
}

/** เหมือน syncFeeding ของ backend */
export function feedSync(now = new Date()) {
  seed()
  for (const plan of fdb.plans.filter((p) => p.active)) {
    const overrides = overridesOf(plan.id)
    const today = startOfDay(now)
    let latest: { date: string; dueAt: Date; itemId: number | null } | null = null
    for (let i = 0; i <= plan.onDays + plan.offDays + 1; i++) {
      const day = addDays(today, -i)
      const d = dayPlan(plan, overrides, day)
      const dueAt = feedTimeOn(plan, day)
      if (!d.feed || dueAt > now) continue
      if (dueAt < plan.createdAt) break
      if (!d.skip) latest = { date: d.date, dueAt, itemId: d.itemId }
      break
    }
    if (!latest) continue
    if (fdb.rounds.some((r) => r.systemId === plan.systemId && r.feedDate >= latest!.date)) continue
    // ระบบยังไม่มีปู = ไม่เปิดรอบ (L4 · เหมือน backend)
    if (!aliveCrabs(plan.systemId).length) continue
    for (const r of fdb.rounds.filter((x) => x.systemId === plan.systemId && x.status === 'OPEN')) closeRound(r, true, now)
    const r: MRound = { id: ++fdb.seq.round, systemId: plan.systemId, feedDate: latest.date, dueAt: latest.dueAt, status: 'OPEN', fedAt: null, closedAt: null, autoClosed: false, reviewPending: false }
    fdb.rounds.push(r)
    snapshot(r.id, plan.systemId, latest.itemId, plan.piecesPerCrab)
  }
}

/** สร้างระบบใหม่ = แผนเริ่มต้นรอตรวจ (เหมือน backend createDefaultPlan · เดโมเปิดสวิตช์ starter) */
systemHooks.created.push((systemId) => {
  seed()
  ensureItems()
  const pick = pickDefaultItems([...fdb.items].filter((i) => i.active).sort((a, b) => a.sortOrder - b.sortOrder || a.id - b.id))
  if (!pick) return
  fdb.plans.push({
    id: ++fdb.seq.plan,
    systemId,
    active: true,
    onDays: DEFAULT_PLAN.onDays,
    offDays: DEFAULT_PLAN.offDays,
    anchorDate: ymd(new Date()),
    timeOfDay: DEFAULT_PLAN.timeOfDay,
    pattern: pick.altItemId ? 'ALTERNATE' : 'SINGLE',
    itemId: pick.itemId,
    altItemId: pick.altItemId,
    piecesPerCrab: DEFAULT_PLAN.piecesPerCrab,
    confirmNeeded: true,
    createdAt: new Date(),
  })
})

/** พออีกกี่รอบ (เหมือน backend forecast) */
function forecast(now = new Date()): Map<number, FeedForecast> {
  const today = startOfDay(now)
  const from = ymd(today)
  const usage: { date: string; itemId: number; need: number }[] = []
  for (const r of fdb.rounds.filter((x) => x.status === 'OPEN')) {
    const per = new Map<number, number>()
    for (const e of fdb.entries.filter((x) => x.roundId === r.id)) if (e.itemId) per.set(e.itemId, (per.get(e.itemId) ?? 0) + e.pieces)
    for (const [itemId, need] of per) usage.push({ date: r.feedDate, itemId, need })
  }
  for (const p of fdb.plans.filter((x) => x.active)) {
    const crabs = aliveCrabs(p.systemId).length
    if (!crabs) continue
    const o = overridesOf(p.id)
    for (let i = 0; i < 30; i++) {
      const day = addDays(today, i)
      const d = dayPlan(p, o, day)
      if (!d.feed || d.skip || !d.itemId || fdb.rounds.some((r) => r.systemId === p.systemId && r.feedDate === d.date && d.date >= from)) continue
      usage.push({ date: d.date, itemId: d.itemId, need: crabs * p.piecesPerCrab })
    }
  }
  usage.sort((a, b) => a.date.localeCompare(b.date))
  const out = new Map<number, FeedForecast>()
  for (const it of fdb.items.filter((i) => i.active)) {
    const mine = usage.filter((u) => u.itemId === it.id)
    let left = it.qty
    let rounds = 0
    let runsOutOn: string | null = null
    for (const u of mine) {
      if (left + 1e-9 >= u.need) {
        left -= u.need
        rounds++
      } else {
        runsOutOn = u.date
        break
      }
    }
    out.set(it.id, { itemId: it.id, used: mine.length > 0, rounds, runsOutOn, perRound: mine[0]?.need ?? 0, low: it.stockSet && mine.length > 0 && runsOutOn != null && rounds < 2 })
  }
  return out
}

// ── ให้ mock แจ้งเตือนใช้ ──
/** การ์ดแนะนำ L5 (mock/tips.ts): รอบที่ปิดแล้วตั้งแต่วันที่ `since` ใหม่ → เก่า (แบบเดียวกับ backend) */
export function roundsForTips(systemId: number, since: string) {
  return fdb.rounds
    .filter((r) => r.systemId === systemId && r.status === 'DONE' && r.feedDate >= since)
    .sort((a, b) => b.feedDate.localeCompare(a.feedDate) || b.id - a.id)
    .map((r) => ({ id: r.id, feedDate: r.feedDate, entries: fdb.entries.filter((e) => e.roundId === r.id).map((e) => ({ crabId: e.crabId, result: e.result })) }))
}

export function openUnfedRounds() {
  feedSync()
  return fdb.rounds.filter((r) => r.status === 'OPEN' && !r.fedAt).map((r) => ({ systemId: r.systemId, dueAt: r.dueAt }))
}
export function lowFeedItems() {
  const fc = forecast()
  return fdb.items.filter((i) => i.active && fc.get(i.id)?.low).map((i) => ({ id: i.id, name: i.name }))
}
export function markFedForSystem(systemId: number) {
  for (const r of fdb.rounds.filter((x) => x.systemId === systemId && x.status === 'OPEN' && !x.fedAt)) r.fedAt = new Date()
}

/** ป้าย ⚠ ส่วนอาหาร (ตรงกับ attention.service ของ backend) */
export function feedAttention(): AttentionItem[] {
  if (!farmDb.systems.length) return []
  feedSync()
  ensureItems()
  const items: AttentionItem[] = []
  // เหมือน backend: แผนต่อระบบ → จำนวนอาหารที่อยู่ในแผน (⚠ ที่ปุ่ม "ซื้อ" ของอาหารนั้น)
  const total = farmDb.systems.length
  const noPlan = farmDb.systems.filter((s) => !fdb.plans.some((p) => p.systemId === s.id))
  const unconfirmed = farmDb.systems.filter((s) => fdb.plans.some((p) => p.systemId === s.id && p.confirmNeeded))
  if (noPlan.length) {
    items.push({ key: 'feeding_plan_missing', level: 'setup', menu: 'feed', target: 'feed-plan', title: `${total > 1 ? `${noPlan.map((s) => s.name).join(', ')}: ` : ''}ยังไม่ได้ตั้งแผนให้อาหาร`, cta: 'ตั้งแผน', systemIds: noPlan.map((s) => s.id) })
  }
  // L4: แผนเริ่มต้นที่ยังไม่ได้กด "ใช้แผนนี้"
  if (unconfirmed.length) {
    items.push({ key: 'feeding_plan_confirm', level: 'setup', menu: 'feed', target: 'feed-plan', title: `${total > 1 ? `${unconfirmed.map((s) => s.name).join(', ')}: ` : ''}ตรวจแผนให้อาหารที่ตั้งไว้ให้`, cta: 'ตรวจแผน', systemIds: unconfirmed.map((s) => s.id) })
  }
  const active = fdb.items.filter((i) => i.active)
  const inPlan = new Set(fdb.plans.flatMap((p) => [p.itemId, p.pattern === 'ALTERNATE' ? p.altItemId : null]).filter((x): x is number => x != null))
  const unstocked = fdb.plans.length ? active.filter((i) => inPlan.has(i.id) && !i.stockSet) : active.some((i) => i.stockSet) ? [] : active
  if (unstocked.length) {
    items.push({ key: 'feed_stock_missing', level: 'setup', menu: 'feed', target: 'feed-stock-set', title: fdb.plans.length ? `ใส่จำนวน${unstocked.map((i) => i.name).join(', ')}ที่มี ระบบจะเตือนก่อนหมด` : 'ยังไม่ได้ใส่จำนวนอาหารที่มี', cta: 'ใส่จำนวน', itemIds: unstocked.map((i) => i.id) })
  }
  const low = lowFeedItems()
  if (low.length) items.push({ key: 'feed_low', level: 'warn', menu: 'feed', target: 'feed-low', title: `${low.map((i) => i.name).join(', ')}ใกล้หมด พอไม่ถึง 2 รอบ`, cta: 'ซื้อเพิ่ม', count: low.length, itemIds: low.map((i) => i.id) })
  const review = fdb.rounds.filter((r) => r.reviewPending).length
  if (review) items.push({ key: 'feeding_review', level: 'warn', menu: 'crabs', target: 'crabs-feed-review', title: 'มีรอบให้อาหารที่ระบบปิดให้ รอคุณยืนยัน', cta: 'ดู', count: review })
  return items
}

const findItem = (id: number) => {
  const it = fdb.items.find((i) => i.id === id)
  if (!it) throw new ApiError('ไม่พบอาหารนี้', 404)
  return it
}
const findRound = (id: number) => {
  const r = fdb.rounds.find((x) => x.id === id)
  if (!r) throw new ApiError('ไม่พบรอบให้อาหารนี้', 404)
  return r
}
const assertSystem = (id: number) => {
  if (!farmDb.systems.some((s) => s.id === id)) throw new ApiError('ไม่พบระบบปูนี้', 404)
}
const shapeItem = (it: MItem, fc?: Map<number, FeedForecast>): FeedItem => ({ ...it, piecesPerKg: it.piecesPerKg ?? null, forecast: fc?.get(it.id) ?? null })

function resolveQty(input: StockQtyInput): { qty: number; kg: number | null; perKg: number | null } {
  if (input.kg != null) {
    if (!(input.piecesPerKg && input.piecesPerKg > 0)) throw new ApiError('บอกด้วยว่า 1 กก. ได้ประมาณกี่ชิ้น', 400)
    return { qty: Math.round(input.kg * input.piecesPerKg), kg: input.kg, perKg: input.piecesPerKg }
  }
  return { qty: input.qty, kg: null, perKg: null }
}

function planData(systemId: number): PlanData {
  seed()
  ensureItems()
  const p = fdb.plans.find((x) => x.systemId === systemId)
  if (!p) return { plan: null, preview: [] }
  const crabs = aliveCrabs(systemId).length
  const o = overridesOf(p.id)
  const today = startOfDay(new Date())
  const preview = Array.from({ length: 14 }, (_, i) => {
    const day = addDays(today, i)
    const d = dayPlan(p, o, day)
    return { date: d.date, feed: d.feed, skip: d.skip, itemId: d.feed && !d.skip ? d.itemId : null, override: d.override, dueAt: feedTimeOn(p, day).toISOString(), need: d.feed && !d.skip ? crabs * p.piecesPerCrab : 0 }
  })
  const { createdAt: _c, ...plan } = p
  return clone({ plan, crabs, preview })
}

const counts = (roundId: number) => {
  const es = fdb.entries.filter((e) => e.roundId === roundId)
  return { total: es.length, little: es.filter((e) => e.result === 'LITTLE').length, none: es.filter((e) => e.result === 'NONE').length }
}

export const mockFeed: ApiClient['feed'] = {
  items: async () => {
    await wait()
    seed()
    ensureItems()
    const fc = forecast()
    return clone(fdb.items.filter((i) => i.active).sort((a, b) => a.sortOrder - b.sortOrder).map((i) => shapeItem(i, fc)))
  },
  createItem: async (input) => {
    await wait()
    ensureItems()
    const name = input.name.trim()
    const dup = fdb.items.find((i) => i.name === name)
    if (dup?.active) throw new ApiError('มีอาหารชื่อนี้แล้ว', 400)
    if (dup) {
      dup.active = true
      return { id: dup.id }
    }
    const it: MItem = { id: ++fdb.seq.item, name, emoji: input.emoji ?? null, unit: input.unit?.trim() || 'ชิ้น', qty: 0, stockSet: false, active: true, sortOrder: fdb.items.length + 1 }
    fdb.items.push(it)
    return { id: it.id }
  },
  updateItem: async (id, input) => {
    await wait()
    const it = findItem(id)
    if (input.active === false && fdb.plans.some((p) => p.itemId === id || p.altItemId === id)) throw new ApiError('อาหารนี้อยู่ในแผนให้อาหาร เปลี่ยนแผนก่อนแล้วค่อยลบ', 400)
    if (input.name && fdb.items.some((i) => i.id !== id && i.name === input.name!.trim())) throw new ApiError('มีอาหารชื่อนี้แล้ว', 400)
    Object.assign(it, { name: input.name?.trim() || it.name, emoji: input.emoji !== undefined ? input.emoji : it.emoji, unit: input.unit?.trim() || it.unit, active: input.active ?? it.active, piecesPerKg: input.piecesPerKg !== undefined ? input.piecesPerKg : it.piecesPerKg })
  },
  // เหมือน backend stock.service buy/recount: ใส่เป็นกิโล = กก. × ชิ้นต่อกิโล (ปัดเต็ม) แล้วจำค่าชิ้นต่อกิโลไว้ที่อาหาร
  buy: async (id, input) => {
    await wait()
    const it = findItem(id)
    const { qty, kg, perKg } = resolveQty(input)
    if (!(qty > 0)) throw new ApiError('ใส่จำนวนที่ซื้อ', 400)
    fdb.moves.push({ id: ++fdb.seq.move, itemId: id, kind: 'BUY', qty, kg, priceTHB: input.priceTHB ?? null, roundId: null, note: input.note ?? null, at: new Date() })
    it.qty = it.stockSet ? it.qty + qty : qty
    it.stockSet = true
    if (perKg) it.piecesPerKg = perKg
  },
  recount: async (id, input) => {
    await wait()
    const it = findItem(id)
    const { qty, kg, perKg } = resolveQty(input)
    if (!(qty >= 0)) throw new ApiError('จำนวนต้องไม่ติดลบ', 400)
    fdb.moves.push({ id: ++fdb.seq.move, itemId: id, kind: 'ADJUST', qty: it.stockSet ? qty - it.qty : qty, kg, priceTHB: null, roundId: null, note: kg != null ? `นับใหม่ ≈ ${kg} กก. = ${qty}` : `นับใหม่ = ${qty}`, at: new Date() })
    it.qty = qty
    it.stockSet = true
    if (perKg) it.piecesPerKg = perKg
  },
  moves: async (id) => {
    await wait()
    findItem(id)
    return fdb.moves
      .filter((m) => m.itemId === id)
      .sort((a, b) => +b.at - +a.at || b.id - a.id)
      .slice(0, 40)
      .map((m): StockMove => {
        const r = fdb.rounds.find((x) => x.id === m.roundId)
        return { id: m.id, kind: m.kind, qty: m.qty, kg: m.kg ?? null, priceTHB: m.priceTHB, note: m.note, at: m.at.toISOString(), round: r ? { feedDate: r.feedDate, systemName: farmDb.systems.find((s) => s.id === r.systemId)?.name ?? '' } : null }
      })
  },
  plan: async (systemId) => {
    await wait()
    assertSystem(systemId)
    return planData(systemId)
  },
  savePlan: async (input) => {
    await wait()
    assertSystem(input.systemId)
    if (input.pattern === 'ALTERNATE' && (!input.altItemId || input.altItemId === input.itemId)) throw new ApiError('แบบสลับต้องเลือกอาหาร 2 อย่างที่ต่างกัน', 400)
    const data = {
      active: input.active ?? true,
      onDays: input.onDays,
      offDays: input.offDays,
      anchorDate: input.anchorDate ?? ymd(new Date()),
      timeOfDay: input.timeOfDay,
      pattern: input.pattern,
      itemId: input.itemId,
      altItemId: input.pattern === 'ALTERNATE' ? (input.altItemId ?? null) : null,
      piecesPerCrab: input.piecesPerCrab,
      confirmNeeded: false,
    }
    const p = fdb.plans.find((x) => x.systemId === input.systemId)
    if (p) Object.assign(p, data)
    else fdb.plans.push({ id: ++fdb.seq.plan, systemId: input.systemId, createdAt: new Date(), ...data })
    return planData(input.systemId)
  },
  setPlanDay: async (input) => {
    await wait()
    const p = fdb.plans.find((x) => x.systemId === input.systemId)
    if (!p) throw new ApiError('ยังไม่ได้ตั้งแผนให้อาหาร', 400)
    fdb.days = fdb.days.filter((d) => !(d.planId === p.id && d.date === input.date))
    if (input.skip || input.itemId) fdb.days.push({ planId: p.id, date: input.date, skip: input.skip, itemId: input.itemId })
    if (input.skip) {
      for (const r of fdb.rounds.filter((x) => x.systemId === input.systemId && x.feedDate === input.date && x.status === 'OPEN' && !x.fedAt)) {
        r.status = 'SKIPPED'
        r.closedAt = new Date()
        fdb.entries = fdb.entries.filter((e) => e.roundId !== r.id)
      }
    }
    return planData(input.systemId)
  },
  current: async (systemId): Promise<FeedCurrent> => {
    await wait()
    assertSystem(systemId)
    feedSync()
    ensureItems()
    const now = new Date()
    const p = fdb.plans.find((x) => x.systemId === systemId)
    const round = fdb.rounds.filter((r) => r.systemId === systemId && r.status === 'OPEN').sort((a, b) => b.feedDate.localeCompare(a.feedDate))[0] ?? null
    let next: FeedCurrent['next'] = null
    if (p?.active) {
      const o = overridesOf(p.id)
      const crabs = aliveCrabs(systemId).length
      for (let i = 0; i <= 30; i++) {
        const day = addDays(startOfDay(now), i)
        const d = dayPlan(p, o, day)
        if (!d.feed || d.skip || feedTimeOn(p, day) <= now || (round && d.date <= round.feedDate) || fdb.rounds.some((r) => r.systemId === systemId && r.feedDate === d.date)) continue
        next = { date: d.date, dueAt: feedTimeOn(p, day).toISOString(), itemId: d.itemId, pieces: p.piecesPerCrab, crabs, need: crabs * p.piecesPerCrab }
        break
      }
    }
    const entries = round ? fdb.entries.filter((e) => e.roundId === round.id) : []
    const needBy = new Map<number, number>()
    if (round) {
      for (const e of entries) if (e.itemId) needBy.set(e.itemId, (needBy.get(e.itemId) ?? 0) + e.pieces)
    } else if (next?.itemId) {
      needBy.set(next.itemId, next.need)
    }
    const last = fdb.rounds.filter((r) => r.systemId === systemId && r.status === 'DONE').sort((a, b) => b.feedDate.localeCompare(a.feedDate))[0]
    return clone({
      plan: p ? (({ createdAt: _c, anchorDate: _a, ...rest }) => rest)(p) : null,
      items: fdb.items.map((i) => shapeItem(i)),
      round: round ? { id: round.id, feedDate: round.feedDate, dueAt: round.dueAt.toISOString(), fedAt: round.fedAt?.toISOString() ?? null, entries: entries.map(({ roundId: _r, ...e }) => e) } : null,
      next,
      shortages: fdb.items.filter((it) => it.stockSet && needBy.has(it.id) && it.qty < needBy.get(it.id)!).map((it) => ({ itemId: it.id, need: needBy.get(it.id)!, have: it.qty })),
      review: fdb.rounds
        .filter((r) => r.systemId === systemId && r.reviewPending)
        .map((r) => ({ id: r.id, feedDate: r.feedDate, dueAt: r.dueAt.toISOString(), fedAt: r.fedAt?.toISOString() ?? null, ...counts(r.id) })),
      last: last ? { roundId: last.id, feedDate: last.feedDate, results: fdb.entries.filter((e) => e.roundId === last.id && e.result !== 'ATE').map((e) => ({ crabId: e.crabId, result: e.result })) } : null,
    })
  },
  rounds: async (systemId, take = 10) => {
    await wait()
    assertSystem(systemId)
    feedSync()
    return clone(
      fdb.rounds
        .filter((r) => r.systemId === systemId)
        .sort((a, b) => b.feedDate.localeCompare(a.feedDate))
        .slice(0, take)
        .map((r): FeedRoundRow => {
          const food = new Map<number, number>()
          for (const e of fdb.entries.filter((x) => x.roundId === r.id)) if (e.itemId) food.set(e.itemId, (food.get(e.itemId) ?? 0) + e.pieces)
          return {
            id: r.id,
            feedDate: r.feedDate,
            dueAt: r.dueAt.toISOString(),
            status: r.status,
            fedAt: r.fedAt?.toISOString() ?? null,
            closedAt: r.closedAt?.toISOString() ?? null,
            autoClosed: r.autoClosed,
            reviewPending: r.reviewPending,
            ...counts(r.id),
            food: [...food].map(([itemId, qty]) => ({ itemId, qty })),
          }
        }),
    )
  },
  round: async (id) => {
    await wait()
    const r = findRound(id)
    const key = (boxId: number | null) => {
      const b = farmDb.boxes.find((x) => x.id === boxId)
      return b ? `${b.side === 'FRONT' ? 0 : 1}:${String(b.row).padStart(3, '0')}:${String(b.col).padStart(3, '0')}` : '9'
    }
    const entries = fdb.entries
      .filter((e) => e.roundId === id)
      .map(({ roundId: _r, ...e }) => {
        const c = farmDb.crabs.find((x) => x.id === e.crabId)
        const b = farmDb.boxes.find((x) => x.id === c?.boxId)
        return { ...e, crabName: c?.name ?? '?', boxCode: b?.code ?? null, side: b?.side ?? null, _k: key(c?.boxId ?? null) }
      })
      .sort((a, b) => a._k.localeCompare(b._k))
      .map(({ _k, ...e }) => e)
    return clone({
      id: r.id,
      systemId: r.systemId,
      feedDate: r.feedDate,
      dueAt: r.dueAt.toISOString(),
      status: r.status,
      fedAt: r.fedAt?.toISOString() ?? null,
      closedAt: r.closedAt?.toISOString() ?? null,
      autoClosed: r.autoClosed,
      reviewPending: r.reviewPending,
      entries,
    })
  },
  start: async (systemId) => {
    await wait()
    assertSystem(systemId)
    ensureItems()
    const now = new Date()
    const date = ymd(now)
    const ex = fdb.rounds.find((r) => r.systemId === systemId && r.feedDate === date)
    if (ex) {
      if (ex.status !== 'OPEN') throw new ApiError('วันนี้ปิดรอบให้อาหารไปแล้ว', 400)
      return { id: ex.id }
    }
    const p = fdb.plans.find((x) => x.systemId === systemId)
    const itemId = p ? dayPlan(p, overridesOf(p.id), now).itemId : (fdb.items.find((i) => i.active)?.id ?? null)
    for (const r of fdb.rounds.filter((x) => x.systemId === systemId && x.status === 'OPEN')) closeRound(r, true, now)
    const r: MRound = { id: ++fdb.seq.round, systemId, feedDate: date, dueAt: now, status: 'OPEN', fedAt: null, closedAt: null, autoClosed: false, reviewPending: false }
    fdb.rounds.push(r)
    snapshot(r.id, systemId, itemId, p?.piecesPerCrab ?? 1)
    return { id: r.id }
  },
  fed: async (id) => {
    await wait()
    const r = findRound(id)
    if (r.status !== 'OPEN') throw new ApiError('รอบนี้ปิดไปแล้ว', 400)
    r.fedAt = r.fedAt ?? new Date()
  },
  close: async (id) => {
    await wait()
    const r = findRound(id)
    if (!closeRound(r, false, new Date())) throw new ApiError('รอบนี้ปิดไปแล้ว', 400)
  },
  review: async (id, action) => {
    await wait()
    const r = findRound(id)
    if (action === 'ok') r.reviewPending = false
    else {
      if (r.status === 'OPEN') throw new ApiError('รอบนี้ยังเปิดอยู่', 400)
      Object.assign(r, { status: 'SKIPPED', reviewPending: false, fedAt: null })
      applyStock(id)
      fdb.entries = fdb.entries.filter((e) => e.roundId !== id)
    }
  },
  updateEntries: async (id, input) => {
    await wait(80)
    const r = findRound(id)
    if (r.status === 'SKIPPED') throw new ApiError('รอบนี้บันทึกว่าไม่ได้ให้อาหาร', 400)
    const patch = (e: MEntry) => {
      if (input.result) e.result = input.result
      if (input.itemId !== undefined) e.itemId = input.itemId
      if (input.pieces != null) e.pieces = input.pieces
    }
    if (input.fromItemId) fdb.entries.filter((e) => e.roundId === id && e.itemId === input.fromItemId).forEach(patch)
    else {
      const ids = [...new Set(input.crabIds ?? [])]
      if (!ids.length) throw new ApiError('เลือกปูก่อน', 400)
      for (const crabId of ids) {
        let e = fdb.entries.find((x) => x.roundId === id && x.crabId === crabId)
        if (!e) {
          const c = farmDb.crabs.find((x) => x.id === crabId && x.systemId === r.systemId && !x.deleted)
          if (!c) throw new ApiError('ไม่พบปูบางตัวในระบบนี้', 400)
          const common = fdb.entries.find((x) => x.roundId === id)
          e = { roundId: id, crabId, boxId: c.boxId, itemId: common?.itemId ?? null, pieces: common?.pieces ?? 1, result: 'ATE' }
          fdb.entries.push(e)
        }
        patch(e)
      }
    }
    if (r.status === 'DONE') {
      applyStock(id)
      r.reviewPending = false
    }
  },
  analysis: async (days = 180) => {
    await wait(300)
    seed()
    const today = startOfDay(new Date())
    const alive = (crabId: number) => farmDb.crabs.find((c) => c.id === crabId && !c.deleted)
    const checks: AnCheck[] = farmDb.checks.flatMap((k) => (k.pct != null && alive(k.crabId)?.type === 'EGG' ? [{ crabId: k.crabId, day: ymd(new Date(k.checkedAt)), pct: k.pct }] : []))
    const real: AnEntry[] = fdb.entries.flatMap((e) => {
      const r = fdb.rounds.find((x) => x.id === e.roundId)
      return r?.status === 'DONE' && e.itemId != null && alive(e.crabId) ? [{ crabId: e.crabId, day: r.feedDate, itemId: e.itemId, result: e.result }] : []
    })
    return clone(
      analyzeFeeding({
        from: ymd(addDays(today, -(days - 1))),
        to: ymd(today),
        items: fdb.items.map(({ id, name, emoji }) => ({ id, name, emoji })),
        checks,
        entries: [...demoPastEntries(), ...real],
      }),
    )
  },
  subscribe: () => () => undefined,
}

