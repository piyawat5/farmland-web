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

/**
 * แผนเริ่มต้นตอนสร้างระบบ (L4 · สวิตช์ starter) · ⚠️ ต้องตรงกับ backend `services/feed/plan.service.ts DEFAULT_PLAN`
 * ใช้เติมหน้าตั้งแผนของระบบที่ยังไม่มีแผน + เดโม
 */
export const DEFAULT_PLAN = { onDays: 1, offDays: 1, timeOfDay: '18:00', first: 'หอย', second: 'ปลา', piecesPerCrab: 1 } as const

/** หอย + ปลา ตามชื่อ · ไม่มี = 2 อย่างแรกที่ยังใช้ · ไม่มีอาหารเลย = null (เหมือน backend pickDefaultItems) */
export function pickDefaultItems(items: { id: number; name: string }[]) {
  const by = (n: string) => items.find((i) => i.name.trim() === n)
  const first = by(DEFAULT_PLAN.first) ?? items[0]
  if (!first) return null
  const second = by(DEFAULT_PLAN.second) ?? items.find((i) => i.id !== first.id)
  return { itemId: first.id, altItemId: second && second.id !== first.id ? second.id : null }
}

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

/**
 * 1 กก. ได้ประมาณกี่ชิ้น — ค่าเดาตั้งต้นตอนซื้อเป็นกิโลครั้งแรก (ผู้ใช้แก้ได้ แล้วระบบจำค่าที่ใช้ล่าสุดไว้ที่อาหาร)
 * หอยแมลงภู่ทั้งเปลือกขนาดกลาง ~25-35 ตัว/กก. · ปลาหั่นชิ้นพอดีปู ~20-30 ชิ้น/กก. · กุ้งฝอย/กุ้งเล็ก ~50-80 ตัว/กก.
 */
export function guessPiecesPerKg(name: string): number {
  if (/หอย/.test(name)) return 30
  if (/กุ้ง/.test(name)) return 60
  if (/ปลา/.test(name)) return 25
  return 30
}

/** 2 → "2" · 1.5 → "1.5" · 0.25 → "0.25" */
export const fmtKgNum = (kg: number) => kg.toLocaleString('en-US', { maximumFractionDigits: 2 })

/** สต็อกเป็นชิ้น → ประมาณกี่กิโล (โชว์ใต้จำนวนชิ้น สำหรับคนที่ซื้อเป็นกิโล) */
export function approxKg(it: { qty: number; piecesPerKg?: number | null }): string | null {
  if (!it.piecesPerKg) return null
  const kg = it.qty / it.piecesPerKg
  return `≈ ${fmtKgNum(Math.round(kg * 10) / 10)} กก.`
}

// ── อ่านออกเสียง (โหมดเสียงนำทาง) ──
const LETTER_TH: Record<string, string> = {
  A: 'เอ', B: 'บี', C: 'ซี', D: 'ดี', E: 'อี', F: 'เอฟ', G: 'จี', H: 'เอช', I: 'ไอ', J: 'เจ', K: 'เค', L: 'แอล', M: 'เอ็ม',
  N: 'เอ็น', O: 'โอ', P: 'พี', Q: 'คิว', R: 'อาร์', S: 'เอส', T: 'ที', U: 'ยู', V: 'วี', W: 'ดับเบิลยู', X: 'เอ็กซ์', Y: 'วาย', Z: 'แซด',
}

const DIGIT_TH = ['ศูนย์', 'หนึ่ง', 'สอง', 'สาม', 'สี่', 'ห้า', 'หก', 'เจ็ด', 'แปด', 'เก้า']
const PLACE_TH = ['', 'สิบ', 'ร้อย', 'พัน', 'หมื่น', 'แสน']

/** 21 → "ยี่สิบเอ็ด" (เขียนเป็นคำเอง เครื่องจะได้ไม่เว้นจังหวะตรงตัวเลข) */
export function thaiNumber(n: number): string {
  if (!Number.isInteger(n) || n < 0 || n >= 1_000_000) return String(n)
  if (n === 0) return DIGIT_TH[0]
  const ds = String(n).split('').map(Number)
  let out = ''
  ds.forEach((d, i) => {
    const place = ds.length - 1 - i
    if (d === 0) return
    if (place === 1) out += d === 1 ? 'สิบ' : d === 2 ? 'ยี่สิบ' : `${DIGIT_TH[d]}สิบ`
    else if (place === 0) out += d === 1 && n > 10 ? 'เอ็ด' : DIGIT_TH[d]
    else out += DIGIT_TH[d] + PLACE_TH[place]
  })
  return out
}

/** "A12" → "เอ สิบสอง" (ตัวอักษรอังกฤษบางเครื่องอ่านเพี้ยน · ผู้ใช้เลือกแบบนี้ 2026-11-15) */
export function speakCode(code: string): string {
  const m = /^([A-Z]+)(\d+)$/.exec(code)
  if (!m) return code
  return `${m[1].split('').map((c) => LETTER_TH[c] ?? c).join(' ')} ${thaiNumber(Number(m[2]))}`
}

/** ใช้พูด: "หอย", 1 → "หอยหนึ่งชิ้น" · 0.5 → "หอยครึ่งชิ้น" · 1.5 → "หอยหนึ่งชิ้นครึ่ง" — ติดกันไม่มีเว้นวรรค (เว้นวรรค = เครื่องหยุดจังหวะ) */
export function speakFood(name: string, n: number, unit = 'ชิ้น'): string {
  const whole = Math.floor(n)
  const frac = Math.round((n - whole) * 10) / 10
  if (frac === 0) return `${name}${thaiNumber(whole)}${unit}`
  if (frac === 0.5) return whole ? `${name}${thaiNumber(whole)}${unit}ครึ่ง` : `${name}ครึ่ง${unit}`
  return `${name}${thaiNumber(whole)}จุด${thaiNumber(frac * 10)}${unit}`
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
  /** "ปลาหนึ่งชิ้น" (ใช้พูด — ไม่มีอีโมจิ ไม่มีเว้นวรรค) */
  foodSpeak: string
  /** "รอบก่อนกินน้อย" */
  note: string
  result: EatResult
}
