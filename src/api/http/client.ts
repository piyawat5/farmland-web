import axios, { AxiosError, type InternalAxiosRequestConfig } from 'axios'
import { tokenStore } from '@/lib/token'
import { ApiError } from '../contract'
import type { AuthResult } from '../types'

// ════════════════════════════════════════════════════════════════════
//  axios กลาง: แนบ token · ขอ token ใหม่ก่อนหมดอายุ + เมื่อโดน 401 · 402 = ยังไม่มีสิทธิ์ใช้งาน
//  ⚠️ refresh token ใช้ได้ครั้งเดียว (server หมุนทุกครั้ง) และทุกแท็บใช้ชุดเดียวกันใน localStorage
//     เจอจริง (2026-11-22): 2 แท็บ refresh พร้อมกัน → แท็บที่ช้ากว่าโดน 401 แล้วถูกเตะออก
//     → ขอทีละแท็บด้วย Web Locks · ได้คิวแล้วเช็คก่อนว่าแท็บอื่นขอให้แล้วหรือยัง · server ผ่อนผันอีกชั้น 1 นาที
// ════════════════════════════════════════════════════════════════════

export const baseURL: string = import.meta.env.VITE_API_BASE_URL ?? 'http://localhost:3000/api'

export const http = axios.create({ baseURL, headers: { 'Content-Type': 'application/json' } })

// ตั้งจาก App.vue: session หมดจริง → ไปหน้าเข้าสู่ระบบ / ยังไม่มีสิทธิ์ → ไปหน้ารอเปิดใช้งาน
let onAuthExpired: (() => void) | null = null
let onSubscriptionRequired: (() => void) | null = null
export function setHttpHandlers(h: { authExpired: () => void; subscriptionRequired: () => void }) {
  onAuthExpired = h.authExpired
  onSubscriptionRequired = h.subscriptionRequired
}

/** คำขอที่ไม่ต้องแนบ/ต่ออายุ token (กันวนซ้ำ · logout ส่ง refresh token ตัวเดิมไปลบ) */
const AUTH_CALL = /\/auth\/(login|refresh|register|logout)\b/

export type RefreshResult = { ok: true; token: string } | { ok: false; reason: 'dead' | 'offline' }

/** session หมดจริง (refresh token ใช้ไม่ได้แล้ว) — ล้าง + พาไปหน้าเข้าสู่ระบบ ครั้งเดียวต่อรอบ */
function sessionDead(): RefreshResult {
  tokenStore.clear()
  onAuthExpired?.()
  return { ok: false, reason: 'dead' }
}

/** คิวข้ามแท็บ — เบราว์เซอร์ที่ไม่มี Web Locks (หรือหน้า http ที่ไม่ใช่ localhost) = ไม่มีคิว ให้ server ผ่อนผันแทน */
function crossTabLock<T>(fn: () => Promise<T>): Promise<T> {
  const locks = (navigator as Navigator & { locks?: LockManager }).locks
  if (!locks?.request) return fn()
  return locks.request('farmland.v2.refresh', fn) as Promise<T>
}

/** ขอ token ใหม่จริง (อยู่ในคิวข้ามแท็บแล้ว) — stale = access token ที่ผู้เรียกรู้ว่าใช้ไม่ได้/ใกล้หมด */
async function refreshNow(stale: string | null): Promise<RefreshResult> {
  // ระหว่างรอคิว แท็บอื่นขอให้เสร็จแล้ว → ใช้ตัวนั้นเลย (ยิงซ้ำ = เผา refresh token ทิ้ง)
  const current = tokenStore.access
  if (current && current !== stale) return { ok: true, token: current }
  const sent = tokenStore.refresh
  if (!sent) return sessionDead()
  try {
    // axios ดิบ (ไม่ผ่าน instance) กัน interceptor วนซ้ำ · timeout กันคิวค้าง (แท็บอื่นรอคิวเดียวกันอยู่)
    const { data } = await axios.post<AuthResult>(`${baseURL}/auth/refresh`, { refreshToken: sent }, { timeout: 20_000 })
    tokenStore.set(data.accessToken, data.refreshToken)
    return { ok: true, token: data.accessToken }
  } catch (e) {
    // แท็บอื่นหมุนไปแล้วระหว่างนี้ (กรณีไม่มีคิว) → ใช้ของแท็บนั้น ไม่เตะออก
    const nowRefresh = tokenStore.refresh
    if (nowRefresh && nowRefresh !== sent && tokenStore.access) return { ok: true, token: tokenStore.access }
    const status = e instanceof AxiosError ? e.response?.status : undefined
    if (status === 400 || status === 401) return sessionDead()
    // เน็ตหลุด / server กำลังรีสตาร์ต (5xx) → อย่าเตะออก เก็บ token ไว้ลองใหม่รอบหน้า
    return { ok: false, reason: 'offline' }
  }
}

// ในแท็บเดียวกัน: หลายคำขอเจอพร้อมกัน → ขอครั้งเดียว (ล้างตอน promise จบ ไม่ใช่ให้ผู้รอแต่ละคนล้างเอง)
let inflight: Promise<RefreshResult> | null = null

/**
 * ขอ access token ใหม่ (ใช้ร่วมกับ WebSocket ตอนโดนปิดด้วย 4401)
 * @param stale token ที่ใช้แล้วโดน 401 / ใกล้หมดอายุ — ถ้าตอนนี้ในเครื่องเป็นตัวอื่นแล้ว = มีคนขอให้แล้ว ไม่ยิงซ้ำ
 */
export function refreshAccessToken(stale: string | null): Promise<RefreshResult> {
  if (inflight) return inflight
  const current = tokenStore.access
  if (current && current !== stale) return Promise.resolve({ ok: true, token: current })
  const p = crossTabLock(() => refreshNow(stale)).finally(() => {
    if (inflight === p) inflight = null
  })
  inflight = p
  return p
}

http.interceptors.request.use(async (config) => {
  // ใกล้หมดอายุ → ขอใหม่ก่อนยิง (ไม่ต้องรอโดน 401 · ช่วงที่หลายแท็บแย่งกันแคบลง)
  if (!AUTH_CALL.test(config.url ?? '') && tokenStore.access && tokenStore.dueForRefresh) {
    const r = await refreshAccessToken(tokenStore.access)
    // หมดจริง = พาไปหน้าเข้าสู่ระบบแล้ว ไม่ต้องยิงคำขอนี้ต่อ · offline = ยิงด้วยตัวเดิมไปก่อน
    if (!r.ok && r.reason === 'dead') throw new ApiError('กรุณาเข้าสู่ระบบอีกครั้ง', 401)
  }
  const token = tokenStore.access
  if (token) config.headers.Authorization = `Bearer ${token}`
  return config
})

function toApiError(e: unknown): ApiError {
  if (e instanceof ApiError) return e
  if (e instanceof AxiosError) {
    const data = e.response?.data as { error?: string; details?: unknown } | undefined
    if (data?.error) return new ApiError(data.error, e.response?.status ?? 0, data.details)
    if (!e.response) return new ApiError('เชื่อมต่อเซิร์ฟเวอร์ไม่ได้ ลองใหม่อีกครั้ง', 0)
    return new ApiError(e.message, e.response.status)
  }
  return new ApiError(e instanceof Error ? e.message : 'เกิดข้อผิดพลาด')
}

/** token ที่คำขอนี้แนบไป */
function sentToken(config: InternalAxiosRequestConfig): string | null {
  const h = String(config.headers?.Authorization ?? '')
  return h.startsWith('Bearer ') ? h.slice(7) : null
}

http.interceptors.response.use(
  (res) => res,
  async (error: unknown) => {
    const original = (error instanceof AxiosError ? error.config : undefined) as
      | (InternalAxiosRequestConfig & { _retried?: boolean })
      | undefined
    const status = error instanceof AxiosError ? error.response?.status : undefined

    if (status === 401 && original && !original._retried && !AUTH_CALL.test(original.url ?? '')) {
      original._retried = true
      const r = await refreshAccessToken(sentToken(original))
      if (r.ok) {
        original.headers.Authorization = `Bearer ${r.token}`
        return http(original)
      }
      if (r.reason === 'offline') return Promise.reject(new ApiError('เชื่อมต่อเซิร์ฟเวอร์ไม่ได้ ลองใหม่อีกครั้ง', 0))
    }
    if (status === 402) onSubscriptionRequired?.()
    return Promise.reject(toApiError(error))
  },
)
