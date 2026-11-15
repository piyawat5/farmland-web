import { computed, ref } from 'vue'
import { defineStore } from 'pinia'
import { api } from '@/api'
import type { FarmAvatarConfig, MyVillage } from '@/api/types'
import { avatarFromUserId } from '@/lib/village/avatarParts'
import { useAuthStore } from './auth'

// ════════════════════════════════════════════════════════════════════
//  หมู่บ้านฟาร์ม (P9) — ข้อมูลของ "เรา": เข้าร่วมแล้วหรือยัง · หน้าตาตัวละคร · คำขอ/จดหมายใหม่
//  ⚠ ที่เมนูมาจาก /attention (village_request / village_mail) ไม่ต้องนับซ้ำที่นี่
// ════════════════════════════════════════════════════════════════════
export const useVillageStore = defineStore('village', () => {
  const mine = ref<MyVillage | null>(null)
  const loading = ref(false)

  const joined = computed(() => mine.value?.joined ?? false)
  /** หน้าตาตัวเรา — ยังไม่เคยตั้ง = สุ่มตามไอดี (คนเดิมได้หน้าเดิมเสมอ) */
  const myAvatar = computed<FarmAvatarConfig>(() => mine.value?.me.farmAvatar ?? avatarFromUserId(useAuthStore().me?.id ?? 1))

  async function load() {
    loading.value = true
    try {
      mine.value = await api.village.me()
    } finally {
      loading.value = false
    }
  }
  async function ensureLoaded() {
    if (!mine.value) await load()
  }

  async function saveAvatar(cfg: FarmAvatarConfig) {
    const p = await api.village.saveAvatar(cfg)
    if (mine.value) mine.value.me = p
  }

  async function setJoined(v: boolean) {
    await api.village.setJoined(v)
    await load()
  }

  function clear() {
    mine.value = null
  }

  return { mine, loading, joined, myAvatar, load, ensureLoaded, saveAvatar, setJoined, clear }
})
