import type { RepeatType } from '@/api/types'

// ════════════════════════════════════════════════════════════════════
//  คำนวณรอบแจ้งเตือน — สำเนาของ backend services/reminders/schedule.ts (กติกาต้องตรงกัน)
//  ใช้ใน demo (api/mock/reminders.ts) และพรีวิว "รอบถัดไป" ในหน้าตั้งค่าเตือน
//  หลัก: รอบถัดไปนับจาก "วันที่ทำจริง"
// ════════════════════════════════════════════════════════════════════

export type ScheduleRule = {
  repeat: RepeatType
  everyDays: number | null
  /** 0 = อาทิตย์ */
  weekdays: number[]
  timeOfDay: string
}

export const startOfDay = (d: Date) => new Date(d.getFullYear(), d.getMonth(), d.getDate())
export const endOfDay = (d: Date) => new Date(d.getFullYear(), d.getMonth(), d.getDate(), 23, 59, 59, 999)
export function addDays(d: Date, n: number): Date {
  const x = new Date(d.getTime())
  x.setDate(x.getDate() + n)
  return x
}
export function atTime(day: Date, hhmm: string): Date {
  const [h, m] = hhmm.split(':').map((v) => parseInt(v, 10))
  const x = new Date(day.getTime())
  x.setHours(h || 0, m || 0, 0, 0)
  return x
}
export const dayDiff = (a: Date, b: Date) => Math.round((+startOfDay(b) - +startOfDay(a)) / 86_400_000)

/** "YYYY-MM-DD" ของวันไทย (ห้ามใช้ toISOString — เป็น UTC) */
export const ymd = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
export function parseYmd(s: string): Date {
  const [y, m, d] = s.split('-').map((v) => parseInt(v, 10))
  return new Date(y, (m || 1) - 1, d || 1)
}

function nextWeekdayOnOrAfter(from: Date, days: number[]): Date | null {
  if (!days.length) return null
  let d = startOfDay(from)
  for (let i = 0; i < 7; i++) {
    if (days.includes(d.getDay())) return d
    d = addDays(d, 1)
  }
  return null
}

export const isTimeBased = (r: { repeat: RepeatType }) => r.repeat === 'EVERY_DAYS' || r.repeat === 'WEEKDAYS' || r.repeat === 'ONCE'

/** รอบแรกนับจากตอนนี้: วันนี้ถ้ายังไม่เลยเวลา ไม่งั้นรอบถัดไปที่ตรงกฎ */
export function firstDueFrom(rule: ScheduleRule, now: Date): Date | null {
  if (rule.repeat === 'EVERY_DAYS') {
    const today = atTime(now, rule.timeOfDay)
    return today > now ? today : atTime(addDays(now, 1), rule.timeOfDay)
  }
  if (rule.repeat === 'WEEKDAYS') {
    let d = nextWeekdayOnOrAfter(now, rule.weekdays)
    if (!d) return null
    if (atTime(d, rule.timeOfDay) <= now) d = nextWeekdayOnOrAfter(addDays(d, 1), rule.weekdays)
    return d ? atTime(d, rule.timeOfDay) : null
  }
  return null
}

/** รอบแรกเมื่อเลือก "เริ่มวัน" เอง */
export function firstDueOn(rule: ScheduleRule, startDay: Date): Date | null {
  if (rule.repeat === 'EVERY_DAYS' || rule.repeat === 'ONCE') return atTime(startDay, rule.timeOfDay)
  if (rule.repeat === 'WEEKDAYS') {
    const d = nextWeekdayOnOrAfter(startDay, rule.weekdays)
    return d ? atTime(d, rule.timeOfDay) : null
  }
  return null
}

/** รอบถัดไปหลังทำเสร็จ/ข้ามเมื่อ `at` */
export function nextDueAfter(rule: ScheduleRule, at: Date): Date | null {
  if (rule.repeat === 'EVERY_DAYS') return atTime(addDays(startOfDay(at), Math.max(1, rule.everyDays ?? 1)), rule.timeOfDay)
  if (rule.repeat === 'WEEKDAYS') {
    const d = nextWeekdayOnOrAfter(addDays(startOfDay(at), 1), rule.weekdays)
    return d ? atTime(d, rule.timeOfDay) : null
  }
  return null
}

/** รอบที่คาดว่าจะเกิดในช่วง [from, to] (สมมติว่าทำตรงเวลาทุกรอบ) */
export function projectDues(rule: ScheduleRule, start: Date | null, from: Date, to: Date, max = 62): Date[] {
  const out: Date[] = []
  let cur = start
  let guard = 0
  while (cur && cur <= to && out.length < max && guard++ < 400) {
    if (cur >= from) out.push(cur)
    if (rule.repeat === 'ONCE') break
    cur = nextDueAfter(rule, cur)
  }
  return out
}
