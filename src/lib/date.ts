// ════════════════════════════════════════════════════════════════════
//  วันที่ภาษาไทยแบบ "มีชื่อวัน" ใช้ทั้งระบบ (ฟีดแบ็คข้อ 4.17)
//  ผู้ใช้จำเป็นวันจันทร์/อังคาร มากกว่าเลขวันที่ → โชว์ชื่อวันเสมอ + บอกระยะ (พรุ่งนี้ / 3 วันก่อน)
// ════════════════════════════════════════════════════════════════════

const DOW = ['อาทิตย์', 'จันทร์', 'อังคาร', 'พุธ', 'พฤหัสบดี', 'ศุกร์', 'เสาร์']
const DOW_SHORT = ['อา.', 'จ.', 'อ.', 'พ.', 'พฤ.', 'ศ.', 'ส.']
const MONTH = ['ม.ค.', 'ก.พ.', 'มี.ค.', 'เม.ย.', 'พ.ค.', 'มิ.ย.', 'ก.ค.', 'ส.ค.', 'ก.ย.', 'ต.ค.', 'พ.ย.', 'ธ.ค.']

export type DateLike = Date | string | number | null | undefined

const toDate = (d: DateLike): Date | null => {
  if (d == null || d === '') return null
  const x = d instanceof Date ? d : new Date(d)
  return Number.isNaN(+x) ? null : x
}
const yy = (d: Date) => String((d.getFullYear() + 543) % 100).padStart(2, '0')

/** "จ. 20 ต.ค. 69" */
export function fmtDayShort(d: DateLike): string {
  const x = toDate(d)
  return x ? `${DOW_SHORT[x.getDay()]} ${x.getDate()} ${MONTH[x.getMonth()]} ${yy(x)}` : '-'
}

/** "วันจันทร์ที่ 20 ต.ค. 69" */
export function fmtDayLong(d: DateLike): string {
  const x = toDate(d)
  return x ? `วัน${DOW[x.getDay()]}ที่ ${x.getDate()} ${MONTH[x.getMonth()]} ${yy(x)}` : '-'
}

/** "20:00 น." */
export function fmtTime(d: DateLike): string {
  const x = toDate(d)
  return x ? `${String(x.getHours()).padStart(2, '0')}:${String(x.getMinutes()).padStart(2, '0')} น.` : ''
}

const startOfDay = (d: Date) => new Date(d.getFullYear(), d.getMonth(), d.getDate())

/** จำนวนวันจากวันนี้ นับตามวันปฏิทิน (ไม่ใช่ 24 ชม.) — บวก = อนาคต */
export function dayOffset(d: DateLike, now = new Date()): number | null {
  const x = toDate(d)
  if (!x) return null
  return Math.round((+startOfDay(x) - +startOfDay(now)) / 86_400_000)
}

/** "วันนี้" · "พรุ่งนี้" · "เมื่อวาน" · "อีก 3 วัน" · "3 วันก่อน" */
export function relDay(d: DateLike, now = new Date()): string {
  const n = dayOffset(d, now)
  if (n == null) return ''
  if (n === 0) return 'วันนี้'
  if (n === 1) return 'พรุ่งนี้'
  if (n === -1) return 'เมื่อวาน'
  return n > 0 ? `อีก ${n} วัน` : `${-n} วันก่อน`
}

/** "วันจันทร์ที่ 20 ต.ค. 69 (พรุ่งนี้)" */
export function fmtDayWithRel(d: DateLike): string {
  if (!toDate(d)) return '-'
  const rel = relDay(d)
  return `${fmtDayLong(d)}${rel ? ` (${rel})` : ''}`
}
