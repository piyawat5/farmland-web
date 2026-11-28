// ════════════════════════════════════════════════════════════════════
//  เสียงพูดภาษาไทย (Web Speech API) + ล็อกจอไม่ให้ดับ (Wake Lock) — โหมดเสียงนำทางตอนให้อาหาร
//  ใช้เสียงในเครื่อง ฟรี ไม่ต้องต่อเน็ต (บางเครื่องใช้เสียงออนไลน์) · ไม่มีเสียงไทย = บอกวิธีติดตั้ง
//
//  ⚠️ มือถือ (เจอจริง 2 รอบ — R1 + 2026-11-18): เปิดโหมดเสียงแล้วเงียบ · ปล่อยให้เปลี่ยนกล่องเองก็เงียบ · ต้องแตะ "ถัดไป" ถึงมีเสียง
//    = เบราว์เซอร์มือถือยอมให้ "เริ่มพูด" เฉพาะในจังหวะที่ผู้ใช้แตะ
//    · รอบแรกแก้ด้วยการพูดประโยคว่าง ' ' เสียง 0 ตอนแตะ แล้วยกเลิกทิ้งในไม่กี่มิลลิวินาที → เครื่องไม่นับว่าเคยพูด (ไม่หาย)
//    · ตอนนี้: ประโยคแรกจริงๆ ต้องพูด "ทันทีในจังหวะแตะ" (speak() เป็น sync จนถึง synth.speak ไม่มี await/รอเวลาคั่น)
//      เสียงไทยโหลดไว้ล่วงหน้าตั้งแต่ไฟล์นี้ถูก import (ไม่ต้องรอตอนแตะ)
//    · ถ้าเครื่องยังไม่ยอมพูดเอง (เปลี่ยนกล่องตามเวลา) → speak() คืน 'blocked' ให้หน้าจอหยุดเดินเองแล้วบอกให้แตะทีละกล่องแทน
//      (ห้ามเดินต่อเงียบๆ — คนเดินให้อาหารไม่ได้มองจอ)
// ════════════════════════════════════════════════════════════════════

const synth = typeof window !== 'undefined' ? window.speechSynthesis : undefined

export const canSpeak = () => !!synth && typeof SpeechSynthesisUtterance !== 'undefined'

const isThai = (v: SpeechSynthesisVoice) => (v.lang || '').toLowerCase().replace('_', '-').startsWith('th')
const pickThai = () => (synth ? synth.getVoices().filter(isThai) : [])

// ── โหลดรายการเสียงล่วงหน้า (Chrome โหลดช้า ยิง voiceschanged ทีหลัง · Safari ได้ทันทีแต่บางรุ่นไม่ยิง event) ──
let thVoice: SpeechSynthesisVoice | null = null
function refreshVoices() {
  thVoice = pickThai()[0] ?? null
}
if (canSpeak()) {
  refreshVoices()
  synth!.addEventListener?.('voiceschanged', refreshVoices)
}

/** เสียงภาษาไทยที่มีในเครื่อง (บางเครื่องโหลดรายการช้า → รอ voiceschanged สูงสุด 1.5 วิ) */
export function thaiVoices(): Promise<SpeechSynthesisVoice[]> {
  if (!synth) return Promise.resolve([])
  const now = pickThai()
  if (now.length || synth.getVoices().length) return Promise.resolve(now)
  return new Promise((resolve) => {
    const done = () => {
      synth.removeEventListener?.('voiceschanged', done)
      resolve(pickThai())
    }
    synth.addEventListener?.('voiceschanged', done)
    setTimeout(done, 1500)
  })
}

/** เสียงไทยที่จะใช้ (null = ยังไม่รู้/ไม่มี → ใส่แค่ lang ให้เครื่องเลือกเอง) */
export const currentThaiVoice = () => thVoice

/**
 * ผลการพูด 1 ประโยค
 *  done      = พูดแล้ว (ได้ start หรือเครื่องรับเข้าคิวแล้ว)
 *  blocked   = เครื่องไม่ยอมพูด (ไม่อยู่ในจังหวะแตะ) — Chrome ยิง error 'not-allowed' · Safari ทิ้งเงียบๆ ไม่มี event เลย
 *  cancelled = ถูกยกเลิก (พูดประโยคใหม่ / หยุด / ปิด)
 */
export type SpeakOutcome = 'done' | 'blocked' | 'cancelled'

let current: SpeechSynthesisUtterance | null = null // ถือไว้กัน GC (Chrome บางรุ่นไม่ยิง onend ถ้า utterance ถูกเก็บกวาด)
let settleCurrent: ((r: SpeakOutcome) => void) | null = null

/**
 * พูด 1 ประโยค — ⚠️ ทุกอย่างจนถึง synth.speak() ต้องเป็น sync (ไม่มี await) เพื่อให้ยังอยู่ในจังหวะแตะของผู้ใช้
 * resolve เมื่อพูดจบ / ถูกยกเลิก / เครื่องไม่ยอมพูด
 */
export function speak(text: string, opts: { rate?: number; voice?: SpeechSynthesisVoice | null } = {}): Promise<SpeakOutcome> {
  if (!canSpeak()) return Promise.resolve('blocked')
  const s = synth!
  settleCurrent?.('cancelled')
  // cancel แล้ว speak ทันที (ไม่รอเวลาคั่น — รอ = หลุดจังหวะแตะบน Safari)
  if (s.speaking || s.pending) s.cancel()
  if (s.paused) s.resume() // Chrome บางทีค้างสถานะ paused → ประโยคใหม่เข้าคิวแต่ไม่พูด

  return new Promise<SpeakOutcome>((resolve) => {
    const timers: ReturnType<typeof setTimeout>[] = []
    const later = (ms: number, fn: () => void) => timers.push(setTimeout(fn, ms))
    let settled = false
    let started = false
    let retried = false
    let sentAt = 0
    let fb: ReturnType<typeof setTimeout> | undefined
    const settle = (r: SpeakOutcome) => {
      if (settled) return
      settled = true
      timers.forEach(clearTimeout)
      clearTimeout(fb)
      if (settleCurrent === settle) settleCurrent = null
      resolve(r)
    }
    settleCurrent = settle
    // บางเครื่องไม่ยิง onend → กันค้าง (นับใหม่ตอน start)
    const fallback = () => {
      clearTimeout(fb)
      fb = setTimeout(() => settle('done'), Math.max(4000, text.length * 220))
    }

    const send = () => {
      const u = new SpeechSynthesisUtterance(text)
      u.lang = 'th-TH'
      const v = opts.voice ?? thVoice
      if (v) u.voice = v
      u.rate = opts.rate ?? 1
      u.onstart = () => {
        if (u !== current || started) return
        started = true
        fallback()
      }
      u.onend = () => {
        if (u !== current) return
        // จบทันทีโดยไม่เคย start (< 0.25 วิ) = ไม่ได้พูดจริง → ให้ watchdog ลองใหม่
        if (!started && performance.now() - sentAt < 250 && !retried) return
        settle('done')
      }
      u.onerror = (e) => {
        if (u !== current) return
        if (e.error === 'not-allowed') settle('blocked')
        else if (e.error === 'interrupted' || e.error === 'canceled') settle('cancelled')
        else settle('done') // เสียงพัง/ไม่มีเสียงภาษานี้ — ไม่ถือว่าโดนบล็อก เดินต่อได้
      }
      current = u
      sentAt = performance.now()
      s.speak(u)
    }
    send()

    // watchdog: Safari ทิ้งประโยคเงียบๆ (speaking = false ไม่มี event) → ลองใหม่ 1 ครั้ง ยังไม่ได้ = blocked
    later(1500, () => {
      if (settled || started) return
      if (s.speaking || s.pending) return fallback() // รับเข้าคิวแล้ว (บางเครื่องไม่ยิง onstart) → รอจบ
      retried = true
      if (s.paused) s.resume()
      send()
      later(1500, () => {
        if (settled || started) return
        if (s.speaking || s.pending) return fallback()
        settle('blocked')
      })
    })
  })
}

export function stopSpeaking() {
  settleCurrent?.('cancelled')
  current = null
  synth?.cancel()
}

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
