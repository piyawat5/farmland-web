import axios, { AxiosError, type InternalAxiosRequestConfig } from 'axios'
import { tokenStore } from './token'
import type { AuthResult } from '@/types/api'

const baseURL = import.meta.env.VITE_API_BASE_URL ?? 'http://localhost:3000/api'

// axios instance กลาง — baseURL จาก .env (VITE_API_BASE_URL = http://localhost:3000/api)
export const api = axios.create({
  baseURL,
  headers: { 'Content-Type': 'application/json' },
})

/** error ของ backend อยู่ในรูป { error: string, details?: unknown } */
export interface ApiErrorShape {
  error: string
  details?: unknown
}

/** ดึงข้อความ error ที่อ่านรู้เรื่องจาก AxiosError */
export function apiErrorMessage(e: unknown): string {
  if (e instanceof AxiosError) {
    const data = e.response?.data as ApiErrorShape | undefined
    if (data?.error) return data.error
    if (e.message) return e.message
  }
  if (e instanceof Error) return e.message
  return 'เกิดข้อผิดพลาดที่ไม่รู้จัก'
}

// ── ข้อ 1.2.4/1.2.5: แนบ access token ทุก request + refresh อัตโนมัติเมื่อ 401 ──

// request: แนบ Authorization: Bearer <accessToken>
api.interceptors.request.use((config) => {
  const token = tokenStore.access
  if (token) config.headers.Authorization = `Bearer ${token}`
  return config
})

// callback ให้ภายนอกตั้ง (router) ทำงานเมื่อ session หมดจริง → เด้งไป login
let onAuthExpired: (() => void) | null = null
export function setAuthExpiredHandler(fn: () => void) {
  onAuthExpired = fn
}

// single-flight: ถ้ามีหลาย request เจอ 401 พร้อมกัน ให้ refresh ครั้งเดียว
let refreshing: Promise<string | null> | null = null

async function doRefresh(): Promise<string | null> {
  const refreshToken = tokenStore.refresh
  if (!refreshToken) return null
  try {
    // ใช้ axios ดิบ (ไม่ผ่าน instance) กัน interceptor วนซ้ำ
    const { data } = await axios.post<AuthResult>(`${baseURL}/auth/refresh`, { refreshToken })
    tokenStore.set(data.accessToken, data.refreshToken, data.user)
    return data.accessToken
  } catch {
    return null
  }
}

api.interceptors.response.use(
  (res) => res,
  async (error: AxiosError) => {
    const original = error.config as (InternalAxiosRequestConfig & { _retried?: boolean }) | undefined
    const url = original?.url ?? ''
    const isAuthCall = url.includes('/auth/login') || url.includes('/auth/refresh') || url.includes('/auth/register')

    // 401 + ยังไม่เคย retry + ไม่ใช่ตัว auth เอง → ลอง refresh แล้วยิงซ้ำ
    if (error.response?.status === 401 && original && !original._retried && !isAuthCall) {
      original._retried = true
      refreshing = refreshing ?? doRefresh()
      const newToken = await refreshing
      refreshing = null
      if (newToken) {
        original.headers = original.headers ?? {}
        original.headers.Authorization = `Bearer ${newToken}`
        return api(original)
      }
      // refresh ไม่ผ่าน → ล้าง session + เด้ง login
      tokenStore.clear()
      onAuthExpired?.()
    }
    return Promise.reject(error)
  },
)
