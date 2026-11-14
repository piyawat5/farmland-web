// ════════════════════════════════════════════════════════════════════
//  เสียงพูดภาษาไทย (Web Speech API) + ล็อกจอไม่ให้ดับ (Wake Lock) — โหมดเสียงนำทางตอนให้อาหาร
//  ใช้เสียงในเครื่อง ฟรี ไม่ต้องต่อเน็ต (บางเครื่องใช้เสียงออนไลน์) · ไม่มีเสียงไทย = บอกวิธีติดตั้ง
// ════════════════════════════════════════════════════════════════════

const synth = typeof window !== 'undefined' ? window.speechSynthesis : undefined

export const canSpeak = () => !!synth && typeof SpeechSynthesisUtterance !== 'undefined'

/** เสียงภาษาไทยที่มีในเครื่อง (บางเครื่องโหลดรายการช้า → รอ voiceschanged สูงสุด 1.5 วิ) */
export function thaiVoices(): Promise<SpeechSynthesisVoice[]> {
  if (!synth) return Promise.resolve([])
  const pick = () => synth.getVoices().filter((v) => (v.lang || '').toLowerCase().replace('_', '-').startsWith('th'))
  const now = pick()
  if (now.length || synth.getVoices().length) return Promise.resolve(now)
  return new Promise((resolve) => {
    const done = () => {
      synth.removeEventListener?.('voiceschanged', done)
      resolve(pick())
    }
    synth.addEventListener?.('voiceschanged', done)
    setTimeout(done, 1500)
  })
}

/** พูด 1 ประโยค — resolve เมื่อพูดจบ (หรือถูกยกเลิก) */
export function speak(text: string, opts: { rate?: number; voice?: SpeechSynthesisVoice | null } = {}): Promise<void> {
  if (!canSpeak()) return Promise.resolve()
  synth!.cancel()
  return new Promise((resolve) => {
    const u = new SpeechSynthesisUtterance(text)
    u.lang = 'th-TH'
    if (opts.voice) u.voice = opts.voice
    u.rate = opts.rate ?? 1
    u.onend = () => resolve()
    u.onerror = () => resolve()
    synth!.speak(u)
    // บางเครื่องไม่ยิง onend → กันค้าง
    setTimeout(resolve, Math.max(4000, text.length * 220))
  })
}

export const stopSpeaking = () => synth?.cancel()

// ── Wake Lock ──
type Sentinel = { release: () => Promise<void>; addEventListener: (t: 'release', fn: () => void) => void }
let lock: Sentinel | null = null
let wanted = false

async function acquire(): Promise<boolean> {
  const wl = (navigator as unknown as { wakeLock?: { request: (t: 'screen') => Promise<Sentinel> } }).wakeLock
  if (!wl) return false
  try {
    lock = await wl.request('screen')
    lock.addEventListener('release', () => (lock = null))
    return true
  } catch {
    return false
  }
}
// สลับแอปแล้วกลับมา → ระบบปล่อยล็อกเอง ต้องขอใหม่
if (typeof document !== 'undefined') {
  document.addEventListener('visibilitychange', () => {
    if (wanted && document.visibilityState === 'visible' && !lock) void acquire()
  })
}

/** true = ล็อกจอได้ · false = เครื่องนี้ไม่รองรับ (จอดับตามที่ตั้งไว้ในมือถือ) */
export function keepScreenOn(): Promise<boolean> {
  wanted = true
  return acquire()
}
export function releaseScreen() {
  wanted = false
  void lock?.release().catch(() => undefined)
  lock = null
}
