/** จัดรูปแบบเงินบาท */
export function baht(n: number | null | undefined): string {
  if (n == null) return '—'
  return n.toLocaleString('th-TH', { style: 'currency', currency: 'THB', maximumFractionDigits: 2 })
}

/** จัดรูปแบบตัวเลขทั่วไป */
export function num(n: number | null | undefined, suffix = ''): string {
  if (n == null) return '—'
  return n.toLocaleString('th-TH') + suffix
}

/** แปลงค่าจาก input number → number | null (ช่องว่าง '' / NaN → null)
 *  จำเป็นเพราะ v-model.number เมื่อช่องว่างจะคืน '' (string) ทำให้ backend zod ฟ้อง */
export function numOrNull(v: unknown): number | null {
  if (v === '' || v == null) return null
  const n = Number(v)
  return Number.isNaN(n) ? null : n
}

/** วันที่แบบไทยสั้น */
export function shortDate(iso: string | null | undefined): string {
  if (!iso) return '—'
  return new Date(iso).toLocaleDateString('th-TH', { day: 'numeric', month: 'short', year: '2-digit' })
}

// ── ไซส์ปู ── (ขีด = 100 กรัม; "X ตัวโล" = จำนวนปูที่รวมกันได้ 1 กก.)
/** น้ำหนัก (กรัม) → ขีด (number | null) */
export function toKhit(weightG: number | null | undefined): number | null {
  if (weightG == null || weightG <= 0) return null
  return Math.round((weightG / 100) * 10) / 10 // ปัดทศนิยม 1 ตำแหน่ง
}

/** น้ำหนัก (กรัม) → ป้ายไซส์สั้น เช่น "2 ขีด" (— ถ้าไม่มีน้ำหนัก) */
export function khitLabel(weightG: number | null | undefined): string {
  const k = toKhit(weightG)
  return k == null ? '—' : `${k} ขีด`
}

/** น้ำหนัก (กรัม) → ป้ายสั้นเป็นกรัม เช่น "450 กรัม" (— ถ้าไม่มีน้ำหนัก) */
export function gramLabel(weightG: number | null | undefined): string {
  if (weightG == null || weightG <= 0) return '—'
  return `${Math.round(weightG)} กรัม`
}
