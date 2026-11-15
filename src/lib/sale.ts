import type { CrabType, GridCrab, SaleStatus } from '@/api/types'

// ════════════════════════════════════════════════════════════════════
//  ขายปู (P6) — ตัวช่วยฝั่งหน้าเว็บ: ราคา/กก. → ราคารายตัว · ชิปกรอง · "ช่วยเลือกให้"
//  (backend รับราคารายตัวที่คิดแล้ว ไม่คิดซ้ำ — แก้ราคาทีละตัวได้)
// ════════════════════════════════════════════════════════════════════

/** ปู 1 ตัวในใบที่กำลังกรอก */
export type SaleLine = {
  crabId: number
  name: string
  place: string
  type: CrabType
  weightG: number | null
  pct: number | null
  photoUrl: string | null
  lot: { id: number; receivedAt: string; costMissing: boolean }
  /** null = ยังไม่มีราคา (ไม่มีน้ำหนัก + ยังไม่ได้ใส่เอง) */
  price: number | null
  /** ผู้ใช้แก้ราคาตัวนี้เอง → เปลี่ยนราคา/กก. แล้วไม่ทับ */
  manual: boolean
}

/** ราคาตัวนี้จากราคา/กก. (ปัดเป็นบาทเต็ม) */
export function priceOf(weightG: number | null, perKg: number | null | undefined): number | null {
  if (weightG == null || weightG <= 0 || perKg == null || perKg <= 0) return null
  return Math.round((weightG / 1000) * perKg)
}

/** คิดราคาใหม่ทุกตัวที่ยังไม่ได้แก้เอง */
export function repriceLines(lines: SaleLine[], perKg: Partial<Record<CrabType, number | null>>): SaleLine[] {
  return lines.map((l) => (l.manual ? l : { ...l, price: priceOf(l.weightG, perKg[l.type]) }))
}

export const totalOf = (lines: { price: number | null }[]) => lines.reduce((s, l) => s + (l.price ?? 0), 0)
export const weightOf = (lines: { weightG: number | null }[]) => lines.reduce((s, l) => s + (l.weightG ?? 0), 0)

/** "1.8 กก." */
export function fmtKg(g: number): string {
  return `${(g / 1000).toLocaleString('th-TH', { maximumFractionDigits: 2 })} กก.`
}

// ── เลือกปูบนผัง ──

export type SellFilter = { type: CrabType | null; minPct: number | null }

/** ปูตัวนี้ขายได้ไหม (ไม่ได้ถูกจองในใบอื่น) */
export const isFree = (c: GridCrab, editingSaleId: number | null = null) => !c.sale || c.sale.id === editingSaleId

export function matchesFilter(c: GridCrab, f: SellFilter): boolean {
  if (f.type && c.type !== f.type) return false
  if (f.minPct != null && (c.lastPct ?? -1) < f.minPct) return false
  return true
}

/** ชิป % ที่มีให้เลือก */
export const PCT_CHIPS = [70, 80, 90]

export type PickWant = { type: CrabType | null; count: number | null; kg: number | null; minPct: number | null }

/**
 * ช่วยเลือกให้: ปูที่ว่าง + ตรงชนิด/% → เรียงพร้อมขายที่สุดก่อน (% สูงสุด แล้วอยู่ในฟาร์มนานสุด)
 * kg = เลือกจนน้ำหนักรวมถึงเป้า · count = เลือกตามจำนวนตัว
 */
export function autoPick(crabs: GridCrab[], want: PickWant, editingSaleId: number | null = null): number[] {
  const list = crabs
    .filter((c) => isFree(c, editingSaleId) && matchesFilter(c, { type: want.type, minPct: want.minPct }))
    .sort(
      (a, b) =>
        (b.lastPct ?? -1) - (a.lastPct ?? -1) ||
        new Date(a.lot.receivedAt).getTime() - new Date(b.lot.receivedAt).getTime() ||
        a.id - b.id,
    )
  if (want.kg && want.kg > 0) {
    const target = want.kg * 1000
    const out: number[] = []
    let sum = 0
    for (const c of list) {
      if (sum >= target) break
      out.push(c.id)
      sum += c.lastWeightG ?? 0
    }
    return out
  }
  return list.slice(0, Math.max(0, Math.floor(want.count ?? 0))).map((c) => c.id)
}

// ── สถานะใบ ──

export const SALE_STATUS: Record<SaleStatus, { label: string; severity: 'info' | 'success' | 'secondary'; icon: string }> = {
  RESERVED: { label: 'จองไว้', severity: 'info', icon: '🔖' },
  DONE: { label: 'ขายแล้ว', severity: 'success', icon: '✓' },
  CANCELLED: { label: 'ยกเลิก', severity: 'secondary', icon: '✕' },
}

/** ป้ายสั้นบนกล่อง: "🔖 สมชาย" (ตัดคำนำหน้าคุณ/พี่ ให้สั้น) */
export function holdTag(customer: string | null): string {
  if (!customer) return '🔖 จอง'
  const short = customer.replace(/^(คุณ|พี่|น้อง|เจ๊|ป้า|ลุง|น้า)\s*/, '').trim() || customer
  return `🔖 ${short.length > 8 ? short.slice(0, 7) + '…' : short}`
}
