import { defineStore } from 'pinia'
import { ref, computed } from 'vue'
import { systemApi } from '@/services'
import type { CrabSystem } from '@/types/api'

// ระบบปูที่ active อยู่ — ใช้ร่วมทุกหน้า (water/crab/dashboard key ตาม systemId)
export const useSystemStore = defineStore('system', () => {
  const systems = ref<CrabSystem[]>([])
  const activeId = ref<number | null>(null)
  const loaded = ref(false)

  const activeSystem = computed(() => systems.value.find((s) => s.id === activeId.value) ?? null)

  async function load(force = false) {
    if (loaded.value && !force) return
    systems.value = await systemApi.list()
    if (activeId.value == null && systems.value.length) activeId.value = systems.value[0].id
    loaded.value = true
  }

  // สร้างระบบใหม่ + (ถ้าระบุ) gen กล่องเป็นตาราง row × column แล้วสลับไป active
  async function createSystem(payload: {
    name: string
    waterVolumeL?: number | null
    rows?: number
    cols?: number
    notifyEmail?: string | null
  }) {
    const sys = await systemApi.create({
      name: payload.name,
      waterVolumeL: payload.waterVolumeL ?? null,
      notifyEmail: payload.notifyEmail ?? null,
    })
    if (payload.rows && payload.cols) {
      await systemApi.generateGrid(sys.id, { rows: payload.rows, cols: payload.cols })
    }
    await load(true)
    activeId.value = sys.id
    return sys
  }

  return { systems, activeId, activeSystem, loaded, load, createSystem }
})
