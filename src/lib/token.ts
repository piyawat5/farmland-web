// ════════════════════════════════════════════════════════════════════
//  เก็บ token + user ใน localStorage (single source of truth)
//  ใช้ร่วมกันระหว่าง auth store (reactive) กับ axios interceptor (lib/api)
//  — แยกไฟล์เพื่อเลี่ยง circular import (api ↔ store)
// ════════════════════════════════════════════════════════════════════
import type { AuthUser } from '@/types/api'

const ACCESS_KEY = 'farmland.accessToken'
const REFRESH_KEY = 'farmland.refreshToken'
const USER_KEY = 'farmland.user'

export const tokenStore = {
  get access(): string | null {
    return localStorage.getItem(ACCESS_KEY)
  },
  get refresh(): string | null {
    return localStorage.getItem(REFRESH_KEY)
  },
  getUser(): AuthUser | null {
    const raw = localStorage.getItem(USER_KEY)
    if (!raw) return null
    try {
      return JSON.parse(raw) as AuthUser
    } catch {
      return null
    }
  },
  set(access: string, refresh: string, user: AuthUser) {
    localStorage.setItem(ACCESS_KEY, access)
    localStorage.setItem(REFRESH_KEY, refresh)
    localStorage.setItem(USER_KEY, JSON.stringify(user))
  },
  setAccess(access: string, refresh: string) {
    localStorage.setItem(ACCESS_KEY, access)
    localStorage.setItem(REFRESH_KEY, refresh)
  },
  setUser(user: AuthUser) {
    localStorage.setItem(USER_KEY, JSON.stringify(user))
  },
  clear() {
    localStorage.removeItem(ACCESS_KEY)
    localStorage.removeItem(REFRESH_KEY)
    localStorage.removeItem(USER_KEY)
  },
}
