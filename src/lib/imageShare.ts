// ════════════════════════════════════════════════════════════════════
//  imageShare — util ก๊อป/ดาวน์โหลด/แชร์รูป + โหลดรูป cross-origin (ข้อ 2)
//  ใช้ทั้งแกลเลอรีรูปปูล่าสุด (ProgressView) และเอกสารใบเสร็จ (CommerceView)
// ════════════════════════════════════════════════════════════════════

/** เบราว์เซอร์รองรับ navigator.share ไฟล์ไหม */
export const canShareFiles =
  typeof navigator !== 'undefined' &&
  typeof (navigator as Navigator & { canShare?: unknown }).canShare === 'function'

/** โหลดรูปเป็น HTMLImageElement (crossOrigin=anonymous เพื่อวาดลง canvas ได้) */
export function loadImage(url: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image()
    img.crossOrigin = 'anonymous'
    img.onload = () => resolve(img)
    img.onerror = (e) => reject(e)
    img.src = url
  })
}

/** ดึงรูปจาก URL เป็น Blob (สำหรับก๊อป/แชร์รูปเดี่ยว) */
export async function urlToBlob(url: string): Promise<Blob> {
  const res = await fetch(url, { mode: 'cors' })
  if (!res.ok) throw new Error('โหลดรูปไม่สำเร็จ')
  return res.blob()
}

/** ก๊อปรูป (Blob) ลงคลิปบอร์ด — คืน true ถ้าสำเร็จ */
export async function copyImageBlob(blob: Blob): Promise<boolean> {
  try {
    // clipboard เขียนรูปได้เฉพาะ image/png — แปลงก่อนถ้าจำเป็น
    const png = blob.type === 'image/png' ? blob : await reencodePng(blob)
    await navigator.clipboard.write([new ClipboardItem({ 'image/png': png })])
    return true
  } catch {
    return false
  }
}

/**
 * ก๊อปรูปจาก URL ลงคลิปบอร์ด — คืน true ถ้าสำเร็จ
 * ⚠️ Safari: navigator.clipboard.write ต้องถูกเรียก "ทันที" หลังผู้ใช้กด
 * ถ้าไป await fetch ก่อน (เหมือน urlToBlob + copyImageBlob) จะหลุด user-gesture → ก๊อปไม่ได้
 * แก้โดยส่ง Promise<Blob> เข้า ClipboardItem แบบ synchronous (Safari/Chrome รองรับ)
 */
export async function copyImageFromUrl(url: string): Promise<boolean> {
  try {
    if (typeof ClipboardItem === 'undefined' || !navigator.clipboard?.write) return false
    const pngPromise = (async () => {
      const blob = await urlToBlob(url)
      return blob.type === 'image/png' ? blob : await reencodePng(blob)
    })()
    await navigator.clipboard.write([new ClipboardItem({ 'image/png': pngPromise })])
    return true
  } catch {
    // เบราว์เซอร์เก่าที่ไม่รองรับ Promise ใน ClipboardItem → ลองแบบดึงมาก่อนค่อยเขียน
    try {
      return await copyImageBlob(await urlToBlob(url))
    } catch {
      return false
    }
  }
}

/** re-encode Blob ใดๆ เป็น PNG ผ่าน canvas */
async function reencodePng(blob: Blob): Promise<Blob> {
  const url = URL.createObjectURL(blob)
  try {
    const img = await loadImage(url)
    const canvas = document.createElement('canvas')
    canvas.width = img.naturalWidth
    canvas.height = img.naturalHeight
    canvas.getContext('2d')!.drawImage(img, 0, 0)
    return await new Promise<Blob>((resolve, reject) =>
      canvas.toBlob((b) => (b ? resolve(b) : reject(new Error('toBlob ล้มเหลว'))), 'image/png'),
    )
  } finally {
    URL.revokeObjectURL(url)
  }
}

/** ดาวน์โหลด Blob เป็นไฟล์ */
export function downloadBlob(blob: Blob, filename: string): void {
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url
  a.download = filename
  a.click()
  setTimeout(() => URL.revokeObjectURL(url), 1000)
}

/** แชร์ Blob เป็นไฟล์ผ่าน navigator.share — คืน true ถ้าแชร์ได้ */
export async function shareBlob(blob: Blob, title: string, filename: string): Promise<boolean> {
  const file = new File([blob], filename, { type: blob.type || 'image/png' })
  const nav = navigator as Navigator & {
    canShare?: (d: unknown) => boolean
    share?: (d: unknown) => Promise<void>
  }
  if (nav.canShare && nav.share && nav.canShare({ files: [file] })) {
    try {
      await nav.share({ files: [file], title })
      return true
    } catch {
      /* ผู้ใช้ยกเลิก */
      return true
    }
  }
  return false
}
