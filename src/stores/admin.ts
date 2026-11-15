import { ref } from 'vue'
import { defineStore } from 'pinia'
import { api } from '@/api'

// ตัวเลขที่หลังบ้านต้องเห็นตลอด (ป้ายแดงที่เมนู สลิปรอตรวจ / แจ้งปัญหาที่ยังไม่อ่าน / ไอเดียรอพิจารณา)
export const useAdminStore = defineStore('admin', () => {
  const pendingSlips = ref(0)
  const unreadBugs = ref(0)
  const pendingIdeas = ref(0)

  async function refreshCounts() {
    try {
      const o = await api.admin.overview()
      pendingSlips.value = o.pendingSlips
      unreadBugs.value = o.unreadBugs ?? 0
      pendingIdeas.value = o.pendingIdeas ?? 0
    } catch {
      /* ไม่ใช่แอดมิน / เดโม */
    }
  }

  return { pendingSlips, unreadBugs, pendingIdeas, refreshCounts }
})
