import axios, { AxiosError, type InternalAxiosRequestConfig } from 'axios'
import { tokenStore } from '@/lib/token'
import { ApiError } from '../contract'
import type { AuthResult } from '../types'

// ════════════════════════════════════════════════════════════════════
//  axios กลาง: แนบ token · refresh เองเมื่อ 401 (ทีละครั้ง) · 402 = ยังไม่มีสิทธิ์ใช้งาน
//  (ยกมาจาก v1 lib/api.ts + เพิ่มการจับ 402)
// ════════════════════════════════════════════════════════════════════

export const baseURL: string = import.meta.env.VITE_API_BASE_URL ?? 'http://localhost:3000/api'

export const http = axios.create({ baseURL, headers: { 'Content-Type': 'application/json' } })

http.interceptors.request.use((config) => {
  const token = tokenStore.access
  if (token) config.headers.Authorization = `Bearer ${token}`
  return config
})

// ตั้งจาก router: session หมดจริง → ไปหน้าเข้าสู่ระบบ / ยังไม่มีสิทธิ์ → ไปหน้ารอเปิดใช้งาน
let onAuthExpired: (() => void) | null = null
let onSubscriptionRequired: (() => void) | null = null
export function setHttpHandlers(h: { authExpired: () => void; subscriptionRequired: () => void }) {
  onAuthExpired = h.authExpired
  onSubscriptionRequired = h.subscriptionRequired
}

// single-flight: หลาย request เจอ 401 พร้อมกัน → refresh ครั้งเดียว
let refreshing: Promise<string | null> | null = null

async function doRefresh(): Promise<string | null> {
  const refreshToken = tokenStore.refresh
  if (!refreshToken) return null
  try {
    // axios ดิบ (ไม่ผ่าน instance) กัน interceptor วนซ้ำ
    const { data } = await axios.post<AuthResult>(`${baseURL}/auth/refresh`, { refreshToken })
    tokenStore.set(data.accessToken, data.refreshToken)
    return data.accessToken
  } catch {
    return null
  }
}

/** ขอ access token ใหม่ (ใช้ร่วมกับ WebSocket ตอนโดนปิดด้วย 4401) */
export async function refreshAccessToken(): Promise<string | null> {
  refreshing = refreshing ?? doRefresh()
  const token = await refreshing
  refreshing = null
  return token
}

function toApiError(e: unknown): ApiError {
  if (e instanceof AxiosError) {
    const data = e.response?.data as { error?: string; details?: unknown } | undefined
    if (data?.error) return new ApiError(data.error, e.response?.status ?? 0, data.details)
    if (!e.response) return new ApiError('เชื่อมต่อเซิร์ฟเวอร์ไม่ได้ ลองใหม่อีกครั้ง', 0)
    return new ApiError(e.message, e.response.status)
  }
  return new ApiError(e instanceof Error ? e.message : 'เกิดข้อผิดพลาด')
}

http.interceptors.response.use(
  (res) => res,
  async (error: AxiosError) => {
    const original = error.config as (InternalAxiosRequestConfig & { _retried?: boolean }) | undefined
    const url = original?.url ?? ''
    const isAuthCall = /\/auth\/(login|refresh|register)/.test(url)

    if (error.response?.status === 401 && original && !original._retried && !isAuthCall) {
      original._retried = true
      refreshing = refreshing ?? doRefresh()
      const newToken = await refreshing
      refreshing = null
      if (newToken) {
        original.headers.Authorization = `Bearer ${newToken}`
        return http(original)
      }
      tokenStore.clear()
      onAuthExpired?.()
    }
    if (error.response?.status === 402) onSubscriptionRequired?.()
    return Promise.reject(toApiError(error))
  },
)
