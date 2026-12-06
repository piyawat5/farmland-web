import { defineStore } from 'pinia'
import { computed, ref } from 'vue'
import { api } from '@/api'
import type { DeathFacts, Tip } from '@/api/types'
import { ymd } from '@/lib/schedule'
import { DEATH_SEEN, TIP_CARDS, type TipPlace } from '@/content/tips'
import { useAuthStore } from './auth'

// ════════════════════════════════════════════════════════════════════
//  การ์ดแนะนำ + ป๊อปอัปปูตาย — L3 อยู่หลังสวิตช์ `tips` · ตัวตรวจย้อนหลัง (L5) อยู่หลังสวิตช์ `tips_history`
//  ปิดการ์ด/เคยเห็นป๊อปอัปเต็มแล้ว = จำใน uiPrefs.tips { [id]: 'YYYY-MM-DD' } (ไม่ต้อง migration)
//  ป๊อปอัปปูตายเปิดอยู่ = ป๊อปอัปงานด่วน/ประกาศต้องรู้รอก่อน (ไม่ซ้อน 2 หน้าต่าง)
// ════════════════════════════════════════════════════════════════════

/** ที่จำว่าซ่อนแล้ว เก่ากว่านี้ทิ้งได้ (การ์ดเหล่านั้นไม่กลับมาแล้ว: ระบบ/ล็อตเกินอายุ · L5 เป็นเหตุการณ์ที่ผ่านไปแล้ว) */
const KEEP_DAYS = 180

export const useTipsStore = defineStore('tips', () => {
  const auth = useAuthStore()
  const list = ref<Tip[]>([])
  const death = ref<DeathFacts | null>(null)

  const enabled = computed(() => auth.has('tips') || auth.has('tips_history'))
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

  /**
   * การ์ดที่ยังไม่ได้ปิด ของที่นี้
   * หน้ากล่องปู/หน้าน้ำ = ของระบบที่เลือกอยู่ · ป๊อปอัปปู = ของปูตัวนั้น
   */
  const cardsFor = (systemId: number | null | undefined, place: TipPlace = 'crabs', crabId?: number | null) =>
    list.value.filter((t) => {
      if (dismissed.value[t.id] || !TIP_CARDS[t.key]?.places.includes(place)) return false
      if (place === 'crab') return crabId != null && !!t.crabIds?.includes(crabId)
      return !t.systemIds.length || (systemId != null && t.systemIds.includes(systemId))
    })

  function dismiss(ids: string | string[]) {
    const today = ymd(new Date())
    const cut = ymd(new Date(Date.now() - KEEP_DAYS * 86_400_000))
    const keep = Object.fromEntries(Object.entries(dismissed.value).filter(([id, at]) => id === DEATH_SEEN || at >= cut))
    for (const id of Array.isArray(ids) ? ids : [ids]) keep[id] = today
    auth.savePrefs({ tips: keep })
  }

  // ── ป๊อปอัปปูตาย (สวิตช์ tips) ──
  /** ครั้งแรกโชว์เต็ม · ครั้งต่อไปโชว์แบบย่อ (กางดูทั้งหมดได้) */
  const deathSeen = computed(() => !!dismissed.value[DEATH_SEEN])

  async function openDeath(crabId: number) {
    if (!auth.has('tips')) return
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
