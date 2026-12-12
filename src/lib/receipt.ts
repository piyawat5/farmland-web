import type { CrabType, SaleStatus, WeightUnit } from '@/api/types'
import { crabTypeOf, pctLabel } from './farm'
import { fmtDayLong } from './date'
import { fmtBaht, fmtWeight } from './format'
import { fmtKg } from './sale'

// ════════════════════════════════════════════════════════════════════
//  ใบเสร็จ / ใบจอง เป็นรูป (ข้อ 4.14.4) — มีรูปปูทุกตัว + น้ำหนัก + % ไข่ + ราคา
//  วาดลง canvas เอง (ไม่ใช้ html2canvas: สะดุดกับสีแบบใหม่ของธีม เช่น color-mix) → ได้ PNG กว้าง 1080 ส่ง LINE ชัด
// ════════════════════════════════════════════════════════════════════

export type ReceiptItem = {
  name: string
  place: string
  type: CrabType
  weightG: number | null
  pct: number | null
  photoUrl: string | null
  price: number
  pricePerKg: number | null
}

export type ReceiptData = {
  shopName: string
  status: SaleStatus | 'DRAFT'
  no: number | null
  date: string
  customer: { name: string; phone: string | null } | null
  items: ReceiptItem[]
  total: number
  note: string | null
  weightUnit: WeightUnit
}

const W = 1080
const PAD = 48
const ACCENT = '#7E5433'
const INK = '#2C1E14'
const MUTED = '#6F5B4B'
const LINE = '#E7E0D8'
const FONT = "'Kanit', 'Noto Sans Thai', sans-serif"

const font = (weight: number, size: number) => `${weight} ${size}px ${FONT}`

function loadImage(url: string): Promise<HTMLImageElement | null> {
  return new Promise((resolve) => {
    const img = new Image()
    // รูปจาก Cloudinary ต้องขอแบบ CORS ไม่งั้นวาดแล้ว canvas "เปื้อน" แปลงเป็นไฟล์ไม่ได้
    if (!url.startsWith('data:') && !url.startsWith('blob:')) img.crossOrigin = 'anonymous'
    img.onload = () => resolve(img)
    img.onerror = () => resolve(null)
    img.src = url
  })
}

/** ตัดข้อความให้พอดีความกว้าง (เติม …) */
function fit(ctx: CanvasRenderingContext2D, text: string, maxW: number): string {
  if (ctx.measureText(text).width <= maxW) return text
  let t = text
  while (t.length > 1 && ctx.measureText(t + '…').width > maxW) t = t.slice(0, -1)
  return t + '…'
}

function roundRect(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number) {
  ctx.beginPath()
  ctx.moveTo(x + r, y)
  ctx.arcTo(x + w, y, x + w, y + h, r)
  ctx.arcTo(x + w, y + h, x, y + h, r)
  ctx.arcTo(x, y + h, x, y, r)
  ctx.arcTo(x, y, x + w, y, r)
  ctx.closePath()
}

/**
 * วาดรูปลงผืนผ้าใบของมันเองก่อน (ขนาดไม่เล็กกว่ากรอบปลายทาง)
 * ⚠️ Chrome: SVG ที่ไม่มี width/height + drawImage แบบตัดบางส่วน (source rect) ขยายใหญ่แล้วได้สีดำทั้งกรอบ
 *    → แปลงเป็นภาพเต็มก่อน แล้วค่อยตัดจากผืนนี้ (ใช้ได้กับรูปทุกชนิด)
 */
function rasterize(img: HTMLImageElement, minW: number, minH: number): HTMLCanvasElement | null {
  const w0 = img.naturalWidth || img.width
  const h0 = img.naturalHeight || img.height
  if (!w0 || !h0) return null
  const k = Math.max(1, minW / w0, minH / h0)
  const c = document.createElement('canvas')
  c.width = Math.round(w0 * k)
  c.height = Math.round(h0 * k)
  c.getContext('2d')!.drawImage(img, 0, 0, c.width, c.height)
  return c
}

/** วาดรูปแบบ cover ลงกรอบมุมมน */
function drawCover(ctx: CanvasRenderingContext2D, img: HTMLCanvasElement, x: number, y: number, w: number, h: number, r: number) {
  const scale = Math.max(w / img.width, h / img.height)
  const sw = w / scale
  const sh = h / scale
  const sx = (img.width - sw) / 2
  const sy = (img.height - sh) / 2
  ctx.save()
  roundRect(ctx, x, y, w, h, r)
  ctx.clip()
  ctx.drawImage(img, sx, sy, sw, sh, x, y, w, h)
  ctx.restore()
}

export const receiptTitle = (s: ReceiptData['status']) => (s === 'RESERVED' ? 'ใบจองปู' : s === 'DONE' ? 'ใบเสร็จรับเงิน' : s === 'CANCELLED' ? 'ใบขาย (ยกเลิกแล้ว)' : 'ใบเสนอราคา')

export async function drawReceipt(d: ReceiptData): Promise<HTMLCanvasElement> {
  try {
    await Promise.all([document.fonts.load(font(400, 30)), document.fonts.load(font(600, 30)), document.fonts.load(font(700, 30))])
  } catch {
    /* ไม่มีฟอนต์ = ใช้ฟอนต์เครื่อง */
  }
  const n = d.items.length
  const cols = n === 1 ? 1 : n <= 4 ? 2 : n <= 30 ? 3 : 4
  const gap = 20
  const cw = (W - PAD * 2 - gap * (cols - 1)) / cols
  const ph = Math.round(cw * (cols === 1 ? 0.6 : 0.75))
  const th = cols >= 4 ? 128 : 150
  const ch = ph + th
  const rows = Math.ceil(n / cols)

  const headH = 230
  const custH = d.customer ? 96 : 0
  const gridH = rows * ch + (rows - 1) * gap
  const sumH = 250
  const noteH = d.note ? 70 : 0
  const footH = 110
  const H = headH + custH + 40 + gridH + 40 + sumH + noteH + footH

  const canvas = document.createElement('canvas')
  canvas.width = W
  canvas.height = H
  const ctx = canvas.getContext('2d')!
  ctx.fillStyle = '#ffffff'
  ctx.fillRect(0, 0, W, H)
  ctx.textBaseline = 'alphabetic'

  // ── หัว ──
  ctx.fillStyle = ACCENT
  ctx.fillRect(0, 0, W, 14)
  ctx.fillStyle = INK
  ctx.font = font(700, 50)
  ctx.fillText(fit(ctx, `🦀 ${d.shopName}`, W * 0.55), PAD, 104)
  ctx.font = font(400, 26)
  ctx.fillStyle = MUTED
  ctx.fillText(d.date, PAD, 150)

  ctx.textAlign = 'right'
  ctx.fillStyle = d.status === 'CANCELLED' ? '#dc2626' : ACCENT
  ctx.font = font(700, 44)
  ctx.fillText(receiptTitle(d.status), W - PAD, 100)
  ctx.font = font(400, 26)
  ctx.fillStyle = MUTED
  if (d.no != null) ctx.fillText(`เลขที่ ${d.no}`, W - PAD, 146)
  ctx.textAlign = 'left'
  ctx.strokeStyle = LINE
  ctx.lineWidth = 2
  ctx.beginPath()
  ctx.moveTo(PAD, headH - 30)
  ctx.lineTo(W - PAD, headH - 30)
  ctx.stroke()

  let y = headH
  if (d.customer) {
    ctx.font = font(400, 28)
    ctx.fillStyle = MUTED
    ctx.fillText('ลูกค้า', PAD, y + 30)
    ctx.font = font(600, 34)
    ctx.fillStyle = INK
    const who = d.customer.phone ? `${d.customer.name} · ${d.customer.phone}` : d.customer.name
    ctx.fillText(fit(ctx, who, W - PAD * 2 - 100), PAD + 100, y + 32)
    y += custH
  }
  y += 10

  // ── ปูทีละตัว (รูป + รายละเอียด) ──
  const loaded = await Promise.all(d.items.map((i) => (i.photoUrl ? loadImage(i.photoUrl) : Promise.resolve(null))))
  const imgs = loaded.map((im) => (im ? rasterize(im, cw, ph) : null))
  d.items.forEach((it, i) => {
    const col = i % cols
    const row = Math.floor(i / cols)
    const x = PAD + col * (cw + gap)
    const top = y + row * (ch + gap)
    ctx.fillStyle = '#FAF8F5'
    roundRect(ctx, x, top, cw, ch, 22)
    ctx.fill()
    ctx.strokeStyle = LINE
    ctx.lineWidth = 2
    ctx.stroke()

    const img = imgs[i]
    if (img) drawCover(ctx, img, x, top, cw, ph, 22)
    else {
      ctx.save()
      roundRect(ctx, x, top, cw, ph, 22)
      ctx.clip()
      ctx.fillStyle = '#E7E0D8'
      ctx.fillRect(x, top, cw, ph)
      ctx.restore()
      ctx.font = font(400, Math.round(ph * 0.35))
      ctx.textAlign = 'center'
      ctx.fillText('🦀', x + cw / 2, top + ph * 0.62)
      ctx.textAlign = 'left'
    }
    // แถบสีชนิดปู
    ctx.fillStyle = crabTypeOf(it.type).color
    ctx.fillRect(x, top + ph, cw, 6)

    const tx = x + 18
    const tw = cw - 36
    const small = cols >= 4
    ctx.fillStyle = INK
    ctx.font = font(600, small ? 24 : 28)
    const label = it.place && it.place !== it.name ? `${it.name} · ${it.place}` : it.name
    ctx.fillText(fit(ctx, label, tw), tx, top + ph + (small ? 40 : 46))
    ctx.font = font(400, small ? 20 : 23)
    ctx.fillStyle = MUTED
    const pl = pctLabel(it.type)
    const facts = [crabTypeOf(it.type).label, it.weightG != null ? fmtWeight(it.weightG, d.weightUnit) : null, pl && it.pct != null ? `${pl} ${it.pct}%` : null]
      .filter(Boolean)
      .join(' · ')
    ctx.fillText(fit(ctx, facts, tw), tx, top + ph + (small ? 74 : 86))
    ctx.fillStyle = INK
    ctx.font = font(700, small ? 26 : 32)
    ctx.textAlign = 'right'
    ctx.fillText(fmtBaht(it.price), x + cw - 18, top + ch - (small ? 16 : 20))
    ctx.textAlign = 'left'
    if (it.pricePerKg) {
      ctx.font = font(400, small ? 18 : 20)
      ctx.fillStyle = MUTED
      ctx.fillText(`${it.pricePerKg.toLocaleString('th-TH')} บ./กก.`, tx, top + ch - (small ? 18 : 24))
    }
  })
  y += gridH + 40

  // ── สรุป ──
  ctx.fillStyle = '#FFF1DE'
  roundRect(ctx, PAD, y, W - PAD * 2, sumH - 30, 26)
  ctx.fill()
  const counts = (['EGG', 'MEAT', 'SOFT'] as CrabType[])
    .map((t) => ({ t, n: d.items.filter((i) => i.type === t).length }))
    .filter((c) => c.n)
    .map((c) => `${crabTypeOf(c.t).label} ${c.n}`)
  const totalG = d.items.reduce((s, i) => s + (i.weightG ?? 0), 0)
  ctx.fillStyle = INK
  ctx.font = font(400, 28)
  ctx.fillText(`${counts.join(' · ')}  ·  รวม ${n} ตัว`, PAD + 32, y + 62)
  if (totalG > 0) {
    ctx.fillStyle = MUTED
    ctx.fillText(`น้ำหนักรวม ${fmtKg(totalG)}`, PAD + 32, y + 110)
  }
  ctx.fillStyle = INK
  ctx.font = font(600, 30)
  ctx.fillText('ยอดรวม', PAD + 32, y + 178)
  ctx.textAlign = 'right'
  ctx.fillStyle = ACCENT
  ctx.font = font(700, 64)
  ctx.fillText(fmtBaht(d.total), W - PAD - 32, y + 186)
  ctx.textAlign = 'left'
  y += sumH

  if (d.note) {
    ctx.fillStyle = MUTED
    ctx.font = font(400, 26)
    ctx.fillText(fit(ctx, `หมายเหตุ: ${d.note}`, W - PAD * 2), PAD, y + 20)
    y += noteH
  }

  ctx.textAlign = 'center'
  ctx.fillStyle = MUTED
  ctx.font = font(400, 26)
  const thanks = d.status === 'RESERVED' ? 'จองไว้ให้แล้ว ขอบคุณที่อุดหนุนครับ 🦀' : 'ขอบคุณที่อุดหนุนครับ 🦀'
  ctx.fillText(thanks, W / 2, y + 50)
  ctx.textAlign = 'left'
  return canvas
}

export function canvasToBlob(canvas: HTMLCanvasElement): Promise<Blob> {
  return new Promise((resolve, reject) => canvas.toBlob((b) => (b ? resolve(b) : reject(new Error('สร้างรูปไม่สำเร็จ'))), 'image/png'))
}

/** วันที่บนใบ */
export const receiptDate = (iso: string | null | undefined) => fmtDayLong(iso ?? new Date())
