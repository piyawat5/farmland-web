import { ApiError, type ApiClient } from '../contract'
import type { AttentionItem, WaterAdvice, WaterLatest, WaterParam, WaterRule, WaterState, WaterStatus } from '../types'
import { farmDb } from './farm'
import { waterTested } from './reminders'
import { addDays, atTime, startOfDay } from '@/lib/schedule'
import { adviceLabel, doseFor, isPending, statusOf } from '@/lib/water'

// ════════════════════════════════════════════════════════════════════
//  Demo: น้ำ — กติกาเดียวกับ backend services/water/* (แก้ที่หนึ่งต้องแก้อีกที่)
//  ฟาร์มตัวอย่าง: วัดเป็น "หยด" (ตัวเลขจริงของฟาร์มเจ้าของระบบ) · วัดทุก ~4 วัน ย้อนหลัง 6 ครั้ง
//  ครั้งล่าสุด (5 วันก่อน ตรงกับแจ้งเตือน "วัดค่าน้ำ" ที่เลยกำหนด) Mg ต่ำ → ต้องใส่แมกนีเซียม · K ไม่ได้วัด (ใช้ค่าเดิม)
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
}

// ⚠️ ต้องตรงกับ backend services/water/defaults.ts
const DEFAULT_PARAMS = [
  { key: 'PH', name: 'pH', unit: '', color: '#1976d2' },
  { key: 'ALK', name: 'อัลคาไลน์', unit: '', color: '#6b7280' },
  { key: 'MG', name: 'แมกนีเซียม', unit: '', color: '#8b5cf6' },
  { key: 'CA', name: 'แคลเซียม', unit: '', color: '#6d28d9' },
  { key: 'SAL', name: 'ความเค็ม', unit: 'ppt', color: '#0891b2' },
  { key: 'NH3', name: 'แอมโมเนีย', unit: '', color: '#16a34a' },
  { key: 'NO2', name: 'ไนไตรท์', unit: '', color: '#dc2626' },
  { key: 'K', name: 'โพแทสเซียม', unit: '', color: '#fafafa' },
]
const DEFAULT_SUBSTANCES = ['เบกกิ้งโซดา', 'แมกนีเซียม', 'แคลเซียม', 'โพแทสเซียม', 'เกลือ']

function ensure(systemId: number) {
  if (!wdb.subs.length) for (const name of DEFAULT_SUBSTANCES) wdb.subs.push({ id: ++wdb.seq.sub, name, active: true })
  if (wdb.params.some((p) => p.systemId === systemId)) return
  DEFAULT_PARAMS.forEach((d, i) => wdb.params.push({ id: ++wdb.seq.param, systemId, ...d, min: null, max: null, active: true, sortOrder: i + 1 }))
}

function seed() {
  if (wdb.seeded) return
  wdb.seeded = true
  const sysId = farmDb.systems[0]?.id
  if (!sysId) return
  ensure(sysId)
  const p = (k: string) => wdb.params.find((x) => x.systemId === sysId && x.key === k)!
  const target = (k: string, min: number | null, max: number | null, unit?: string) => Object.assign(p(k), { min, max }, unit !== undefined ? { unit } : {})
  target('PH', 7.8, 8.2)
  target('ALK', 10, 16, 'หยด')
  target('MG', 24, 30, 'หยด')
  target('CA', 8, 10, 'หยด')
  target('SAL', 20, 24)
  target('NH3', null, 0.25, 'ppm')
  target('NO2', null, 2, 'ppm')
  target('K', 24, 29, 'หยด')
  const sub = (name: string) => wdb.subs.find((s) => s.name === name)!.id
  const rule = (k: string, r: Omit<WaterRule, 'substanceId'> & { sub?: string }) =>
    wdb.rules.push({ paramId: p(k).id, when: r.when, action: r.action, substanceId: r.sub ? sub(r.sub) : null, amount: r.amount, doseUnit: r.doseUnit, effect: r.effect, note: r.note })
  rule('ALK', { when: 'LOW', action: 'DOSE', sub: 'เบกกิ้งโซดา', amount: 1, doseUnit: 'ช้อนแกง', effect: 2, note: null })
  rule('MG', { when: 'LOW', action: 'DOSE', sub: 'แมกนีเซียม', amount: 1, doseUnit: 'ช้อนแกง', effect: 2, note: null })
  rule('CA', { when: 'LOW', action: 'DOSE', sub: 'แคลเซียม', amount: 1, doseUnit: 'ช้อนชา', effect: 1, note: null })
  rule('PH', { when: 'LOW', action: 'WARN', amount: null, doseUnit: null, effect: null, note: 'วัดอัลคาไลน์ต่อ' })
  rule('NH3', { when: 'HIGH', action: 'WARN', amount: null, doseUnit: null, effect: null, note: 'เปลี่ยนน้ำ 30% แล้วใส่จุลินทรีย์' })
  rule('NO2', { when: 'HIGH', action: 'RETEST', amount: null, doseUnit: null, effect: null, note: null })

  // ผลวัดย้อนหลัง: เก่า → ใหม่ (Mg ค่อยๆ ลดจนหลุดเกณฑ์ครั้งล่าสุด)
  const today = startOfDay(new Date())
  const rows: [number, Record<string, number>][] = [
    [-25, { PH: 8.0, ALK: 14, MG: 29, CA: 9.5, SAL: 22, NH3: 0, NO2: 0.5, K: 27 }],
    [-21, { PH: 7.9, ALK: 12, MG: 28, CA: 9, SAL: 22, NH3: 0.1, NO2: 0.5, K: 27 }],
    [-17, { PH: 7.9, ALK: 9, MG: 27, CA: 9, SAL: 23, NH3: 0, NO2: 1, K: 26 }],
    [-13, { PH: 8.1, ALK: 15, MG: 26, CA: 8.5, SAL: 23, NH3: 0, NO2: 0.5, K: 26 }],
    [-9, { PH: 8.0, ALK: 13, MG: 25, CA: 9, SAL: 22, NH3: 0.1, NO2: 0.5, K: 26 }],
    [-5, { PH: 7.9, ALK: 11, MG: 22, CA: 9, SAL: 22, NH3: 0.1, NO2: 0.5 }],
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
  wdb.actions.push({ id: ++wdb.seq.action, systemId: sysId, testId: t17.id, paramId: p('ALK').id, substanceId: sub('เบกกิ้งโซดา'), amount: 3.5, unit: 'ช้อนแกง', label: 'ใส่เบกกิ้งโซดา 3.5 ช้อนแกง', at: atTime(addDays(today, -17), '10:00') })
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

function evaluate(systemId: number) {
  const tests = testsOf(systemId).slice(0, 30)
  const last = tests[0] ?? null
  const latest: WaterLatest[] = []
  const advice: WaterAdvice[] = []
  for (const p of paramsOf(systemId)) {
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
    const status: WaterStatus = statusOf(value, p.min, p.max)
    latest.push({ paramId: p.id, value, testedAt: test.testedAt.toISOString(), testId: test.id, stale: test.id !== last?.id, status })
    if (status !== 'LOW' && status !== 'HIGH') continue
    const rl = wdb.rules.find((r) => r.paramId === p.id && r.when === status) ?? null
    const dose = rl?.action === 'DOSE'
    const a = {
      action: rl?.action ?? null,
      substanceName: dose ? subName(rl.substanceId) : null,
      amount: dose ? doseFor(value, p.min, p.max, rl) : null,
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
  return { lastTest: last ? { id: last.id, testedAt: last.testedAt.toISOString() } : null, latest, advice }
}

function state(systemId: number): WaterState {
  return clone({
    params: paramsOf(systemId).map(shapeParam),
    substances: wdb.subs.filter((s) => s.active).map(({ id, name }) => ({ id, name })),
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
  if (noTest.length) {
    items.push({ key: 'water_first_test', level: 'setup', menu: 'water', target: 'water-record', title: `${pre(noTest.map((x) => x.name))}ตั้งเกณฑ์แล้ว วัดค่าน้ำครั้งแรกเลย`, cta: 'บันทึกค่าน้ำ', systemIds: noTest.map((x) => x.id) })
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
          return { paramId: p.id, key: p.key, name: p.name, status: l.status }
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
    return state(input.systemId)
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
      r = { when, action: 'DOSE', substanceId, amount: input.amount, doseUnit: input.doseUnit.trim(), effect: input.effect && input.effect > 0 ? input.effect : null, note: input.note?.trim() || null }
    } else {
      r = { when, action: input.action, substanceId: null, amount: null, doseUnit: null, effect: null, note: input.note?.trim() || null }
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
      label: a.action ? adviceLabel({ ...a, amount }) : 'รับทราบแล้ว',
      at: new Date(),
    })
  },
  undoAct: async (id) => {
    await wait()
    if (!wdb.actions.some((a) => a.id === id)) throw new ApiError('ไม่พบรายการนี้', 404)
    wdb.actions = wdb.actions.filter((a) => a.id !== id)
  },
}
