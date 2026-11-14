import type { FeedPattern } from '@/api/types'
import { addDays, parseYmd, startOfDay, ymd } from './schedule'

// ════════════════════════════════════════════════════════════════════
//  วงรอบให้อาหาร "ให้ N วัน เว้น M วัน" + อาหารของวัน
//  สำเนาของ backend lib/feedingCycle.ts + services/feed/plan.service.ts (dayPlan) — แก้กติกาต้องแก้คู่กัน
//  ใช้ใน demo (api/mock/feed.ts) และพรีวิวในหน้าตั้งแผน
// ════════════════════════════════════════════════════════════════════

export type CyclePlan = {
  onDays: number
  offDays: number
  /** "YYYY-MM-DD" หรือ Date */
  anchorDate: string | Date
  timeOfDay: string
  pattern: FeedPattern
  itemId: number | null
  altItemId: number | null
}

const anchorOf = (p: CyclePlan) => (typeof p.anchorDate === 'string' ? parseYmd(p.anchorDate.slice(0, 10)) : startOfDay(p.anchorDate))
const diffDays = (a: Date, b: Date) => Math.round((+startOfDay(a) - +startOfDay(b)) / 86_400_000)

export function isFeedDay(p: CyclePlan, day: Date): boolean {
  const cycle = p.onDays + p.offDays
  if (p.onDays <= 0 || cycle <= 0) return false
  if (p.offDays <= 0) return true
  const pos = ((diffDays(day, anchorOf(p)) % cycle) + cycle) % cycle
  return pos < p.onDays
}

/** ลำดับที่ของวันให้อาหารนับจาก anchor (ใช้สลับอาหาร) */
export function feedIndex(p: CyclePlan, day: Date): number {
  const cycle = Math.max(1, p.onDays + p.offDays)
  const diff = diffDays(day, anchorOf(p))
  const full = Math.floor(diff / cycle)
  return full * p.onDays + Math.min(diff - full * cycle, p.onDays)
}

export function feedTimeOn(p: Pick<CyclePlan, 'timeOfDay'>, day: Date): Date {
  const [h, m] = p.timeOfDay.split(':').map((v) => parseInt(v, 10))
  const d = startOfDay(day)
  d.setHours(h || 0, m || 0, 0, 0)
  return d
}

export type DayOverride = { skip: boolean; itemId: number | null }

export function dayPlan(p: CyclePlan, overrides: Map<string, DayOverride>, day: Date) {
  const date = ymd(day)
  const o = overrides.get(date)
  const feed = isFeedDay(p, day)
  let itemId = p.itemId
  if (p.pattern === 'ALTERNATE' && p.altItemId) itemId = ((feedIndex(p, day) % 2) + 2) % 2 === 0 ? p.itemId : p.altItemId
  if (o?.itemId) itemId = o.itemId
  return { date, feed, skip: feed && !!o?.skip, itemId, override: !!o }
}

export { addDays, startOfDay, ymd }
