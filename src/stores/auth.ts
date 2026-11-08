import { defineStore } from 'pinia'
import { ref, computed } from 'vue'
import { authApi } from '@/services'
import { tokenStore } from '@/lib/token'
import type { AuthUser, CrabSystem } from '@/types/api'

// ════════════════════════════════════════════════════════════════════
//  Auth store — สถานะ login + สิทธิ์ (RBAC ข้อ 1.2)
//  token เก็บใน localStorage ผ่าน tokenStore (interceptor ใน lib/api ใช้ร่วม)
// ════════════════════════════════════════════════════════════════════
export const useAuthStore = defineStore('auth', () => {
  const user = ref<AuthUser | null>(tokenStore.getUser())

  // ⚠️ ต้องอ่าน user.value "ก่อน" tokenStore.access เสมอ
  // tokenStore.access เป็น getter อ่าน localStorage ตรงๆ (ไม่ reactive) — ถ้าเช็คมันก่อนแล้วได้ false
  // (ตอนบูตแอปหลัง OAuth: App.vue setup ทำงานก่อน OAuthCallbackView เขียน token) จะ short-circuit
  // ทำให้ user.value ไม่เคยถูกอ่าน → computed นี้ไม่มี reactive dependency เลย → cache false ถาวร
  // → watcher ใน App.vue ไม่ยิงซ้ำ → ทัวร์/realtime/badge ไม่ทำงานจนกว่าจะ refresh
  const isAuthenticated = computed(() => !!user.value && !!tokenStore.access)
  const isAdmin = computed(() => user.value?.role === 'ADMIN')

  /** แก้ระบบนี้ได้ไหม — admin ได้หมด, farm owner ได้เฉพาะระบบของตัวเอง (ข้อ 1.2.1) */
  function canEditSystem(system: Pick<CrabSystem, 'ownerId'> | null | undefined): boolean {
    if (!user.value) return false
    if (user.value.role === 'ADMIN') return true
    return !!system && system.ownerId === user.value.id
  }

  async function login(email: string, password: string) {
    const res = await authApi.login({ email, password })
    tokenStore.set(res.accessToken, res.refreshToken, res.user)
    user.value = res.user
  }

  async function register(email: string, password: string, name?: string) {
    const res = await authApi.register({ email, password, name })
    tokenStore.set(res.accessToken, res.refreshToken, res.user)
    user.value = res.user
  }

  /** ดึงโปรไฟล์ปัจจุบันใหม่ (ใช้ตอนเปิดแอป เพื่อ sync role/email ที่อาจเปลี่ยน) */
  async function fetchMe() {
    if (!tokenStore.access) return
    try {
      const me = await authApi.me()
      user.value = me
      tokenStore.setUser(me)
    } catch {
      // ปล่อยให้ interceptor จัดการ 401/refresh; ถ้าล้มเหลวจริงจะถูก clear แล้ว
    }
  }

  async function logout() {
    try {
      await authApi.logout(tokenStore.refresh)
    } catch {
      // ไม่เป็นไรถ้า revoke ฝั่ง server ล้มเหลว — เคลียร์ฝั่ง client อยู่ดี
    }
    tokenStore.clear()
    user.value = null
  }

  /** เคลียร์ session ฝั่ง client (เรียกจาก interceptor เมื่อ refresh หมดอายุ) */
  function clearSession() {
    tokenStore.clear()
    user.value = null
  }

  return {
    user,
    isAuthenticated,
    isAdmin,
    canEditSystem,
    login,
    register,
    fetchMe,
    logout,
    clearSession,
  }
})
