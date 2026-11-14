// ════════════════════════════════════════════════════════════════════
//  เสียงเตือนสั้นๆ (ป๊อปอัปงานด่วน) — สร้างด้วย Web Audio ไม่ต้องมีไฟล์เสียง
//  เบราว์เซอร์ไม่ให้เล่นเสียงก่อนผู้ใช้แตะจอครั้งแรก → เงียบไปเฉยๆ (ไม่ error)
//  เปิด/ปิดได้ที่หน้าโปรไฟล์ (uiPrefs.sound — ค่าเริ่มต้น = เปิด)
// ════════════════════════════════════════════════════════════════════

let ctx: AudioContext | null = null

function audio(): AudioContext | null {
  if (ctx) return ctx
  const Ctor = window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext
  if (!Ctor) return null
  try {
    ctx = new Ctor()
  } catch {
    return null
  }
  return ctx
}

// ปลดล็อกเสียงตั้งแต่แตะจอครั้งแรก (iPhone ต้อง resume ในจังหวะที่ผู้ใช้แตะ)
function unlock() {
  const a = audio()
  if (a?.state === 'suspended') void a.resume().catch(() => undefined)
  window.removeEventListener('pointerdown', unlock)
}
if (typeof window !== 'undefined') window.addEventListener('pointerdown', unlock)

/** ติ๊ด-ติ๊ด 2 จังหวะ (~0.6 วิ) */
export async function playAlert(): Promise<void> {
  const a = audio()
  if (!a) return
  try {
    if (a.state === 'suspended') await a.resume()
    if (a.state !== 'running') return
    const t0 = a.currentTime
    for (const [i, freq] of [880, 1175].entries()) {
      const osc = a.createOscillator()
      const gain = a.createGain()
      osc.type = 'sine'
      osc.frequency.value = freq
      const s = t0 + i * 0.28
      gain.gain.setValueAtTime(0.0001, s)
      gain.gain.exponentialRampToValueAtTime(0.35, s + 0.02)
      gain.gain.exponentialRampToValueAtTime(0.0001, s + 0.24)
      osc.connect(gain).connect(a.destination)
      osc.start(s)
      osc.stop(s + 0.26)
    }
  } catch {
    /* เล่นไม่ได้ก็ไม่เป็นไร */
  }
}
