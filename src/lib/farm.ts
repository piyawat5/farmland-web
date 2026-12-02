import type { BoxSide, CrabGrade, CrabSex, CrabType, SystemLayout } from '@/api/types'
import { dayOffset, type DateLike } from './date'

// ════════════════════════════════════════════════════════════════════
//  ตัวช่วยกลางของฟาร์ม — ใช้ทั้งหน้าเว็บและ demo (mock) ให้ตรงกับ backend
// ════════════════════════════════════════════════════════════════════

export const CRAB_TYPES: { value: CrabType; label: string; short: string; color: string }[] = [
  { value: 'EGG', label: 'ปูไข่', short: 'ไข่', color: '#f97316' },
  { value: 'MEAT', label: 'ปูเนื้อ', short: 'เนื้อ', color: '#0ea5e9' },
  { value: 'SOFT', label: 'ปูนิ่ม', short: 'นิ่ม', color: '#a855f7' },
]
export const crabTypeOf = (t: CrabType) => CRAB_TYPES.find((x) => x.value === t) ?? CRAB_TYPES[0]

/** ป้ายของช่อง % — ปูไข่ = % ไข่, ปูเนื้อ = % เนื้อ, ปูนิ่ม = ไม่มี */
export const pctLabel = (t: CrabType): string | null => (t === 'EGG' ? 'ไข่' : t === 'MEAT' ? 'เนื้อ' : null)

export const CRAB_SEXES: { value: CrabSex; label: string }[] = [
  { value: 'FEMALE', label: 'เมีย' },
  { value: 'MALE', label: 'ผู้' },
  { value: 'INTERSEX', label: 'กะเทย' },
]
export const CRAB_GRADES: { value: CrabGrade; label: string }[] = [
  { value: 'A', label: 'A สมบูรณ์' },
  { value: 'B', label: 'B ไม่สมบูรณ์' },
]
/** เพศที่มักคู่กับชนิด (ปูไข่ = เมีย, ปูเนื้อ = ผู้) — ใช้เดาค่าเริ่มต้นให้ */
export const defaultSexFor = (t: CrabType): CrabSex | null => (t === 'EGG' ? 'FEMALE' : t === 'MEAT' ? 'MALE' : null)

export const LAYOUTS: { value: SystemLayout; label: string; hint: string }[] = [
  { value: 'CONDO_SINGLE', label: 'ปูคอนโด ด้านเดียว', hint: 'ชั้นวางกล่องหันหน้าทางเดียว' },
  { value: 'CONDO_DOUBLE', label: 'ปูคอนโด หน้า-หลัง', hint: 'กล่องหันหลังชนกัน มีด้านหน้าและด้านหลัง' },
  { value: 'BASKET', label: 'ตะกร้าดำ', hint: 'วางตะกร้าเรียงเป็นแถว' },
]
export const layoutOf = (l: SystemLayout) => LAYOUTS.find((x) => x.value === l) ?? LAYOUTS[0]

export const SIDE_LABEL: Record<BoxSide, string> = { FRONT: 'ด้านหน้า', BACK: 'ด้านหลัง' }
export const SIDE_OPTIONS: { label: string; value: BoxSide }[] = [
  { label: 'ด้านหน้า', value: 'FRONT' },
  { label: 'ด้านหลัง', value: 'BACK' },
]

/** 0 → A, 25 → Z, 26 → AA (ตรงกับ backend) */
export function rowLetter(i: number): string {
  let n = i
  let s = ''
  do {
    s = String.fromCharCode(65 + (n % 26)) + s
    n = Math.floor(n / 26) - 1
  } while (n >= 0)
  return s
}
export const boxCode = (row: number, col: number) => `${rowLetter(row)}${col + 1}`

/**
 * รหัสกล่องตามด้าน (สำเนา backend system.service sideBoxCode — แก้คู่กัน)
 * คอนโดหน้า-หลัง: ด้านหลังต่อตัวอักษรจากด้านหน้า (หน้า 4 ชั้น A-D → หลัง E-H) รหัสไม่ซ้ำทั้งระบบ
 */
export const sideBoxCode = (side: BoxSide, rows: number, row: number, col: number) => boxCode(side === 'BACK' ? rows + row : row, col)

/** ขนาดผัง: ทุกชั้นเท่ากัน (rows × cols) หรือแต่ละชั้นไม่เท่ากัน (rowCols เช่น [9,8,8] · กล่องที่ขาดอยู่ด้านขวา) */
export interface GridShape {
  rows: number
  cols: number
  rowCols: number[] | null
}

/**
 * ทำให้เป็นรูปเดียวกันเสมอ (สำเนา backend system.service normShape — แก้คู่กัน)
 * มี rowCols = rows/cols คิดจาก array (cols = ชั้นที่ยาวสุด) · ทุกชั้นเท่ากัน = rowCols null
 */
export function normShape(rows: number, cols: number, rowCols?: number[] | null): GridShape {
  if (rowCols?.length) {
    const max = Math.max(...rowCols)
    return { rows: rowCols.length, cols: max, rowCols: rowCols.every((n) => n === max) ? null : [...rowCols] }
  }
  return { rows, cols, rowCols: null }
}

/** จำนวนกล่องในชั้นนั้น */
export const colsOfRow = (s: GridShape, row: number) => s.rowCols?.[row] ?? s.cols

/** "E12" → "E" */
export const rowOfCode = (code: string) => code.replace(/\d+$/, '')

/** ชื่อกล่องที่โชว์ = รหัส (ไม่ซ้ำทั้งระบบแล้ว ไม่ต้องเติม "หน้า/หลัง") — ตรงกับชื่อเริ่มต้นของปูที่ backend ตั้งให้ */
export function boxLabel(_layout: SystemLayout, _side: BoxSide, code: string): string {
  return code
}

/** "A-D" ของกล่องชุดหนึ่ง (ใช้บอกช่วงแถวของแต่ละด้าน) */
export function rowRange(boxes: { row: number; code: string }[]): string {
  if (!boxes.length) return ''
  const sorted = [...boxes].sort((a, b) => a.row - b.row)
  const a = rowOfCode(sorted[0].code)
  const b = rowOfCode(sorted[sorted.length - 1].code)
  return a === b ? a : `${a}-${b}`
}

/** รอบเช็คเนื้อ/ไข่ค่าเริ่มต้น — ของจริงอ่านจากแจ้งเตือน "เช็คเนื้อ/ไข่ปู" (SystemGrid.checkEveryDays) */
export const CHECK_DUE_DAYS = 21

/** อยู่ในฟาร์มมากี่วัน (นับจากวันรับเข้าล็อต — ข้อ 4.6.12) */
export function daysInFarm(receivedAt: DateLike): number {
  return Math.max(0, -(dayOffset(receivedAt) ?? 0))
}

/**
 * ถึงรอบเช็คหรือยัง (นับจากเช็คล่าสุด ไม่เคยเช็ค = นับจากวันรับเข้า)
 * everyDays = รอบจากแจ้งเตือน "เช็คเนื้อ/ไข่ปู" · null = ผู้ใช้ปิดเรื่องนี้ไว้ → ไม่ขึ้น ⚠
 */
export function isCheckDue(c: { lastCheckedAt: string | null; lot: { receivedAt: string } }, everyDays: number | null = CHECK_DUE_DAYS): boolean {
  if (everyDays == null) return false
  const since = -(dayOffset(c.lastCheckedAt ?? c.lot.receivedAt) ?? 0)
  return since >= everyDays
}

/** สีเคเบิ้ลไทล์ (แยกปูหลายตัวในกล่องเดียว) */
export const TIE_COLORS: { value: string; label: string }[] = [
  { value: '#ef4444', label: 'แดง' },
  { value: '#f97316', label: 'ส้ม' },
  { value: '#eab308', label: 'เหลือง' },
  { value: '#22c55e', label: 'เขียว' },
  { value: '#0ea5e9', label: 'ฟ้า' },
  { value: '#2563eb', label: 'น้ำเงิน' },
  { value: '#a855f7', label: 'ม่วง' },
  { value: '#ec4899', label: 'ชมพู' },
  { value: '#f8fafc', label: 'ขาว' },
  { value: '#111827', label: 'ดำ' },
]
export const tieLabel = (hex: string | null) => TIE_COLORS.find((t) => t.value === hex)?.label ?? null

const round2 = (n: number) => Math.round(n * 100) / 100

/** แบ่งยอดตามน้ำหนัก (เหมือน backend) — ใช้ใน demo */
export function splitByWeight(total: number, weights: (number | null)[]): number[] {
  const n = weights.length
  if (!n) return []
  const useWeight = weights.every((w) => w != null && w > 0)
  const basis = useWeight ? (weights as number[]) : weights.map(() => 1)
  const sum = basis.reduce((a, b) => a + b, 0)
  const out = basis.map((w) => round2((total * w) / sum))
  out[n - 1] = round2(out[n - 1] + round2(total - out.reduce((a, b) => a + b, 0)))
  return out
}
