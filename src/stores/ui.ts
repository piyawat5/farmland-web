import { defineStore } from 'pinia'
import { ref } from 'vue'
import { apiErrorMessage } from '@/lib/api'

// Snackbar/toast กลาง — แจ้งเตือนให้เห็นชัด (แทน error ที่ขึ้นหลัง modal)
export const useUiStore = defineStore('ui', () => {
  const show = ref(false)
  const text = ref('')
  const color = ref<'error' | 'success' | 'info' | 'warning'>('error')

  function notify(msg: string, c: 'error' | 'success' | 'info' | 'warning' = 'info') {
    text.value = msg
    color.value = c
    show.value = true
  }
  const success = (msg: string) => notify(msg, 'success')
  const error = (e: unknown) => notify(apiErrorMessage(e), 'error')

  return { show, text, color, notify, success, error }
})
