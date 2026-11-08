import { baht, num } from '@/lib/format'
import type { ReceiptSettings } from '@/types/api'

// ── สร้างเอกสารใบเสนอราคา/ใบเสร็จ (ข้อ 3, 5) ────────────────────────────
// แยกออกจาก CommerceView เพื่อใช้ร่วมกับหน้าร้าน public (PublicShopView)
// markup ใช้ class .farmdoc-* ใน styles/receipt.css (import global ใน main.ts)

export const DEFAULT_BLOCKS = ['header', 'customer', 'items', 'summary', 'footer'] as const
export type BlockKey = (typeof DEFAULT_BLOCKS)[number]
export const DEFAULT_ACCENT = '#2e7d32'
export const BLOCK_LABELS: Record<BlockKey, string> = {
  header: 'หัวเอกสาร (โลโก้ + ชื่อร้าน + ชื่อเอกสาร)',
  customer: 'ข้อมูลลูกค้า + เลขที่/วันที่',
  items: 'ตารางรายการปู',
  summary: 'สรุป + ยอดรวม',
  footer: 'หมายเหตุ + ลายเซ็น',
}

export type DocItem = {
  code: string
  typeLabel: string
  khit: string
  kg: string
  price: string // ราคาปูตัวนี้ (เดิมเป็น %ไข่ — ลูกค้าอยากเห็นราคารายตัวมากกว่า)
}
export type DocOpts = {
  kind: 'quotation' | 'receipt'
  docNo: string
  date: string
  buyer: { name: string; phone?: string | null } | null
  items: DocItem[]
  eggCount: number
  meatCount: number
  totalKg: string
  pricePerKg?: number | null
  total: number
}
export type ReceiptCfg = {
  shopName: string | null
  logoUrl: string | null
  color: string
  footerNote: string | null
  blockOrder: BlockKey[]
}

export function esc(s: string): string {
  return s.replace(
    /[&<>"']/g,
    (m) =>
      ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[m] as string,
  )
}

export function normalizeOrder(order?: string[] | null): BlockKey[] {
  const valid = (order ?? []).filter((k): k is BlockKey =>
    (DEFAULT_BLOCKS as readonly string[]).includes(k),
  )
  for (const k of DEFAULT_BLOCKS) if (!valid.includes(k)) valid.push(k) // เติมบล็อกที่ขาด
  return valid
}

/** แปลง receiptSettings (จากระบบ) → ReceiptCfg พร้อม default */
export function resolveReceiptCfg(s: ReceiptSettings | null | undefined): ReceiptCfg {
  const r: ReceiptSettings = s ?? {}
  return {
    shopName: r.shopName || null,
    logoUrl: r.logoUrl || null,
    color: r.color || DEFAULT_ACCENT,
    footerNote: r.footerNote || null,
    blockOrder: normalizeOrder(r.blockOrder),
  }
}

/** สร้าง "เนื้อใน" เอกสาร (v-html) เพื่อ render เป็นรูปด้วย html2canvas */
export function buildDocMarkup(
  opts: DocOpts,
  cfg: ReceiptCfg,
  brandFallback = 'ฟาร์มปูคอนโด',
): string {
  const title = opts.kind === 'quotation' ? 'ใบเสนอราคา' : 'ใบเสร็จรับเงิน'
  const titleEn = opts.kind === 'quotation' ? 'QUOTATION' : 'RECEIPT'
  const brand = cfg.shopName || brandFallback
  const logo = cfg.logoUrl
    ? `<img class="fd-logo" src="${esc(cfg.logoUrl)}" crossorigin="anonymous" alt="logo" />`
    : `<span class="fd-logo-emoji">🦀</span>`
  // ข้อ 7.1: เอาคอลัมน์น้ำหนัก (กก./กรัม) ออกจากตารางรายการ (ยอดน้ำหนักรวมยังอยู่ในสรุป)
  const rows = opts.items
    .map(
      (it, i) => `<tr>
        <td class="c">${i + 1}</td>
        <td>${esc(it.code)}</td>
        <td>${esc(it.typeLabel)}</td>
        <td class="c">${esc(it.khit)}</td>
        <td class="r">${esc(it.price)}</td>
      </tr>`,
    )
    .join('')
  const priceLine =
    opts.pricePerKg != null && opts.pricePerKg > 0
      ? `<tr><td>ราคาต่อกิโลกรัม</td><td class="r">${num(opts.pricePerKg)} บาท/กก.</td></tr>`
      : ''
  const footNote =
    cfg.footerNote ||
    (opts.kind === 'quotation'
      ? 'ใบเสนอราคานี้ยืนราคา 3 วัน · ราคานี้ยังไม่รวมค่าจัดส่ง (ถ้ามี)'
      : 'ได้รับสินค้าและชำระเงินครบถ้วนแล้ว')

  // แต่ละบล็อกจัดลำดับได้ (ข้อ 3.5)
  const blocks: Record<BlockKey, string> = {
    header: `<div class="fd-head">
      <div class="fd-brandwrap">${logo}<div class="fd-brand">${esc(brand)}<small>ระบบเลี้ยงปูคอนโด</small></div></div>
      <div class="fd-title"><div class="t">${title}</div><div class="en">${titleEn}</div></div>
    </div>`,
    customer: `<div class="fd-meta">
      <div class="fd-box"><span class="fd-label">ลูกค้า:</span> <b>${esc(opts.buyer?.name ?? '-')}</b>
        ${opts.buyer?.phone ? `<br><span class="fd-label">โทร:</span> ${esc(opts.buyer.phone)}` : ''}</div>
      <div class="fd-box" style="text-align:right">
        <span class="fd-label">เลขที่:</span> ${esc(opts.docNo)}<br>
        <span class="fd-label">วันที่:</span> ${esc(opts.date)}</div>
    </div>`,
    items: `<table class="fd-items">
      <thead><tr><th class="c">#</th><th>รหัสปู</th><th>ชนิด</th><th class="c">ไซส์</th><th class="r">ราคา (บาท)</th></tr></thead>
      <tbody>${rows}</tbody>
    </table>`,
    summary: `<div class="fd-compo">สรุปรายการ: ปูไข่ <b>${opts.eggCount}</b> ตัว · ปูเนื้อ <b>${opts.meatCount}</b> ตัว · รวมทั้งหมด <b>${opts.items.length}</b> ตัว</div>
    <div class="fd-summary"><table>
      <tr><td>น้ำหนักรวม</td><td class="r">${esc(opts.totalKg)} กก.</td></tr>
      ${priceLine}
      <tr class="fd-total"><td>ยอดรวมสุทธิ</td><td class="r">${baht(opts.total)}</td></tr>
    </table></div>`,
    footer: `<div class="fd-foot">
      <div>${esc(footNote)}<br>ขอบคุณที่อุดหนุนครับ 🦀</div>
      <div class="fd-sign">ผู้รับสินค้า<div class="fd-line"></div></div>
    </div>`,
  }
  // ข้อ 7.2: ตัวหนังสือลายน้ำใหญ่เฉียงด้านหลัง (ดึงจากชื่อฟาร์ม/ร้าน)
  const watermark = `<div class="fd-watermark">${esc(brand)}</div>`
  const content = `<div class="fd-content">${cfg.blockOrder.map((k) => blocks[k]).join('\n')}</div>`
  return watermark + content
}
