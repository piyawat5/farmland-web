import type { AmmoniaAdj, WaterAdvice, WaterParam, WaterStatus, WaterSummary, WaterZone } from '@/api/types'
import { relDay } from '@/lib/date'

// ════════════════════════════════════════════════════════════════════
//  น้ำ (P5)
//  ส่วนบน = กติกา ⚠️ สำเนาของ backend src/lib/water.ts (demo คำนวณเหมือนกัน) — แก้ที่หนึ่งต้องแก้อีกที่
//  ส่วนล่าง = ข้อความ/สีที่ใช้แสดงผล
// ════════════════════════════════════════════════════════════════════

export type WaterWhenT = 'LOW' | 'HIGH'
export type WaterDoT = 'DOSE' | 'WARN' | 'RETEST'

/** เทียบค่ากับเกณฑ์ — ไม่มีเกณฑ์ทั้งคู่ = NA (แสดงค่าเฉยๆ) */
export function statusOf(value: number, min: number | null, max: number | null): WaterStatus {
  if (min == null && max == null) return 'NA'
  if (min != null && value < min) return 'LOW'
  if (max != null && value > max) return 'HIGH'
  return 'OK'
}

/** ปัดจำนวนที่ต้องใส่ให้ตวงได้จริง: ≥ 10 = จำนวนเต็ม · น้อยกว่านั้น = ทีละครึ่ง (อย่างน้อยครึ่ง) */
export function roundDose(x: number): number {
  if (!(x > 0)) return 0
  if (x >= 10) return Math.round(x)
  return Math.max(0.5, Math.round(x * 2) / 2)
}

/** จำนวนสารที่ต้องใส่ — ต่ำ → ดันขึ้นถึงสูงสุด · สูง → ลดลงถึงต่ำสุด · ไม่ได้ใส่ค่าที่ขึ้น = ใส่เท่า amount */
export function doseFor(
  value: number,
  min: number | null,
  max: number | null,
  rule: { when: WaterWhenT; amount: number | null; effect: number | null },
): number | null {
  if (!rule.amount || rule.amount <= 0) return null
  if (!rule.effect || rule.effect <= 0) return rule.amount
  const target = rule.when === 'LOW' ? (max ?? min) : (min ?? max)
  if (target == null) return rule.amount
  const gap = Math.abs(target - value)
  return roundDose(gap / (rule.effect / rule.amount))
}

/**
 * "ค่าจะขึ้น" ของกฎมาตรฐาน = ความแรงของสาร ÷ ปริมาณน้ำ (ลิตร) · ไม่รู้ลิตร = null (ใส่เท่า amount ทุกครั้ง)
 * ปัดให้อ่านง่าย: ≥ 1 ทศนิยม 1 ตำแหน่ง · < 1 สองตำแหน่ง · < 0.1 สามตำแหน่ง (ระบบใหญ่มาก)
 */
export function effectFor(strength: number, liters: number | null | undefined): number | null {
  if (!liters || liters <= 0) return null
  const x = strength / liters
  const d = x >= 1 ? 10 : x >= 0.1 ? 100 : 1000
  return Math.max(0.001, Math.round(x * d) / d)
}

/** กฎ "วัดซ้ำพรุ่งนี้" ที่มีข้อความ = ต้องทำตามข้อความก่อน (เช่น แอมโมเนียสูง: งดอาหาร · เปลี่ยนน้ำ) → นับเป็นงานค้าง */
export const retestWithTodo = (a: { action: WaterDoT | null; note: string | null }) => a.action === 'RETEST' && !!a.note?.trim()

/** 1250 → "1,250" · 0.250 → "0.25" */
export function fmtNum(n: number): string {
  return n.toLocaleString('en-US', { maximumFractionDigits: 3 })
}

/** จำนวนที่ใส่: 0.5 → "ครึ่ง" */
export const fmtAmount = (n: number) => (n === 0.5 ? 'ครึ่ง' : fmtNum(n))

/** ข้อความคำแนะนำ */
export function adviceLabel(a: { action: WaterDoT | null; substanceName: string | null; amount: number | null; unit: string | null; note: string | null }): string {
  if (a.action === 'DOSE') {
    const what = `ใส่${a.substanceName ?? 'สาร'}`
    const qty = a.amount != null ? ` ${fmtAmount(a.amount)} ${a.unit ?? ''}`.trimEnd() : ''
    return `${what}${qty}${a.note ? ` · ${a.note}` : ''}`
  }
  if (a.action === 'RETEST') return a.note ? `${a.note} · วัดซ้ำพรุ่งนี้` : 'วัดซ้ำพรุ่งนี้'
  if (a.action === 'WARN') return a.note || 'จัดการให้ค่ากลับเข้าเกณฑ์'
  return ''
}

export const DOSE_UNITS = ['ช้อนชา', 'ช้อนแกง', 'แก้ว', 'กรัม', 'มล.', 'ขวด', 'ซอง']

// ── ค่าน้ำแบบใหม่ (L2 · docs/beginner-plan.md ข้อ 3) ⚠️ สำเนาของ backend src/lib/water.ts ──
// v2 = false → เหมือนเดิมทุกอย่าง (statusOf ค่าที่อ่าน)

/** ขอบโซน (ข้อ 3.2) · ขอบบนของ "เฝ้าดู" = สูงสุดของแถวนั้น (ผู้ใช้แก้ได้) */
export const ZONE = {
  /** แอมโมเนีย: เทียบ "ค่าที่ปรับตาม pH แล้ว" */
  NH3: { good: 0.1, danger: 3 },
  /** ไนไตรท์: การ์ด MONITOR สูงสุด 3 → 3 = ต้องแก้ · น้ำเค็มน้อยกว่า 15 ppt ไนไตรท์เป็นพิษกว่า → 3 = อันตราย */
  NO2: { good: 0.25, danger: 3, lowSalinity: 15 },
  /** pH ตามการ์ด: 7.1 กับ 8.9 = อันตราย */
  PH: { dangerLow: 7.1, dangerHigh: 8.9 },
} as const

/** ไม่ได้วัด pH / อุณหภูมิ ในครั้งเดียวกัน = คิดที่ค่านี้ (บอกบนจอ) */
export const AMMONIA_BASE = { ph: 8, tempC: 28 } as const

const clamp = (x: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, x))

/**
 * แอมโมเนียเป็นพิษขึ้นกี่เท่า เทียบกับอ่านค่าเดียวกันที่ pH 8.0 น้ำ 28 °C (ข้อ 3.1)
 * ชุดตรวจวัดแอมโมเนียรวม · ส่วนที่เป็นพิษ (NH3) = 1 / (1 + 10^(pKa - pH))
 * pKa = 0.09018 + 2729.92 / (°C + 273.15) + 0.027 (ปรับน้ำกร่อย 20-25 ppt)
 */
export function ammoniaFactor(ph: number, tempC: number = AMMONIA_BASE.tempC): number {
  const frac = (p: number, t: number) => 1 / (1 + 10 ** (0.09018 + 2729.92 / (t + 273.15) + 0.027 - p))
  // กันพิมพ์ผิด (เช่น 280 แทน 28) ทำให้ตัวคูณเพี้ยนไปไกล
  return frac(clamp(ph, 6, 10), clamp(tempC, 5, 40)) / frac(AMMONIA_BASE.ph, AMMONIA_BASE.tempC)
}

/** หน่วย mg/L หรือ ppm (เท่ากัน) — ฟาร์มที่ตั้งเป็นหยดหรือหน่วยอื่นเอง = ไม่ใช้สูตร/โซน */
export const isMgL = (unit: string) => ['mg/l', 'ppm'].includes(unit.trim().toLowerCase())

export type ParamLite = { id: number; key: string | null; unit: string; min: number | null; max: number | null }
export type ReadingLite = { paramId: number; value: number }
export type Assessment = { status: WaterStatus; zone: WaterZone | null; ammonia: AmmoniaAdj | null }

/** ค่าของ key นั้นในการวัดครั้งเดียวกัน (ไม่ได้วัด = null) */
function sameTest(key: string, readings: ReadingLite[], params: ParamLite[]): number | null {
  const p = params.find((x) => x.key === key && (key !== 'SAL' || x.unit.trim().toLowerCase() === 'ppt'))
  if (!p) return null
  return readings.find((r) => r.paramId === p.id)?.value ?? null
}

const isOff = (s: WaterStatus) => s === 'LOW' || s === 'HIGH'

/**
 * ประเมินค่า 1 ค่าของผลวัด 1 ครั้ง · readings = ทุกค่าของการวัดครั้งนั้น (ใช้ pH/อุณหภูมิ/ความเค็มเป็นบริบท)
 * status = ใช้กับกฎต่ำ/สูง (แอมโมเนีย: เทียบค่าที่ปรับตาม pH แล้ว) · zone = แถบสี/ป๊อปอัป (เฉพาะ pH แอมโมเนีย ไนไตรท์)
 */
export function assess(p: ParamLite, value: number, readings: ReadingLite[], params: ParamLite[], v2: boolean): Assessment {
  if (!v2) return { status: statusOf(value, p.min, p.max), zone: null, ammonia: null }
  if (p.key === 'NH3' && isMgL(p.unit)) {
    const ph = sameTest('PH', readings, params)
    const t = sameTest('TEMP', readings, params)
    const factor = ammoniaFactor(ph ?? AMMONIA_BASE.ph, t ?? AMMONIA_BASE.tempC)
    const adjusted = Math.round(value * factor * 1000) / 1000
    const status = statusOf(adjusted, p.min, p.max)
    const zone: WaterZone = adjusted >= ZONE.NH3.danger ? 'danger' : isOff(status) ? 'act' : adjusted <= ZONE.NH3.good ? 'good' : 'watch'
    return {
      status,
      zone,
      ammonia: {
        read: value,
        adjusted,
        factor: Math.round(factor * 100) / 100,
        ph: ph ?? AMMONIA_BASE.ph,
        tempC: t ?? AMMONIA_BASE.tempC,
        phAssumed: ph == null,
        tempAssumed: t == null,
      },
    }
  }
  const status = statusOf(value, p.min, p.max)
  if (p.key === 'NO2' && isMgL(p.unit)) {
    const sal = sameTest('SAL', readings, params)
    const danger = value >= ZONE.NO2.danger && sal != null && sal < ZONE.NO2.lowSalinity
    const zone: WaterZone = danger ? 'danger' : isOff(status) ? 'act' : value <= ZONE.NO2.good ? 'good' : 'watch'
    return { status, zone, ammonia: null }
  }
  if (p.key === 'PH') {
    const zone: WaterZone = value <= ZONE.PH.dangerLow || value >= ZONE.PH.dangerHigh ? 'danger' : isOff(status) ? 'act' : 'good'
    return { status, zone, ammonia: null }
  }
  return { status, zone: null, ammonia: null }
}

// ── แสดงผล ──────────────────────────────────────────────────────────

/** หน่วยที่ชุดทดสอบใช้บ่อย (เลือกเป็นชิป หรือพิมพ์เอง) */
export const PARAM_UNITS = ['หยด', 'ppm', 'mg/L', 'ppt', 'dKH']

/** สีขวดให้เลือกตอนเพิ่มค่าที่วัดเอง */
export const BOTTLE_COLORS = ['#1976d2', '#0891b2', '#16a34a', '#65a30d', '#f59e0b', '#ea580c', '#dc2626', '#db2777', '#8b5cf6', '#6d28d9', '#6b7280', '#fafafa']

const ABBR: Record<string, string> = { TEMP: 'อุณหภูมิ', PH: 'pH', ALK: 'อัลคาไลน์', MG: 'Mg', CA: 'Ca', SAL: 'ความเค็ม', NH3: 'แอมโมเนีย', NO2: 'ไนไตรท์', K: 'K' }
const DEFAULT_NAME: Record<string, string> = {
  TEMP: 'อุณหภูมิ',
  PH: 'pH',
  ALK: 'อัลคาไลน์',
  MG: 'แมกนีเซียม',
  CA: 'แคลเซียม',
  SAL: 'ความเค็ม',
  NH3: 'แอมโมเนีย',
  NO2: 'ไนไตรท์',
  K: 'โพแทสเซียม',
}

/** ชื่อสั้นบนแถบสถานะ: "Mg ต่ำ" — เปลี่ยนชื่อเองแล้ว = ใช้ชื่อที่ตั้ง */
export const shortName = (p: { key: string | null; name: string }) => (p.key && DEFAULT_NAME[p.key] === p.name ? ABBR[p.key] : p.name)

/** ค่ามาตรฐาน (mg/L) โชว์เป็นตัวอย่างจางๆ ในช่องที่ว่าง — ตรงกับ backend services/water/defaults.ts (ค่าน้ำแบบใหม่ ดู targetHint) */
const TARGET_HINT: Record<string, { min: string; max: string }> = {
  PH: { min: '7.8', max: '8.2' },
  ALK: { min: '170', max: '240' },
  MG: { min: '1000', max: '1250' },
  CA: { min: '320', max: '440' },
  SAL: { min: '20', max: '25' },
  NH3: { min: '', max: '0.25' },
  NO2: { min: '', max: '1' },
  K: { min: '220', max: '300' },
}
const TARGET_HINT_V2: Record<string, { min: string; max: string }> = {
  ...TARGET_HINT,
  TEMP: { min: '26', max: '32' },
  PH: { min: '7.7', max: '8.3' },
  NH3: { min: '', max: '0.5' },
}
export const targetHint = (v2: boolean) => (v2 ? TARGET_HINT_V2 : TARGET_HINT)

/**
 * ชุดตรวจน้ำที่แนะนำ (การ์ดในหน้าน้ำ · ลูกค้าใหม่ไม่รู้จะเริ่มยังไง — ผู้ใช้ขอ 2026-11-28)
 * ยี่ห้อที่ผู้ใช้ใช้ประจำ: MONITOR Ca/Mg High Salinity · ตัวอื่นยังไม่ระบุยี่ห้อ = ลิงก์ค้นหาใน Shopee
 */
// ชุดตรวจที่แนะนำ (ทีมงานใช้ MONITOR ทุกค่า · ผู้ใช้ยืนยัน 2026-12-05) · q = คำค้นใน Shopee (ไม่ผูกร้าน)
// ใช้ทั้งหน้าต่างชุดตรวจในหน้าน้ำ และบทความ "ชุดตรวจน้ำที่ต้องมี" ในศูนย์การเรียนรู้
export const TEST_KITS: { what: string; kit: string; q: string }[] = [
  { what: 'อุณหภูมิ', kit: 'เทอร์โมมิเตอร์วัดน้ำ (แท่งแก้ว หรือดิจิทัลแบบมีสายจุ่มน้ำ)', q: 'เทอร์โมมิเตอร์ วัดอุณหภูมิน้ำ ตู้ปลา' },
  { what: 'ความเค็ม', kit: 'เครื่องวัดความเค็มแบบส่อง (รีแฟรกโตมิเตอร์) สเกล ppt', q: 'refractometer วัดความเค็ม' },
  { what: 'pH', kit: 'MONITOR pH 7.1-8.9 (เทียบสี ใช้กับน้ำเค็มได้)', q: 'ชุดเทส monitor ph' },
  { what: 'อัลคาไลน์', kit: 'MONITOR อัลคาไลน์ (KH)', q: 'ชุดเทส monitor อัลคาไลน์' },
  { what: 'แคลเซียม + แมกนีเซียม', kit: 'MONITOR Ca/Mg Test Kit High Salinity', q: 'ชุดเทส monitor ca mg' },
  { what: 'โพแทสเซียม', kit: 'MONITOR โพแทสเซียม (K)', q: 'ชุดเทส monitor โพแทสเซียม' },
  { what: 'แอมโมเนีย', kit: 'MONITOR NH3/NH4 0-10 ppm (เทียบสี)', q: 'ชุดเทส monitor แอมโมเนีย' },
  { what: 'ไนไตรท์', kit: 'MONITOR NO2 0-3 ppm (เทียบสี)', q: 'ชุดเทส monitor ไนไตรท์' },
]
export const kitSearchUrl = (q: string) => `https://shopee.co.th/search?keyword=${encodeURIComponent(q)}`

export const STATUS_TEXT: Record<WaterStatus, string> = { LOW: 'ต่ำ', HIGH: 'สูง', OK: 'ปกติ', NA: 'ยังไม่ตั้งเกณฑ์' }

// ── แสดงผลค่าน้ำแบบใหม่ ──
export const ZONE_TEXT: Record<WaterZone, string> = { good: 'ดี', watch: 'เฝ้าดู', act: 'ต้องแก้', danger: 'อันตราย' }
export const ZONE_COLOR: Record<WaterZone, string> = { good: '#22c55e', watch: '#eab308', act: '#f97316', danger: '#dc2626' }
export const ZONE_SEVERITY: Record<WaterZone, 'success' | 'info' | 'warn' | 'danger'> = { good: 'success', watch: 'info', act: 'warn', danger: 'danger' }

/** เฝ้าดู = บรรทัดเดียว ไม่เป็นงานค้าง (ข้อ 3.2) */
export const WATCH_TEXT = 'ลดอาหารรอบหน้าครึ่งหนึ่ง · วัดซ้ำใน 2 วัน'
/** อันตราย (แอมโมเนีย/ไนไตรท์) = ทำทันที (ข้อ 3.2) */
export const DANGER_STEPS = [
  'เปลี่ยนน้ำ 30-50% ทันที (น้ำใหม่ความเค็มและอุณหภูมิเท่าเดิม)',
  'งดอาหาร',
  'เช็คปั๊มและระบบกรอง ดูว่ามีปูตายค้างไหม',
  'วัดซ้ำหลังเปลี่ยนน้ำ',
]
/** มีกล่องแดงอันตรายเฉพาะแอมโมเนีย/ไนไตรท์ (pH อันตรายโชว์ป้ายสีแดงอย่างเดียว) */
export const DANGER_POPUP_KEYS = ['NH3', 'NO2']

/**
 * แถบสีตามการ์ด MONITOR (สีดึงจากรูปการ์ดจริงที่ผู้ใช้ส่ง 2026-12-05 · สีบนจอไม่ตรงการ์ด 100%)
 * pH 7.1-8.9 · แอมโมเนีย NH3/NH4 0-10 ppm · ไนไตรท์ NO2 0-3 ppm
 */
export const CARD_SWATCHES: Record<'PH' | 'NH3' | 'NO2', { v: number; c: string }[]> = {
  PH: [
    { v: 7.1, c: '#dcae23' },
    { v: 7.4, c: '#9aa431' },
    { v: 7.7, c: '#018d6c' },
    { v: 8.0, c: '#007389' },
    { v: 8.3, c: '#005da6' },
    { v: 8.6, c: '#002899' },
    { v: 8.9, c: '#000764' },
  ],
  NH3: [
    { v: 0, c: '#fed000' },
    { v: 0.25, c: '#f9d800' },
    { v: 0.5, c: '#e5e200' },
    { v: 1, c: '#aade22' },
    { v: 2, c: '#73d908' },
    { v: 3, c: '#00a802' },
    { v: 5, c: '#00721b' },
    { v: 10, c: '#014f17' },
  ],
  NO2: [
    { v: 0, c: '#e9d95f' },
    { v: 0.1, c: '#e8be2b' },
    { v: 0.25, c: '#f7a82d' },
    { v: 0.5, c: '#ef611b' },
    { v: 1, c: '#e42616' },
    { v: 3, c: '#880000' },
  ],
}
/** แถบสีของค่านี้ (เฉพาะแถวค่าเริ่มต้น · แอมโมเนีย/ไนไตรท์ต้องเป็น mg/L หรือ ppm · ฟาร์มนับหยดไม่มี) */
export function swatchesFor(p: { key: string | null; unit: string }) {
  if (p.key === 'PH') return CARD_SWATCHES.PH
  if ((p.key === 'NH3' || p.key === 'NO2') && isMgL(p.unit)) return CARD_SWATCHES[p.key]
  return null
}

/** ค่าแอมโมเนียที่ปรับแล้ว ปัด 2 ตำแหน่งให้อ่านง่าย (คิดเกณฑ์ใช้ 3 ตำแหน่ง) */
export const fmtAdj = (a: AmmoniaAdj) => fmtNum(Math.round(a.adjusted * 100) / 100)

/** "อ่านได้ 1 · pH 8.3 ทำให้เป็นพิษขึ้น 1.9 เท่า (เท่ากับ 1.88 ที่ pH 8.0)" */
export function ammoniaNote(a: AmmoniaAdj): string {
  const cond = `pH ${fmtNum(a.ph)}${a.tempAssumed || a.tempC === AMMONIA_BASE.tempC ? '' : ` น้ำ ${fmtNum(a.tempC)} °C`}`
  let text = `อ่านได้ ${fmtNum(a.read)}`
  if (a.factor >= 1.05) text += ` · ${cond} ทำให้เป็นพิษขึ้น ${a.factor.toFixed(1)} เท่า (เท่ากับ ${fmtAdj(a)} ที่ pH 8.0)`
  else if (a.factor <= 0.95) text += ` · ${cond} ทำให้เป็นพิษน้อยลง (เท่ากับ ${fmtAdj(a)} ที่ pH 8.0)`
  else text += ` ที่ ${cond}`
  const assumed = [a.phAssumed ? 'pH คิดที่ 8.0' : '', a.tempAssumed ? 'อุณหภูมิคิดที่ 28 °C' : ''].filter(Boolean)
  if (assumed.length) text += ` · ครั้งนี้ไม่ได้วัด ${assumed.join(' ')}`
  return text
}

export function rangeText(p: Pick<WaterParam, 'min' | 'max' | 'unit'>): string {
  const u = p.unit ? ` ${p.unit}` : ''
  if (p.min != null && p.max != null) return `${fmtNum(p.min)}-${fmtNum(p.max)}${u}`
  if (p.min != null) return `≥ ${fmtNum(p.min)}${u}`
  if (p.max != null) return `≤ ${fmtNum(p.max)}${u}`
  return 'ยังไม่ตั้งเกณฑ์'
}

export const hasTarget = (p: Pick<WaterParam, 'min' | 'max'>) => p.min != null || p.max != null

/** "Mg ต่ำ (22 หยด · เกณฑ์ 24–30)" */
export function offText(p: WaterParam, value: number, status: WaterStatus): string {
  return `${shortName(p)} ${STATUS_TEXT[status]} (${fmtNum(value)}${p.unit ? ` ${p.unit}` : ''} · เกณฑ์ ${rangeText({ ...p, unit: '' })})`
}

/** ข้อที่ยังต้องทำ — "วัดซ้ำพรุ่งนี้" เฉยๆ ไม่นับ (ไปอยู่ที่แจ้งเตือนแล้ว) · มีข้อความให้ทำก่อน = นับ */
export const isPending = (a: Pick<WaterAdvice, 'done' | 'action' | 'note'>) => !a.done && (a.action !== 'RETEST' || retestWithTodo(a))

// ── สีขวด (ฝาเข้ม + ฉลากโทนอ่อน) ──
function mix(hex: string, to: number, t: number): string {
  const n = parseInt(hex.slice(1), 16)
  const c = [(n >> 16) & 255, (n >> 8) & 255, n & 255].map((v) => Math.round(v + (to - v) * t))
  return `#${c.map((v) => v.toString(16).padStart(2, '0')).join('')}`
}
export function bottleShades(color: string) {
  const light = parseInt(color.slice(1, 3), 16) + parseInt(color.slice(3, 5), 16) + parseInt(color.slice(5, 7), 16) > 690
  return {
    body: color,
    label: light ? '#e7e9ec' : mix(color, 255, 0.85),
    accent: light ? '#6b7280' : mix(color, 0, 0.35),
    stroke: light ? '#8b93a1' : null,
  }
}

/**
 * สถานะน้ำแบบสั้น (แถบบนหน้ากล่องปู + การ์ดหน้าแรก): "✓ น้ำปกติ" / "⚠ Mg ต่ำ · pH สูง" — null = ระบบนี้ไม่ได้วัดค่าไหนเลย
 * setup = ยังตั้งไม่ครบ (ตั้งเกณฑ์ก่อน / ยังไม่เคยวัด) → โชว์ ⚠ สีเหลืองแบบเดียวกับป้ายนำทาง
 */
export type WaterView = { tone: 'ok' | 'warn' | 'muted' | 'setup'; icon: string; text: string; sub: string; to: string }
export function waterView(s: WaterSummary | null): WaterView | null {
  if (!s || !s.params) return null
  const rel = s.testedAt ? relDay(s.testedAt) : ''
  const when = !rel ? '' : rel === 'วันนี้' || rel === 'เมื่อวาน' ? `วัด${rel}` : `วัด ${rel}`
  if (s.missingTargets === s.params) return { tone: 'setup', icon: '⚠', text: 'ตั้งเกณฑ์ค่าน้ำก่อน', sub: 'แตะเพื่อตั้ง', to: '/water?action=targets' }
  if (!s.testedAt) return { tone: 'setup', icon: '⚠', text: 'ยังไม่เคยวัดค่าน้ำ', sub: 'บันทึกเลย', to: '/water?action=record' }
  if (s.off.length) return { tone: 'warn', icon: '⚠', text: s.off.map((o) => `${shortName(o)} ${o.danger ? 'อันตราย' : STATUS_TEXT[o.status]}`).join(' · '), sub: when, to: '/water' }
  return { tone: 'ok', icon: '✓', text: 'น้ำปกติ', sub: when, to: '/water' }
}
