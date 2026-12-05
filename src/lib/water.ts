import type { WaterAdvice, WaterParam, WaterStatus, WaterSummary } from '@/api/types'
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

// ── แสดงผล ──────────────────────────────────────────────────────────

/** หน่วยที่ชุดทดสอบใช้บ่อย (เลือกเป็นชิป หรือพิมพ์เอง) */
export const PARAM_UNITS = ['หยด', 'ppm', 'mg/L', 'ppt', 'dKH']

/** สีขวดให้เลือกตอนเพิ่มค่าที่วัดเอง */
export const BOTTLE_COLORS = ['#1976d2', '#0891b2', '#16a34a', '#65a30d', '#f59e0b', '#ea580c', '#dc2626', '#db2777', '#8b5cf6', '#6d28d9', '#6b7280', '#fafafa']

const ABBR: Record<string, string> = { PH: 'pH', ALK: 'อัลคาไลน์', MG: 'Mg', CA: 'Ca', SAL: 'ความเค็ม', NH3: 'แอมโมเนีย', NO2: 'ไนไตรท์', K: 'K' }
const DEFAULT_NAME: Record<string, string> = {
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

/** ค่ามาตรฐาน (mg/L) โชว์เป็นตัวอย่างจางๆ ในช่องที่ว่าง — ตรงกับ backend services/water/defaults.ts */
export const TARGET_HINT: Record<string, { min: string; max: string }> = {
  PH: { min: '7.8', max: '8.2' },
  ALK: { min: '170', max: '240' },
  MG: { min: '1000', max: '1250' },
  CA: { min: '320', max: '440' },
  SAL: { min: '20', max: '25' },
  NH3: { min: '', max: '0.25' },
  NO2: { min: '', max: '1' },
  K: { min: '220', max: '300' },
}

/**
 * ชุดตรวจน้ำที่แนะนำ (การ์ดในหน้าน้ำ · ลูกค้าใหม่ไม่รู้จะเริ่มยังไง — ผู้ใช้ขอ 2026-11-28)
 * ยี่ห้อที่ผู้ใช้ใช้ประจำ: MONITOR Ca/Mg High Salinity · ตัวอื่นยังไม่ระบุยี่ห้อ = ลิงก์ค้นหาใน Shopee
 */
// ชุดตรวจที่แนะนำ (ทีมงานใช้ MONITOR ทุกค่า · ผู้ใช้ยืนยัน 2026-12-05) · q = คำค้นใน Shopee (ไม่ผูกร้าน)
// ใช้ทั้งหน้าต่างชุดตรวจในหน้าน้ำ และบทความ "ชุดตรวจน้ำที่ต้องมี" ในศูนย์การเรียนรู้
export const TEST_KITS: { what: string; kit: string; q: string }[] = [
  { what: 'ความเค็ม', kit: 'เครื่องวัดความเค็มแบบส่อง (รีแฟรกโตมิเตอร์) สเกล ppt', q: 'refractometer วัดความเค็ม' },
  { what: 'pH', kit: 'MONITOR pH 7.1-8.9 (เทียบสี ใช้กับน้ำเค็มได้)', q: 'ชุดเทส monitor ph' },
  { what: 'อัลคาไลน์', kit: 'MONITOR อัลคาไลน์ (KH)', q: 'ชุดเทส monitor อัลคาไลน์' },
  { what: 'แคลเซียม + แมกนีเซียม', kit: 'MONITOR Ca/Mg Test Kit High Salinity', q: 'ชุดเทส monitor ca mg' },
  { what: 'โพแทสเซียม', kit: 'MONITOR โพแทสเซียม (K)', q: 'ชุดเทส monitor โพแทสเซียม' },
  { what: 'แอมโมเนีย', kit: 'MONITOR NH3/NH4 0-10 ppm (เทียบสี)', q: 'ชุดเทส monitor แอมโมเนีย' },
  { what: 'ไนไตรท์', kit: 'MONITOR NO2 0-3 ppm (เทียบสี)', q: 'ชุดเทส monitor ไนไตรท์' },
]
export const kitSearchUrl = (q: string) => `https://shopee.co.th/search?keyword=${encodeURIComponent(q)}`

/**
 * แอมโมเนียเป็นพิษขึ้นกี่เท่า เทียบกับอ่านค่าเดียวกันที่ pH 8.0 น้ำ 28 °C (docs/beginner-plan.md ข้อ 3.1)
 * ชุดตรวจวัดแอมโมเนียรวม · ส่วนที่เป็นพิษ (NH3) = 1 / (1 + 10^(pKa - pH))
 * pKa = 0.09018 + 2729.92 / (°C + 273.15) + 0.027 (ปรับน้ำกร่อย 20-25 ppt)
 * ⚠️ L2 จะมีสำเนาที่ backend lib/water.ts ต้องแก้คู่กัน
 */
export function ammoniaFactor(ph: number, tempC = 28): number {
  const frac = (p: number, t: number) => 1 / (1 + 10 ** (0.09018 + 2729.92 / (t + 273.15) + 0.027 - p))
  return frac(ph, tempC) / frac(8, 28)
}

export const STATUS_TEXT: Record<WaterStatus, string> = { LOW: 'ต่ำ', HIGH: 'สูง', OK: 'ปกติ', NA: 'ยังไม่ตั้งเกณฑ์' }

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
  if (s.off.length) return { tone: 'warn', icon: '⚠', text: s.off.map((o) => `${shortName(o)} ${STATUS_TEXT[o.status]}`).join(' · '), sub: when, to: '/water' }
  return { tone: 'ok', icon: '✓', text: 'น้ำปกติ', sub: when, to: '/water' }
}
