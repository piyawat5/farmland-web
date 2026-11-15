import { computed, onMounted, ref } from 'vue'
import type { GridCrab } from '@/api/types'
import { boxLabel } from '@/lib/farm'
import { useFarmStore } from '@/stores/farm'

// ผังกล่องของระบบที่เลือก (แถบบน) สำหรับการ์ด "ปูพร้อมขาย" / "ปูถึงรอบเช็ค"
// ผังที่จำไว้โชว์ก่อนได้ แล้วโหลดใหม่เบื้องหลัง · 2 การ์ดเปิดพร้อมกัน = โหลดครั้งเดียว
let pending: Promise<void> | null = null

export function useHomeGrid() {
  const farm = useFarmStore()
  const grid = computed(() => (farm.grid && farm.grid.system.id === farm.current?.id ? farm.grid : null))
  const loading = ref(!grid.value)

  onMounted(async () => {
    await farm.ensureLoaded()
    if (farm.current) {
      if (!pending) pending = farm.loadGrid().finally(() => (pending = null))
      await pending.catch(() => undefined)
    }
    loading.value = false
  })

  /** "A1" หรือ "หน้า A1" */
  function placeOf(c: GridCrab): string {
    const g = grid.value
    const box = g?.boxes.find((b) => b.id === c.boxId)
    return g && box ? boxLabel(g.system.layout, box.side, box.code) : c.name
  }

  /** ชื่อระบบ (โชว์เมื่อมีหลายระบบ) */
  const systemSub = computed(() => (farm.systems.length > 1 && farm.current ? farm.current.name : null))

  return { farm, grid, loading, placeOf, systemSub }
}
