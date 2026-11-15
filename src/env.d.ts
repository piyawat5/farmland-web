/// <reference types="vite/client" />

interface ImportMetaEnv {
  readonly VITE_API_BASE_URL?: string
  /** 'http' (ตัวจริง) | 'mock' (demo) */
  readonly VITE_API_MODE?: string
  /** เดโมเท่านั้น: โดเมนระบบตัวจริง (ปุ่ม "สมัครใช้จริง") เช่น https://farmland.example.com */
  readonly VITE_APP_URL?: string
}

interface ImportMeta {
  readonly env: ImportMetaEnv
}
