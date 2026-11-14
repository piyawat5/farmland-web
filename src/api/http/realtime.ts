import { tokenStore } from '@/lib/token'
import { baseURL, refreshAccessToken } from './client'

// ════════════════════════════════════════════════════════════════════
//  ซิงค์รอบให้อาหารหลายเครื่อง (P4) — WebSocket "เคาะ" ให้ไปโหลดใหม่ + polling สำรอง
//  ออกแบบให้เป็นของแถม: ต่อไม่ได้/เซิร์ฟเวอร์ปิด realtime → ถอยไป polling ทุก 20 วิ (เฉพาะตอนจอเปิดอยู่)
//  token ส่งทาง subprotocol ['jwt', token] · โดนปิด 4401 = refresh token แล้วต่อใหม่
// ════════════════════════════════════════════════════════════════════

const POLL_MS = 20_000
const listeners = new Map<number, Set<() => void>>()
let ws: WebSocket | null = null
let connecting = false
let retry = 0
let retryTimer: ReturnType<typeof setTimeout> | null = null
let pollTimer: ReturnType<typeof setInterval> | null = null
let disabled = false

function wsUrl(): string {
  const u = new URL(baseURL, window.location.href)
  u.protocol = u.protocol === 'https:' ? 'wss:' : 'ws:'
  u.pathname = '/ws'
  u.search = ''
  return u.toString()
}

const notify = (systemId: number) => listeners.get(systemId)?.forEach((fn) => fn())
const notifyAll = () => listeners.forEach((set) => set.forEach((fn) => fn()))

function startPolling() {
  if (pollTimer) return
  pollTimer = setInterval(() => {
    if (document.visibilityState === 'visible' && listeners.size) notifyAll()
  }, POLL_MS)
}
function stopPolling() {
  if (pollTimer) clearInterval(pollTimer)
  pollTimer = null
}

function subscribeAll() {
  if (ws?.readyState !== WebSocket.OPEN) return
  for (const id of listeners.keys()) ws.send(JSON.stringify({ t: 'subscribe', systemId: id }))
}

function scheduleReconnect() {
  if (retryTimer || !listeners.size || disabled) return
  const delay = Math.min(30_000, 1000 * 2 ** retry++)
  retryTimer = setTimeout(() => {
    retryTimer = null
    connect()
  }, delay)
}

function connect() {
  if (ws || connecting || disabled || !listeners.size) return
  const token = tokenStore.access
  if (!token) return startPolling()
  connecting = true
  let sock: WebSocket
  try {
    sock = new WebSocket(wsUrl(), ['jwt', token])
  } catch {
    connecting = false
    startPolling()
    return
  }
  ws = sock
  sock.onopen = () => {
    connecting = false
  }
  sock.onmessage = (ev) => {
    let msg: { t?: string; systemId?: number }
    try {
      msg = JSON.parse(String(ev.data))
    } catch {
      return
    }
    if (msg.t === 'hello') {
      retry = 0
      stopPolling()
      subscribeAll()
      notifyAll() // อาจพลาดอะไรไประหว่างหลุด
    } else if (msg.t === 'feeding.changed' && msg.systemId != null) {
      notify(msg.systemId)
    }
  }
  sock.onclose = async (ev) => {
    connecting = false
    ws = null
    startPolling()
    if (!listeners.size) return
    if (ev.code === 4401) {
      // token หมดอายุ → refresh แล้วต่อใหม่ (refresh ไม่ผ่าน = เลิกต่อ ใช้ polling ไป)
      const t = await refreshAccessToken()
      if (!t) {
        disabled = true
        return
      }
    }
    scheduleReconnect()
  }
  sock.onerror = () => undefined
}

/** ฟังรอบให้อาหารของระบบ — คืนฟังก์ชันเลิกฟัง */
export function subscribeFeeding(systemId: number, onChange: () => void): () => void {
  const set = listeners.get(systemId) ?? new Set()
  set.add(onChange)
  listeners.set(systemId, set)
  disabled = false
  if (ws?.readyState === WebSocket.OPEN) ws.send(JSON.stringify({ t: 'subscribe', systemId }))
  else connect()
  if (!ws) startPolling()
  return () => {
    set.delete(onChange)
    if (!set.size) {
      listeners.delete(systemId)
      if (ws?.readyState === WebSocket.OPEN) ws.send(JSON.stringify({ t: 'unsubscribe', systemId }))
    }
    if (!listeners.size) {
      stopPolling()
      if (retryTimer) clearTimeout(retryTimer)
      retryTimer = null
      ws?.close()
      ws = null
    }
  }
}
