import type { ApiClient } from './contract'
import { httpApi } from './http'
import { mockApi } from './mock'

// เลือกตัว API ตอน build: VITE_API_MODE=mock → demo (ไม่มี backend), อื่นๆ → ตัวจริง
// Vite แทนค่า import.meta.env ตอน build → ตัวที่ไม่ได้ใช้ถูกตัดทิ้งจาก bundle
export const api: ApiClient = import.meta.env.VITE_API_MODE === 'mock' ? mockApi : httpApi
export const isDemo = api.isDemo

export { ApiError } from './contract'
export type { ApiClient, SocialProvider, UploadKind } from './contract'

/** ข้อความ error ที่โชว์ผู้ใช้ได้ */
export function errorMessage(e: unknown): string {
  if (e instanceof Error && e.message) return e.message
  return 'เกิดข้อผิดพลาด ลองใหม่อีกครั้ง'
}
