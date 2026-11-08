// เก็บ token ใน localStorage — แยกไฟล์จาก store เพื่อกัน import วน (api ↔ store)
const ACCESS_KEY = 'farmland.v2.accessToken'
const REFRESH_KEY = 'farmland.v2.refreshToken'

export const tokenStore = {
  get access(): string | null {
    return localStorage.getItem(ACCESS_KEY)
  },
  get refresh(): string | null {
    return localStorage.getItem(REFRESH_KEY)
  },
  set(access: string, refresh: string) {
    localStorage.setItem(ACCESS_KEY, access)
    localStorage.setItem(REFRESH_KEY, refresh)
  },
  clear() {
    localStorage.removeItem(ACCESS_KEY)
    localStorage.removeItem(REFRESH_KEY)
  },
}
