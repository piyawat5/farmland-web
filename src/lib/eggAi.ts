import { AxiosError } from 'axios'
import { crabApi } from '@/services'
import { apiErrorMessage } from '@/lib/api'
import { numOrNull } from '@/lib/format'
import type { EggEstimate } from '@/types/api'

// ════════════════════════════════════════════════════════════════════
//  AI ประเมิน % ไข่จากรูปส่องไข่ (ฟีดแบ็ค 2026-10-17 ข้อ 1.2)
//  อัปรูปเสร็จ → ยิง /crabs/egg-estimate → เติม % ให้ในช่อง (ผู้ใช้แก้ทับได้เสมอ)
//
//  กติกาเติมค่า: เติมเฉพาะเมื่อช่อง % "ยังไม่ถูกผู้ใช้แตะ" = ยังเท่ากับ baseline
//    baseline = ค่าตอนเปิดฟอร์ม (หรือค่าที่ AI เติมล่าสุด) → ถ้าผู้ใช้พิมพ์เองแล้ว AI จะไม่ทับ
//    แค่โชว์ปุ่ม "ใช้ X%" ให้กดเองแทน
// ════════════════════════════════════════════════════════════════════

export type EggAiState = {
  status: 'idle' | 'loading' | 'done' | 'error'
  imageUrl: string | null // รูปที่ผลนี้เป็นของมัน — กันผลของรูปเก่ามาทับหลังอัปรูปใหม่
  result: EggEstimate | null
  error: string | null
}

/** ฟอร์มที่มีช่อง % + สถานะ AI (CrabForm ในหน้าปู / ฟอร์มรับล็อต) */
export type EggAiHost = {
  eggAi: EggAiState
  pctBaseline: number | null // ค่าที่ถือว่า "ยังไม่ถูกแตะ"
  pctOriginal: number | null // ค่าตอนเปิดฟอร์ม — คืนค่านี้ถ้าลบรูปทิ้ง
}

export const newEggAi = (): EggAiState => ({ status: 'idle', imageUrl: null, result: null, error: null })

// server ตอบ 503 = ยังไม่ได้ตั้ง ANTHROPIC_API_KEY → ปิดเงียบทั้งเซสชัน (ไม่โชว์ป้าย ไม่ยิงซ้ำ)
let disabled = false

/** ช่อง % ยังไม่ถูกผู้ใช้แก้เอง (ค่าเท่ากับ baseline) */
export const pctUntouched = (host: EggAiHost, pct: unknown) => numOrNull(pct) === host.pctBaseline

/** AI กำลังดูรูปอยู่ และผู้ใช้ยังไม่ได้พิมพ์ % เอง → ควรรอผลก่อนกดบันทึก */
export const eggAiWaiting = (host: EggAiHost, pct: unknown) =>
  host.eggAi.status === 'loading' && pctUntouched(host, pct)

/** ข้อความใต้ช่อง % เมื่อค่าในช่องมาจาก AI */
export const aiFilledHint = (host: EggAiHost, pct: unknown): string | undefined =>
  host.eggAi.result?.usable && numOrNull(pct) === host.eggAi.result.eggPct ? 'AI เติมให้ — แก้ได้ถ้าไม่ตรง' : undefined

/** ค่า % ที่ AI เสนอสำหรับรูปปัจจุบัน (ส่งไปเก็บคู่ใน snapshot.aiEggPct) */
export function aiPctFor(host: EggAiHost, imageUrl: string | null): number | null {
  const r = host.eggAi.result
  if (!imageUrl || host.eggAi.imageUrl !== imageUrl || !r?.usable) return null
  return r.eggPct
}

/**
 * ประเมินรูปที่เพิ่งอัป — `host` ต้องเป็น reactive proxy (ฟอร์มที่ได้จาก template/ref)
 * @param setPct เรียกเมื่อควรเติมค่าลงช่อง % (ช่องยังไม่ถูกแตะ)
 */
export async function runEggAi(
  host: EggAiHost,
  imageUrl: string,
  crabId: number | null | undefined,
  getPct: () => unknown,
  setPct: (pct: number) => void,
): Promise<void> {
  if (disabled) return
  host.eggAi = { status: 'loading', imageUrl, result: null, error: null }
  try {
    const r = await crabApi.estimateEgg(imageUrl, crabId)
    if (host.eggAi.imageUrl !== imageUrl) return // อัปรูปใหม่ทับไปแล้ว
    host.eggAi = { status: 'done', imageUrl, result: r, error: null }
    if (r.usable && r.eggPct != null && pctUntouched(host, getPct())) {
      setPct(r.eggPct)
      host.pctBaseline = r.eggPct // อัปรูปใหม่อีกรอบ → AI เติมทับได้อีก (ถ้าผู้ใช้ยังไม่แก้)
    }
  } catch (e) {
    if (host.eggAi.imageUrl !== imageUrl) return
    if (e instanceof AxiosError && e.response?.status === 503) {
      disabled = true
      host.eggAi = newEggAi()
      return
    }
    host.eggAi = { status: 'error', imageUrl, result: null, error: apiErrorMessage(e) }
  }
}

/** ลบรูปทิ้ง → ล้างผล AI + ถ้าช่อง % ยังเป็นค่าที่ AI เติม ให้คืนค่าเดิม */
export function resetEggAi(host: EggAiHost, getPct: () => unknown, setPct: (pct: number | null) => void): void {
  const aiFilled = host.eggAi.result?.usable && numOrNull(getPct()) === host.eggAi.result.eggPct
  if (aiFilled) setPct(host.pctOriginal)
  host.eggAi = newEggAi()
  host.pctBaseline = host.pctOriginal
}
