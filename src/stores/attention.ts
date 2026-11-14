import { computed, ref } from 'vue'
import { defineStore } from 'pinia'
import { api } from '@/api'
import type { AttentionItem } from '@/api/types'

// ════════════════════════════════════════════════════════════════════
//  ป้าย ⚠ นำทาง — ข้อมูลชุดเดียว ใช้ 3 ที่: ⚠ ที่เมนู · ⚠ ที่ปุ่ม (AttentionMark) · รายการเริ่มต้นใช้งาน
//  กล่องข้อความชี้ปุ่มกดปิดได้ (จำในเครื่อง) แต่ ⚠ อยู่จนกว่าจะทำจริง
// ════════════════════════════════════════════════════════════════════

const DISMISS_KEY = 'farmland.v2.attentionBubbleDismissed'

function readDismissed(): string[] {
  try {
    return JSON.parse(localStorage.getItem(DISMISS_KEY) ?? '[]')
  } catch {
    return []
  }
}

export const useAttentionStore = defineStore('attention', () => {
  const items = ref<AttentionItem[]>([])
  /** โหลดสำเร็จอย่างน้อย 1 ครั้งแล้ว (กันรายการเริ่มต้นใช้งานกระพริบเป็น "ทำแล้ว" ตอนเปิดหน้า) */
  const loaded = ref(false)
  const dismissed = ref<string[]>(readDismissed())
  let loading: Promise<void> | null = null
  let again = false

  /** ทีละคำขอ — ถ้าสั่งซ้ำระหว่างรอ (เช่น เพิ่งใส่ราคาล็อต) จะโหลดอีกรอบหลังคำขอเดิมจบ ไม่ใช้ผลเก่า */
  async function load(): Promise<void> {
    if (loading) {
      again = true
      return loading
    }
    loading = api.attention
      .list()
      .then((list) => {
        items.value = list
        loaded.value = true
      })
      .catch(() => undefined)
      .finally(() => {
        loading = null
        if (again) {
          again = false
          void load()
        }
      })
    return loading
  }

  function clear() {
    items.value = []
  }

  const byTarget = computed(() => new Map(items.value.map((i) => [i.target, i])))
  const forMenu = (route: string) => items.value.filter((i) => i.menu === route)
  const setupItems = computed(() => items.value.filter((i) => i.level === 'setup'))

  const bubbleVisible = (key: string) => !dismissed.value.includes(key)
  function dismissBubble(key: string) {
    if (dismissed.value.includes(key)) return
    dismissed.value = [...dismissed.value, key]
    try {
      localStorage.setItem(DISMISS_KEY, JSON.stringify(dismissed.value))
    } catch {
      /* ignore */
    }
  }

  return { items, loaded, load, clear, byTarget, forMenu, setupItems, bubbleVisible, dismissBubble }
})
