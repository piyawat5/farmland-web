import { computed, ref } from 'vue'
import { defineStore } from 'pinia'
import { api } from '@/api'
import type { FeatureKey, Me, WeightUnit } from '@/api/types'
import { tokenStore } from '@/lib/token'
import { adoptThemePrefs, onThemeChange, type ThemePrefs } from '@/lib/theme'

// ════════════════════════════════════════════════════════════════════
//  ผู้ใช้ปัจจุบัน + สิทธิ์ใช้งาน (access) — router ใช้ตัดสินว่าจะพาไปหน้าไหน
//  ⚠️ บทเรียน v1: computed ต้องอ่าน ref ก่อน getter ของ localStorage ไม่งั้น short-circuit
//     แล้วไม่มี reactive dependency เลย → ค้างค่าแรกตลอด (ต้นเหตุทัวร์ไม่เด้งหลัง OAuth)
// ════════════════════════════════════════════════════════════════════

export const useAuthStore = defineStore('auth', () => {
  const me = ref<Me | null>(null)
  /** ลองโหลด /me แล้วหรือยัง (router รอค่านี้ก่อนตัดสินใจ) */
  const ready = ref(false)

  const isLoggedIn = computed(() => me.value != null)
  const isAdmin = computed(() => me.value?.role === 'ADMIN')
  const access = computed(() => me.value?.access ?? null)
  const canUseApp = computed(() => me.value?.access.active === true)
  const weightUnit = computed<WeightUnit>(() => me.value?.weightUnit ?? 'KHIT')
  const displayName = computed(() => me.value?.name || (me.value?.emailIsPlaceholder ? 'ผู้ใช้' : me.value?.email) || '')
  /** ของใหม่เปิดให้คนนี้แล้วหรือยัง (สวิตช์ "แอดมินก่อน" ตั้งที่หลังบ้าน ตั้งค่าร้าน) */
  const has = (key: FeatureKey) => !!me.value?.features?.includes(key)

  async function fetchMe() {
    me.value = await api.auth.me()
    adoptThemePrefs(me.value.uiPrefs as Partial<ThemePrefs> | null)
    return me.value
  }

  /** เรียกครั้งเดียวตอนเปิดแอป */
  async function init() {
    if (ready.value) return
    try {
      if (tokenStore.access) await fetchMe()
    } catch {
      tokenStore.clear()
      me.value = null
    } finally {
      ready.value = true
    }
  }

  async function acceptTokens(accessToken: string, refreshToken: string) {
    tokenStore.set(accessToken, refreshToken)
    await fetchMe()
  }

  async function login(email: string, password: string) {
    const t = await api.auth.login(email, password)
    await acceptTokens(t.accessToken, t.refreshToken)
  }

  async function register(input: { email: string; password: string; name?: string }) {
    const t = await api.auth.register(input)
    await acceptTokens(t.accessToken, t.refreshToken)
  }

  async function logout() {
    await api.auth.logout(tokenStore.refresh)
    tokenStore.clear()
    me.value = null
  }

  /** session หมดจากที่อื่น (refresh ไม่ผ่าน) — ล้างเฉยๆ ไม่ต้องยิง logout */
  function dropSession() {
    tokenStore.clear()
    me.value = null
  }

  async function updateProfile(input: { name?: string | null; notifyEmail?: string | null; weightUnit?: WeightUnit; emailHours?: number[] }) {
    me.value = await api.auth.updateProfile(input)
  }

  /** ค่าหน้าเว็บส่วนตัว — อัปเดตในเครื่องทันที แล้วค่อยส่งขึ้น server (พลาดก็ไม่เป็นไร) */
  function savePrefs(patch: Record<string, unknown>) {
    if (!me.value) return
    me.value.uiPrefs = { ...(me.value.uiPrefs ?? {}), ...patch }
    api.auth.updatePrefs(patch).catch(() => undefined)
  }

  // เปลี่ยนธีมแล้วจำข้ามเครื่อง
  onThemeChange((p) => savePrefs(p))

  return {
    me,
    ready,
    isLoggedIn,
    isAdmin,
    access,
    canUseApp,
    weightUnit,
    displayName,
    has,
    init,
    fetchMe,
    acceptTokens,
    login,
    register,
    logout,
    dropSession,
    updateProfile,
    savePrefs,
  }
})
