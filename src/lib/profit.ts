import type { ElectricDevice, LedgerCat, LedgerGroup } from '@/api/types'

// ════════════════════════════════════════════════════════════════════
//  บัญชี (P6) — กติกาที่ไม่ผูกกับ DB · ⚠️ สำเนาของ backend src/lib/profit.ts (demo ใช้) แก้คู่กัน
//  กำไรรายล็อต = ขายได้ − ราคาล็อต − ส่วนแบ่งค่าอาหาร/ค่าฟาร์ม
//  ส่วนแบ่ง: กองค่าใช้จ่ายรายเดือน (ไม่รวมซื้อปู) ÷ จำนวนตัว-วันของปูทั้งฟาร์มในเดือนนั้น × ตัว-วันของล็อต
// ════════════════════════════════════════════════════════════════════

export const CATEGORY_GROUP: Record<LedgerCat, LedgerGroup> = {
  CRAB: 'DIRECT',
  FEED: 'DIRECT',
  SUBSTANCE: 'DIRECT',
  ELECTRIC: 'INDIRECT',
  WATER: 'INDIRECT',
  EQUIPMENT: 'INDIRECT',
  LABOR: 'INDIRECT',
  OTHER: 'INDIRECT',
  SALE: 'INCOME',
  INCOME: 'INCOME',
}

const pad = (n: number) => String(n).padStart(2, '0')

/** "YYYY-MM" ของเวลาเครื่อง (ไทย) */
export function monthKey(d: Date): string {
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}`
}

export function monthStart(key: string): Date {
  const [y, m] = key.split('-').map(Number)
  return new Date(y, m - 1, 1, 0, 0, 0, 0)
}

export function addMonths(key: string, n: number): string {
  const d = monthStart(key)
  d.setMonth(d.getMonth() + n)
  return monthKey(d)
}

export function monthsBetween(from: string, to: string): string[] {
  const out: string[] = []
  for (let k = from; k <= to && out.length < 240; k = addMonths(k, 1)) out.push(k)
  return out
}

const DAY = 86_400_000

export type Stay = { lotId: number; from: Date; to: Date }

function stayByMonth(s: Stay): [string, number][] {
  const out: [string, number][] = []
  if (s.to.getTime() <= s.from.getTime()) return out
  let cur = s.from
  while (cur.getTime() < s.to.getTime()) {
    const key = monthKey(cur)
    const nextStart = monthStart(addMonths(key, 1))
    const end = nextStart.getTime() < s.to.getTime() ? nextStart : s.to
    out.push([key, (end.getTime() - cur.getTime()) / DAY])
    cur = end
  }
  return out
}

/** lotId → ส่วนแบ่งค่าอาหาร/ค่าฟาร์ม (บาท ยังไม่ปัด) */
export function shareCosts(stays: Stay[], pool: Map<string, number>): Map<number, number> {
  const parts = stays.map((s) => ({ lotId: s.lotId, months: stayByMonth(s) }))
  const daysInMonth = new Map<string, number>()
  for (const p of parts) for (const [k, d] of p.months) daysInMonth.set(k, (daysInMonth.get(k) ?? 0) + d)
  const out = new Map<number, number>()
  for (const p of parts) {
    let share = 0
    for (const [k, d] of p.months) {
      const total = daysInMonth.get(k) ?? 0
      const cost = pool.get(k) ?? 0
      if (total > 0 && cost > 0) share += (cost * d) / total
    }
    out.set(p.lotId, (out.get(p.lotId) ?? 0) + share)
  }
  return out
}

/** หน่วยไฟ (kWh) ต่อเดือน — เดือนละ 30 วันเท่ากัน */
export function electricUnits(devices: ElectricDevice[]): number {
  return devices.reduce((s, d) => s + (d.watts * d.qty * d.hours * 30) / 1000, 0)
}

/** ค่าไฟประมาณต่อเดือน (บาท ปัดเต็ม) */
export function electricMonthly(devices: ElectricDevice[], rate: number): number {
  return Math.round(electricUnits(devices) * rate)
}
