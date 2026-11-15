import type { FeedAnalysis, GrowthGroup } from '@/api/types'
import { NEED_CRABS, NEED_INTERVALS, NEED_MEALS } from '@/lib/feedAnalysis'

// ════════════════════════════════════════════════════════════════════
//  วิเคราะห์อาหาร (P7) — ผลจาก lib/feedAnalysis.ts → ประโยคสั้นภาษาคน (การ์ดหน้าแรก + หน้าต่างรายละเอียด)
// ════════════════════════════════════════════════════════════════════

export const itemOf = (a: FeedAnalysis, id: number | null) => a.items.find((i) => i.id === id) ?? null
export const itemName = (a: FeedAnalysis, id: number | null) => itemOf(a, id)?.name ?? 'อาหารที่ลบไปแล้ว'
export const itemEmoji = (a: FeedAnalysis, id: number | null) => itemOf(a, id)?.emoji ?? '🍽️'

/** "กินหอยเป็นหลัก" / "กินผสม" */
export const groupLabel = (a: FeedAnalysis, g: Pick<GrowthGroup, 'itemId'>) => (g.itemId == null ? 'กินผสม' : `กิน${itemName(a, g.itemId)}เป็นหลัก`)

/** กลุ่มนี้มีข้อมูลพอสรุปไหม (≥ 5 ช่วง จากปู ≥ 3 ตัว) */
export const groupReady = (g: GrowthGroup) => g.itemId != null && g.intervals >= NEED_INTERVALS && g.crabs >= NEED_CRABS

export const fmtRate = (n: number | null) => (n == null ? '-' : `${n > 0 ? '+' : ''}${n.toLocaleString('th-TH', { maximumFractionDigits: 1 })}%`)

export type Headline = { emoji: string; text: string; detail: string[]; done: boolean }

/** คำถามที่ 1: อาหารไหนทำให้ไข่ขึ้นเร็วกว่า */
export function growthHeadline(a: FeedAnalysis): Headline {
  const v = a.growth.verdict
  if (v.kind === 'faster') {
    return {
      emoji: itemEmoji(a, v.fastId),
      // ต่างกันเยอะ = ปัดเป็นจำนวนเต็ม ("~4%" อ่านง่ายกว่า "~4.1%") · ต่างกันน้อยคงทศนิยมไว้ (1.4 ไม่กลายเป็น 1)
      text: `ปูที่กิน${itemName(a, v.fastId)}เป็นหลัก ไข่ขึ้นเร็วกว่ากิน${itemName(a, v.slowId)} ~${(v.diff >= 2 ? Math.round(v.diff) : v.diff).toLocaleString('th-TH', { maximumFractionDigits: 1 })}% ต่อสัปดาห์`,
      detail: [],
      done: true,
    }
  }
  if (v.kind === 'same') {
    return { emoji: '🤝', text: `${v.ids.map((id) => itemName(a, id)).join('กับ')} ไข่ขึ้นพอๆ กัน`, detail: ['ต่างกันไม่ถึง 1% ต่อสัปดาห์'], done: true }
  }
  if (v.kind === 'single') {
    return v.itemId == null
      ? { emoji: '⏳', text: 'ยังไม่มีข้อมูลการให้อาหาร', detail: ['ปิดรอบให้อาหาร + ส่องไข่ไปเรื่อยๆ ระบบจะสรุปให้เอง'], done: false }
      : { emoji: itemEmoji(a, v.itemId), text: `ช่วงนี้ให้${itemName(a, v.itemId)}อย่างเดียว เลยยังเทียบไม่ได้`, detail: ['ลองแบ่งกล่องให้อาหารอีกอย่างดู'], done: false }
  }
  return {
    emoji: '⏳',
    text: 'ยังสรุปไม่ได้ว่าอาหารไหนไข่ขึ้นเร็วกว่า',
    detail: v.need.map((n) => `${itemName(a, n.itemId)}: ${Math.min(n.intervals, NEED_INTERVALS)}/${NEED_INTERVALS} ช่วง · ปู ${Math.min(n.crabs, NEED_CRABS)}/${NEED_CRABS} ตัว`),
    done: false,
  }
}

/** คำถามที่ 2: ปูกินอะไรหมดมากกว่า */
export function eatHeadline(a: FeedAnalysis): Headline {
  const v = a.eating.verdict
  const score = (id: number) => a.eating.items.find((s) => s.itemId === id)?.score ?? 0
  if (v.kind === 'better') {
    return {
      emoji: itemEmoji(a, v.bestId),
      text: `ปูกิน${itemName(a, v.bestId)}หมดมากกว่า${itemName(a, v.worstId)} (${score(v.bestId)}% กับ ${score(v.worstId)}%)`,
      detail: [],
      done: true,
    }
  }
  if (v.kind === 'same') return { emoji: '🤝', text: `ปูกิน${v.ids.map((id) => itemName(a, id)).join('กับ')}หมดพอๆ กัน`, detail: [], done: true }
  if (v.kind === 'single') return { emoji: '🍽️', text: v.itemId == null ? 'ยังไม่มีผลการกิน' : `ให้${itemName(a, v.itemId)}อย่างเดียว`, detail: [], done: false }
  return {
    emoji: '⏳',
    text: 'ยังสรุปไม่ได้ว่าปูกินอะไรหมดมากกว่า',
    detail: v.need.map((n) => `${itemName(a, n.itemId)}: ${Math.min(n.meals, NEED_MEALS)}/${NEED_MEALS} มื้อ`),
    done: false,
  }
}

export const PERIODS = [
  { days: 90, label: '90 วัน' },
  { days: 180, label: '180 วัน' },
  { days: 365, label: '1 ปี' },
]
