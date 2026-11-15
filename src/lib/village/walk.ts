import { onBeforeUnmount, onMounted, ref, type Ref } from 'vue'
import { isBlocked, type World } from './world'
import type { Facing } from '@/api/types'

// ════════════════════════════════════════════════════════════════════
//  การเดินของตัวละคร (Phase 23, ข้อ 1.5.1)
//
//  - rAF loop เดียว คุมทั้งคีย์บอร์ด (WASD + ลูกศร) และ D-pad บนมือถือ
//  - ชนกำแพงแบบ "แยกแกน X ก่อน Y" → ไถลตามขอบแทนที่จะติดหนึบเวลาเดินเฉียงชนมุม
//  - กล่องชนอยู่ที่ "เท้า" (แคบกว่าตัว) → เดินชิดชั้นวางได้เหมือนเกม 2D ทั่วไป
//  - ส่งตำแหน่งขึ้น server ไม่เกิน 10 Hz และเฉพาะตอนขยับจริง
// ════════════════════════════════════════════════════════════════════

/** ความเร็ว (ช่อง/วินาที) */
const SPEED = 4.5
/** ครึ่งความกว้าง/สูงของกล่องชนที่เท้า (ช่อง) */
const FOOT_HALF_W = 0.3
const FOOT_HALF_H = 0.2
/** ส่งตำแหน่งขึ้น server ทุกกี่ ms (10 Hz) */
const EMIT_MS = 100
/** ขยับน้อยกว่านี้ถือว่าไม่ขยับ (กันส่ง event รัวตอนชนกำแพง) */
const EMIT_EPS = 0.02

export type WalkOptions = {
  world: Ref<World | null>
  /** ส่งตำแหน่งขึ้น server (throttle ให้แล้ว) */
  onMove?: (x: number, y: number, f: Facing) => void
  /** ปิดการรับ input (เช่นตอนอยู่ในโหมดตกแต่ง หรือกำลังพิมพ์จดหมาย) */
  locked?: Ref<boolean>
  /** ตัวคูณความเร็ว — ขี่สัตว์ = 2 เท่า (ข้อ 8 ฟีดแบ็ค 2026-08-13) */
  speedMult?: Ref<number>
  /** กดเว้นวรรค = ตีไปข้างหน้า (ข้อ 2) — ปุ่มกลาง D-pad เรียกฟังก์ชันเดียวกัน */
  onAction?: () => void
}

export function useFarmWalk(opts: WalkOptions) {
  const x = ref(0)
  const y = ref(0)
  const facing = ref<Facing>('d')
  const walking = ref(false)

  /** ทิศที่กดค้างอยู่ — union ของคีย์บอร์ดกับ D-pad */
  const keys = new Set<string>()
  const pad = ref({ up: false, down: false, left: false, right: false })

  let raf = 0
  let lastTs = 0
  let lastEmit = 0
  let lastSent = { x: -999, y: -999, f: 'd' as Facing }

  function setPos(nx: number, ny: number) {
    x.value = nx
    y.value = ny
  }

  /** เท้าอยู่ตำแหน่งนี้แล้วชนอะไรไหม (เช็ค 4 มุมของกล่องเท้า) */
  function feetBlocked(w: World, nx: number, ny: number): boolean {
    return (
      isBlocked(w, nx - FOOT_HALF_W, ny - FOOT_HALF_H) ||
      isBlocked(w, nx + FOOT_HALF_W, ny - FOOT_HALF_H) ||
      isBlocked(w, nx - FOOT_HALF_W, ny + FOOT_HALF_H) ||
      isBlocked(w, nx + FOOT_HALF_W, ny + FOOT_HALF_H)
    )
  }

  function tick(ts: number) {
    raf = requestAnimationFrame(tick)
    const w = opts.world.value
    if (!w) return
    const dt = lastTs ? Math.min(0.05, (ts - lastTs) / 1000) : 0 // cap 50ms กันกระโดดตอนสลับแท็บ
    lastTs = ts

    let dx = 0
    let dy = 0
    if (!opts.locked?.value) {
      if (keys.has('ArrowUp') || keys.has('w') || pad.value.up) dy -= 1
      if (keys.has('ArrowDown') || keys.has('s') || pad.value.down) dy += 1
      if (keys.has('ArrowLeft') || keys.has('a') || pad.value.left) dx -= 1
      if (keys.has('ArrowRight') || keys.has('d') || pad.value.right) dx += 1
    }

    const moving = dx !== 0 || dy !== 0
    walking.value = moving
    if (moving) {
      // เดินเฉียงต้องไม่เร็วกว่าเดินตรง
      const len = Math.hypot(dx, dy) || 1
      const step = (SPEED * (opts.speedMult?.value ?? 1) * dt) / len
      // ทิศที่หัน: แกนที่กดแรงกว่าชนะ (แนวตั้งชนะเมื่อเท่ากัน — อ่านง่ายกว่าตอนเดินเฉียง)
      if (dy < 0) facing.value = 'u'
      else if (dy > 0) facing.value = 'd'
      if (dx < 0) facing.value = 'l'
      else if (dx > 0) facing.value = 'r'

      // ⚠️ แยกแกน: ลอง X ก่อน แล้วค่อย Y → ชนมุมแล้วไถลต่อ ไม่ติดหนึบ
      const tryX = x.value + dx * step
      if (dx !== 0 && !feetBlocked(w, tryX, y.value)) x.value = tryX
      const tryY = y.value + dy * step
      if (dy !== 0 && !feetBlocked(w, x.value, tryY)) y.value = tryY
    }

    // ── ส่งตำแหน่งขึ้น server (10 Hz, เฉพาะตอนเปลี่ยนจริง) ──
    if (!opts.onMove) return
    if (ts - lastEmit < EMIT_MS) return
    const changed =
      Math.abs(x.value - lastSent.x) > EMIT_EPS ||
      Math.abs(y.value - lastSent.y) > EMIT_EPS ||
      facing.value !== lastSent.f
    if (!changed) return
    lastEmit = ts
    lastSent = { x: x.value, y: y.value, f: facing.value }
    opts.onMove(Math.round(x.value * 10) / 10, Math.round(y.value * 10) / 10, facing.value)
  }

  // ── คีย์บอร์ด ──
  const WATCHED = new Set(['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'w', 'a', 's', 'd'])
  function normKey(e: KeyboardEvent): string | null {
    if (e.key.startsWith('Arrow')) return e.key
    const k = e.key.toLowerCase()
    return WATCHED.has(k) ? k : null
  }
  function onKeyDown(e: KeyboardEvent) {
    // กำลังพิมพ์อยู่ในช่องกรอก → อย่าไปขโมยปุ่ม
    const el = e.target as HTMLElement | null
    if (el && (el.tagName === 'INPUT' || el.tagName === 'TEXTAREA' || el.isContentEditable)) return
    // อยู่ใน dialog/เมนู (PrimeVue) → ปล่อยให้ปุ่ม/ฟอร์มทำงานตามปกติ
    // ⚠️ สำคัญกับเว้นวรรค: ถ้าเรา preventDefault ที่นี่ ปุ่มใน dialog จะกดด้วย space ไม่ได้
    if (el?.closest?.('.p-dialog, .p-drawer, .p-popover, .p-menu, [role="dialog"]')) return
    // เว้นวรรค = ตีไปข้างหน้า (ต้องกันหน้าเลื่อนด้วย)
    if (e.key === ' ' || e.code === 'Space') {
      if (!e.repeat && !opts.locked?.value) opts.onAction?.()
      e.preventDefault()
      return
    }
    const k = normKey(e)
    if (!k) return
    keys.add(k)
    e.preventDefault() // กันหน้าเลื่อนตามลูกศร
  }
  function onKeyUp(e: KeyboardEvent) {
    const k = normKey(e)
    if (k) keys.delete(k)
  }
  /** สลับแท็บ/คลิกออกนอกหน้าต่าง → ปล่อยปุ่มทั้งหมด ไม่งั้นตัวละครเดินไม่หยุด */
  function releaseAll() {
    keys.clear()
    pad.value = { up: false, down: false, left: false, right: false }
  }

  onMounted(() => {
    window.addEventListener('keydown', onKeyDown)
    window.addEventListener('keyup', onKeyUp)
    window.addEventListener('blur', releaseAll)
    document.addEventListener('visibilitychange', releaseAll)
    raf = requestAnimationFrame(tick)
  })
  onBeforeUnmount(() => {
    window.removeEventListener('keydown', onKeyDown)
    window.removeEventListener('keyup', onKeyUp)
    window.removeEventListener('blur', releaseAll)
    document.removeEventListener('visibilitychange', releaseAll)
    cancelAnimationFrame(raf)
  })

  return { x, y, facing, walking, pad, setPos, releaseAll }
}
