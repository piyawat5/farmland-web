import type { Transaction } from '@/types/api'

// ── การจองปู (ข้อ 5) ────────────────────────────────────────────────────
// "จอง" = ปูอยู่ในใบขาย (SELL) สถานะ CONFIRMED โดย id ปูฝังใน note รูปแบบ "#1,2,3"
// (ไม่มีคอลัมน์ในตารางปู — derive จาก transaction ล้วน ใช้ร่วมทุกหน้า)

/** ดึง id ปูที่ฝังใน note ของ transaction ("#1,2,3") */
export function txnCrabIds(t: Transaction): number[] {
  const m = /#([\d,]+)/.exec(t.note ?? '')
  return m
    ? m[1]
        .split(',')
        .map(Number)
        .filter((n) => !Number.isNaN(n))
    : []
}

/** Map<crabId, txnId> ของปูที่ถูกจองไว้ (ใบ SELL/CONFIRMED) */
export function parseReservedCrabIds(txns: Transaction[]): Map<number, number> {
  const m = new Map<number, number>()
  for (const t of txns) {
    if (t.kind === 'SELL' && t.status === 'CONFIRMED') {
      for (const id of txnCrabIds(t)) m.set(id, t.id)
    }
  }
  return m
}

/**
 * ต่อท้าย note ด้วยราคาต่อตัว (เรียงตำแหน่งตรงกับ id) → `จองปู 3 ตัว #1,2,3 ฿250,300,180`
 * ⚠️ ต้องอยู่ "หลัง" บล็อก #ids และมีช่องว่างคั่น — regex ของ txnCrabIds (`/#([\d,]+)/`) จะได้หยุดถูกที่
 */
export function buildReservationNote(
  prefix: string,
  ids: number[],
  priceOf?: (id: number) => number | undefined,
): string {
  const base = `${prefix} #${ids.join(',')}`
  if (!priceOf || !ids.length) return base
  const list = ids.map((id) => priceOf(id))
  if (list.some((p) => p == null)) return base // ราคาไม่ครบทุกตัว → ไม่เขียน marker (ให้ผู้อ่านถอยไปแบ่งตามน้ำหนัก)
  return `${base} ฿${list.map((p) => String(Math.round((p as number) * 100) / 100)).join(',')}`
}

/**
 * Map<crabId, ราคาต่อตัว> จาก marker "฿250,300,180" ที่คู่ตำแหน่งกับ "#ids"
 * คืน Map ว่างเมื่อไม่มี marker (= ใบเก่าก่อนมีฟีเจอร์นี้) หรือจำนวนไม่ตรงกับ ids (ข้อมูลเพี้ยน → ให้ผู้เรียกถอยไปแบ่งตามน้ำหนัก)
 */
export function txnCrabPrices(t: Transaction): Map<number, number> {
  const out = new Map<number, number>()
  const m = /฿([\d.,]+)/.exec(t.note ?? '')
  if (!m) return out
  const ids = txnCrabIds(t)
  const prices = m[1].split(',').map(Number)
  if (!ids.length || prices.length !== ids.length || prices.some((p) => Number.isNaN(p))) return out
  ids.forEach((id, i) => out.set(id, prices[i]))
  return out
}

/**
 * Map<crabId, contactId> ของปูที่ "มีใบเสนอราคา/จอง/ขายแล้ว" — ใช้เติมคอลัมน์ "ผู้จอง/ผู้ซื้อ" ในรายงาน
 * นับทั้ง QUOTE (ใบเสนอราคา), CONFIRMED (ตกลงจองแล้ว) และ DONE (ขายแล้ว) — ใบหลัง (id มาก) ทับใบเก่า
 * (เดิมไม่รวม DONE ทำให้ปูที่ขายไปแล้วไม่โชว์ชื่อผู้ซื้อในรายงาน — บั๊กข้อ 2)
 */
export function parseReservationContacts(txns: Transaction[]): Map<number, number> {
  const m = new Map<number, number>()
  for (const t of [...txns].sort((a, b) => a.id - b.id)) {
    if (t.kind === 'SELL' && (t.status === 'QUOTE' || t.status === 'CONFIRMED' || t.status === 'DONE')) {
      for (const id of txnCrabIds(t)) m.set(id, t.contactId)
    }
  }
  return m
}
