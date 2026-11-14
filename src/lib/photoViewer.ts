import { reactive } from 'vue'

// ════════════════════════════════════════════════════════════════════
//  ตัวดูรูปกลาง (ข้อ 4.6.13.8 / 4.7.2 / 4.7.3) — ใช้กับรูปปูทุกที่ในระบบ
//  เปิดด้วย openPhotos(items, index) → ลูกศรซ้าย-ขวา · ซูมเฉพาะในรูป · มุมซ้ายบนบอกว่าเป็นปูตัวไหน
// ════════════════════════════════════════════════════════════════════

export interface ViewerPhoto {
  url: string
  /** บรรทัดบน เช่น "กล่อง A1 · หน้า A1" */
  title: string
  /** บรรทัดล่าง เช่น "เช็ควันอังคารที่ 4 พ.ย. 69 · 3.4 ขีด · ไข่ 80%" */
  subtitle?: string
}

export const photoViewer = reactive({
  open: false,
  items: [] as ViewerPhoto[],
  index: 0,
})

export function openPhotos(items: ViewerPhoto[], index = 0) {
  if (!items.length) return
  photoViewer.items = items
  photoViewer.index = Math.min(Math.max(0, index), items.length - 1)
  photoViewer.open = true
}

export function closePhotos() {
  photoViewer.open = false
}
