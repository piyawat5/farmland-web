import type { ElectricDevice, LedgerCat, LedgerGroup, LedgerRow, LotProfit, ManualCat } from '@/api/types'
import { fmtDayLong } from './date'
import { monthStart } from './profit'

// ════════════════════════════════════════════════════════════════════
//  บัญชี (P6) — คำง่ายแทนศัพท์บัญชี · สรุปยอด · ส่งออก Excel · อุปกรณ์ตัวช่วยค่าไฟ
// ════════════════════════════════════════════════════════════════════

export const CATEGORY_META: Record<LedgerCat, { label: string; icon: string; color: string }> = {
  CRAB: { label: 'ซื้อปู', icon: '🦀', color: '#f97316' },
  FEED: { label: 'อาหาร', icon: '🐟', color: '#0ea5e9' },
  SUBSTANCE: { label: 'สาร/จุลินทรีย์', icon: '🧪', color: '#8b5cf6' },
  ELECTRIC: { label: 'ค่าไฟ', icon: '⚡', color: '#eab308' },
  WATER: { label: 'ค่าน้ำ', icon: '💧', color: '#06b6d4' },
  EQUIPMENT: { label: 'อุปกรณ์', icon: '🔧', color: '#64748b' },
  LABOR: { label: 'ค่าแรง', icon: '👷', color: '#b45309' },
  OTHER: { label: 'อื่นๆ', icon: '📦', color: '#94a3b8' },
  SALE: { label: 'ขายปู', icon: '💰', color: '#22c55e' },
  INCOME: { label: 'รายรับอื่นๆ', icon: '➕', color: '#16a34a' },
}

export const GROUP_META: Record<LedgerGroup, { label: string; hint: string }> = {
  INCOME: { label: 'รายรับ', hint: 'ขายปู · อื่นๆ' },
  DIRECT: { label: 'ต้นทุนปู', hint: 'ซื้อปู · อาหาร · สาร/จุลินทรีย์' },
  INDIRECT: { label: 'ค่าใช้จ่ายฟาร์ม', hint: 'ค่าไฟ · ค่าน้ำ · อุปกรณ์ · ค่าแรง · อื่นๆ' },
}

/** หมวดที่ลงเองได้ (ปุ่มใหญ่ในหน้าต่างลงรายการ) — ซื้อปู/ขายปู ระบบลงให้จากล็อต/ใบขาย */
export const MANUAL_EXPENSE: ManualCat[] = ['ELECTRIC', 'WATER', 'EQUIPMENT', 'LABOR', 'SUBSTANCE', 'FEED', 'OTHER']
export const MANUAL_INCOME: ManualCat[] = ['INCOME']

/** ที่มาของรายการที่ระบบลงให้ */
export const SOURCE_NOTE: Record<LedgerRow['source'], string | null> = {
  LOT: 'จากล็อตปู',
  FEED: 'จากการซื้ออาหาร',
  SALE: 'จากใบขาย',
  ELECTRIC: 'จากตัวช่วยค่าไฟ',
  MANUAL: null,
}

export type LedgerSummary = {
  income: number
  direct: number
  indirect: number
  profit: number
  byCat: { cat: LedgerCat; group: LedgerGroup; amount: number }[]
}

export function summarize(rows: LedgerRow[]): LedgerSummary {
  const by = new Map<LedgerCat, { group: LedgerGroup; amount: number }>()
  let income = 0
  let direct = 0
  let indirect = 0
  for (const r of rows) {
    if (r.group === 'INCOME') income += r.amount
    else if (r.group === 'DIRECT') direct += r.amount
    else indirect += r.amount
    const cur = by.get(r.category) ?? { group: r.group, amount: 0 }
    cur.amount += r.amount
    by.set(r.category, cur)
  }
  const r2 = (n: number) => Math.round(n * 100) / 100
  return {
    income: r2(income),
    direct: r2(direct),
    indirect: r2(indirect),
    profit: r2(income - direct - indirect),
    byCat: [...by.entries()].map(([cat, v]) => ({ cat, group: v.group, amount: r2(v.amount) })).sort((a, b) => b.amount - a.amount),
  }
}

// ── เดือน ──

const MONTH_FULL = ['มกราคม', 'กุมภาพันธ์', 'มีนาคม', 'เมษายน', 'พฤษภาคม', 'มิถุนายน', 'กรกฎาคม', 'สิงหาคม', 'กันยายน', 'ตุลาคม', 'พฤศจิกายน', 'ธันวาคม']

/** "พฤศจิกายน 2569" */
export function monthLabel(key: string): string {
  const d = monthStart(key)
  return `${MONTH_FULL[d.getMonth()]} ${d.getFullYear() + 543}`
}

const pad = (n: number) => String(n).padStart(2, '0')
export const ymdOf = (d: Date) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`

/** ช่วงวันของเดือน → { from, to } "YYYY-MM-DD" (to = วันสุดท้ายของเดือน) */
export function monthRange(key: string): { from: string; to: string } {
  const s = monthStart(key)
  const e = new Date(s.getFullYear(), s.getMonth() + 1, 0)
  return { from: ymdOf(s), to: ymdOf(e) }
}

// ── ตัวช่วยค่าไฟ: อุปกรณ์สำเร็จรูป (วัตต์เฉลี่ยโดยประมาณ — แก้ได้ถ้ารู้ค่าจริงจากป้ายข้างเครื่อง) ──

export const DEVICE_PRESETS: (ElectricDevice & { icon: string })[] = [
  { key: 'water_pump', name: 'ปั๊มน้ำ', icon: '🌀', watts: 40, qty: 1, hours: 24 },
  { key: 'air_pump', name: 'ปั๊มลม', icon: '🫧', watts: 35, qty: 1, hours: 24 },
  { key: 'uv', name: 'ไฟ UV', icon: '🟣', watts: 18, qty: 1, hours: 24 },
  { key: 'chiller', name: 'ชิลเลอร์', icon: '❄️', watts: 400, qty: 1, hours: 12 },
  { key: 'skimmer', name: 'โปรตีนสกิมเมอร์', icon: '🫗', watts: 25, qty: 1, hours: 24 },
  { key: 'fan', name: 'พัดลม', icon: '💨', watts: 50, qty: 1, hours: 12 },
  { key: 'light', name: 'หลอดไฟ', icon: '💡', watts: 10, qty: 1, hours: 12 },
]
export const deviceIcon = (key: string) => DEVICE_PRESETS.find((d) => d.key === key)?.icon ?? '🔌'
/** ค่าไฟเฉลี่ยบ้านพักอาศัย (รวมค่า Ft แล้ว) โดยประมาณ */
export const DEFAULT_RATE = 4.5

// ── Excel ──

const typeLabel = (g: LedgerGroup) => (g === 'INCOME' ? 'รายรับ' : g === 'DIRECT' ? 'ต้นทุนปู' : 'ค่าใช้จ่ายฟาร์ม')

/** ดาวน์โหลดรายงานบัญชี .xlsx (โหลดไลบรารีตอนกดเท่านั้น หน้าเว็บจะได้ไม่หนัก) */
export async function exportLedgerExcel(opts: { title: string; fileName: string; rows: LedgerRow[]; lots: LotProfit[] }) {
  const XLSX = await import('xlsx')
  const s = summarize(opts.rows)
  const summary: (string | number)[][] = [
    [opts.title],
    [],
    ['รายรับ', s.income],
    ['ต้นทุนปู', s.direct],
    ['ค่าใช้จ่ายฟาร์ม', s.indirect],
    ['กำไร', s.profit],
    [],
    ['หมวด', 'ประเภท', 'ยอด (บาท)'],
    ...s.byCat.map((c) => [CATEGORY_META[c.cat].label, typeLabel(c.group), c.amount]),
  ]
  const rows: (string | number)[][] = [
    ['วันที่', 'ประเภท', 'หมวด', 'รายการ', 'รายละเอียด', 'ระบบปู', 'รายรับ', 'รายจ่าย', 'ที่มา'],
    ...[...opts.rows]
      .sort((a, b) => a.at.localeCompare(b.at))
      .map((r) => [
        fmtDayLong(r.at),
        typeLabel(r.group),
        CATEGORY_META[r.category].label,
        r.title,
        r.detail ?? '',
        r.systemName ?? '',
        r.group === 'INCOME' ? r.amount : '',
        r.group === 'INCOME' ? '' : r.amount,
        SOURCE_NOTE[r.source] ?? 'ลงเอง',
      ]),
  ]
  const lots: (string | number)[][] = [
    ['ล็อต (วันที่รับ)', 'ระบบปู', 'ซื้อจาก', 'จำนวนปู', 'ขายแล้ว', 'ตาย', 'ยังเลี้ยง', 'ราคาล็อต', 'ขายได้', 'ค่าอาหาร+ค่าฟาร์ม (ประมาณ)', 'กำไร', 'หมายเหตุ'],
    ...opts.lots.map((l) => [
      fmtDayLong(l.receivedAt),
      l.systemName,
      l.seller ?? '',
      l.crabs,
      l.sold,
      l.dead,
      l.alive,
      l.cost ?? '',
      l.revenue,
      l.shared,
      l.profit,
      [l.costMissing ? 'ยังไม่ใส่ราคาล็อต' : '', l.finished ? '' : 'ยังขายไม่หมด'].filter(Boolean).join(' · '),
    ]),
  ]
  const wb = XLSX.utils.book_new()
  const add = (name: string, data: (string | number)[][], widths: number[]) => {
    const ws = XLSX.utils.aoa_to_sheet(data)
    ws['!cols'] = widths.map((w) => ({ wch: w }))
    XLSX.utils.book_append_sheet(wb, ws, name)
  }
  add('สรุป', summary, [22, 18, 14])
  add('รายการ', rows, [26, 16, 14, 26, 24, 16, 12, 12, 16])
  add('กำไรรายล็อต', lots, [26, 16, 18, 10, 9, 7, 9, 11, 11, 24, 11, 24])
  XLSX.writeFile(wb, opts.fileName)
}
