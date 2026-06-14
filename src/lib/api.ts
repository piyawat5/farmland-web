import axios, { AxiosError } from 'axios'

// axios instance กลาง — baseURL จาก .env (VITE_API_BASE_URL = http://localhost:3000/api)
export const api = axios.create({
  baseURL: import.meta.env.VITE_API_BASE_URL ?? 'http://localhost:3000/api',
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
