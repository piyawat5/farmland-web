import type { FarmBox, FarmDecorItem } from '@/api/types'
import { decorDef } from './catalog'

// ════════════════════════════════════════════════════════════════════
//  โลกของฟาร์ม (หมู่บ้าน P9 — ย้ายจาก v1) — แปลง "กล่องปูจริง" เป็นผังที่เดินได้
//
//  ระบบพิกัด: ช่องตาราง (tile) ไม่ใช่พิกเซล · ของตกแต่ง/กล่อง = จำนวนเต็ม · ตัวละคร = ทศนิยม
//  ผังกล่อง v2: ใช้ side/row/col จริงของกล่อง (ไม่ต้องแกะรหัส "A1" แบบ v1)
//   - 1 ชั้น (row) = 1 แถวชั้นวาง เว้นทางเดิน 1 ช่องระหว่างชั้น
//   - ระบบหน้า-หลัง: ด้านหน้าก่อน เว้นทางเดินกว้าง แล้วตามด้วยด้านหลัง
//  ⚠️ กล่อง 1 ใบ = 2×2 ช่อง เพราะหน้ากล่องโชว์ข้อมูลปู (จุดสี/ขีด/%/วัน) — 1 ช่องเล็กเกินอ่าน
// ════════════════════════════════════════════════════════════════════

/** ขนาด 1 ช่องที่ zoom = 1 (px) */
export const TILE = 48
/** ขอบเขตโลกสูงสุด — ต้องตรงกับ zod ฝั่ง backend (0–200) */
export const MAX_TILE = 200
/** ขนาดกล่องปู 1 ใบ (ช่อง) */
export const BOX_W = 2
export const BOX_H = 2
/** ทางเดินระหว่างชั้นวาง / ระหว่างด้านหน้ากับด้านหลัง (ช่อง) */
const AISLE = 1
const SIDE_GAP = 2

export type PlacedBox = FarmBox & { tx: number; ty: number }

export type World = {
  cols: number
  rows: number
  /** 1 = เดินทะลุไม่ได้ — index = y * cols + x */
  blocked: Uint8Array
  boxes: PlacedBox[]
  /** ป้าย "ด้านหน้า" / "ด้านหลัง" (เฉพาะระบบหน้า-หลัง) */
  sideLabels: { text: string; x: number; y: number }[]
  spawn: { x: number; y: number }
  /** แท่นสมุดฟาร์ม — มีทุกฟาร์ม (ไม่ใช่ของตกแต่งที่ต้องวางเอง) */
  podium: { x: number; y: number }
}

/** ระยะขอบรอบผังกล่อง (ช่อง) — เผื่อที่วางของตกแต่ง + เดินอ้อม */
const MARGIN_X = 6
const MARGIN_TOP = 4
const MARGIN_BOTTOM = 8
/** โลกต้อง "ใหญ่กว่าจอ" กล้องถึงมีที่เลื่อนตามตัวละคร (ไม่งั้นนิ่งเหมือนดูแผนที่) */
const MIN_COLS = 30
const MIN_ROWS = 22

export function buildWorld(boxes: FarmBox[], decor: FarmDecorItem[]): World {
  // ── 1. จัดกล่องเป็นแถวชั้นวาง: ด้าน → ชั้น → ช่อง ──
  const sides = (['FRONT', 'BACK'] as const).filter((s) => boxes.some((b) => b.side === s))
  const shelves: { side: 'FRONT' | 'BACK'; boxes: FarmBox[] }[] = []
  for (const side of sides) {
    const rows = [...new Set(boxes.filter((b) => b.side === side).map((b) => b.row))].sort((a, b) => a - b)
    for (const r of rows) shelves.push({ side, boxes: boxes.filter((b) => b.side === side && b.row === r).sort((a, b) => a.col - b.col) })
  }
  const perShelf = Math.max(0, ...shelves.map((s) => s.boxes.length))
  const gridW = perShelf * BOX_W
  const gridH = shelves.length * (BOX_H + AISLE) + (sides.length > 1 ? SIDE_GAP : 0)

  const cols = Math.min(MAX_TILE, Math.max(MIN_COLS, gridW + MARGIN_X * 2))
  const rows = Math.min(MAX_TILE, Math.max(MIN_ROWS, MARGIN_TOP + gridH + MARGIN_BOTTOM))
  const startX = Math.max(1, Math.floor((cols - gridW) / 2))

  const placed: PlacedBox[] = []
  const sideLabels: World['sideLabels'] = []
  let y = MARGIN_TOP
  shelves.forEach((shelf, i) => {
    if (i > 0 && shelf.side !== shelves[i - 1].side) y += SIDE_GAP
    if (sides.length > 1 && (i === 0 || shelf.side !== shelves[i - 1].side)) {
      sideLabels.push({ text: shelf.side === 'FRONT' ? 'ด้านหน้า' : 'ด้านหลัง', x: startX, y })
    }
    // index ในแถว (ไม่ใช่ col จริง) → ช่องที่ถูกย่อผังออกไม่กลายเป็นช่องว่างยักษ์
    shelf.boxes.forEach((b, ci) => placed.push({ ...b, crabs: b.crabs ?? [], tx: startX + ci * BOX_W, ty: y }))
    y += BOX_H + AISLE
  })

  // ── 2. ตารางชนกำแพง ──
  const blocked = new Uint8Array(cols * rows)
  const block = (x: number, yy: number) => {
    if (x < 0 || yy < 0 || x >= cols || yy >= rows) return
    blocked[yy * cols + x] = 1
  }
  // รั้วรอบโลก
  for (let x = 0; x < cols; x++) {
    block(x, 0)
    block(x, rows - 1)
  }
  for (let yy = 0; yy < rows; yy++) {
    block(0, yy)
    block(cols - 1, yy)
  }
  // กล่องปู = ทะลุไม่ได้ (เดินรอบได้เพราะเว้นทางเดินไว้)
  for (const b of placed) for (let dx = 0; dx < BOX_W; dx++) for (let dy = 0; dy < BOX_H; dy++) block(b.tx + dx, b.ty + dy)
  // ของตกแต่งที่เป็นของแข็ง (พื้น = solid:false อยู่แล้ว)
  for (const d of decor) {
    const def = decorDef(d.kind)
    if (!def?.solid) continue
    for (let dx = 0; dx < def.w; dx++) for (let dy = 0; dy < def.h; dy++) block(d.x + dx, d.y + dy)
  }

  // ── 3. จุดเกิด + แท่นสมุดฟาร์ม: ทางเดินหน้าชั้นวาง ──
  const boxBottom = MARGIN_TOP + Math.max(0, gridH - AISLE)
  // เกิดชิดชั้นวาง (2 ช่องใต้แถวล่างสุด) → เข้าฟาร์มแล้วเห็นกล่องปูทันที ไม่ใช่ลานว่าง
  const spawn = findFree(blocked, cols, rows, Math.floor(cols / 2), Math.min(rows - 3, boxBottom + 2))
  // แท่นอยู่ซ้ายมือ 2 ช่อง (มือถือจอแคบ — 4 ช่องหลุดจอตอนเกิด) · จองช่องเกิดไว้ก่อนหาที่ตั้งแท่น — ไม่งั้นแท่นอาจตั้งทับหัวเรา แล้วเกิดมาเดินไม่ได้
  const spawnIdx = Math.floor(spawn.y) * cols + Math.floor(spawn.x)
  blocked[spawnIdx] = 1
  const podium = findFree(blocked, cols, rows, Math.max(2, Math.floor(spawn.x) - 2), Math.floor(spawn.y))
  blocked[spawnIdx] = 0
  const px = Math.floor(podium.x)
  const py = Math.floor(podium.y)
  block(px, py)

  return { cols, rows, blocked, boxes: placed, sideLabels, spawn, podium: { x: px, y: py } }
}

/** หาช่องว่างที่ใกล้จุดที่อยากได้ที่สุด (วนออกเป็นวง) */
function findFree(blocked: Uint8Array, cols: number, rows: number, cx: number, cy: number): { x: number; y: number } {
  for (let r = 0; r < Math.max(cols, rows); r++) {
    for (let dy = -r; dy <= r; dy++) {
      for (let dx = -r; dx <= r; dx++) {
        const x = cx + dx
        const y = cy + dy
        if (x < 1 || y < 1 || x >= cols - 1 || y >= rows - 1) continue
        if (!blocked[y * cols + x]) return { x: x + 0.5, y: y + 0.5 }
      }
    }
  }
  return { x: 1.5, y: 1.5 }
}

/** ช่องนี้เดินทะลุได้ไหม (นอกแผนที่ = ไม่ได้) */
export function isBlocked(w: World, x: number, y: number): boolean {
  const ix = Math.floor(x)
  const iy = Math.floor(y)
  if (ix < 0 || iy < 0 || ix >= w.cols || iy >= w.rows) return true
  return w.blocked[iy * w.cols + ix] === 1
}

/** ช่องว่างที่ใกล้ (x,y) ที่สุด — ใช้ตอนวางของทับตัวละคร */
export function nearestFree(w: World, x: number, y: number): { x: number; y: number } {
  if (!isBlocked(w, x, y)) return { x, y }
  for (let r = 1; r < 12; r++) {
    for (let dy = -r; dy <= r; dy++) {
      for (let dx = -r; dx <= r; dx++) {
        const nx = Math.floor(x) + dx + 0.5
        const ny = Math.floor(y) + dy + 0.5
        if (!isBlocked(w, nx, ny)) return { x: nx, y: ny }
      }
    }
  }
  return { x: w.spawn.x, y: w.spawn.y }
}
