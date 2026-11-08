// ════════════════════════════════════════════════════════════════════
//  imageMontage — วาดรูปปูหลายตัวลง canvas เดียว ("สร้างรูปรวม")
//  ใช้ร่วมกัน: หน้าพัฒนาการปู (ProgressView) + จองปู (CommerceView)
//  คืน dataUrl + blob (โยน SecurityError ถ้า canvas ถูก taint จากรูปข้ามโดเมน)
// ════════════════════════════════════════════════════════════════════
import { loadImage } from './imageShare'

export interface MontageItem {
  imageUrl: string
  title: string // เช่น "กล่อง A1"
  sub?: string // เช่น "6.0 ขีด · ไข่ 80%"
}

export interface MontageResult {
  dataUrl: string
  blob: Blob | null
}

// วาดรูปแบบ cover (เต็มกรอบ ตัดส่วนเกิน) ลงในสี่เหลี่ยม x,y,w,h
function drawCover(
  ctx: CanvasRenderingContext2D,
  img: HTMLImageElement,
  x: number,
  y: number,
  w: number,
  h: number,
) {
  const target = w / h
  const src = img.naturalWidth / img.naturalHeight
  let sw: number, sh: number, sx: number, sy: number
  if (src > target) {
    sh = img.naturalHeight
    sw = sh * target
    sx = (img.naturalWidth - sw) / 2
    sy = 0
  } else {
    sw = img.naturalWidth
    sh = sw / target
    sx = 0
    sy = (img.naturalHeight - sh) / 2
  }
  ctx.drawImage(img, sx, sy, sw, sh, x, y, w, h)
}

// ตัดข้อความให้พอดีความกว้าง (เติม … ท้าย)
function clipText(ctx: CanvasRenderingContext2D, text: string, maxW: number): string {
  if (ctx.measureText(text).width <= maxW) return text
  let t = text
  while (t.length > 1 && ctx.measureText(t + '…').width > maxW) t = t.slice(0, -1)
  return t + '…'
}

/** สร้างรูปรวมจากรายการรูป + คำกำกับ (title + sub 2 บรรทัด) */
export async function buildMontage(items: MontageItem[], heading: string): Promise<MontageResult> {
  const cols = Math.min(3, items.length)
  const rows = Math.ceil(items.length / cols)
  const cell = 320
  const pad = 20
  const gap = 14
  const label = 64 // พื้นที่คำกำกับ 2 บรรทัด (title + sub)
  const header = 60
  const W = pad * 2 + cols * cell + (cols - 1) * gap
  const H = header + pad + rows * (cell + label) + (rows - 1) * gap + pad
  const canvas = document.createElement('canvas')
  canvas.width = W
  canvas.height = H
  const ctx = canvas.getContext('2d')!
  ctx.fillStyle = '#ffffff'
  ctx.fillRect(0, 0, W, H)
  ctx.textBaseline = 'middle'
  ctx.fillStyle = '#1565c0'
  ctx.font = 'bold 30px "IBM Plex Sans Thai", sans-serif'
  ctx.fillText(heading, pad, header / 2 + 8)

  const loaded = await Promise.all(
    items.map(async (it) => {
      try {
        return { it, img: await loadImage(it.imageUrl) }
      } catch {
        return { it, img: null as HTMLImageElement | null }
      }
    }),
  )
  loaded.forEach((entry, i) => {
    const r = Math.floor(i / cols)
    const c = i % cols
    const x = pad + c * (cell + gap)
    const y = header + pad + r * (cell + label + gap)
    ctx.fillStyle = '#eef1f4'
    ctx.fillRect(x, y, cell, cell)
    if (entry.img) drawCover(ctx, entry.img, x, y, cell, cell)
    // บรรทัดชื่อ (กล่อง)
    ctx.fillStyle = '#0d47a1'
    ctx.font = 'bold 22px "IBM Plex Sans Thai", sans-serif'
    ctx.fillText(clipText(ctx, entry.it.title, cell), x, y + cell + 18)
    // บรรทัดรอง (ไซส์ + %ไข่/เนื้อ)
    if (entry.it.sub) {
      ctx.fillStyle = '#455a64'
      ctx.font = '18px "IBM Plex Sans Thai", sans-serif'
      ctx.fillText(clipText(ctx, entry.it.sub, cell), x, y + cell + 44)
    }
  })
  const dataUrl = canvas.toDataURL('image/png') // โยน SecurityError ถ้า canvas ถูก taint
  const blob = await new Promise<Blob | null>((res) => canvas.toBlob((b) => res(b), 'image/png'))
  return { dataUrl, blob }
}
