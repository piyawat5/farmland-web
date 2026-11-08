import { defineStore } from 'pinia'
import { ref } from 'vue'
import { taskApi } from '@/services'

// นับงานค้าง (PENDING) ไว้โชว์ badge บนเมนู — refresh จาก App + หลังเปลี่ยนสถานะใน TasksView
export const useTaskStore = defineStore('tasks', () => {
  const pendingCount = ref(0)

  async function refresh() {
    try {
      pendingCount.value = (await taskApi.list({ status: 'PENDING' })).length
    } catch {
      // เงียบไว้ — badge ไม่ใช่เรื่องคอขาดบาดตาย
    }
  }

  return { pendingCount, refresh }
})
