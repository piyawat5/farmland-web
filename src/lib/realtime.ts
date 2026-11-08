import { ref } from 'vue'
import { tokenStore } from '@/lib/token'

// ════════════════════════════════════════════════════════════════════
//  Realtime client (WebSocket) — Phase 21
//
//  ใช้ตอนแบ่งกันบันทึกการกินปู 2 คนคนละเครื่อง: ตัวนับ + พลุฉลองต้องเด้งพร้อมกัน
//
//  ออกแบบให้ "ไม่พึ่ง WS ก็ยังใช้งานได้":
//   - ต่อไม่ติดใน 4 วิ หรือหลุด 2 ครั้งติดโดยไม่เคย open → mode = 'polling'
//     (หน้าจอที่ใช้จะยิง REST ซ้ำเองตามจังหวะที่ตัวเองกำหนด)
//   - ยังพยายามต่อใหม่เบื้องหลังแบบ backoff 1→2→5→10→30 วิ; ต่อติดเมื่อไรกลับเป็น 'ws'
//   - payload ที่ได้ = snapshot เต็ม ก้อนเดียวกับที่ REST คืน → ไม่ต้อง reconcile อะไร
//
//  หมายเหตุ: browser WebSocket ตั้ง Authorization header ไม่ได้
//  → ส่ง access token ผ่าน subprotocol `['jwt', token]` (server อ่านจาก sec-websocket-protocol)
// ════════════════════════════════════════════════════════════════════

export type RealtimeEvent = { t: string; systemId?: number; round?: unknown; [k: string]: unknown }
type Handler = (e: RealtimeEvent) => void

const BACKOFF = [1000, 2000, 5000, 10000, 30000]
const OPEN_TIMEOUT_MS = 4000

/** สถานะการเชื่อมต่อ — หน้าจอเอาไปตัดสินใจว่าต้อง polling เองไหม */
export const realtimeMode = ref<'connecting' | 'ws' | 'polling'>('connecting')

let ws: WebSocket | null = null
let handlers: Handler[] = []
const rooms = new Set<number>()
/** ห้องหมู่บ้าน (เดินเล่น) — แยกจาก rooms เพราะฝั่ง server คนละ namespace (Phase 23) */
const farmRooms = new Set<number>()
let attempt = 0
let failedOpens = 0
let retryTimer: number | null = null
let openTimer: number | null = null
let refreshedOnce = false
let started = false

function wsUrl(): string {
  const base = import.meta.env.VITE_API_BASE_URL ?? 'http://localhost:3000/api'
  const u = new URL(base, window.location.origin)
  u.protocol = u.protocol === 'https:' ? 'wss:' : 'ws:'
  u.pathname = u.pathname.replace(/\/api\/?$/, '') + '/ws'
  u.search = ''
  return u.toString()
}

function emit(e: RealtimeEvent) {
  for (const h of handlers) {
    try {
      h(e)
    } catch {
      /* handler พังไม่ควรทำให้ socket ล่ม */
    }
  }
}

function clearTimers() {
  if (openTimer) window.clearTimeout(openTimer)
  if (retryTimer) window.clearTimeout(retryTimer)
  openTimer = retryTimer = null
}

function scheduleRetry() {
  if (retryTimer) return
  const delay = BACKOFF[Math.min(attempt, BACKOFF.length - 1)]
  attempt++
  retryTimer = window.setTimeout(() => {
    retryTimer = null
    connect()
  }, delay)
}

function connect() {
  const token = tokenStore.access
  if (!token || !started) return
  if (ws && (ws.readyState === WebSocket.OPEN || ws.readyState === WebSocket.CONNECTING)) return

  let opened = false
  try {
    ws = new WebSocket(wsUrl(), ['jwt', token])
  } catch {
    realtimeMode.value = 'polling'
    scheduleRetry()
    return
  }

  // ต่อไม่ติดในเวลาที่กำหนด → ถอยไป polling ทันที (ไม่ให้ผู้ใช้รอเก้อ)
  openTimer = window.setTimeout(() => {
    if (!opened) {
      realtimeMode.value = 'polling'
      ws?.close()
    }
  }, OPEN_TIMEOUT_MS)

  ws.onopen = () => {
    opened = true
    attempt = 0
    failedOpens = 0
    refreshedOnce = false
    realtimeMode.value = 'ws'
    clearTimers()
    for (const id of rooms) ws?.send(JSON.stringify({ t: 'subscribe', systemId: id }))
    // เข้าห้องหมู่บ้านใหม่หลังต่อกลับ — server ตอบ village.entered พร้อมรายชื่อคนในฟาร์มให้เอง
    for (const id of farmRooms) ws?.send(JSON.stringify({ t: 'village.enter', systemId: id }))
    emit({ t: 'realtime.open' })
  }

  ws.onmessage = (ev) => {
    try {
      emit(JSON.parse(ev.data) as RealtimeEvent)
    } catch {
      /* ข้อความมั่ว = เงียบ */
    }
  }

  ws.onclose = (ev) => {
    clearTimers()
    ws = null
    if (!opened) failedOpens++
    // 4401 = token ใช้ไม่ได้ → interceptor ของ axios จะ refresh ให้ตอนยิง REST ครั้งถัดไป
    // เราลองต่อใหม่ 1 ครั้งด้วย token ล่าสุด; ถ้ายังไม่ได้ = ปล่อยเป็น polling
    if (ev.code === 4401 && !refreshedOnce) {
      refreshedOnce = true
      window.setTimeout(connect, 800)
      return
    }
    if (failedOpens >= 2) realtimeMode.value = 'polling'
    if (started) scheduleRetry()
  }

  ws.onerror = () => {
    /* onclose จะตามมาเสมอ — จัดการที่นั่นที่เดียว */
  }
}

/** เริ่มใช้ realtime (idempotent) */
export function startRealtime() {
  started = true
  connect()
}

/** subscribe ห้องของระบบปู (systemId) */
export function subscribeSystem(systemId: number) {
  rooms.add(systemId)
  startRealtime()
  if (ws?.readyState === WebSocket.OPEN) ws.send(JSON.stringify({ t: 'subscribe', systemId }))
}

export function unsubscribeSystem(systemId: number) {
  rooms.delete(systemId)
  if (ws?.readyState === WebSocket.OPEN) ws.send(JSON.stringify({ t: 'unsubscribe', systemId }))
}

/** ลงทะเบียนตัวรับ event — คืนฟังก์ชันไว้ยกเลิก (เรียกใน onUnmounted)
 *  ⚠️ stopRealtime() ล้าง handlers ทั้งหมด → ตัวที่ลงทะเบียนไว้ก่อน logout จะตายเงียบ
 *     component ที่อยู่ยาว (เช่น VisitRequestPopup) ต้องลงทะเบียนใหม่ใน watch(isAuthenticated) */
export function onRealtime(fn: Handler): () => void {
  handlers.push(fn)
  return () => {
    handlers = handlers.filter((h) => h !== fn)
  }
}

// ── หมู่บ้านฟาร์ม (Phase 23) ─────────────────────────────────────────

/** ส่งข้อความขึ้น server — ทิ้งเงียบถ้าสายยังไม่เปิด (ตำแหน่งหายไป 1 เฟรมไม่เป็นไร) */
export function sendRealtime(msg: Record<string, unknown>): boolean {
  if (ws?.readyState !== WebSocket.OPEN) return false
  ws.send(JSON.stringify(msg))
  return true
}

/** เข้าฟาร์ม (ห้องหมู่บ้าน) — server เช็คสิทธิ์ให้ตรงนี้ครั้งเดียว */
export function enterFarm(systemId: number, pos?: { x: number; y: number }) {
  farmRooms.add(systemId)
  startRealtime()
  sendRealtime({ t: 'village.enter', systemId, x: pos?.x, y: pos?.y })
}

export function leaveFarm(systemId: number) {
  farmRooms.delete(systemId)
  sendRealtime({ t: 'village.leave', systemId })
}

/** ส่งตำแหน่งตัวเอง — เรียกจาก walk.ts (throttle 10 Hz มาแล้ว) */
export function sendMove(systemId: number, x: number, y: number, f: string) {
  sendRealtime({ t: 'village.move', systemId, x, y, f })
}

/** ท่าทาง เช่น ตีไปข้างหน้า (ข้อ 2) — server จำกัดความยาว 16 ตัวอักษรและไม่ echo กลับ */
export function sendEmote(systemId: number, emote: string) {
  sendRealtime({ t: 'village.emote', systemId, emote })
}

/** ปิดทั้งหมด (logout) */
export function stopRealtime() {
  started = false
  clearTimers()
  rooms.clear()
  farmRooms.clear()
  handlers = []
  attempt = failedOpens = 0
  realtimeMode.value = 'connecting'
  ws?.close()
  ws = null
}
