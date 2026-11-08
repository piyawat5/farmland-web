// ════════════════════════════════════════════════════════════════════
//  useImageZoom — กลไก zoom รูปกลาง ใช้ซ้ำได้ทุกหน้า (ข้อ 1)
//  รูปทุกที่เรียก openZoom(url) → overlay กลาง (ImageZoomOverlay ใน App.vue) เด้งขึ้น
// ════════════════════════════════════════════════════════════════════
import { ref } from 'vue'

// module-scoped → singleton เดียวทั้งแอป
const zoomSrc = ref<string | null>(null)

export function useImageZoom() {
  function openZoom(url: string | null | undefined) {
    if (url) zoomSrc.value = url
  }
  function closeZoom() {
    zoomSrc.value = null
  }
  return { zoomSrc, openZoom, closeZoom }
}
