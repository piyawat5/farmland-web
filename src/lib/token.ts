// เก็บ token ใน localStorage — แยกไฟล์จาก store เพื่อกัน import วน (api ↔ store)
// ⚠️ ทุกแท็บใช้ชุดเดียวกัน (localStorage ร่วมกัน) — การ refresh ต้องประสานข้ามแท็บ ดู api/http/client.ts
const ACCESS_KEY = 'farmland.v2.accessToken'
const REFRESH_KEY = 'farmland.v2.refreshToken'
/** เวลา (นาฬิกาเครื่อง) ที่ควรขอ access token ใหม่ก่อนหมดอายุ */
const DUE_KEY = 'farmland.v2.accessRefreshAt'

/**
 * อายุ token = exp − iat (นาฬิกา server ทั้งคู่) แล้วนับจากนาฬิกาเครื่องตอนได้ token มา
 * → นาฬิกาเครื่องเพี้ยนก็ไม่ refresh ถี่/ช้าผิดปกติ · ขอใหม่ก่อนหมด 1 นาที (หรือ 1/4 ของอายุ ถ้าอายุสั้น)
 */
function refreshDueAt(jwt: string): number | null {
  try {
    const part = jwt.split('.')[1] ?? ''
    const p = JSON.parse(atob(part.replace(/-/g, '+').replace(/_/g, '/'))) as { exp?: number; iat?: number }
    const life = ((p.exp ?? 0) - (p.iat ?? 0)) * 1000
    if (!(life > 0)) return null
    return Date.now() + life - Math.min(60_000, life / 4)
  } catch {
    return null
  }
}

export const tokenStore = {
  get access(): string | null {
    return localStorage.getItem(ACCESS_KEY)
  },
  get refresh(): string | null {
    return localStorage.getItem(REFRESH_KEY)
  },
  /** access token ใกล้หมดอายุแล้ว (ไม่รู้อายุ = false → ไปพึ่ง 401 แทน) */
  get dueForRefresh(): boolean {
    const due = Number(localStorage.getItem(DUE_KEY))
    return due > 0 && Date.now() >= due
  },
  set(access: string, refresh: string) {
    localStorage.setItem(ACCESS_KEY, access)
    localStorage.setItem(REFRESH_KEY, refresh)
    const due = refreshDueAt(access)
    if (due) localStorage.setItem(DUE_KEY, String(due))
    else localStorage.removeItem(DUE_KEY)
  },
  clear() {
    localStorage.removeItem(ACCESS_KEY)
    localStorage.removeItem(REFRESH_KEY)
    localStorage.removeItem(DUE_KEY)
  },
}
