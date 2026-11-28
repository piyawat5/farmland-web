import { tokenStore } from '@/lib/token'
import type { Facing, VillageEvent } from '@/api/types'
import { baseURL, refreshAccessToken } from './client'

// ════════════════════════════════════════════════════════════════════
//  WebSocket เส้นเดียว ใช้ 2 อย่าง:
//   1. ซิงค์รอบให้อาหารหลายเครื่อง (P4) — "เคาะ" ให้ไปโหลดใหม่ + polling สำรองทุก 20 วิ
//   2. หมู่บ้านฟาร์ม (P9) — เห็นกันเดิน/ท่าทาง + เคาะเมื่อจดหมาย/ของตกแต่งเปลี่ยน
//      ต่อไม่ได้ = เดินคนเดียวได้ปกติ (ไม่เห็นคนอื่น) ไม่มี polling ตำแหน่ง
//  ต่อสายเฉพาะตอนมีคนฟังอยู่ · token ส่งทาง subprotocol ['jwt', token] · ปิดด้วย 4401 = refresh แล้วต่อใหม่
// ════════════════════════════════════════════════════════════════════

const POLL_MS = 20_000
const listeners = new Map<number, Set<() => void>>()

type Room = { pos: { x: number; y: number; f: Facing }; onEvent: (e: VillageEvent) => void; onLive: (live: boolean) => void }
const rooms = new Map<number, Room>()
const inboxFns = new Set<() => void>()

let ws: WebSocket | null = null
let connecting = false
let retry = 0
let retryTimer: ReturnType<typeof setTimeout> | null = null
let pollTimer: ReturnType<typeof setInterval> | null = null
let disabled = false
let live = false
/** เคยต่อติดแล้วอย่างน้อย 1 ครั้ง — hello รอบถัดไป = ต่อกลับหลังหลุด */
let everLive = false

const needed = () => listeners.size > 0 || rooms.size > 0

function wsUrl(): string {
  const u = new URL(baseURL, window.location.href)
  u.protocol = u.protocol === 'https:' ? 'wss:' : 'ws:'
  u.pathname = '/ws'
  u.search = ''
  return u.toString()
}

const notify = (systemId: number) => listeners.get(systemId)?.forEach((fn) => fn())
const notifyAll = () => listeners.forEach((set) => set.forEach((fn) => fn()))

function setLive(v: boolean) {
  if (live === v) return
  live = v
  rooms.forEach((r) => r.onLive(v))
}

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

function sendRaw(o: unknown) {
  if (ws?.readyState === WebSocket.OPEN) ws.send(JSON.stringify(o))
}

function resubscribe() {
  for (const id of listeners.keys()) sendRaw({ t: 'subscribe', systemId: id })
  rooms.forEach((r, id) => sendRaw({ t: 'village.enter', systemId: id, ...r.pos }))
}

function scheduleReconnect() {
  if (retryTimer || !needed() || disabled) return
  const delay = Math.min(30_000, 1000 * 2 ** retry++)
  retryTimer = setTimeout(() => {
    retryTimer = null
    connect()
  }, delay)
}

function onMessage(ev: MessageEvent) {
  let msg: { t?: string; systemId?: number } & Record<string, unknown>
  try {
    msg = JSON.parse(String(ev.data))
  } catch {
    return
  }
  const t = msg.t ?? ''
  if (t === 'hello') {
    const wasReconnect = everLive
    everLive = true
    retry = 0
    stopPolling()
    setLive(true)
    resubscribe()
    notifyAll() // อาจพลาดอะไรไประหว่างหลุด
    if (wasReconnect) rooms.forEach((r) => r.onEvent({ t: 'village.reconnected' }))
    return
  }
  if (t === 'feeding.changed' && msg.systemId != null) return notify(msg.systemId)
  if (t === 'village.inbox') return inboxFns.forEach((fn) => fn())
  if (t.startsWith('village.') && msg.systemId != null) rooms.get(msg.systemId)?.onEvent(msg as unknown as VillageEvent)
}

function connect() {
  if (ws || connecting || disabled || !needed()) return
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
  sock.onmessage = onMessage
  sock.onclose = async (ev) => {
    connecting = false
    ws = null
    setLive(false)
    startPolling()
    if (!needed()) return
    if (ev.code === 4401) {
      // token หมดอายุ → refresh แล้วต่อใหม่ (แท็บอื่นขอให้แล้ว = ใช้ตัวนั้น · session หมดจริง = เลิกต่อ · เน็ตหลุด = ลองใหม่ตามรอบ)
      const r = await refreshAccessToken(token)
      if (!r.ok && r.reason === 'dead') {
        disabled = true
        return
      }
    }
    scheduleReconnect()
  }
  sock.onerror = () => undefined
}

function maybeClose() {
  if (needed()) return
  stopPolling()
  if (retryTimer) clearTimeout(retryTimer)
  retryTimer = null
  ws?.close()
  ws = null
  setLive(false)
}

/** ฟังรอบให้อาหารของระบบ — คืนฟังก์ชันเลิกฟัง */
export function subscribeFeeding(systemId: number, onChange: () => void): () => void {
  const set = listeners.get(systemId) ?? new Set()
  set.add(onChange)
  listeners.set(systemId, set)
  disabled = false
  if (ws?.readyState === WebSocket.OPEN) sendRaw({ t: 'subscribe', systemId })
  else connect()
  if (!ws) startPolling()
  return () => {
    set.delete(onChange)
    if (!set.size) {
      listeners.delete(systemId)
      sendRaw({ t: 'unsubscribe', systemId })
    }
    maybeClose()
  }
}

/** เข้าห้องเดินเล่นของฟาร์ม — onLive บอกว่าตอนนี้เห็นกัน (ต่อสายติด) หรือเดินคนเดียว */
export function joinVillage(
  systemId: number,
  start: { x: number; y: number; f: Facing },
  onEvent: (e: VillageEvent) => void,
  onLive: (live: boolean) => void,
) {
  const room: Room = { pos: { ...start }, onEvent, onLive }
  rooms.set(systemId, room)
  disabled = false
  onLive(live && ws?.readyState === WebSocket.OPEN)
  if (ws?.readyState === WebSocket.OPEN) sendRaw({ t: 'village.enter', systemId, ...room.pos })
  else connect()
  return {
    move(x: number, y: number, f: Facing) {
      room.pos = { x, y, f }
      sendRaw({ t: 'village.move', systemId, x, y, f })
    },
    emote(emote: string) {
      sendRaw({ t: 'village.emote', systemId, emote })
    },
    leave() {
      if (rooms.get(systemId) !== room) return
      rooms.delete(systemId)
      sendRaw({ t: 'village.leave', systemId })
      maybeClose()
    },
  }
}

/** มีคนขอเข้าชม / จดหมายใหม่ (เฉพาะตอนสายต่ออยู่) — คืนฟังก์ชันเลิกฟัง */
export function onVillageInbox(fn: () => void): () => void {
  inboxFns.add(fn)
  return () => inboxFns.delete(fn)
}
