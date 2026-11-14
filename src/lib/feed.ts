import type { BoxSide, EatResult, FeedItem, FeedingPlan } from '@/api/types'

// ════════════════════════════════════════════════════════════════════
//  ข้อความ/สีของอาหารปู (P4) — ใช้ร่วม หน้าอาหารปู · แถบให้อาหารบนหน้ากล่องปู · โหมดเสียง
// ════════════════════════════════════════════════════════════════════

export const RESULTS: { value: EatResult; label: string; short: string; color: string; emoji: string }[] = [
  { value: 'ATE', label: 'กินหมด', short: 'หมด', color: '#22c55e', emoji: '✅' },
  { value: 'LITTLE', label: 'กินน้อย', short: 'น้อย', color: '#f59e0b', emoji: '🟠' },
  { value: 'NONE', label: 'ไม่กิน', short: 'ไม่กิน', color: '#ef4444', emoji: '❌' },
]
export const resultOf = (r: EatResult) => RESULTS.find((x) => x.value === r) ?? RESULTS[0]

/** แตะกล่องในโหมดบันทึกการกิน: กินหมด → ไม่กิน → กินน้อย → กินหมด */
export const nextResult = (r: EatResult): EatResult => (r === 'ATE' ? 'NONE' : r === 'NONE' ? 'LITTLE' : 'ATE')

/** ตัวเลือกวงรอบสำเร็จรูป */
export const CYCLES: { onDays: number; offDays: number; label: string }[] = [
  { onDays: 1, offDays: 0, label: 'ทุกวัน' },
  { onDays: 1, offDays: 1, label: 'วันเว้นวัน' },
  { onDays: 2, offDays: 1, label: 'ให้ 2 วัน เว้น 1' },
  { onDays: 1, offDays: 2, label: 'ให้ 1 วัน เว้น 2' },
]

export function cycleLabel(p: Pick<FeedingPlan, 'onDays' | 'offDays'>): string {
  const preset = CYCLES.find((c) => c.onDays === p.onDays && c.offDays === p.offDays)
  if (preset) return preset.label
  return p.offDays ? `ให้ ${p.onDays} วัน เว้น ${p.offDays}` : 'ทุกวัน'
}

/** "1 ชิ้น" · "0.5 ชิ้น" → "ครึ่งชิ้น" */
export function fmtPieces(n: number, unit = 'ชิ้น'): string {
  if (n === 0.5 && unit === 'ชิ้น') return 'ครึ่งชิ้น'
  return `${Number.isInteger(n) ? n : n.toFixed(1)} ${unit}`
}

export const itemName = (items: FeedItem[], id: number | null | undefined) => items.find((i) => i.id === id) ?? null
export const itemLabel = (items: FeedItem[], id: number | null | undefined) => {
  const it = itemName(items, id)
  return it ? `${it.emoji ?? ''} ${it.name}`.trim() : 'ยังไม่เลือกอาหาร'
}

/** "ปลา 1 ชิ้น/ตัว" หรือ "สลับ ปลา/หอย 1 ชิ้น/ตัว" */
export function planFoodLabel(items: FeedItem[], p: FeedingPlan): string {
  const a = itemName(items, p.itemId)?.name ?? '?'
  const per = `${fmtPieces(p.piecesPerCrab, itemName(items, p.itemId)?.unit)}/ตัว`
  if (p.pattern === 'ALTERNATE' && p.altItemId) return `สลับ ${a}/${itemName(items, p.altItemId)?.name ?? '?'} ${per}`
  return `${a} ${per}`
}

export const EMOJIS = ['🐟', '🐚', '🦐', '🦀', '🐌', '🪱', '🦑', '🥬', '🍤', '📦']

// ── อ่านออกเสียง (โหมดเสียงนำทาง) ──
const LETTER_TH: Record<string, string> = {
  A: 'เอ', B: 'บี', C: 'ซี', D: 'ดี', E: 'อี', F: 'เอฟ', G: 'จี', H: 'เอช', I: 'ไอ', J: 'เจ', K: 'เค', L: 'แอล', M: 'เอ็ม',
  N: 'เอ็น', O: 'โอ', P: 'พี', Q: 'คิว', R: 'อาร์', S: 'เอส', T: 'ที', U: 'ยู', V: 'วี', W: 'ดับเบิลยู', X: 'เอ็กซ์', Y: 'วาย', Z: 'แซด',
}

/** "A12" → "เอ 12" (เครื่องอ่านตัวเลขไทยได้เอง แต่ตัวอักษรอังกฤษบางเครื่องอ่านเพี้ยน) */
export function speakCode(code: string): string {
  const m = /^([A-Z]+)(\d+)$/.exec(code)
  if (!m) return code
  return `${m[1].split('').map((c) => LETTER_TH[c] ?? c).join(' ')} ${m[2]}`
}

/** แตะกล่องบนผังเพื่อ: ดูปู (ปกติ) · บันทึกการกิน · แบ่งอาหาร */
export type TapMode = 'crab' | 'record' | 'food'

/** 1 จุดในโหมดเสียงนำทาง = 1 กล่องที่มีปู (เรียงตามผังจริง ด้านหน้าก่อน) */
export type VoiceStop = {
  boxId: number
  code: string
  side: BoxSide | null
  crabIds: number[]
  crabNames: string[]
  /** "🐟 ปลา 1 ชิ้น" */
  food: string
  /** "ปลา 1 ชิ้น" (ไม่มีอีโมจิ ใช้พูด) */
  foodSpeak: string
  /** "รอบก่อนกินน้อย" */
  note: string
  result: EatResult
}
