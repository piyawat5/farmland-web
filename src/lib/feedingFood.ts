import type { EatResult, FoodKey, FoodType } from '@/types/api'

// ════════════════════════════════════════════════════════════════════
//  อาหารของรอบ + ผลการกินแบบติ๊กทีเดียว (Phase 24)
//  รอบนึงให้อาหารชนิดเดียว → ปูแต่ละตัวเหลือแค่ 3 สถานะ (server แปลงเป็นป้ายเดิมให้)
// ════════════════════════════════════════════════════════════════════

export const FOOD_OPTIONS: FoodType[] = ['FISH', 'SHELLFISH', 'MIXED']

// สีประจำอาหาร — ใช้ชุดเดียวทั้งชิป/ปุ่ม/กราฟ (ปลาเป็นสีฟ้าทุกที่) · ผ่านเช็คตาบอดสีทั้งโหมดสว่าง/มืดแล้ว
export const FOOD_META: Record<FoodKey, { label: string; emoji: string; color: string; dark: string }> = {
  FISH: { label: 'ปลา', emoji: '🐟', color: '#2a78d6', dark: '#3987e5' },
  SHELLFISH: { label: 'หอย', emoji: '🦪', color: '#eb6834', dark: '#d95926' },
  MIXED: { label: 'ปลา+หอย', emoji: '🐟🦪', color: '#1baf7a', dark: '#199e70' },
  UNKNOWN: { label: 'ไม่ทราบ', emoji: '❔', color: '#9e9e9e', dark: '#8a8a87' },
}

export const RESULT_OPTIONS: EatResult[] = ['ATE', 'LITTLE', 'NONE']

export const RESULT_META: Record<EatResult, { label: string; short: string; icon: string; color: string }> = {
  ATE: { label: 'กินหมด', short: '✓', icon: 'mdi-check-bold', color: 'success' },
  LITTLE: { label: 'กินน้อย', short: 'น้อย', icon: 'mdi-minus-thick', color: 'warning' },
  NONE: { label: 'ไม่กิน', short: '✕', icon: 'mdi-close-thick', color: 'error' },
}

/** คะแนนการกิน → 3 สถานะ (ตรงกับ backend lib/feedingCycle.resultFromTags: 100 = กินหมด, 0 = ไม่กิน) */
export function resultFromScore(score: number | null): EatResult | null {
  if (score == null) return null
  if (score === 100) return 'ATE'
  if (score === 0) return 'NONE'
  return 'LITTLE'
}
