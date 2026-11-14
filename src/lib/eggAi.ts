import { api } from '@/api'

// เปิดใช้ AI ประเมิน % ไข่ไหม (ถามครั้งเดียวต่อการเปิดแอป — ไม่มี key = ซ่อนป้าย AI เงียบๆ)
let enabled: Promise<boolean> | null = null

export function eggAiEnabled(): Promise<boolean> {
  enabled ??= api.eggAi
    .status()
    .then((s) => s.enabled)
    .catch(() => false)
  return enabled
}

export const CONFIDENCE_LABEL = { high: 'มั่นใจ', medium: 'พอใช้', low: 'ไม่ค่อยแน่ใจ' } as const
