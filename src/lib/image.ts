// ════════════════════════════════════════════════════════════════════
//  ย่อรูปก่อนอัปโหลด — รูปจากมือถือ 4–8MB อัปช้าบนเน็ตฟาร์ม และเกินลิมิต 8MB ได้
//  ย่อด้านยาวสุดเหลือ 1600px เป็น JPEG (พอสำหรับส่องไข่/ซูมดู) · ย่อไม่ได้ (เช่น HEIC บน Chrome) = ส่งไฟล์เดิม
// ════════════════════════════════════════════════════════════════════

export async function shrinkImage(file: File, maxSide = 1600, quality = 0.85): Promise<File> {
  if (!file.type.startsWith('image/') || file.type === 'image/gif') return file
  try {
    const bitmap = await createImageBitmap(file)
    const scale = Math.min(1, maxSide / Math.max(bitmap.width, bitmap.height))
    if (scale === 1 && file.size < 1_500_000) {
      bitmap.close()
      return file
    }
    const w = Math.round(bitmap.width * scale)
    const h = Math.round(bitmap.height * scale)
    const canvas = document.createElement('canvas')
    canvas.width = w
    canvas.height = h
    canvas.getContext('2d')!.drawImage(bitmap, 0, 0, w, h)
    bitmap.close()
    const blob = await new Promise<Blob | null>((r) => canvas.toBlob(r, 'image/jpeg', quality))
    if (!blob || blob.size >= file.size) return file
    return new File([blob], file.name.replace(/\.[^.]+$/, '') + '.jpg', { type: 'image/jpeg' })
  } catch {
    return file
  }
}
