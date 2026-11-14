import type { CheckInput, CrabCheck, CrabType, UploadedImage } from '@/api/types'
import { pctLabel } from './farm'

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

/** ข้อความบอกว่ายังขาดอะไร (null = บันทึกได้) */
export function checkProblem(d: CheckDraft, type: CrabType, opts: { requireWeight?: boolean } = {}): string | null {
  if (opts.requireWeight && d.weightG == null) return 'ใส่น้ำหนักด้วย'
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
