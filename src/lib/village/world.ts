import type { FarmBox, FarmDecorItem } from '@/types/api'
import { decorDef } from './catalog'

// ════════════════════════════════════════════════════════════════════
//  โลกของฟาร์ม (Phase 23) — แปลง "กล่องปูจริง" เป็นผังที่เดินได้
//
//  ระบบพิกัด: ช่องตาราง (tile) ไม่ใช่พิกเซล
//   - ของตกแต่ง/กล่องปู = จำนวนเต็ม
//   - ตัวละคร = ทศนิยม (เดินลื่นไหลระหว่างช่องได้)
//  ขนาด px ต่อช่องอยู่ที่ CSS var --tile (ซูมได้ด้วยการเปลี่ยนตัวแปรเดียว)
//
//  ผังกล่อง: แปลง code แบบ "A1" ด้วย regex เดียวกับ CrabsView (แถว=ตัวอักษร คอลัมน์=เลข)
//  ⚠️ กล่อง 1 ใบ = 2×2 ช่อง (ไม่ใช่ 1 ช่อง) ตั้งแต่รอบ 2026-08-13 เพราะหน้ากล่องต้อง
//     โชว์ข้อมูลปูเหมือนหน้าปู (จุดสี/ขีด/%ไข่/อายุ) — 1 ช่อง = 48px เล็กเกินจะอ่านออก
//  เว้น 1 แถวเป็นทางเดินระหว่างชั้นวางเหมือนฟาร์มจริง
// ════════════════════════════════════════════════════════════════════

/** ขนาด 1 ช่องที่ zoom = 1 (px) */
export const TILE = 48

/** ขอบเขตโลกสูงสุด — ต้องตรงกับ zod ฝั่ง backend (tile 0–200) */
export const MAX_TILE = 200

/** ขนาดกล่องปู 1 ใบ (ช่อง) */
export const BOX_W = 2
export const BOX_H = 2
/** ทางเดินระหว่างแถวชั้นวาง (ช่อง) */
const AISLE = 1

export type PlacedBox = FarmBox & { tx: number; ty: number }

export type World = {
  cols: number
  rows: number
  /** 1 = เดินทะลุไม่ได้ — index = y * cols + x */
  blocked: Uint8Array
  boxes: PlacedBox[]
  spawn: { x: number; y: number }
  /** แท่นหนังสือประจำฟาร์ม (ข้อ 9) — มีทุกฟาร์ม ไม่ใช่ของตกแต่งที่ต้องวางเอง */
  podium: { x: number; y: number }
}

const BOX_CODE_RE = /^([A-Za-z]+)(\d+)$/

/** ระยะขอบรอบผังกล่อง (ช่อง) — เผื่อที่วางของตกแต่ง + เดินอ้อม */
const MARGIN_X = 6
const MARGIN_TOP = 4
const MARGIN_BOTTOM = 8
/**
 * ขนาดโลกขั้นต่ำ — ต้อง "ใหญ่กว่าจอ" พอให้กล้องมีที่เลื่อนตามตัวละครได้จริง
 * ถ้าโลกเล็กกว่าจอ กล้องจะจัดกึ่งกลางค้างไว้ (ภาพนิ่งเหมือนดูแผนที่ ไม่ใช่เกม)
 */
const MIN_COLS = 30
const MIN_ROWS = 22

/**
 * สร้างโลกจากกล่องปูจริง + ของตกแต่ง
 * @param boxes กล่องจาก snapshot (code เช่น A1, A2, B1…)
 * @param decor ของตกแต่งที่วางไว้
 */
export function buildWorld(boxes: FarmBox[], decor: FarmDecorItem[]): World {
  // ── 1. จัดกล่องเป็นแถว/คอลัมน์จาก code ──
  const rowsMap = new Map<string, { box: FarmBox; col: number }[]>()
  const others: FarmBox[] = []
  for (const b of boxes) {
    const m = BOX_CODE_RE.exec(b.code)
    if (!m) {
      others.push(b)
      continue
    }
    const list = rowsMap.get(m[1]) ?? []
    list.push({ box: b, col: Number(m[2]) })
    rowsMap.set(m[1], list)
  }
  const rowKeys = [...rowsMap.keys()].sort()
  // เรียงในแถวก่อน แล้วค่อยรู้ว่าผังกล่องกว้างกี่ช่อง → ใช้จัดผังให้อยู่กลางโลก
  const rowCells = rowKeys.map((key) => (rowsMap.get(key) ?? []).sort((a, b) => a.col - b.col))
  const boxPerRow = Math.max(0, others.length, ...rowCells.map((c) => c.length))
  const usedRows = rowKeys.length + (others.length ? 1 : 0)

  const gridW = boxPerRow * BOX_W
  const gridH = usedRows * (BOX_H + AISLE)

  const cols = Math.min(MAX_TILE, Math.max(MIN_COLS, gridW + MARGIN_X * 2))
  const rows = Math.min(MAX_TILE, Math.max(MIN_ROWS, MARGIN_TOP + gridH + MARGIN_BOTTOM))
  // ผังกล่องอยู่กลางโลกในแนวนอน (โลกกว้างกว่าผัง เพราะเหลือที่ไว้ตกแต่ง)
  const startX = Math.max(1, Math.floor((cols - gridW) / 2))

  // ⚠️ `crabs ?? []` ไม่ใช่ของฟุ่มเฟือย: field `crabs` เพิ่งเพิ่มเข้า snapshot รอบ 2026-08-13
  //    ถ้าเว็บถูก deploy ใหม่แต่ backend ยังเป็นตัวเก่า (ส่งมาแค่ crabCount) จะได้ undefined
  //    แล้ว `b.crabs.length` ใน FarmCanvas จะโยนตอน render = ทั้งหน้าฟาร์มว่างเปล่า
  const placed: PlacedBox[] = []
  rowCells.forEach((cells, ri) => {
    cells.forEach((c, ci) => {
      // ci แทน c.col เพื่อไม่ให้เลขกล่องที่ข้ามไป (A1, A5) กลายเป็นช่องว่างยักษ์
      placed.push({
        ...c.box,
        crabs: c.box.crabs ?? [],
        tx: startX + ci * BOX_W,
        ty: MARGIN_TOP + ri * (BOX_H + AISLE),
      })
    })
  })
  // กล่องที่ code ไม่เข้าแพตเทิร์น → ต่อท้ายเป็นแถวสุดท้าย
  others.forEach((b, i) => {
    placed.push({
      ...b,
      crabs: b.crabs ?? [],
      tx: startX + i * BOX_W,
      ty: MARGIN_TOP + rowKeys.length * (BOX_H + AISLE),
    })
  })

  // ── 2. ตารางชนกำแพง ──
  const blocked = new Uint8Array(cols * rows)
  const block = (x: number, y: number) => {
    if (x < 0 || y < 0 || x >= cols || y >= rows) return
    blocked[y * cols + x] = 1
  }
  // ขอบโลก (รั้วฟาร์ม)
  for (let x = 0; x < cols; x++) {
    block(x, 0)
    block(x, rows - 1)
  }
  for (let y = 0; y < rows; y++) {
    block(0, y)
    block(cols - 1, y)
  }
  // กล่องปู = เดินทะลุไม่ได้ (แต่เดินรอบได้ เพราะเว้นแถวคั่นไว้)
  for (const b of placed) {
    for (let dx = 0; dx < BOX_W; dx++) for (let dy = 0; dy < BOX_H; dy++) block(b.tx + dx, b.ty + dy)
  }
  // ของตกแต่งที่ประกาศว่าเป็นของแข็ง (พื้นไม่บล็อกอยู่แล้ว — solid:false)
  for (const d of decor) {
    const def = decorDef(d.kind)
    if (!def?.solid) continue
    for (let dx = 0; dx < def.w; dx++) {
      for (let dy = 0; dy < def.h; dy++) block(d.x + dx, d.y + dy)
    }
  }

  // ── 3. จุดเกิด + แท่นหนังสือ: ทางเดินหน้าชั้นวางกล่อง ──
  const boxBottom = MARGIN_TOP + Math.max(0, gridH - AISLE)
  const spawn = findSpawn(blocked, cols, rows, Math.floor(cols / 2), Math.min(rows - 3, boxBottom + 3))
  // แท่นหนังสืออยู่ข้าง ๆ จุดเกิด (เห็นทันทีที่เข้าฟาร์ม แต่ไม่ขวางทางเดิน)
  // ⚠️ กันวางทับจุดเกิด: จองช่องเกิดไว้ก่อนค้นหา ไม่งั้นถ้ารอบ ๆ เต็ม แท่นจะไปตั้งบนหัวเรา
  //    แล้วผู้เล่นจะเกิดในช่องที่ blocked = เดินไม่ได้ตั้งแต่วินาทีแรก
  const spawnIdx = Math.floor(spawn.y) * cols + Math.floor(spawn.x)
  blocked[spawnIdx] = 1
  const podium = findSpawn(
    blocked,
    cols,
    rows,
    Math.max(2, Math.floor(spawn.x) - 4),
    Math.floor(spawn.y),
  )
  blocked[spawnIdx] = 0
  const px = Math.floor(podium.x)
  const py = Math.floor(podium.y)
  block(px, py)

  return { cols, rows, blocked, boxes: placed, spawn, podium: { x: px, y: py } }
}

/** หาช่องว่างที่ใกล้จุดที่อยากให้เกิดที่สุด (วนออกเป็นวงจนเจอ) */
function findSpawn(
  blocked: Uint8Array,
  cols: number,
  rows: number,
  cx: number,
  cy: number,
): { x: number; y: number } {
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

/** ช่องว่างที่ใกล้ (x,y) ที่สุด — ใช้ตอนวางของแล้วตัวละครติดอยู่ข้างใน */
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
