import { ApiError, type ApiClient } from '../contract'
import type { AttentionItem, WaterAdvice, WaterLatest, WaterParam, WaterRule, WaterState } from '../types'
import { farmDb, systemHooks } from './farm'
import { waterTested } from './reminders'
import { addDays, atTime, startOfDay } from '@/lib/schedule'
import { adviceLabel, assess, doseFor, effectFor, isPending, type ParamLite } from '@/lib/water'

// ════════════════════════════════════════════════════════════════════
//  Demo: น้ำ — กติกาเดียวกับ backend services/water/* (แก้ที่หนึ่งต้องแก้อีกที่)
//  ฟาร์มตัวอย่าง: ระบบ 400 ลิตร ใช้ค่ามาตรฐาน (mg/L) เหมือนลูกค้าใหม่ · วัดทุก ~4 วัน ย้อนหลัง 6 ครั้ง
//  ครั้งล่าสุด (5 วันก่อน ตรงกับแจ้งเตือน "วัดค่าน้ำ" ที่เลยกำหนด) อัลคาไลน์ต่ำ → ใส่เบกกิ้งโซดา 2.5 ช้อนแกง · K ไม่ได้วัด (ใช้ค่าเดิม)
//  เดโมใช้ค่าน้ำแบบใหม่เสมอ (L2 · me.features เปิดทุกอย่าง): 9 ค่า รวมอุณหภูมิ · แอมโมเนียครั้งล่าสุด "เฝ้าดู"
// ════════════════════════════════════════════════════════════════════

const wait = (ms = 150) => new Promise((r) => setTimeout(r, ms))
const clone = <T>(x: T): T => structuredClone(x)

type MParam = Omit<WaterParam, 'rules'> & { systemId: number }
type MRule = WaterRule & { paramId: number }
type MTest = { id: number; systemId: number; testedAt: Date; note: string | null; readings: { paramId: number; value: number }[] }
type MAction = { id: number; systemId: number; testId: number; paramId: number; substanceId: number | null; amount: number | null; unit: string | null; label: string; at: Date }

const wdb = {
  params: [] as MParam[],
  rules: [] as MRule[],
  subs: [] as { id: number; name: string; active: boolean }[],
  tests: [] as MTest[],
  actions: [] as MAction[],
  seq: { param: 0, sub: 0, test: 0, action: 0 },
  seeded: false,
  /** L4: ระบบที่เกณฑ์มาตรฐานรอตรวจ (สร้างใหม่ในเดโม) */
  confirm: new Set<number>(),
}

// ⚠️ ต้องตรงกับ backend services/water/defaults.ts (ค่ามาตรฐาน mg/L · ที่มาอยู่ในไฟล์นั้น) · เดโม = ค่าน้ำแบบใหม่ (PARAMS_V2)
const DEFAULT_PARAMS: { key: string; name: string; unit: string; color: string; min: number | null; max: number | null; sortOrder: number }[] = [
  { key: 'TEMP', name: 'อุณหภูมิ', unit: '°C', color: '#ea580c', min: 26, max: 32, sortOrder: 0 },
  { key: 'PH', name: 'pH', unit: '', color: '#1976d2', min: 7.7, max: 8.3, sortOrder: 1 },
  { key: 'ALK', name: 'อัลคาไลน์', unit: 'mg/L', color: '#6b7280', min: 170, max: 240, sortOrder: 2 },
  { key: 'MG', name: 'แมกนีเซียม', unit: 'mg/L', color: '#8b5cf6', min: 1000, max: 1250, sortOrder: 3 },
  { key: 'CA', name: 'แคลเซียม', unit: 'mg/L', color: '#6d28d9', min: 320, max: 440, sortOrder: 4 },
  { key: 'SAL', name: 'ความเค็ม', unit: 'ppt', color: '#0891b2', min: 20, max: 25, sortOrder: 5 },
  { key: 'NH3', name: 'แอมโมเนีย', unit: 'mg/L', color: '#16a34a', min: null, max: 0.5, sortOrder: 6 },
  { key: 'NO2', name: 'ไนไตรท์', unit: 'mg/L', color: '#dc2626', min: null, max: 1, sortOrder: 7 },
  { key: 'K', name: 'โพแทสเซียม', unit: 'mg/L', color: '#fafafa', min: 220, max: 300, sortOrder: 8 },
]
const DEFAULT_SUBSTANCES = ['เบกกิ้งโซดา', 'แมกนีเซียม', 'แคลเซียม', 'โพแทสเซียม', 'เกลือ']
type DRule = { key: string; when: 'LOW' | 'HIGH'; action: WaterRule['action']; substance?: string; amount?: number; doseUnit?: string; strength?: number; note: string | null }
const DEFAULT_RULES: DRule[] = [
  { key: 'TEMP', when: 'LOW', action: 'WARN', note: 'ปูกินน้อยลง ลดอาหาร · กันลมเย็น/ห่อถัง · ใช้ฮีตเตอร์ตู้ปลาถ้าหนาวนาน' },
  {
    key: 'TEMP',
    when: 'HIGH',
    action: 'WARN',
    note: 'เปิดปั๊มลมเพิ่ม (น้ำร้อนออกซิเจนน้อย แอมโมเนียเป็นพิษขึ้น) · บังแดด/ระบายห้อง · เติมน้ำเย็นทีละน้อย ไม่ให้เปลี่ยนเกิน 2 °C ในครั้งเดียว',
  },
  { key: 'PH', when: 'LOW', action: 'WARN', note: 'วัดอัลคาไลน์ต่อ ถ้าอัลคาไลน์ต่ำให้ใส่เบกกิ้งโซดา' },
  { key: 'PH', when: 'HIGH', action: 'WARN', note: 'งดเบกกิ้งโซดา · เปลี่ยนน้ำ 10-20%' },
  { key: 'ALK', when: 'LOW', action: 'DOSE', substance: 'เบกกิ้งโซดา', amount: 1, doseUnit: 'ช้อนแกง', strength: 13600, note: 'ละลายน้ำก่อนแล้วค่อยๆ เติม' },
  { key: 'ALK', when: 'HIGH', action: 'WARN', note: 'งดเบกกิ้งโซดา รอให้ค่าลดลงเอง' },
  { key: 'MG', when: 'LOW', action: 'DOSE', substance: 'แมกนีเซียม', amount: 1, doseUnit: 'ช้อนแกง', strength: 2222, note: null },
  { key: 'MG', when: 'HIGH', action: 'WARN', note: 'งดเติมแมกนีเซียม' },
  { key: 'CA', when: 'LOW', action: 'DOSE', substance: 'แคลเซียม', amount: 1, doseUnit: 'ช้อนแกง', strength: 5200, note: null },
  { key: 'CA', when: 'HIGH', action: 'WARN', note: 'งดเติมแคลเซียม' },
  { key: 'SAL', when: 'LOW', action: 'DOSE', substance: 'เกลือ', amount: 100, doseUnit: 'กรัม', strength: 100, note: 'ละลายในถังแยกก่อนแล้วค่อยๆ เติม' },
  { key: 'SAL', when: 'HIGH', action: 'WARN', note: 'เติมน้ำจืด (น้ำระเหยทำให้เค็มขึ้น)' },
  { key: 'NH3', when: 'HIGH', action: 'RETEST', note: 'งดอาหาร 1 มื้อ · เก็บเศษอาหารและปูตายออก · เปลี่ยนน้ำ 20-30% · เติมจุลินทรีย์' },
  { key: 'NO2', when: 'HIGH', action: 'RETEST', note: 'ลดอาหาร · เปลี่ยนน้ำ 20-30% · เติมจุลินทรีย์' },
  { key: 'K', when: 'LOW', action: 'DOSE', substance: 'โพแทสเซียม', amount: 1, doseUnit: 'ช้อนแกง', strength: 8390, note: null },
  { key: 'K', when: 'HIGH', action: 'WARN', note: 'งดเติมโพแทสเซียม' },
]
const litersOf = (systemId: number) => farmDb.systems.find((s) => s.id === systemId)?.waterLiters ?? null

/** เหมือน backend applyWaterDefaults: เกณฑ์ + หน่วย + กฎต่ำ/สูง ของ 8 ค่าเริ่มต้น (ค่าที่เพิ่มเองไม่แตะ) */
function applyDefaults(systemId: number) {
  for (const name of DEFAULT_SUBSTANCES) addSub(name)
  DEFAULT_PARAMS.forEach((d) => {
    const p = wdb.params.find((x) => x.systemId === systemId && x.key === d.key)
    if (p) Object.assign(p, { unit: d.unit, min: d.min, max: d.max, active: true })
    else wdb.params.push({ id: ++wdb.seq.param, systemId, ...d, active: true })
  })
  const ids = new Map(wdb.params.filter((p) => p.systemId === systemId && p.key).map((p) => [p.key!, p.id]))
  const mine = new Set(ids.values())
  wdb.rules = wdb.rules.filter((r) => !mine.has(r.paramId))
  const liters = litersOf(systemId)
  for (const r of DEFAULT_RULES) {
    wdb.rules.push({
      paramId: ids.get(r.key)!,
      when: r.when,
      action: r.action,
      substanceId: r.substance ? (wdb.subs.find((x) => x.name === r.substance)?.id ?? null) : null,
      amount: r.amount ?? null,
      doseUnit: r.doseUnit ?? null,
      effect: r.strength ? effectFor(r.strength, liters) : null,
      note: r.note,
      auto: true,
    })
  }
}

function ensure(systemId: number) {
  if (!wdb.subs.length) for (const name of DEFAULT_SUBSTANCES) wdb.subs.push({ id: ++wdb.seq.sub, name, active: true })
  if (wdb.params.some((p) => p.systemId === systemId)) return
  applyDefaults(systemId)
}

// L4: สร้างระบบใหม่ = เกณฑ์ที่ตั้งให้รอตรวจ (เหมือน backend waterConfirmNeeded)
systemHooks.created.push((systemId) => wdb.confirm.add(systemId))

// เหมือน backend recalcAutoDoses: เปลี่ยนลิตร → "ค่าจะขึ้น" ของกฎใส่สารมาตรฐานคิดใหม่ (กฎที่แก้เองไม่แตะ)
systemHooks.litersChanged = (systemId, liters) => {
  for (const r of wdb.rules) {
    const p = wdb.params.find((x) => x.id === r.paramId)
    if (!p || p.systemId !== systemId || !r.auto || r.action !== 'DOSE') continue
    const d = DEFAULT_RULES.find((x) => x.key === p.key && x.when === r.when)
    r.effect = d?.strength ? effectFor(d.strength, liters) : null
  }
}

function seed() {
  if (wdb.seeded) return
  wdb.seeded = true
  const sysId = farmDb.systems[0]?.id
  if (!sysId) return
  ensure(sysId)
  const p = (k: string) => wdb.params.find((x) => x.systemId === sysId && x.key === k)!
  const sub = (name: string) => wdb.subs.find((s) => s.name === name)!.id

  // ผลวัดย้อนหลัง (mg/L): เก่า → ใหม่ · อัลคาไลน์ถูกใช้ไปเรื่อยๆ ต้องเติมเป็นระยะ · Mg/Ca ค่อยๆ ลด
  const today = startOfDay(new Date())
  const rows: [number, Record<string, number>][] = [
    [-25, { TEMP: 29, PH: 8.0, ALK: 230, MG: 1200, CA: 420, SAL: 22, NH3: 0, NO2: 0.1, K: 280 }],
    [-21, { TEMP: 29, PH: 8.0, ALK: 205, MG: 1180, CA: 410, SAL: 22, NH3: 0, NO2: 0.25, K: 270 }],
    [-17, { TEMP: 28, PH: 7.7, ALK: 165, MG: 1150, CA: 400, SAL: 23, NH3: 0.25, NO2: 0.5, K: 260 }],
    [-13, { TEMP: 28, PH: 8.0, ALK: 235, MG: 1120, CA: 390, SAL: 23, NH3: 0, NO2: 0.25, K: 255 }],
    [-9, { TEMP: 29, PH: 8.0, ALK: 200, MG: 1080, CA: 370, SAL: 22, NH3: 0, NO2: 0.25, K: 250 }],
    [-5, { TEMP: 28, PH: 8.0, ALK: 160, MG: 1050, CA: 360, SAL: 22, NH3: 0.25, NO2: 0.25 }],
  ]
  for (const [day, vals] of rows) {
    wdb.tests.push({
      id: ++wdb.seq.test,
      systemId: sysId,
      testedAt: atTime(addDays(today, day), '09:30'),
      note: null,
      readings: Object.entries(vals).map(([k, value]) => ({ paramId: p(k).id, value })),
    })
  }
  // ครั้งที่อัลคาไลน์ต่ำ (17 วันก่อน) ใส่เบกกิ้งโซดาไปแล้ว
  const t17 = wdb.tests[2]
  wdb.actions.push({ id: ++wdb.seq.action, systemId: sysId, testId: t17.id, paramId: p('ALK').id, substanceId: sub('เบกกิ้งโซดา'), amount: 2, unit: 'ช้อนแกง', label: 'ใส่เบกกิ้งโซดา 2 ช้อนแกง · ละลายน้ำก่อนแล้วค่อยๆ เติม', at: atTime(addDays(today, -17), '10:00') })
}

/** การ์ดแนะนำ L5 (mock/tips.ts): ค่าที่วัดอยู่ + ผลวัด 20 ครั้งล่าสุด ใหม่ → เก่า (แบบเดียวกับ backend) */
export function waterForTips(systemId: number) {
  seed()
  ensure(systemId)
  return {
    params: paramsOf(systemId)
      .filter((p) => p.active)
      .map((p) => ({ id: p.id, key: p.key, name: p.name, unit: p.unit, min: p.min, max: p.max })),
    tests: testsOf(systemId)
      .slice(0, 20)
      .map((t) => ({ id: t.id, testedAt: t.testedAt, readings: t.readings })),
  }
}

function assertSystem(id: number) {
  if (!farmDb.systems.some((s) => s.id === id)) throw new ApiError('ไม่พบระบบปูนี้', 404)
  seed()
  ensure(id)
}

const paramsOf = (systemId: number) => wdb.params.filter((p) => p.systemId === systemId).sort((a, b) => a.sortOrder - b.sortOrder || a.id - b.id)
const testsOf = (systemId: number) => wdb.tests.filter((t) => t.systemId === systemId).sort((a, b) => b.testedAt.getTime() - a.testedAt.getTime() || b.id - a.id)
const subName = (id: number | null) => wdb.subs.find((s) => s.id === id)?.name ?? null
const shapeParam = ({ systemId: _s, ...p }: MParam): WaterParam => ({
  ...p,
  rules: wdb.rules
    .filter((r) => r.paramId === p.id)
    .map(({ paramId: _p, ...r }) => r)
    .sort((a, b) => (a.when === b.when ? 0 : a.when === 'LOW' ? -1 : 1)),
})

/** เดโมใช้ค่าน้ำแบบใหม่เสมอ (เหมือน backend ที่สวิตช์ water_v2 เปิดให้คนนั้น) */
const V2 = true

function evaluate(systemId: number) {
  const tests = testsOf(systemId).slice(0, 30)
  const last = tests[0] ?? null
  const latest: WaterLatest[] = []
  const advice: WaterAdvice[] = []
  const ps = paramsOf(systemId)
  const lite: ParamLite[] = ps.map((p) => ({ id: p.id, key: p.key, unit: p.unit, min: p.min, max: p.max }))
  for (const [i, p] of ps.entries()) {
    if (!p.active) continue
    let test: MTest | null = null
    let value = 0
    for (const t of tests) {
      const r = t.readings.find((x) => x.paramId === p.id)
      if (r) {
        test = t
        value = r.value
        break
      }
    }
    if (!test) continue
    const { status, zone, ammonia } = assess(lite[i], value, test.readings, lite, V2)
    latest.push({ paramId: p.id, value, testedAt: test.testedAt.toISOString(), testId: test.id, stale: test.id !== last?.id, status, zone, ammonia })
    if (status !== 'LOW' && status !== 'HIGH') continue
    const rl = wdb.rules.find((r) => r.paramId === p.id && r.when === status) ?? null
    const dose = rl?.action === 'DOSE'
    const a = {
      action: rl?.action ?? null,
      substanceName: dose ? subName(rl.substanceId) : null,
      amount: dose ? doseFor(ammonia?.adjusted ?? value, p.min, p.max, rl) : null,
      unit: dose ? rl.doseUnit : null,
      note: rl?.note ?? null,
    }
    const done = wdb.actions.find((x) => x.testId === test.id && x.paramId === p.id)
    advice.push({
      paramId: p.id,
      testId: test.id,
      when: status,
      substanceId: dose ? rl.substanceId : null,
      ...a,
      label: adviceLabel(a),
      done: done ? { id: done.id, label: done.label, at: done.at.toISOString() } : null,
    })
  }
  return { lastTest: last ? { id: last.id, testedAt: last.testedAt.toISOString() } : null, latest, advice, v2: V2 }
}

function state(systemId: number): WaterState {
  return clone({
    params: paramsOf(systemId).map(shapeParam),
    substances: wdb.subs.filter((s) => s.active).map(({ id, name }) => ({ id, name })),
    confirmNeeded: wdb.confirm.has(systemId),
    ...evaluate(systemId),
  })
}

/** ป้าย ⚠ ส่วนน้ำ (ตรงกับ attention.service ของ backend) */
export function waterAttention(): AttentionItem[] {
  if (!farmDb.systems.length) return []
  seed()
  // เหมือน backend: แยกตามระบบ · ลำดับนำทาง ตั้งเกณฑ์ → วัดครั้งแรก → ทำตามคำแนะนำ
  const missing: { id: number; name: string; n: number }[] = []
  const noTest: { id: number; name: string }[] = []
  const pending: { id: number; name: string; n: number }[] = []
  for (const s of farmDb.systems) {
    ensure(s.id)
    const miss = paramsOf(s.id).filter((p) => p.active && p.min == null && p.max == null).length
    if (miss) missing.push({ id: s.id, name: s.name, n: miss })
    else if (!testsOf(s.id).length) noTest.push({ id: s.id, name: s.name })
    const pend = evaluate(s.id).advice.filter(isPending).length
    if (pend) pending.push({ id: s.id, name: s.name, n: pend })
  }
  const total = farmDb.systems.length
  const pre = (names: string[]) => (total > 1 && names.length ? `${names.join(', ')}: ` : '')
  const items: AttentionItem[] = []
  if (missing.length) {
    const n = missing.reduce((a, x) => a + x.n, 0)
    items.push({ key: 'water_targets_missing', level: 'setup', menu: 'water', target: 'water-targets', title: `${pre(missing.map((x) => x.name))}ยังไม่ได้ตั้งเกณฑ์ค่าน้ำ ${n} ค่า`, cta: 'ตั้งเกณฑ์', count: n, systemIds: missing.map((x) => x.id) })
  }
  const unconfirmed = farmDb.systems.filter((s) => wdb.confirm.has(s.id))
  if (unconfirmed.length) {
    items.push({ key: 'water_confirm', level: 'setup', menu: 'water', target: 'water-targets', title: `${pre(unconfirmed.map((x) => x.name))}ตรวจเกณฑ์ค่าน้ำที่ตั้งไว้ให้`, cta: 'ตรวจเกณฑ์', systemIds: unconfirmed.map((x) => x.id) })
  }
  if (noTest.length) {
    items.push({ key: 'water_first_test', level: 'setup', menu: 'water', target: 'water-record', title: `${pre(noTest.map((x) => x.name))}มีเกณฑ์ค่าน้ำแล้ว วัดค่าน้ำครั้งแรกเลย`, cta: 'บันทึกค่าน้ำ', systemIds: noTest.map((x) => x.id) })
  }
  if (pending.length) {
    const n = pending.reduce((a, x) => a + x.n, 0)
    items.push({ key: 'water_action', level: 'warn', menu: 'water', target: 'water-advice', title: `${pre(pending.map((x) => x.name))}ค่าน้ำหลุดเกณฑ์ ${n} ค่า ดูว่าต้องใส่อะไร`, cta: 'ดู', count: n, systemIds: pending.map((x) => x.id) })
  }
  return items
}

const checkRange = (min: number | null | undefined, max: number | null | undefined) => {
  if (min != null && max != null && min > max) throw new ApiError('ต่ำสุดต้องไม่มากกว่าสูงสุด', 400)
}
const findParam = (id: number) => {
  seed()
  const p = wdb.params.find((x) => x.id === id)
  if (!p) throw new ApiError('ไม่พบค่านี้', 404)
  return p
}
const findTest = (id: number) => {
  seed()
  const t = wdb.tests.find((x) => x.id === id)
  if (!t) throw new ApiError('ไม่พบผลวัดนี้', 404)
  return t
}
const nameTaken = (systemId: number, name: string, exceptId?: number) =>
  paramsOf(systemId).find((p) => p.id !== exceptId && p.name.trim().toLowerCase() === name.trim().toLowerCase()) ?? null
const assertParamsOf = (systemId: number, ids: number[]) => {
  if (ids.some((id) => !wdb.params.some((p) => p.id === id && p.systemId === systemId))) throw new ApiError('มีค่าที่ไม่ใช่ของระบบนี้', 400)
}
function checkTestedAt(at: Date) {
  const now = Date.now()
  if (at.getTime() > now + 5 * 60_000) throw new ApiError('วันเวลาที่วัดเป็นอนาคตไม่ได้', 400)
  if (now - at.getTime() > 400 * 86_400_000) throw new ApiError('ย้อนหลังได้ไม่เกิน 1 ปี', 400)
}
function addSub(name: string) {
  const s = wdb.subs.find((x) => x.name === name.trim())
  if (s) {
    s.active = true
    return s.id
  }
  const id = ++wdb.seq.sub
  wdb.subs.push({ id, name: name.trim(), active: true })
  return id
}

export const mockWater: ApiClient['water'] = {
  state: async (systemId) => {
    await wait()
    assertSystem(systemId)
    return state(systemId)
  },
  summary: async (systemId) => {
    await wait(80)
    assertSystem(systemId)
    const ev = evaluate(systemId)
    const ps = paramsOf(systemId)
    const active = ps.filter((p) => p.active)
    return {
      params: active.length,
      missingTargets: active.filter((p) => p.min == null && p.max == null).length,
      testedAt: ev.lastTest?.testedAt ?? null,
      off: ev.latest
        .filter((l) => l.status === 'LOW' || l.status === 'HIGH')
        .map((l) => {
          const p = ps.find((x) => x.id === l.paramId)!
          return { paramId: p.id, key: p.key, name: p.name, status: l.status, danger: l.zone === 'danger' }
        }),
      pending: ev.advice.filter(isPending).length,
    }
  },
  tests: async (systemId, opts) => {
    await wait()
    assertSystem(systemId)
    const before = opts?.before ? new Date(opts.before).getTime() : Infinity
    return clone(
      testsOf(systemId)
        .filter((t) => t.testedAt.getTime() < before)
        .slice(0, opts?.take ?? 20)
        .map((t) => ({
          id: t.id,
          testedAt: t.testedAt.toISOString(),
          note: t.note,
          readings: t.readings,
          actions: wdb.actions
            .filter((a) => a.testId === t.id)
            .sort((a, b) => a.at.getTime() - b.at.getTime())
            .map((a) => ({ id: a.id, paramId: a.paramId, label: a.label, at: a.at.toISOString() })),
        })),
    )
  },
  record: async (input) => {
    await wait()
    assertSystem(input.systemId)
    if (!input.values.length) throw new ApiError('ใส่ค่าที่วัดได้อย่างน้อย 1 ค่า', 400)
    const ids = input.values.map((v) => v.paramId)
    if (new Set(ids).size !== ids.length) throw new ApiError('ค่าซ้ำกัน', 400)
    assertParamsOf(input.systemId, ids)
    const testedAt = input.testedAt ? new Date(input.testedAt) : new Date()
    checkTestedAt(testedAt)
    const id = ++wdb.seq.test
    wdb.tests.push({ id, systemId: input.systemId, testedAt, note: input.note?.trim() || null, readings: input.values.map((v) => ({ ...v })) })
    const st = state(input.systemId)
    waterTested(input.systemId, testedAt, st.advice.some((a) => a.testId === id && a.action === 'RETEST'))
    return { testId: id, ...st }
  },
  updateTest: async (id, input) => {
    await wait()
    const t = findTest(id)
    if (input.testedAt) checkTestedAt(new Date(input.testedAt))
    if (input.values?.length) assertParamsOf(t.systemId, input.values.map((v) => v.paramId))
    let readings = t.readings.map((r) => ({ ...r }))
    for (const v of input.values ?? []) {
      readings = readings.filter((r) => r.paramId !== v.paramId)
      if (v.value != null) readings.push({ paramId: v.paramId, value: v.value })
    }
    if (!readings.length) throw new ApiError('ต้องเหลืออย่างน้อย 1 ค่า (ถ้าวัดผิดทั้งหมดให้ลบผลวัดนี้)', 400)
    t.readings = readings
    if (input.testedAt) t.testedAt = new Date(input.testedAt)
    if (input.note !== undefined) t.note = input.note?.trim() || null
  },
  deleteTest: async (id) => {
    await wait()
    findTest(id)
    wdb.tests = wdb.tests.filter((t) => t.id !== id)
    wdb.actions = wdb.actions.filter((a) => a.testId !== id)
  },
  addParam: async (input) => {
    await wait()
    assertSystem(input.systemId)
    checkRange(input.min, input.max)
    const data = { name: input.name.trim(), unit: input.unit?.trim() ?? '', color: input.color, min: input.min ?? null, max: input.max ?? null, active: true }
    const same = nameTaken(input.systemId, input.name)
    if (same) {
      if (same.active) throw new ApiError('มีค่านี้อยู่แล้ว', 400)
      Object.assign(same, data)
      return { id: same.id }
    }
    const id = ++wdb.seq.param
    const sortOrder = Math.max(0, ...paramsOf(input.systemId).map((p) => p.sortOrder)) + 1
    wdb.params.push({ id, systemId: input.systemId, key: null, sortOrder, ...data })
    return { id }
  },
  updateParam: async (id, input) => {
    await wait()
    const p = findParam(id)
    checkRange(input.min !== undefined ? input.min : p.min, input.max !== undefined ? input.max : p.max)
    if (input.name && nameTaken(p.systemId, input.name, id)) throw new ApiError('มีค่าชื่อนี้อยู่แล้ว', 400)
    if (input.name !== undefined) p.name = input.name.trim()
    if (input.unit !== undefined) p.unit = input.unit.trim()
    if (input.color !== undefined) p.color = input.color
    if (input.min !== undefined) p.min = input.min
    if (input.max !== undefined) p.max = input.max
    if (input.active !== undefined) p.active = input.active
  },
  saveTargets: async (input) => {
    await wait()
    assertSystem(input.systemId)
    assertParamsOf(input.systemId, input.items.map((i) => i.id))
    for (const i of input.items) checkRange(i.min, i.max)
    for (const i of input.items) {
      const p = findParam(i.id)
      Object.assign(p, { min: i.min, max: i.max, active: i.active }, i.unit !== undefined ? { unit: i.unit.trim() } : {})
    }
    wdb.confirm.delete(input.systemId)
    return state(input.systemId)
  },
  resetDefaults: async (systemId) => {
    await wait()
    assertSystem(systemId)
    applyDefaults(systemId)
    wdb.confirm.delete(systemId)
    return state(systemId)
  },
  saveRule: async (paramId, when, input) => {
    await wait()
    findParam(paramId)
    let r: WaterRule
    if (input.action === 'DOSE') {
      const substanceId = input.substanceId ?? (input.substanceName?.trim() ? addSub(input.substanceName) : null)
      if (!substanceId) throw new ApiError('เลือกสารที่จะใส่', 400)
      if (!input.amount || input.amount <= 0) throw new ApiError('ใส่จำนวนที่ใส่ต่อครั้ง', 400)
      if (!input.doseUnit?.trim()) throw new ApiError('เลือกหน่วย', 400)
      r = { when, action: 'DOSE', substanceId, amount: input.amount, doseUnit: input.doseUnit.trim(), effect: input.effect && input.effect > 0 ? input.effect : null, note: input.note?.trim() || null, auto: false }
    } else {
      r = { when, action: input.action, substanceId: null, amount: null, doseUnit: null, effect: null, note: input.note?.trim() || null, auto: false }
    }
    wdb.rules = wdb.rules.filter((x) => !(x.paramId === paramId && x.when === when))
    wdb.rules.push({ ...r, paramId })
  },
  deleteRule: async (paramId, when) => {
    await wait()
    findParam(paramId)
    wdb.rules = wdb.rules.filter((x) => !(x.paramId === paramId && x.when === when))
  },
  addSubstance: async (name) => {
    await wait()
    seed()
    return { id: addSub(name) }
  },
  act: async (input) => {
    await wait()
    const t = findTest(input.testId)
    const a = evaluate(t.systemId).advice.find((x) => x.testId === input.testId && x.paramId === input.paramId)
    if (!a) throw new ApiError('ค่านี้ไม่ได้หลุดเกณฑ์แล้ว (อาจมีผลวัดใหม่กว่า)', 400)
    if (a.done) throw new ApiError('บันทึกไว้แล้ว', 400)
    const amount = a.action === 'DOSE' && input.amount && input.amount > 0 ? input.amount : a.amount
    wdb.actions.push({
      id: ++wdb.seq.action,
      systemId: t.systemId,
      testId: input.testId,
      paramId: input.paramId,
      substanceId: a.substanceId,
      amount: a.action === 'DOSE' ? amount : null,
      unit: a.unit,
      // วัดซ้ำ + ข้อความ: จดสิ่งที่ทำ (ข้อความ) ไม่ใช่ "… · วัดซ้ำพรุ่งนี้"
      label: a.action === 'RETEST' && a.note ? a.note : a.action ? adviceLabel({ ...a, amount }) : 'รับทราบแล้ว',
      at: new Date(),
    })
  },
  undoAct: async (id) => {
    await wait()
    if (!wdb.actions.some((a) => a.id === id)) throw new ApiError('ไม่พบรายการนี้', 404)
    wdb.actions = wdb.actions.filter((a) => a.id !== id)
  },
}
