<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import FarmAvatar from './FarmAvatar.vue'
import DPad from './DPad.vue'
import { useFarmWalk } from '@/lib/village/walk'
import { buildWorld, isBlocked, nearestFree, BOX_H, BOX_W, TILE, type World } from '@/lib/village/world'
import { decorDef, isFloorKind } from '@/lib/village/catalog'
import { avatarFromUserId, isRiding, normalizeAvatar } from '@/lib/village/avatarParts'
import { MOUNT_SPEED_MULT } from '@/lib/village/mounts'
import { createPetHerd, petSvg, type PetOwner, type PetState } from '@/lib/village/pets'
import { useAuthStore } from '@/stores/auth'
import { useVillageStore } from '@/stores/village'
import type { FarmCrab, FarmDecorItem, FarmLetter, FarmSnapshot, PresenceUser } from '@/api/types'

// ════════════════════════════════════════════════════════════════════
//  โลกของฟาร์ม (หมู่บ้าน P9 — ย้ายจาก v1 Phase 23) — เดินสำรวจ / วางของตกแต่ง / อ่านจดหมาย
//
//  ทำไมเป็น DOM+SVG ไม่ใช่ <canvas>:
//   1. โปรเจกต์นี้ไม่มี dep เกม/canvas เลย และ ThemeDecor.vue ก็ใช้ไอดิออมนี้อยู่แล้ว
//   2. คลิกหมุดจดหมาย/กล่อง/ลากของตกแต่งได้ด้วย event ปกติ (canvas ต้องเขียน hit-test เอง)
//   3. ⚠️ ตัวตัดสิน: TourOverlay วัดตำแหน่งด้วย querySelector + getBoundingClientRect
//      ถ้าเป็น canvas จะใส่หมู่บ้านเข้าโหมดสอนไม่ได้เลย (ผู้ใช้ขอไว้ ข้อ 1.2)
//
//  ความลึก (ใครบังใคร) = z-index ตามค่า y → เดินหลังต้นไม้แล้วอยู่หลังจริง ไม่ต้อง sort array
//  ยกเว้นหมวด "พื้น" ที่อยู่ชั้นล่างสุดเสมอ (ข้อ 5 ฟีดแบ็ค 2026-08-13)
// ════════════════════════════════════════════════════════════════════
const props = defineProps<{
  snapshot: FarmSnapshot
  /** 'walk' = เดินเล่น, 'edit' = โหมดตกแต่ง (เจ้าของเท่านั้น) */
  mode: 'walk' | 'edit'
  /** ผังตกแต่งที่กำลังแก้ (โหมด edit) — parent เป็นเจ้าของ state เพื่อกดบันทึกทีเดียว */
  draft: FarmDecorItem[]
  /** ของที่เลือกจากแคตตาล็อกรอวาง */
  placingKind?: string | null
  /** ตัวละครคนอื่นที่อยู่ในฟาร์มตอนนี้ */
  peers?: PresenceUser[]
  /** เห็นคนอื่นได้ไหม (false = WS ใช้ไม่ได้ → ซ่อน avatar คนอื่นทั้งหมด) */
  liveEnabled?: boolean
  letters?: FarmLetter[]
  /** มีแผงลอยอยู่ขอบล่าง (คลังของบนมือถือ) → ยกปุ่มเดินขึ้นให้ไม่ถูกทับ */
  bottomPanel?: boolean
  /** ท่าทางของคนอื่นที่กำลังเล่นอยู่ (userId → emote) — ข้อ 2 */
  emotes?: Record<number, string>
  /** แตะพื้นแล้วฝากจดหมายได้ไหม (แขก = ได้ · เจ้าของ = ไม่ต้อง) */
  canWrite?: boolean
}>()

/** จอสัมผัส → คำแนะนำพูดถึงปุ่มบนจอ ไม่ใช่คีย์บอร์ด */
const touch = typeof window !== 'undefined' && window.matchMedia?.('(pointer: coarse)').matches

const emit = defineEmits<{
  move: [x: number, y: number, f: string]
  place: [x: number, y: number]
  moveDecor: [index: number, x: number, y: number]
  selectDecor: [index: number | null]
  openLetter: [letter: FarmLetter]
  writeLetter: [x: number, y: number]
  openBox: [boxId: number]
  openBook: []
  action: []
}>()

const auth = useAuthStore()
const village = useVillageStore()

const selectedIdx = defineModel<number | null>('selected', { default: null })

const viewport = ref<HTMLElement | null>(null)
const zoom = ref(1)
/** ขนาดช่องมองเห็น — เก็บเป็น ref ไม่อ่าน clientWidth ตรง ๆ ในกล้อง
 *  (กล้องคำนวณใหม่ทุกเฟรมตอนเดิน ถ้าอ่าน layout ทุกเฟรมจะ reflow รัว + ไม่รู้ตอนหมุนจอ) */
const vp = ref({ w: 0, h: 0 })

const world = ref<World | null>(null)

/** หน้าตาตัวเราเอง (ยังไม่เคยตั้ง = สุ่มตามไอดี) */
const myFace = computed(() => village.myAvatar)
/** ขี่สัตว์อยู่ → เดินเร็วขึ้น 2 เท่า (ข้อ 8) */
const speedMult = computed(() => (isRiding(myFace.value) ? MOUNT_SPEED_MULT : 1))

/** ⚠️ ต้องประกาศ walk "ก่อน" watch ที่ immediate:true ข้างล่าง
 *  ไม่งั้น callback รอบแรกจะวิ่งตอน setup ที่ const walk ยังอยู่ใน TDZ → โยน
 *  ReferenceError เงียบ ๆ (Vue จับ error ของ watcher ไว้เอง) → setPos ไม่เคยถูกเรียก
 *  → ตัวละครค้างที่ (0,0) ซึ่งเป็นขอบโลกที่ชนกำแพงทุกทิศ = เดินไม่ได้เลย */
const walk = useFarmWalk({
  world,
  speedMult,
  onMove: (x, y, f) => emit('move', x, y, f),
  onAction: () => doAction(),
})
/** ฝูงสัตว์เลี้ยง — ต้องประกาศตรงนี้ (ไม่ใช่ในหมวดสัตว์เลี้ยงข้างล่าง) ด้วยเหตุผล
 *  เดียวกับ walk: watcher immediate:true ข้างล่างเรียก herd.clear() ตอนสลับฟาร์ม
 *  ถ้าประกาศทีหลัง callback รอบแรกจะอ่านตัวแปรที่ยังอยู่ใน TDZ → ReferenceError */
const herd = createPetHerd()
/** ฟาร์มที่ยืนอยู่ตอนนี้ — เปลี่ยนฟาร์มแล้วต้องเกิดใหม่ที่ทางเข้าของฟาร์มนั้น
 *  (สลับฟาร์มจากลิงก์ = component เดิมแต่ props เปลี่ยน ไม่ได้ unmount) */
let spawnedIn: number | null = null

/** สร้างโลกใหม่เมื่อกล่อง/ผังตกแต่งเปลี่ยน (collision grid ต้องตรงกับที่เห็น) */
watch(
  () => [props.snapshot.system.id, props.snapshot.boxes, props.draft] as const,
  () => {
    const w = buildWorld(props.snapshot.boxes, props.draft)
    world.value = w
    if (spawnedIn !== props.snapshot.system.id) {
      walk.setPos(w.spawn.x, w.spawn.y)
      spawnedIn = props.snapshot.system.id
      herd.clear()
      return
    }
    // เพิ่งวางของทับตัวเอง → เด้งไปช่องว่างที่ใกล้ที่สุด (ไม่งั้นติดอยู่ในถังกรอง)
    const free = nearestFree(w, walk.x.value, walk.y.value)
    walk.setPos(free.x, free.y)
  },
  { immediate: true, deep: true },
)

const worldStyle = computed(() => ({
  '--tile': `${TILE}px`,
  width: `${(world.value?.cols ?? 0) * TILE}px`,
  height: `${(world.value?.rows ?? 0) * TILE}px`,
  transform: `scale(${zoom.value})`,
}))

const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v))

/** ตัวละครอยู่ที่ความสูงกี่ส่วนของจอ (0.5 = กึ่งกลาง) */
const CAM_Y = 0.6

/** ตำแหน่งกล้องแบบ "ตามตัวละคร" (px) */
function followCam(): { x: number; y: number } {
  const w = world.value
  const { w: vw, h: vh } = vp.value
  if (!w || !vw) return { x: 0, y: 0 }
  const z = zoom.value
  const worldW = w.cols * TILE * z
  const worldH = w.rows * TILE * z
  return {
    x: worldW <= vw ? (vw - worldW) / 2 : clamp(vw / 2 - walk.x.value * TILE * z, vw - worldW, 0),
    // ตัวละครอยู่ 60% ลงมาจากบนจอ (ไม่ใช่กึ่งกลาง) → กล้องมองไปทางชั้นวางที่อยู่ด้านบน เห็นกล่องปูมากขึ้น
    y: worldH <= vh ? (vh - worldH) / 2 : clamp(vh * CAM_Y - walk.y.value * TILE * z, vh - worldH, 0),
  }
}

/** โหมดตกแต่ง: กล้องอิสระ เลื่อนเองได้ (ข้อ 6 ฟีดแบ็ค 2026-08-13)
 *  — เพราะวางของไกล ๆ ต้องเดินไปทั้งตัว ซึ่งช้ากว่าการลากจอมาก */
const pan = ref<{ x: number; y: number } | null>(null)

const cameraStyle = computed(() => {
  const w = world.value
  const { w: vw } = vp.value
  if (!w || !vw) return {}
  const c = props.mode === 'edit' && pan.value ? pan.value : followCam()
  // ปัดเป็นจำนวนเต็ม px — กันภาพสั่นจาก subpixel ตอนกล้องขยับทุกเฟรม
  return { transform: `translate3d(${Math.round(c.x)}px, ${Math.round(c.y)}px, 0)` }
})

/** จำกัดไม่ให้ลากจอจนหลุดออกนอกโลก */
function clampPan(x: number, y: number): { x: number; y: number } {
  const w = world.value
  if (!w) return { x, y }
  const z = zoom.value
  const worldW = w.cols * TILE * z
  const worldH = w.rows * TILE * z
  const { w: vw, h: vh } = vp.value
  return {
    x: worldW <= vw ? (vw - worldW) / 2 : clamp(x, vw - worldW, 0),
    y: worldH <= vh ? (vh - worldH) / 2 : clamp(y, vh - worldH, 0),
  }
}

// เข้าโหมดตกแต่ง → เริ่มกล้องอิสระจากตำแหน่งที่เห็นอยู่ (ภาพไม่กระโดด)
watch(
  () => props.mode,
  (m) => {
    pan.value = m === 'edit' ? followCam() : null
    dragDecor.value = null
    panning = null
  },
)

/** ดึงกล้องกลับมาที่ตัวละคร (ปุ่มในโหมดตกแต่ง — กันหลงว่าตัวเองอยู่ไหน) */
function recenter() {
  pan.value = followCam()
}

/** ซูมเริ่มต้น: ให้เห็นประมาณ 13 ช่องในแนวตั้ง = มุมกล้องใกล้แบบเกม
 *  (ถ้าปล่อยไว้ที่ 1.0 บนจอคอม โลกจะเล็กกว่าจอ กล้องก็ไม่มีที่เลื่อนตาม) */
const VIEW_TILES_Y = 13
const fitZoom = (h: number) => Math.min(1.6, Math.max(0.8, +(h / (VIEW_TILES_Y * TILE)).toFixed(2)))
let zoomInit = false
let ro: ResizeObserver | null = null

onMounted(() => {
  const el = viewport.value
  if (!el) return
  const sync = () => {
    vp.value = { w: el.clientWidth, h: el.clientHeight }
    if (!zoomInit && vp.value.h > 0) {
      zoom.value = fitZoom(vp.value.h)
      zoomInit = true
    }
  }
  sync()
  ro = new ResizeObserver(sync)
  ro.observe(el)
  petRaf = requestAnimationFrame(petTick)
})

const visiblePeers = computed(() =>
  props.liveEnabled ? (props.peers ?? []).filter((p) => p.userId !== auth.me?.id) : [],
)

/** ตำแหน่ง entity → CSS custom props (transform ทำที่ CSS ชั้นเดียว) */
function posStyle(x: number, y: number, extraZ = 0) {
  return {
    '--x': String(x),
    '--y': String(y),
    zIndex: String(Math.round(y * 10) + extraZ),
  }
}

// ── ของตกแต่ง: แยก "พื้น" ออกจากของชิ้นอื่น (พื้นอยู่ล่างสุดเสมอ) ──
type DraftEntry = { d: FarmDecorItem; i: number }
const floorPieces = computed<DraftEntry[]>(() =>
  props.draft.map((d, i) => ({ d, i })).filter((e) => isFloorKind(e.d.kind)),
)
const objectPieces = computed<DraftEntry[]>(() =>
  props.draft.map((d, i) => ({ d, i })).filter((e) => !isFloorKind(e.d.kind)),
)

function decorStyle(d: FarmDecorItem) {
  const def = decorDef(d.kind)
  const w = def?.w ?? 1
  const h = def?.h ?? 1
  return {
    '--x': String(d.x),
    '--y': String(d.y),
    // z-index อิง "ขอบล่าง" ของวัตถุ (d.y + h) → เดินหน้าต้นไม้ = อยู่หน้า, เดินหลัง = ถูกบัง
    zIndex: String(Math.round((d.y + h) * 10) + d.z),
    width: `calc(var(--tile) * ${w})`,
    height: `calc(var(--tile) * ${h})`,
    '--rot': `${d.rot}deg`,
    '--sc': String(d.scale / 100),
    '--fx': d.flip ? '-1' : '1',
  }
}
const decorSvg = (kind: string) => decorDef(kind)?.svg ?? ''
const decorBox = (kind: string) => {
  const def = decorDef(kind)
  return `0 0 ${(def?.w ?? 1) * 100} ${(def?.h ?? 1) * 100}`
}
const decorFit = (kind: string) => (decorDef(kind)?.fill ? 'none' : 'xMidYMax meet')

// ── หน้ากล่องปู: แบบเดียวกับหน้ากล่องปู (จุดสีเคเบิ้ลไทล์ · น้ำหนัก · % · เลี้ยงมากี่วัน) ──
const DEFAULT_DOT = '#90a4ae'
const TYPE_SHORT: Record<string, string> = { MEAT: 'เนื้อ', EGG: 'ไข่', SOFT: 'นิ่ม' }
/** น้ำหนักสั้น ๆ ตามหน่วยที่ผู้ใช้เลือก (ป้ายบนกล่องเล็ก — หน่วยเต็มอยู่ในหน้าต่างกล่อง) */
function weightText(c: FarmCrab): string {
  if (c.lastWeightG == null) return ''
  return auth.me?.weightUnit === 'GRAM' ? `${Math.round(c.lastWeightG)}ก.` : `${(c.lastWeightG / 100).toFixed(1)}ข.`
}
function pctText(c: FarmCrab): string {
  const base = TYPE_SHORT[c.type] ?? ''
  return c.lastPct != null && c.type !== 'SOFT' ? `${base} ${c.lastPct}%` : base
}
const boxStyle = (b: { tx: number; ty: number }) => ({
  ...posStyle(b.tx, b.ty + BOX_H),
  width: `calc(var(--tile) * ${BOX_W})`,
  height: `calc(var(--tile) * ${BOX_H})`,
})

// ════════════════════════════════════════════════════════════════════
//  การชี้/ลาก — 3 อย่างในตัวจัดการเดียว เพื่อไม่ให้แย่ง gesture กัน
//   โหมดตกแต่ง: ลากของที่วางแล้ว (ข้อ 4) / ลากพื้นเพื่อเลื่อนจอ (ข้อ 6) / แตะเพื่อวาง
//   โหมดเดิน  : แตะพื้น = ฝากจดหมาย
// ════════════════════════════════════════════════════════════════════
/** ขยับเกินกี่ px ถึงนับว่า "ลาก" ไม่ใช่ "แตะ" */
const DRAG_SLOP = 5

const dragDecor = ref<{ i: number; sx: number; sy: number; ox: number; oy: number; moved: boolean } | null>(null)
let panning: { sx: number; sy: number; px: number; py: number; moved: boolean } | null = null

function tileAt(e: PointerEvent, el: HTMLElement): { x: number; y: number } {
  const rect = el.getBoundingClientRect()
  return {
    x: Math.floor((e.clientX - rect.left) / (TILE * zoom.value)),
    y: Math.floor((e.clientY - rect.top) / (TILE * zoom.value)),
  }
}

function onWorldPointerDown(e: PointerEvent) {
  if (e.button != null && e.button !== 0) return
  if (props.mode === 'edit') {
    panning = { sx: e.clientX, sy: e.clientY, px: pan.value?.x ?? 0, py: pan.value?.y ?? 0, moved: false }
  } else {
    panning = { sx: e.clientX, sy: e.clientY, px: 0, py: 0, moved: false }
  }
  addDragListeners()
}

function onDecorPointerDown(entry: DraftEntry, e: PointerEvent) {
  if (props.mode !== 'edit') return
  e.stopPropagation()
  selectedIdx.value = entry.i
  emit('selectDecor', entry.i)
  dragDecor.value = { i: entry.i, sx: e.clientX, sy: e.clientY, ox: entry.d.x, oy: entry.d.y, moved: false }
  addDragListeners()
}

function onPointerMove(e: PointerEvent) {
  const dd = dragDecor.value
  if (dd) {
    const dxp = e.clientX - dd.sx
    const dyp = e.clientY - dd.sy
    if (!dd.moved && Math.hypot(dxp, dyp) < DRAG_SLOP) return
    dd.moved = true
    const w = world.value
    const def = decorDef(props.draft[dd.i]?.kind ?? '')
    const nx = clamp(dd.ox + Math.round(dxp / (TILE * zoom.value)), 0, (w?.cols ?? 1) - (def?.w ?? 1))
    const ny = clamp(dd.oy + Math.round(dyp / (TILE * zoom.value)), 0, (w?.rows ?? 1) - (def?.h ?? 1))
    const cur = props.draft[dd.i]
    if (cur && (cur.x !== nx || cur.y !== ny)) emit('moveDecor', dd.i, nx, ny)
    return
  }
  if (panning) {
    const dxp = e.clientX - panning.sx
    const dyp = e.clientY - panning.sy
    if (!panning.moved && Math.hypot(dxp, dyp) < DRAG_SLOP) return
    panning.moved = true
    // เลื่อนจอได้เฉพาะโหมดตกแต่ง (โหมดเดินกล้องตามตัวละครอยู่แล้ว)
    if (props.mode === 'edit') pan.value = clampPan(panning.px + dxp, panning.py + dyp)
  }
}

function onPointerUp(e: PointerEvent) {
  const dd = dragDecor.value
  const pn = panning
  removeDragListeners()
  dragDecor.value = null
  panning = null

  if (dd) return // ลาก/เลือกของตกแต่งไปแล้ว ไม่ต้องทำอะไรต่อ
  if (!pn || pn.moved) return // ลากจอ = ไม่ใช่การแตะ

  const el = worldEl.value
  if (!el) return
  const t = tileAt(e, el)
  if (props.mode === 'edit') {
    if (props.placingKind) emit('place', t.x, t.y)
    else {
      selectedIdx.value = null
      emit('selectDecor', null)
    }
    return
  }
  emit('writeLetter', t.x, t.y)
}

function addDragListeners() {
  window.addEventListener('pointermove', onPointerMove)
  window.addEventListener('pointerup', onPointerUp)
  window.addEventListener('pointercancel', onPointerUp)
}
function removeDragListeners() {
  window.removeEventListener('pointermove', onPointerMove)
  window.removeEventListener('pointerup', onPointerUp)
  window.removeEventListener('pointercancel', onPointerUp)
}

const worldEl = ref<HTMLElement | null>(null)

const zoomIn = () => (zoom.value = Math.min(1.6, +(zoom.value + 0.2).toFixed(2)))
const zoomOut = () => (zoom.value = Math.max(0.5, +(zoom.value - 0.2).toFixed(2)))

// ════════════════════════════════════════════════════════════════════
//  ท่า "ตีไปข้างหน้า" (ข้อ 2) — ปุ่มกลาง D-pad หรือเว้นวรรค
//  ส่งขึ้น server เป็น village.emote (ท่อเดิมของ Phase 23) ให้คนอื่นเห็นด้วย
// ════════════════════════════════════════════════════════════════════
const PUNCH_MS = 340
const punching = ref(false)
let punchTimer: number | null = null

function doAction() {
  if (punching.value) return
  punching.value = true
  herd.poke(auth.me?.id ?? -1, performance.now()) // น้องสัตว์เลี้ยงตกใจร้อง
  if (punchTimer) window.clearTimeout(punchTimer)
  punchTimer = window.setTimeout(() => (punching.value = false), PUNCH_MS)
  emit('action')
}

/** ตำแหน่ง "หมัด" ที่พุ่งออกไปข้างหน้า 1 ช่อง */
function hitSpot(x: number, y: number, f: string) {
  const dx = f === 'l' ? -0.8 : f === 'r' ? 0.8 : 0
  const dy = f === 'u' ? -0.9 : f === 'd' ? 0.5 : -0.2
  return posStyle(x + dx, y + dy, 4)
}

// ════════════════════════════════════════════════════════════════════
//  สัตว์เลี้ยง (ข้อ 10) — บอทเดินตามเจ้าของ คำนวณในเครื่องล้วน
// ════════════════════════════════════════════════════════════════════
// ⚠️ herd ถูกประกาศไว้ข้างบน (ก่อน watcher immediate) — ห้ามย้ายลงมาตรงนี้
const petList = ref<PetState[]>([])
let petRaf = 0
let petLast = 0

function petOwners(): PetOwner[] {
  const me = normalizeAvatar(myFace.value)
  const list: PetOwner[] = [
    { id: auth.me?.id ?? -1, x: walk.x.value, y: walk.y.value, pet: me.pet, petColor: me.petColor },
  ]
  for (const p of visiblePeers.value) {
    const a = normalizeAvatar(p.farmAvatar)
    list.push({ id: p.userId, x: p.x, y: p.y, pet: a.pet, petColor: a.petColor })
  }
  return list
}

function petTick(ts: number) {
  petRaf = requestAnimationFrame(petTick)
  const dt = petLast ? Math.min(0.05, (ts - petLast) / 1000) : 0
  petLast = ts
  const owners = petOwners()
  herd.sync(owners, ts)
  const w = world.value
  petList.value = herd.step(owners, dt, ts, w ? (x, y) => isBlocked(w, x, y) : undefined)
}

onBeforeUnmount(() => {
  ro?.disconnect()
  ro = null
  cancelAnimationFrame(petRaf)
  if (punchTimer) window.clearTimeout(punchTimer)
  removeDragListeners()
  walk.releaseAll()
})

defineExpose({ x: walk.x, y: walk.y, facing: walk.facing, recenter })
</script>

<template>
  <div
    ref="viewport"
    class="farm-viewport"
    :class="{ 'is-edit': mode === 'edit', 'lift-controls': bottomPanel }"
  >
    <!-- ชั้นกล้อง: เลื่อนทั้งโลกให้ตัวเราอยู่กลาง (โหมดตกแต่ง = ลากเองได้) -->
    <div class="farm-camera" :style="cameraStyle">
      <div ref="worldEl" class="farm-world" :style="worldStyle" @pointerdown="onWorldPointerDown">
        <!-- พื้น: ลายตารางจาง ๆ ให้รู้สึกถึงระยะ + เห็นช่องตอนวางของ -->
        <svg class="farm-floor" :viewBox="`0 0 ${world?.cols ?? 1} ${world?.rows ?? 1}`" preserveAspectRatio="none">
          <defs>
            <pattern id="tilePat" width="1" height="1" patternUnits="userSpaceOnUse">
              <rect width="1" height="1" fill="none" stroke="rgba(0,0,0,0.06)" stroke-width="0.02" />
            </pattern>
          </defs>
          <rect :width="world?.cols ?? 1" :height="world?.rows ?? 1" fill="url(#tilePat)" />
        </svg>

        <!-- ชั้น "พื้น" ที่ผู้ใช้ปูเอง — อยู่ใต้ทุกอย่างเสมอ (ข้อ 5) -->
        <div class="farm-floor-layer">
          <div
            v-for="e in floorPieces"
            :key="e.d.id ?? `f${e.i}`"
            class="farm-decor farm-tilefloor"
            :class="{ 'decor-selected': mode === 'edit' && selectedIdx === e.i, 'decor-editable': mode === 'edit' }"
            :style="decorStyle(e.d)"
            @pointerdown="onDecorPointerDown(e, $event)"
          >
            <svg :viewBox="decorBox(e.d.kind)" preserveAspectRatio="none" v-html="decorSvg(e.d.kind)" />
          </div>
        </div>

        <!-- กล่องปูจริง — หน้ากล่องแสดงเหมือนหน้าปู (ข้อ 7) -->
        <button
          v-for="b in world?.boxes ?? []"
          :key="b.id"
          type="button"
          class="farm-box"
          :style="boxStyle(b)"
          :class="{ 'farm-box-full': b.crabs.length > 0 }"
          :data-box="b.code"
          :title="`กล่อง ${b.code}${b.crabs.length ? ` · ปู ${b.crabs.length} ตัว` : ' · ว่าง'}`"
          @pointerdown.stop
          @click.stop="emit('openBox', b.id)"
        >
          <span class="fbox-code">{{ b.code }}</span>
          <span v-if="!b.crabs.length" class="fbox-empty">ว่าง</span>
          <span v-for="c in b.crabs.slice(0, 2)" :key="c.id" class="fbox-crab">
            <span class="fbox-dot" :style="{ background: c.cableTieColor || DEFAULT_DOT }" />
            <span v-if="weightText(c)" class="fbox-khit">{{ weightText(c) }}</span>
            <span v-if="pctText(c)" class="fbox-pct">{{ pctText(c) }}</span>
          </span>
          <span v-if="b.crabs.length > 2" class="fbox-more">+{{ b.crabs.length - 2 }}</span>
          <span v-if="b.crabs.length === 1" class="fbox-age">{{ b.crabs[0].days }} วัน</span>
        </button>

        <!-- ป้ายด้านหน้า/ด้านหลัง (ระบบหน้า-หลัง) -->
        <div v-for="l in world?.sideLabels ?? []" :key="l.text" class="farm-side-label" :style="posStyle(l.x, l.y, 2)">{{ l.text }}</div>

        <!-- แท่นสมุดฟาร์ม -->
        <button
          v-if="world"
          type="button"
          class="farm-podium"
          :style="posStyle(world.podium.x, world.podium.y + 1, 3)"
          title="สมุดฟาร์ม — ค่าน้ำ"
          aria-label="สมุดฟาร์ม"
          @pointerdown.stop
          @click.stop="emit('openBook')"
        >
          <svg viewBox="0 0 100 140">
            <ellipse cx="50" cy="134" rx="34" ry="7" fill="#000" opacity="0.18" />
            <path d="M30 132 h40 l-6-58 h-28 z" fill="#8d6e63" />
            <rect x="18" y="60" width="64" height="16" rx="4" fill="#a1887f" />
            <path d="M16 60 q34-16 68 0 q-34 10 -68 0 z" fill="#6d4c41" />
            <path d="M22 58 q28-14 56 0 l-4 6 q-24-10 -48 0 z" fill="#efebe9" />
            <path d="M50 56 v-8" stroke="#bcaaa4" stroke-width="3" />
            <path d="M24 50 q26-12 52 0 l-6 4 q-20-8 -40 0 z" fill="#fff8e1" />
            <path d="M50 44 l-4-10 h8 z" fill="#ef5350" />
          </svg>
          <span class="podium-tag">สมุดฟาร์ม</span>
        </button>

        <!-- ของตกแต่ง (ไม่ใช่พื้น) -->
        <div
          v-for="e in objectPieces"
          :key="e.d.id ?? `n${e.i}`"
          class="farm-decor"
          :class="{
            'decor-selected': mode === 'edit' && selectedIdx === e.i,
            'decor-editable': mode === 'edit',
            'decor-dragging': dragDecor?.i === e.i,
          }"
          :style="decorStyle(e.d)"
          @pointerdown="onDecorPointerDown(e, $event)"
        >
          <svg :viewBox="decorBox(e.d.kind)" :preserveAspectRatio="decorFit(e.d.kind)" v-html="decorSvg(e.d.kind)" />
        </div>

        <!-- หมุดจดหมาย -->
        <button
          v-for="l in letters ?? []"
          :key="l.id"
          type="button"
          class="farm-letter"
          :class="{ 'letter-unread': !l.readAt }"
          :style="posStyle(l.x, l.y + 1, 2)"
          :title="`จดหมายจาก ${l.author?.name ?? 'ผู้มาเยือน'}`"
          :aria-label="`จดหมายจาก ${l.author?.name ?? 'ผู้มาเยือน'}`"
          @pointerdown.stop
          @click.stop="emit('openLetter', l)"
        >
          <span aria-hidden="true">{{ l.reply ? '📨' : '✉️' }}</span>
        </button>

        <!-- สัตว์เลี้ยง (บอท) -->
        <div v-for="p in petList" :key="`pet${p.ownerId}`" class="farm-pet" :style="posStyle(p.x, p.y, 1)">
          <div v-if="p.say" class="pet-say">{{ p.say }}</div>
          <svg
            viewBox="0 0 24 20"
            class="pet-svg"
            :class="{ 'pet-walking': p.moving, 'pet-flip': p.f === 'l' }"
            v-html="petSvg(p.kind, p.color)"
          />
        </div>

        <!-- ตัวละครคนอื่น -->
        <template v-for="p in visiblePeers" :key="p.userId">
          <div class="farm-actor farm-peer" :style="posStyle(p.x, p.y, 1)">
            <FarmAvatar
              :config="p.farmAvatar ?? avatarFromUserId(p.userId)"
              :facing="p.f"
              :name="p.name ?? 'ผู้มาเยือน'"
              :punching="emotes?.[p.userId] === 'punch'"
              :size="52"
            />
          </div>
          <div v-if="emotes?.[p.userId] === 'punch'" class="farm-hit" :style="hitSpot(p.x, p.y, p.f)">💥</div>
        </template>

        <!-- ตัวเราเอง -->
        <div class="farm-actor" :style="posStyle(walk.x.value, walk.y.value, 1)">
          <FarmAvatar
            :config="myFace"
            :facing="walk.facing.value"
            :walking="walk.walking.value"
            :punching="punching"
            :size="52"
            me
          />
        </div>
        <div v-if="punching" class="farm-hit" :style="hitSpot(walk.x.value, walk.y.value, walk.facing.value)">
          💥
        </div>
      </div>
    </div>

    <!-- ── ปุ่มลอย ── -->
    <div class="farm-zoom">
      <Button icon="pi pi-search-plus" size="small" severity="secondary" aria-label="ซูมเข้า" @click="zoomIn" />
      <Button icon="pi pi-search-minus" size="small" severity="secondary" aria-label="ซูมออก" @click="zoomOut" />
      <Button v-if="mode === 'edit'" icon="pi pi-map-marker" size="small" title="กลับไปหาตัวละคร" aria-label="กลับไปหาตัวละคร" @click="recenter" />
    </div>

    <!-- เดินได้ทั้ง 2 โหมด — โหมดตกแต่งต้องเดินไปหาที่ว่างที่อยากวางของด้วย -->
    <DPad v-model="walk.pad.value" class="farm-dpad" :action-active="punching" @action="doAction" />

    <div v-if="mode === 'walk'" class="farm-hint">{{ touch ? 'ปุ่มลูกศรเดิน · ✋ ตี' : 'ลูกศร/WASD เดิน · เว้นวรรคตี' }} · {{ canWrite ? 'แตะพื้นฝากจดหมาย' : 'แตะกล่องดูปู' }}</div>
    <div v-else class="farm-hint">{{ placingKind ? '👆 แตะช่องที่ต้องการวางของ' : '✋ ลากของเพื่อย้าย · ลากพื้นเพื่อเลื่อนจอ' }}</div>
  </div>
</template>

<style scoped>
/* ⚠️ ห้ามใส่ touch-action: none ที่นี่ — มือถือจะเลื่อนหน้าไม่ได้ (มีเฉพาะที่ปุ่ม D-pad) */
.farm-viewport {
  position: relative;
  overflow: hidden;
  border-radius: 14px;
  /* พื้นหลังทึบ — กัน ThemeDecor ที่ position:fixed อยู่ข้างหลังทะลุขึ้นมา */
  background: linear-gradient(180deg, #cfe8c8 0%, #b7ddb0 55%, #a8d3a0 100%);
  touch-action: pan-y;
  user-select: none;
}
/* ⚠️ scoped :global ต้องครอบทั้งก้อน (บทเรียน P1) */
:global(.app-dark .farm-viewport) {
  background: linear-gradient(180deg, #2a3a2c 0%, #23312a 55%, #1e2a24 100%);
}
.is-edit {
  cursor: crosshair;
}

/* ⚠️ ห้ามใส่ transition ที่นี่ — กล้องขยับทุกเฟรมตอนเดิน ถ้ามี transition
   เบราว์เซอร์จะเริ่มอนิเมชันใหม่ทุกเฟรม ได้ภาพหน่วง ๆ ตามหลังตัวละคร */
.farm-camera {
  position: absolute;
  top: 0;
  left: 0;
  will-change: transform;
}
.farm-world {
  position: relative;
  transform-origin: 0 0;
}
.farm-floor {
  position: absolute;
  inset: 0;
  width: 100%;
  height: 100%;
  pointer-events: none;
}
/* ชั้นพื้นที่ผู้ใช้ปู — z-index ของชั้นนี้ต่ำสุด (ของข้างในจึงไม่มีวันบังตัวละคร) */
.farm-floor-layer {
  position: absolute;
  inset: 0;
  z-index: 0;
}

/* ── ทุก entity วางด้วยสูตรเดียวกัน: translate ตามช่อง × ขนาดช่อง ── */
.farm-box,
.farm-side-label,
.farm-decor,
.farm-letter,
.farm-actor,
.farm-pet,
.farm-podium,
.farm-hit {
  position: absolute;
  top: 0;
  left: 0;
}
.farm-box {
  transform: translate(calc(var(--x) * var(--tile)), calc((var(--y) - 2) * var(--tile)));
  display: flex;
  flex-direction: column;
  align-items: stretch;
  justify-content: flex-start;
  gap: 1px;
  padding: 2px 3px;
  border: none;
  border-radius: 7px;
  background: #cfd8dc;
  box-shadow: inset 0 -4px 0 rgba(0, 0, 0, 0.16), 0 2px 5px rgba(0, 0, 0, 0.22);
  color: #37474f;
  font-size: 10px;
  line-height: 1.1;
  cursor: pointer;
  overflow: hidden;
}
.farm-box-full {
  background: #0f766e;
  color: #fff;
}
.farm-side-label {
  transform: translate(calc(var(--x) * var(--tile)), calc((var(--y) - 0.62) * var(--tile)));
  padding: 1px 8px;
  border-radius: 8px;
  background: rgba(20, 24, 32, 0.72);
  color: #fff;
  font-size: 12px;
  white-space: nowrap;
  pointer-events: none;
}
.fbox-code {
  font-weight: 700;
  font-size: 10px;
  text-align: left;
  opacity: 0.9;
}
.fbox-empty {
  font-size: 9px;
  opacity: 0.6;
  text-align: center;
  margin-top: 6px;
}
.fbox-crab {
  display: flex;
  align-items: center;
  gap: 2px;
  font-size: 9px;
  white-space: nowrap;
}
.fbox-dot {
  width: 6px;
  height: 6px;
  border-radius: 50%;
  flex: 0 0 auto;
  box-shadow: 0 0 0 1px rgba(255, 255, 255, 0.5);
}
.fbox-khit {
  font-weight: 700;
  flex: 0 1 auto;
  overflow: hidden;
}
/* %ไข่/แน่น ห้ามถูกตัด (บทเรียนเดียวกับหน้าปู) */
.fbox-pct {
  flex: 0 0 auto;
  opacity: 0.95;
}
.fbox-age {
  margin-top: auto;
  opacity: 0.85;
  font-size: 9px;
  text-align: right;
}
.fbox-more {
  font-size: 8px;
  opacity: 0.8;
  text-align: center;
}

.farm-podium {
  width: calc(var(--tile) * 1.1);
  height: calc(var(--tile) * 1.5);
  transform: translate(calc(var(--x) * var(--tile)), calc((var(--y) - 1.5) * var(--tile)));
  border: none;
  background: transparent;
  cursor: pointer;
  padding: 0;
}
.farm-podium > svg {
  width: 100%;
  height: 100%;
  overflow: visible;
}
.podium-tag {
  position: absolute;
  bottom: -2px;
  left: 50%;
  transform: translateX(-50%);
  padding: 0 5px;
  border-radius: 8px;
  background: rgba(20, 24, 32, 0.72);
  color: #fff;
  font-size: 9px;
  white-space: nowrap;
}

.farm-decor {
  transform: translate(calc(var(--x) * var(--tile)), calc(var(--y) * var(--tile)));
  pointer-events: auto;
}
/* ตัวห่อทำหน้าที่ "ย้ายตำแหน่ง" ส่วน svg ข้างในทำ หมุน/พลิก/ย่อขยาย
   (แยกชั้นกันไม่ให้ transform ทับกัน) */
.farm-decor > svg {
  width: 100%;
  height: 100%;
  transform: rotate(var(--rot, 0deg)) scale(var(--sc, 1)) scaleX(var(--fx, 1));
  transform-origin: 50% 100%;
  overflow: visible;
}
/* พื้นต้องเต็มช่องพอดี ไม่ย่อ/หมุน ไม่งั้นเห็นรอยต่อ */
.farm-tilefloor > svg {
  transform: none;
  overflow: hidden;
}
.decor-editable {
  cursor: grab;
}
.decor-dragging {
  cursor: grabbing;
  opacity: 0.85;
}
.decor-selected {
  outline: 2px dashed var(--p-primary-color);
  outline-offset: 2px;
  border-radius: 6px;
}

.farm-letter {
  width: calc(var(--tile) * 0.62);
  height: calc(var(--tile) * 0.62);
  font-size: calc(var(--tile) * 0.32);
  line-height: 1;
  transform: translate(calc(var(--x) * var(--tile)), calc((var(--y) - 1) * var(--tile)));
  display: flex;
  align-items: center;
  justify-content: center;
  border: none;
  border-radius: 50%;
  background: #ef6c00;
  box-shadow: 0 2px 6px rgba(0, 0, 0, 0.3);
  cursor: pointer;
}
.letter-unread {
  background: #e53935;
  animation: letter-pulse 1.6s ease-in-out infinite;
}
@keyframes letter-pulse {
  0%,
  100% {
    box-shadow: 0 2px 6px rgba(0, 0, 0, 0.3), 0 0 0 0 rgba(229, 57, 53, 0.6);
  }
  50% {
    box-shadow: 0 2px 6px rgba(0, 0, 0, 0.3), 0 0 0 8px rgba(229, 57, 53, 0);
  }
}

/* ตัวละคร: จุดอ้างอิงอยู่ที่ "เท้า" → ยืนตรงช่องพอดี ไม่ลอย */
.farm-actor {
  transform: translate(calc(var(--x) * var(--tile)), calc(var(--y) * var(--tile)))
    translate(-50%, -100%);
  pointer-events: none;
}
/* คนอื่นเคลื่อนที่แบบ interpolate — ที่ 10 Hz ดูลื่นโดยไม่ต้องมี netcode */
.farm-peer {
  transition: transform 0.11s linear;
}

/* ── สัตว์เลี้ยง ── */
.farm-pet {
  transform: translate(calc(var(--x) * var(--tile)), calc(var(--y) * var(--tile)))
    translate(-50%, -100%);
  pointer-events: none;
  width: calc(var(--tile) * 0.62);
}
.pet-svg {
  width: 100%;
  height: auto;
  overflow: visible;
}
.pet-flip {
  transform: scaleX(-1);
}
.pet-walking {
  animation: pet-bob 0.36s ease-in-out infinite;
}
.pet-flip.pet-walking {
  animation: pet-bob-flip 0.36s ease-in-out infinite;
}
@keyframes pet-bob {
  0%,
  100% {
    transform: translateY(0);
  }
  50% {
    transform: translateY(-1.5px);
  }
}
@keyframes pet-bob-flip {
  0%,
  100% {
    transform: scaleX(-1) translateY(0);
  }
  50% {
    transform: scaleX(-1) translateY(-1.5px);
  }
}
/* กล่องข้อความเวลาน้องร้อง (ข้อ 10) */
.pet-say {
  position: absolute;
  bottom: 100%;
  left: 50%;
  transform: translateX(-50%);
  margin-bottom: 3px;
  padding: 2px 7px;
  border-radius: 10px;
  background: #fff;
  color: #263238;
  font-size: 10px;
  line-height: 1.4;
  white-space: nowrap;
  box-shadow: 0 2px 6px rgba(0, 0, 0, 0.25);
  animation: pet-pop 0.18s ease-out;
}
.pet-say::after {
  content: '';
  position: absolute;
  top: 100%;
  left: 50%;
  margin-left: -4px;
  border: 4px solid transparent;
  border-top-color: #fff;
}
@keyframes pet-pop {
  from {
    transform: translateX(-50%) scale(0.7);
    opacity: 0;
  }
  to {
    transform: translateX(-50%) scale(1);
    opacity: 1;
  }
}

/* เอฟเฟกต์ตอนตี */
.farm-hit {
  transform: translate(calc(var(--x) * var(--tile)), calc(var(--y) * var(--tile)))
    translate(-50%, -100%);
  pointer-events: none;
  font-size: 20px;
  animation: hit-pop 0.34s ease-out;
}
@keyframes hit-pop {
  0% {
    transform: translate(calc(var(--x) * var(--tile)), calc(var(--y) * var(--tile)))
      translate(-50%, -100%) scale(0.4);
    opacity: 0;
  }
  40% {
    opacity: 1;
  }
  100% {
    transform: translate(calc(var(--x) * var(--tile)), calc(var(--y) * var(--tile)))
      translate(-50%, -130%) scale(1.25);
    opacity: 0;
  }
}

/* ── ปุ่มลอย ── */
.farm-zoom {
  position: absolute;
  top: 10px;
  right: 10px;
  display: flex;
  flex-direction: column;
  gap: 6px;
  z-index: 5;
}
.farm-dpad {
  position: absolute;
  left: 12px;
  bottom: 12px;
  z-index: 5;
}
@media (max-width: 959px) {
  /* มือถือ: ปุ่มเดินไปอยู่ขอบขวา — ถือเครื่องมือเดียวแล้วนิ้วโป้งขวาเอื้อมถึงถนัดกว่า */
  .farm-dpad {
    left: auto;
    right: 12px;
  }
  /* ป้ายบอกใบ้ย้ายไปซ้าย ไม่งั้นทับแป้นเดิน (แป้นกว้าง 146px) */
  .farm-hint {
    right: auto;
    left: 10px;
    max-width: calc(100% - 176px);
  }
  /* โหมดตกแต่ง: แผงคลังของกินขอบล่าง → ยกปุ่มเดินขึ้นมาอยู่เหนือแผง */
  .lift-controls .farm-dpad {
    /* ต้องสูงกว่า max-height ของ .decor-panel บนมือถือ (236px) */
    bottom: 262px;
  }
  .lift-controls .farm-hint {
    display: none;
  }
}
.farm-hint {
  position: absolute;
  right: 10px;
  bottom: 10px;
  z-index: 5;
  padding: 4px 10px;
  border-radius: 12px;
  background: rgba(20, 24, 32, 0.72);
  color: #fff;
  font-size: 11px;
  pointer-events: none;
}

@media (prefers-reduced-motion: reduce) {
  .farm-camera,
  .farm-peer {
    transition: none;
  }
  .letter-unread,
  .pet-walking,
  .pet-flip.pet-walking,
  .pet-say,
  .farm-hit {
    animation: none;
  }
}
</style>
