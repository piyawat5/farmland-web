// ════════════════════════════════════════════════════════════════════
//  ส่งรูปให้คนอื่น: แชร์ (มือถือ → LINE/Messenger) · คัดลอกรูป (คอม) · ดาวน์โหลด
//  (ย่อมาจาก v1 lib/imageShare.ts)
// ════════════════════════════════════════════════════════════════════

type ShareNav = Navigator & { canShare?: (d: unknown) => boolean; share?: (d: unknown) => Promise<void> }

/** เครื่องนี้แชร์ไฟล์รูปได้ไหม (มือถือส่วนใหญ่ได้ · คอมส่วนใหญ่ไม่ได้) */
export function canShareFiles(): boolean {
  if (typeof navigator === 'undefined') return false
  const nav = navigator as ShareNav
  if (!nav.canShare || !nav.share) return false
  try {
    return nav.canShare({ files: [new File([new Blob(['x'], { type: 'image/png' })], 'x.png', { type: 'image/png' })] })
  } catch {
    return false
  }
}

/** แชร์รูป — true = เปิดหน้าแชร์ได้ (ผู้ใช้กดยกเลิกเองก็นับว่าได้) */
export async function shareBlob(blob: Blob, title: string, filename: string): Promise<boolean> {
  const file = new File([blob], filename, { type: blob.type || 'image/png' })
  const nav = navigator as ShareNav
  if (!nav.canShare?.({ files: [file] }) || !nav.share) return false
  try {
    await nav.share({ files: [file], title })
  } catch {
    /* ผู้ใช้ยกเลิก */
  }
  return true
}

/** คัดลอกรูปลงคลิปบอร์ด (วางใน LINE บนคอมได้) */
export async function copyBlob(blob: Blob): Promise<boolean> {
  try {
    if (typeof ClipboardItem === 'undefined' || !navigator.clipboard?.write) return false
    await navigator.clipboard.write([new ClipboardItem({ 'image/png': blob })])
    return true
  } catch {
    return false
  }
}

export function downloadBlob(blob: Blob, filename: string): void {
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url
  a.download = filename
  a.click()
  setTimeout(() => URL.revokeObjectURL(url), 1000)
}
