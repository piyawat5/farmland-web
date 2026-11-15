import { computed, reactive } from 'vue'
import { useAuthStore } from '@/stores/auth'
import { tourOf, type TourTopic } from './tours'

// ════════════════════════════════════════════════════════════════════
//  สถานะ "สอนทีละขั้น" (ตัวเดียวทั้งแอป) — TourOverlay.vue วาด · LearnView เริ่ม
//  ดูจบ = จำใน uiPrefs.tours { [key]: true } → หน้าสอนใช้งานขึ้น ✓ ดูแล้ว
// ════════════════════════════════════════════════════════════════════

export const tour = reactive({ topic: null as TourTopic | null, index: 0 })

export const tourStep = computed(() => tour.topic?.steps[tour.index] ?? null)
export const tourTotal = computed(() => tour.topic?.steps.length ?? 0)

export function startTour(key: string) {
  const t = tourOf(key)
  if (!t) return
  tour.topic = t
  tour.index = 0
}

export function nextStep() {
  if (tour.topic && tour.index < tour.topic.steps.length - 1) tour.index++
}
export function prevStep() {
  if (tour.index > 0) tour.index--
}

/** done = ดูครบทุกขั้น (จำว่าดูแล้ว) · false = กดข้าม */
export function finishTour(done: boolean) {
  const key = tour.topic?.key
  tour.topic = null
  tour.index = 0
  if (!done || !key) return
  const auth = useAuthStore()
  const seen = ((auth.me?.uiPrefs ?? {}) as { tours?: Record<string, boolean> }).tours ?? {}
  if (!seen[key]) auth.savePrefs({ tours: { ...seen, [key]: true } })
}

export const toursSeen = () => (((useAuthStore().me?.uiPrefs ?? {}) as { tours?: Record<string, boolean> }).tours ?? {}) as Record<string, boolean>
