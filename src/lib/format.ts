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
