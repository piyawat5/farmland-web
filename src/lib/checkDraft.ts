import type { CheckInput, CrabCheck, CrabType, UploadedImage, WeightUnit } from '@/api/types'
import { pctLabel } from './farm'
import { fmtWeight, fromGrams } from './format'

// ════════════════════════════════════════════════════════════════════
//  ร่างการเช็คปู 1 รอบ (ใช้ร่วม: เช็ควันนี้ · แก้รอบนี้ · รับปูเข้า)
//  กติกาเดียวกับ backend: มีรูปต้องมี % (ยกเว้นปูนิ่ม) · ต้องมีอย่างน้อย 1 อย่าง
// ════════════════════════════════════════════════════════════════════

export interface CheckDraft {
  /** null = ตอนนี้ (เช็ควันนี้) */
  checkedAt: Date | null
  weightG: number | null
  pct: number | null
  /** % ที่ AI เสนอ — เก็บคู่กับค่าที่ผู้ใช้ยืนยัน */
  aiPct: number | null
  photo: UploadedImage | null
  note: string
}

export const emptyDraft = (): CheckDraft => ({ checkedAt: null, weightG: null, pct: null, aiPct: null, photo: null, note: '' })

export function draftFromCheck(c: CrabCheck): CheckDraft {
  return {
    checkedAt: new Date(c.checkedAt),
    weightG: c.weightG,
    pct: c.pct,
    aiPct: c.aiPct,
    photo: c.photoUrl ? { url: c.photoUrl, publicId: '' } : null,
    note: c.note ?? '',
  }
}

/** น้ำหนักที่ backend รับ (routes/farm.ts weightG: positive().max(5000) · ปูทะเลตัวใหญ่สุดราว 2-3 กิโล) */
export const MAX_WEIGHT_G = 5000

/**
 * น้ำหนักผิดช่วง → ข้อความ (null = ใช้ได้) · เดิมส่งไปแล้วได้แค่ toast "ข้อมูลไม่ถูกต้อง"
 * ที่เจอจริง 2026-12-06: บัญชีหน่วยขีด พิมพ์ 120 (ตั้งใจเป็นกรัม) = 12,000 ก.
 */
export function weightProblem(g: number | null, unit: WeightUnit = 'GRAM'): string | null {
  if (g == null) return null
  if (g <= 0) return 'น้ำหนักต้องมากกว่า 0'
  if (g <= MAX_WEIGHT_G) return null
  const kg = (g / 1000).toLocaleString('th-TH', { maximumFractionDigits: 1 })
  const head = `${fmtWeight(g, unit)} = ${kg} กิโล มากเกินไป (ไม่เกิน ${fmtWeight(MAX_WEIGHT_G, unit)})`
  if (unit !== 'KHIT') return `${head} ตรวจตัวเลขอีกครั้ง`
  // กด "กรัม" แล้วช่องแปลงตัวเลขให้เอง (120 ขีด → 12000 กรัม) → ต้องบอกให้พิมพ์ใหม่
  const typed = fromGrams(g, unit).toLocaleString('th-TH', { maximumFractionDigits: 2 })
  return `${head} ถ้าชั่งได้ ${typed} กรัม กด "กรัม" แล้วพิมพ์ใหม่`
}

/** ข้อความบอกว่ายังขาดอะไร (null = บันทึกได้) · unit = หน่วยที่ผู้ใช้เห็น (ใช้ในข้อความน้ำหนักเกิน) */
export function checkProblem(d: CheckDraft, type: CrabType, opts: { requireWeight?: boolean; unit?: WeightUnit } = {}): string | null {
  if (opts.requireWeight && d.weightG == null) return 'ใส่น้ำหนักด้วย'
  const w = weightProblem(d.weightG, opts.unit)
  if (w) return w
  const label = pctLabel(type)
  if (d.photo && label && d.pct == null) return `มีรูปใหม่แล้ว ใส่ % ${label}ด้วย`
  if (d.weightG == null && d.pct == null && !d.photo && !d.note.trim()) return 'ใส่อย่างน้อย 1 อย่าง: รูป น้ำหนัก หรือ %'
  return null
}

/** ร่าง → body ของ API (เปลี่ยนรูปเฉพาะเมื่อเป็นรูปใหม่ที่เพิ่งอัป) */
export function draftToInput(d: CheckDraft, type: CrabType): CheckInput {
  const input: CheckInput = {
    weightG: d.weightG,
    pct: pctLabel(type) ? d.pct : null,
    aiPct: d.aiPct,
    photoUrl: d.photo?.url ?? null,
    note: d.note.trim() || null,
  }
  if (d.photo?.publicId) input.photoPublicId = d.photo.publicId
  if (d.checkedAt) input.checkedAt = d.checkedAt.toISOString()
  return input
}
