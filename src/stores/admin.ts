import { ref } from 'vue'
import { defineStore } from 'pinia'
import { api } from '@/api'

// ตัวเลขที่หลังบ้านต้องเห็นตลอด (ป้ายแดงที่เมนู "สลิปรอตรวจ")
export const useAdminStore = defineStore('admin', () => {
  const pendingSlips = ref(0)

  async function refreshCounts() {
    try {
      const o = await api.admin.overview()
      pendingSlips.value = o.pendingSlips
    } catch {
      /* ไม่ใช่แอดมิน / เดโม */
    }
  }

  return { pendingSlips, refreshCounts }
})
