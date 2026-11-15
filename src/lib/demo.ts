// ลิงก์ระบบตัวจริง (ตั้งใน .env.demo ตอน build เดโม) — ปุ่ม "สมัครใช้จริง" ในเดโม · ไม่ตั้ง = ไม่โชว์ปุ่ม
export const REAL_APP_URL: string | null = (import.meta.env.VITE_APP_URL ?? '').trim().replace(/\/+$/, '') || null
export const realSignupUrl = REAL_APP_URL ? `${REAL_APP_URL}/register` : null
