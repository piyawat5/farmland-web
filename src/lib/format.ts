import type { WeightUnit } from '@/api/types'

// ── น้ำหนัก: เก็บเป็นกรัมเสมอ แสดงตามหน่วยที่ผู้ใช้เลือก (1 ขีด = 100 กรัม) ──

export const WEIGHT_UNITS: { value: WeightUnit; label: string }[] = [
  { value: 'KHIT', label: 'ขีด' },
  { value: 'GRAM', label: 'กรัม' },
]

/** กรัม → ตัวเลขในหน่วยที่เลือก */
export const fromGrams = (g: number, unit: WeightUnit) => (unit === 'KHIT' ? g / 100 : g)
/** ตัวเลขในหน่วยที่เลือก → กรัม */
export const toGrams = (v: number, unit: WeightUnit) => Math.round((unit === 'KHIT' ? v * 100 : v) * 100) / 100

/** "1.5 ขีด" / "150 ก." */
export function fmtWeight(g: number | null | undefined, unit: WeightUnit): string {
  if (g == null) return '-'
  const v = fromGrams(g, unit)
  if (unit === 'KHIT') return `${v.toLocaleString('th-TH', { maximumFractionDigits: 1 })} ขีด`
  return `${Math.round(v).toLocaleString('th-TH')} ก.`
}

// ── เงิน ──
export function fmtBaht(n: number | null | undefined): string {
  if (n == null) return '-'
  const satang = Math.round(n * 100) % 100 !== 0
  return `฿${n.toLocaleString('th-TH', { minimumFractionDigits: satang ? 2 : 0, maximumFractionDigits: 2 })}`
}
