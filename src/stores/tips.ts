import { defineStore } from 'pinia'
import { computed, ref } from 'vue'
import { api } from '@/api'
import type { DeathFacts, Tip } from '@/api/types'
import { ymd } from '@/lib/schedule'
import { DEATH_SEEN } from '@/content/tips'
import { useAuthStore } from './auth'

// ════════════════════════════════════════════════════════════════════
//  การ์ดแนะนำ + ป๊อปอัปปูตาย (L3) — อยู่หลังสวิตช์ `tips`
//  ปิดการ์ด/เคยเห็นป๊อปอัปเต็มแล้ว = จำใน uiPrefs.tips { [id]: 'YYYY-MM-DD' } (ไม่ต้อง migration)
//  ป๊อปอัปปูตายเปิดอยู่ = ป๊อปอัปงานด่วน/ประกาศต้องรู้รอก่อน (ไม่ซ้อน 2 หน้าต่าง)
// ════════════════════════════════════════════════════════════════════

export const useTipsStore = defineStore('tips', () => {
  const auth = useAuthStore()
  const list = ref<Tip[]>([])
  const death = ref<DeathFacts | null>(null)

  const enabled = computed(() => auth.has('tips'))
  const dismissed = computed(() => ((auth.me?.uiPrefs as Record<string, unknown> | null)?.tips ?? {}) as Record<string, string>)

  let req = 0
  async function load() {
    if (!enabled.value) {
      list.value = []
      return
    }
    const my = ++req
    try {
      const rows = await api.tips.list()
      if (my === req) list.value = rows
    } catch {
      /* การ์ดแนะนำไม่ใช่ของจำเป็น โหลดไม่ได้ = ไม่โชว์ */
    }
  }

  /** การ์ดที่ยังไม่ได้ปิด ของระบบที่เลือกอยู่ */
  const cardsFor = (systemId: number | null | undefined) =>
    list.value.filter((t) => !dismissed.value[t.id] && (!t.systemIds.length || (systemId != null && t.systemIds.includes(systemId))))

  function dismiss(id: string) {
    auth.savePrefs({ tips: { ...dismissed.value, [id]: ymd(new Date()) } })
  }

  // ── ป๊อปอัปปูตาย ──
  /** ครั้งแรกโชว์เต็ม · ครั้งต่อไปโชว์แบบย่อ (กางดูทั้งหมดได้) */
  const deathSeen = computed(() => !!dismissed.value[DEATH_SEEN])

  async function openDeath(crabId: number) {
    if (!enabled.value) return
    try {
      death.value = await api.crabs.deathFacts(crabId)
    } catch {
      /* โหลดไม่ได้ = ไม่โชว์ (บันทึกว่าตายสำเร็จไปแล้ว) */
    }
  }

  function closeDeath() {
    death.value = null
    if (!deathSeen.value) dismiss(DEATH_SEEN)
  }

  const popupOpen = computed(() => !!death.value)

  function clear() {
    list.value = []
    death.value = null
  }

  return { list, death, enabled, dismissed, deathSeen, popupOpen, load, cardsFor, dismiss, openDeath, closeDeath, clear }
})
