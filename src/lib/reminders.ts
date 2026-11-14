import type { Priority, ReminderKind, ReminderRule, ReminderTask, RepeatType } from '@/api/types'
import { fmtDayShort, fmtTime } from './date'

// ════════════════════════════════════════════════════════════════════
//  ข้อความ/สี/ตัวเลือกของหน้าแจ้งเตือน — ใช้ร่วม หน้าแจ้งเตือน · ป๊อปอัปด่วน · การ์ดหน้าแรก
// ════════════════════════════════════════════════════════════════════

export const PRIORITIES: { value: Priority; label: string; emoji: string; color: string; hint: string }[] = [
  { value: 'HIGH', label: 'ด่วนมาก', emoji: '🔴', color: '#ef4444', hint: 'เด้งเตือนทุก 1 ชม. จนกว่าจะทำ' },
  { value: 'MEDIUM', label: 'ปานกลาง', emoji: '🟠', color: '#f59e0b', hint: 'ขึ้นในหน้าวันนี้ + อีเมล' },
  { value: 'LOW', label: 'ทั่วไป', emoji: '🟢', color: '#22c55e', hint: 'ขึ้นในหน้าวันนี้ + อีเมล' },
]
export const priorityOf = (p: Priority) => PRIORITIES.find((x) => x.value === p) ?? PRIORITIES[1]

/** ปุ่มวันในสัปดาห์ (เริ่มวันจันทร์ ตามที่คนไทยนับสัปดาห์งาน) */
export const WEEKDAY_CHIPS: { value: number; label: string }[] = [
  { value: 1, label: 'จ.' },
  { value: 2, label: 'อ.' },
  { value: 3, label: 'พ.' },
  { value: 4, label: 'พฤ.' },
  { value: 5, label: 'ศ.' },
  { value: 6, label: 'ส.' },
  { value: 0, label: 'อา.' },
]
const DOW_SHORT = ['อา.', 'จ.', 'อ.', 'พ.', 'พฤ.', 'ศ.', 'ส.']
const DOW_LONG = ['อาทิตย์', 'จันทร์', 'อังคาร', 'พุธ', 'พฤหัสบดี', 'ศุกร์', 'เสาร์']

export const TIME_CHIPS = ['06:00', '08:00', '12:00', '16:00', '18:00', '20:00']
export const DAY_CHIPS = [1, 2, 3, 4, 5, 7, 14, 21, 30]
export const ICONS = ['🔔', '🫧', '🧹', '🔄', '🔧', '🌡️', '🛒', '💊', '🧂', '🪣', '⚡', '📦', '🐟', '🦐']

/** ชั่วโมงส่งอีเมลให้เลือก (กลางคืนไม่มีให้เลือก) */
export const EMAIL_HOUR_CHIPS = [6, 7, 8, 9, 10, 11, 12, 13, 14, 15, 16, 17, 18, 19, 20, 21]

/** แบบสำเร็จรูปตอน "+ เตือนเรื่องใหม่" */
export const TEMPLATES: { title: string; icon: string; repeat: Exclude<RepeatType, 'FEEDING_PLAN'>; everyDays?: number; priority: Priority; label?: string }[] = [
  { title: 'ล้างกรองหยาบ', icon: '🫧', repeat: 'EVERY_DAYS', everyDays: 7, priority: 'MEDIUM' },
  { title: 'เก็บเศษอาหาร', icon: '🧹', repeat: 'EVERY_DAYS', everyDays: 1, priority: 'MEDIUM' },
  { title: 'เปลี่ยนน้ำบางส่วน', icon: '🔄', repeat: 'EVERY_DAYS', everyDays: 14, priority: 'MEDIUM' },
  { title: 'ล้างปั๊ม/ท่อ', icon: '🔧', repeat: 'EVERY_DAYS', everyDays: 30, priority: 'LOW' },
  { title: 'เช็คอุณหภูมิน้ำ', icon: '🌡️', repeat: 'EVERY_DAYS', everyDays: 1, priority: 'LOW' },
  { title: 'ซื้อของเข้าฟาร์ม', icon: '🛒', repeat: 'ONCE', priority: 'MEDIUM' },
  { title: '', icon: '🔔', repeat: 'EVERY_DAYS', everyDays: 3, priority: 'MEDIUM', label: 'เรื่องอื่นๆ' },
]

type RuleLike = Pick<ReminderRule, 'kind' | 'repeat' | 'everyDays' | 'weekdays' | 'timeOfDay' | 'nextDueAt'>

/** "ทุก 4 วัน" · "ทุก จ. พฤ." · "ครั้งเดียว ศ. 21 พ.ย. 69" · "ตามแผนให้อาหาร" */
export function repeatLabel(r: RuleLike): string {
  if (r.kind === 'CRAB_CHECK') return `เช็คปูแต่ละตัวทุก ${r.everyDays ?? 21} วัน`
  switch (r.repeat) {
    case 'EVERY_DAYS':
      return r.everyDays === 1 ? 'ทุกวัน' : `ทุก ${r.everyDays} วัน`
    case 'WEEKDAYS': {
      const days = [...r.weekdays].sort((a, b) => ((a + 6) % 7) - ((b + 6) % 7))
      if (days.length === 7) return 'ทุกวัน'
      if (days.length === 1) return `ทุกวัน${DOW_LONG[days[0]]}`
      return `ทุก ${days.map((d) => DOW_SHORT[d]).join(' ')}`
    }
    case 'ONCE':
      return r.nextDueAt ? `ครั้งเดียว ${fmtDayShort(r.nextDueAt)}` : 'ครั้งเดียว (เสร็จแล้ว)'
    case 'FEEDING_PLAN':
      return 'ตามแผนให้อาหาร'
  }
}

/** "ทุก 4 วัน · 08:00 น." */
export function scheduleLine(r: RuleLike): string {
  if (r.kind === 'CRAB_CHECK' || r.repeat === 'FEEDING_PLAN') return repeatLabel(r)
  return `${repeatLabel(r)} · ${r.timeOfDay} น.`
}

/** ป้ายเวลาของงาน: เลยมา 2 วัน / ถึงเวลาแล้ว / วันนี้ 20:00 น. */
export function dueLabel(t: Pick<ReminderTask, 'overdueDays' | 'isDue' | 'dueAt'>): { text: string; tone: 'late' | 'now' | 'later' } {
  if (t.overdueDays > 0) return { text: `เลยมา ${t.overdueDays} วัน`, tone: 'late' }
  if (t.isDue) return { text: 'ถึงเวลาแล้ว', tone: 'now' }
  return { text: `วันนี้ ${fmtTime(t.dueAt)}`, tone: 'later' }
}

/** ปุ่ม "ทำเลย" พาไปหน้าที่ต้องบันทึก — null = ไม่มีหน้าให้ไป (กดเสร็จแล้วอย่างเดียว) */
export function kindAction(kind: ReminderKind): { label: string; to: string } | null {
  switch (kind) {
    case 'CRAB_CHECK':
      return { label: 'ไปเช็คปู', to: '/crabs' }
    case 'LOT_COST':
      return { label: 'ใส่ราคา', to: '/crabs?action=lots' }
    case 'FEEDING':
      return { label: 'ไปให้อาหาร', to: '/crabs?action=feed' }
    case 'FEED_LOW':
      return { label: 'ซื้อเพิ่ม', to: '/feed' }
    // วัดค่าน้ำ (P5) จะพาไปหน้าน้ำเมื่อหน้านั้นพร้อม
    default:
      return null
  }
}

/** ข้อความเรื่องเริ่มต้นที่ยังไม่มีหน้าให้ทำ (บอกผู้ใช้ตรงๆ ว่าตอนนี้ต้องกดเสร็จเอง) */
export const kindNote = (kind: ReminderKind): string | null =>
  kind === 'WATER_TEST' ? 'หน้า "น้ำ" กำลังมา — ตอนนี้วัดเสร็จแล้วกด "เสร็จแล้ว" ไปก่อน' : null
