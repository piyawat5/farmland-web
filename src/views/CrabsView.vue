<script setup lang="ts">
import { onMounted, onUnmounted, ref, computed, watch, nextTick } from 'vue'
import { storeToRefs } from 'pinia'
import { useDisplay } from 'vuetify'
import { crabApi, systemApi, boxApi, contactApi, transactionApi, waterApi, uploadApi, feedingApi } from '@/services'
import { apiErrorMessage } from '@/lib/api'
import { numOrNull, baht, toKhit, shortDate } from '@/lib/format'
import { useSystemStore } from '@/stores/system'
import { useUiStore } from '@/stores/ui'
import { useAuthStore } from '@/stores/auth'
import { useImageZoom } from '@/lib/imageZoom'
import { parseReservedCrabIds } from '@/lib/reservations'
import { onRealtime, realtimeMode, subscribeSystem, unsubscribeSystem } from '@/lib/realtime'
import { waterParamIcon } from '@/plugins/waterBottleIcons'
import CrabCompare from '@/components/CrabCompare.vue'
import FeedingPlanDialog from '@/components/FeedingPlanDialog.vue'
import FeedingQuestHud from '@/components/FeedingQuestHud.vue'
import FeedingCelebration from '@/components/FeedingCelebration.vue'
import FeedingFoodDialog from '@/components/FeedingFoodDialog.vue'
import FeedingQuickSheet from '@/components/FeedingQuickSheet.vue'
import EggAiChip from '@/components/EggAiChip.vue'
import { newEggAi, runEggAi, resetEggAi, eggAiWaiting, aiPctFor, aiFilledHint, type EggAiState } from '@/lib/eggAi'
import { FOOD_META, FOOD_OPTIONS, RESULT_META, resultFromScore } from '@/lib/feedingFood'
import type {
  Crab,
  CrabHistory,
  CrabStatus,
  CrabType,
  CrabSex,
  CrabGrade,
  CrabBox,
  Contact,
  Transaction,
  MeasureRound,
  WaterTest,
  WaterTarget,
  WaterParam,
  CrabEnergy,
  FeedingPlan,
  FeedingRound,
  EatResult,
  FoodType,
} from '@/types/api'

const systemStore = useSystemStore()
const { activeId, systems, activeSystem } = storeToRefs(systemStore)
const ui = useUiStore()
const auth = useAuthStore()
const { mobile } = useDisplay() // dialog แบบเต็มจอบนมือถือ (แก้ค้าง ข้อ 1.1)
const { openZoom } = useImageZoom() // ซูมรูปกลาง (ข้อ 1)

// ข้อ 1.2.1: แก้ได้เฉพาะระบบของตัวเอง (admin แก้ได้หมด) — ระบบคนอื่น = ดูอย่างเดียว
const canEdit = computed(() => auth.canEditSystem(activeSystem.value))

const loading = ref(true)
const error = ref<string | null>(null)
const boxes = ref<CrabBox[]>([])
const crabs = ref<Crab[]>([])
const contacts = ref<Contact[]>([])
const reservationTxns = ref<Transaction[]>([]) // ใบจอง SELL/CONFIRMED (ข้อ 3.1)
// Map<crabId, txnId> ปูที่ถูกจอง → โชว์ป้าย "จอง" บนกล่อง + chip กรอง (ข้อ 3.1/3.2)
const reservedCrabIds = computed(() => parseReservedCrabIds(reservationTxns.value))
const isReserved = (c: Crab) => reservedCrabIds.value.has(c.id)
const waterTests = ref<WaterTest[]>([]) // เรียงใหม่→เก่า (ข้อ 2.1 ใช้ยกค่าเดิม)
const waterTargets = ref<WaterTarget[]>([])

const gridCard = ref<{ $el?: HTMLElement } | null>(null) // ref v-card ตารางกล่อง (คุม scroll ข้อ 1)
const savedWindowY = ref(0) // ตำแหน่ง scroll หน้าเว็บ ก่อนเปิด dialog (ก่อนโดน scroll-lock) ข้อ 1
const lastBoxId = ref<number | null>(null) // กล่องที่เพิ่งกด → ไฮไลต์ไว้ (ข้อ 2)
const historyByCrab = ref<Record<number, CrabHistory[]>>({}) // cache ประวัติแยกโซน (ข้อ 8)

// SOLD/DEAD ตั้งจาก flow อื่น (ขายยกล็อต) — ในรายละเอียดปูให้เลือกแค่ขุน/พร้อมขาย/ตาย (ข้อ 3.5)
const typeOptions = [
  { title: 'ขุนเนื้อ', value: 'MEAT' },
  { title: 'ขุนไข่', value: 'EGG' },
  { title: 'ไม่ระบุ', value: 'UNKNOWN' },
]
const statusOptions = [
  { title: 'กำลังขุน', value: 'FATTENING' },
  { title: 'พร้อมขาย', value: 'READY' },
  { title: 'ตาย', value: 'DEAD' },
]
const sexOptions = [
  { title: 'ผู้', value: 'MALE' },
  { title: 'กะเทย', value: 'INTERSEX' },
  { title: 'เมีย', value: 'FEMALE' },
  { title: 'ไม่ระบุ', value: 'UNKNOWN' },
]
const gradeOptions = [
  { title: 'A (สมบูรณ์)', value: 'A' },
  { title: 'B (ไม่สมบูรณ์)', value: 'B' },
  { title: 'ไม่ระบุ', value: null },
]

// ── โหลด ──
async function load() {
  if (activeId.value == null) {
    boxes.value = []
    crabs.value = []
    loading.value = false
    return
  }
  loading.value = true
  error.value = null
  try {
    const [b, c, ct, tests, targets, resv] = await Promise.all([
      systemApi.boxes(activeId.value),
      crabApi.list({ systemId: activeId.value }),
      contactApi.list(),
      waterApi.tests(activeId.value, { take: 30 }), // ประวัติค่าน้ำ (ข้อ 1.2.2 + 2.1)
      waterApi.targets(activeId.value),
      transactionApi.list({ kind: 'SELL', status: 'CONFIRMED' }), // ใบจอง (ข้อ 3.1)
    ])
    boxes.value = b
    crabs.value = c
    contacts.value = ct
    waterTests.value = tests
    waterTargets.value = targets
    reservationTxns.value = resv
  } catch (e) {
    error.value = apiErrorMessage(e)
  } finally {
    loading.value = false
  }
}
onMounted(() =>
  systemStore.load().then(async () => {
    await load()
    await loadFeeding() // แผน + รอบให้อาหารที่เปิดอยู่ (Phase 21)
    startFeedingSync()
  }),
)
watch(activeId, async (_id, old) => {
  if (old != null) unsubscribeSystem(old)
  await load()
  await loadFeeding()
  energyList.value = []
  if (viewMode.value === 'energy') void loadEnergy()
  startFeedingSync()
})

// โหลดกล่อง+ปูใหม่แบบ "เงียบ" (ไม่ toggle loading) เพื่อไม่ให้ตารางกล่องถูกถอด/สร้างใหม่
// → scroll ไม่เด้งกลับตอนบันทึก (ข้อ 1)
async function reload() {
  if (activeId.value == null) return
  const [b, c, resv] = await Promise.all([
    systemApi.boxes(activeId.value),
    crabApi.list({ systemId: activeId.value }),
    transactionApi.list({ kind: 'SELL', status: 'CONFIRMED' }), // ใบจอง (ข้อ 3.1)
  ])
  boxes.value = b
  crabs.value = c
  reservationTxns.value = resv
}

// จับ + คืนตำแหน่ง scroll (window แนวตั้ง + ตารางกล่องแนวนอน) รอบการรี refresh (ข้อ 1)
// window ใช้ค่าที่จับไว้ "ก่อนเปิด dialog" (savedWindowY) เพราะตอน dialog เปิดจะโดน scroll-lock → window.scrollY เพี้ยนเป็น 0
async function withScrollPreserved(fn: () => Promise<void>) {
  const x = gridCard.value?.$el?.scrollLeft ?? 0
  const y = savedWindowY.value
  await fn()
  await nextTick()
  const el = gridCard.value?.$el ?? null
  if (el) el.scrollLeft = x
  // dialog ปลดล็อก scroll หลัง transition → คืนหลาย tick กันโดนรีเซ็ตเป็นบนสุด
  const restore = () => window.scrollTo({ top: y })
  restore()
  requestAnimationFrame(restore)
  setTimeout(restore, 300)
}

// ── จัดกล่องเป็นตาราง (row อักษร × col เลข) ──
const grid = computed(() => {
  const rowsMap = new Map<string, { box: CrabBox; col: number }[]>()
  const others: CrabBox[] = []
  for (const b of boxes.value) {
    const m = /^([A-Za-z]+)(\d+)$/.exec(b.code)
    if (!m) {
      others.push(b)
      continue
    }
    const row = m[1].toUpperCase()
    if (!rowsMap.has(row)) rowsMap.set(row, [])
    rowsMap.get(row)!.push({ box: b, col: parseInt(m[2], 10) })
  }
  const rows = [...rowsMap.entries()]
    .sort((a, b) => a[0].localeCompare(b[0]))
    .map(([row, cells]) => ({ row, cells: cells.sort((a, b) => a.col - b.col) }))
  return { rows, others }
})

const occupiedCount = computed(() => boxes.value.filter((b) => b.status === 'OCCUPIED').length)
// จำนวนปูจริงที่ยังอยู่ในระบบ (ไม่นับขาย/ตาย) — 1 กล่องมีได้หลายตัว (ข้อ 1.7) จึงนับตามตัว ไม่ใช่ตามกล่อง
const liveCrabCount = computed(
  () => crabs.value.filter((c) => c.status !== 'SOLD' && c.status !== 'DEAD').length,
)

// ── ค่าน้ำปัจจุบัน (ข้อ 1.2.2) ──
const WATER_ROWS: { param: WaterParam; key: keyof WaterTest; label: string }[] = [
  { param: 'PH', key: 'ph', label: 'pH' },
  { param: 'ALKALINITY', key: 'alkalinity', label: 'ด่าง' },
  { param: 'MAGNESIUM', key: 'magnesium', label: 'Mg' },
  { param: 'CALCIUM', key: 'calcium', label: 'Ca' },
  { param: 'POTASSIUM', key: 'potassium', label: 'K' },
  { param: 'SALINITY', key: 'salinity', label: 'เค็ม' },
  { param: 'AMMONIA', key: 'ammonia', label: 'NH₃' },
  { param: 'NITRITE', key: 'nitrite', label: 'NO₂' },
]

type WaterRowState = 'ok' | 'low' | 'high' | 'none'
// ข้อ 2.1: ยกค่าล่าสุดที่ "วัดจริง" ของแต่ละพารามิเตอร์มาจากประวัติ (รอบล่าสุดไม่ได้วัด = ใช้ค่าเดิม + ทำเครื่องหมาย stale)
const waterStatus = computed(() => {
  const tests = waterTests.value // เรียงใหม่→เก่า
  const latest = tests[0]
  const targetMap = new Map(waterTargets.value.map((w) => [w.parameter, w]))
  return WATER_ROWS.map((row) => {
    const found = tests.find((t) => (t[row.key] as number | null) != null)
    const current = found ? (found[row.key] as number | null) : null
    const stale = current != null && latest != null && (latest[row.key] as number | null) == null
    const tg = targetMap.get(row.param)
    const min = tg?.minTarget ?? null
    const max = tg?.maxTarget ?? null
    let state: WaterRowState = 'none'
    if (current != null && (min != null || max != null)) {
      if (min != null && current < min) state = 'low'
      else if (max != null && current > max) state = 'high'
      else state = 'ok'
    }
    return { ...row, current, min, max, unit: tg?.unit ?? null, state, stale }
  })
})
const waterStateColor: Record<WaterRowState, string> = {
  ok: 'success',
  low: 'error',
  high: 'error',
  none: 'grey',
}
const outOfRangeCount = computed(
  () => waterStatus.value.filter((r) => r.state === 'low' || r.state === 'high').length,
)
const waterTestedAt = computed(() =>
  waterTests.value[0] ? new Date(waterTests.value[0].testedAt).toLocaleString('th-TH') : null,
)

// ปูที่ยังอยู่จริงในกล่องนี้ (ไม่นับขาย/ตาย) — 1 กล่องมีได้หลายตัว
function crabsInBox(boxId: number): Crab[] {
  return crabs.value.filter((c) => c.boxId === boxId && c.status !== 'SOLD' && c.status !== 'DEAD')
}

// ── ตัวกรองหน้ากล่อง (ข้อ 1.4) — โฟกัสปูไข่/เนื้อ/พร้อมขาย ──
type CrabFilter = 'all' | 'egg' | 'meat' | 'ready' | 'reserved'
const crabFilter = ref<CrabFilter>('all')
const filterChips: { value: CrabFilter; label: string; icon: string }[] = [
  { value: 'all', label: 'ทั้งหมด', icon: 'mdi-select-all' },
  { value: 'egg', label: 'ปูไข่', icon: 'mdi-egg' },
  { value: 'meat', label: 'ปูเนื้อ', icon: 'mdi-food-drumstick' },
  { value: 'ready', label: 'พร้อมขาย', icon: 'mdi-check-circle' },
  { value: 'reserved', label: 'ถูกจอง', icon: 'mdi-bookmark-check' }, // ข้อ 3.2
]
function matchFilter(c: Crab): boolean {
  if (crabFilter.value === 'egg') return c.type === 'EGG'
  if (crabFilter.value === 'meat') return c.type === 'MEAT'
  if (crabFilter.value === 'ready') return c.status === 'READY'
  if (crabFilter.value === 'reserved') return isReserved(c)
  return true
}
// ปูที่จะ "แสดง" ในกล่อง (กรองแล้ว) — ใช้วาดหน้ากล่อง
function displayCrabs(boxId: number): Crab[] {
  const list = crabsInBox(boxId)
  return crabFilter.value === 'all' ? list : list.filter(matchFilter)
}
// กล่องที่ไม่มีปูตรงตัวกรอง → หรี่ลง
function boxDimmed(box: CrabBox): boolean {
  if (crabFilter.value === 'all') return false
  return crabsInBox(box.id).length > 0 && displayCrabs(box.id).length === 0
}

// ── จำนวนปูมีชีวิตต่อชนิด/สถานะ → โชว์ใน filter chip (ข้อ 7) ──
const liveCrabs = computed(() => crabs.value.filter((c) => c.status !== 'SOLD' && c.status !== 'DEAD'))
const filterCounts = computed<Record<CrabFilter, number>>(() => ({
  all: liveCrabs.value.length,
  egg: liveCrabs.value.filter((c) => c.type === 'EGG').length,
  meat: liveCrabs.value.filter((c) => c.type === 'MEAT').length,
  ready: liveCrabs.value.filter((c) => c.status === 'READY').length,
  reserved: liveCrabs.value.filter((c) => isReserved(c)).length, // ข้อ 3.2
}))

// ── อายุการเลี้ยง (ข้อ 6: เอาการเตือนเช็คไข่/เนื้อออกแล้ว — เหลือแค่โชว์อายุ) ──
const MS_DAY = 86400000
function daysSince(iso: string | null): number | null {
  if (!iso) return null
  return Math.floor((Date.now() - new Date(iso).getTime()) / MS_DAY)
}
// อายุการเลี้ยง = นับจากวันซื้อถึงวันนี้ (โชว์ "Xd" บนกล่อง)
// ข้อ 3: ปูที่เพิ่มผ่านหน้ากล่อง (ไม่ได้กรอกวันซื้อ) จะไม่มี purchaseDate → ตกไปใช้ "วันที่เช็คไข่/เนื้อ"
// (lastCheckedAt ตั้งดีฟอลต์เป็นวันนี้ตอนสร้างปูใหม่) เพื่อให้ "Xd" แสดงเสมอ ไม่ค้างเป็นค่าว่าง
function ageDays(c: Crab): number | null {
  return daysSince(c.purchaseDate ?? c.lastCheckedAt)
}

// ── พฤติกรรมการกิน (ข้อ 4) — chip ป้ายสำเร็จ + พิมพ์เพิ่มได้ ──
// ข้อ 4.2: เอา "กินปกติ" ออก + เพิ่ม "กินปลาปกติ"/"กินหอยปกติ"
const FEEDING_TAGS = ['ไม่กินปลา', 'ไม่กินหอย', 'กินปลาปกติ', 'กินหอยปกติ', 'กินน้อย']
function feedingTags(note: string | null): string[] {
  return note ? note.split(',').map((s) => s.trim()).filter(Boolean) : []
}
// ข้อ 4.1: chip = "การกินของวันนี้" (f.todayFeeding) เริ่มว่างเสมอทุกครั้งที่เปิด popup
// (ไม่ผูกกับ feedingNote ล่าสุด → chip จะไม่ถูก select ตอนเปิด)
function toggleFeedingTag(f: CrabForm, tag: string) {
  const i = f.todayFeeding.indexOf(tag)
  if (i >= 0) f.todayFeeding.splice(i, 1)
  else f.todayFeeding.push(tag)
}
// ป้ายการกินบนกล่อง (ข้อ 3.3) — สี+ข้อความสั้น สื่อความหมายชัด (ไม่ใช่ไอคอนช้อนส้อมเหมือนกันหมด)
function feedingBadges(note: string | null): { text: string; cls: string; title: string }[] {
  return feedingTags(note).map((tag) => {
    if (tag === 'ไม่กินปลา') return { text: '🐟✕', cls: 'cb-nofish', title: 'ไม่กินปลา' }
    if (tag === 'ไม่กินหอย') return { text: '🦪✕', cls: 'cb-noshell', title: 'ไม่กินหอย' }
    if (tag === 'กินปลาปกติ') return { text: '🐟✓', cls: 'cb-eatok', title: 'กินปลาปกติ' }
    if (tag === 'กินหอยปกติ') return { text: '🦪✓', cls: 'cb-eatok', title: 'กินหอยปกติ' }
    if (tag === 'กินน้อย') return { text: 'กินน้อย', cls: 'cb-loweat', title: 'กินน้อย' }
    return { text: tag.length > 6 ? tag.slice(0, 6) + '…' : tag, cls: 'cb-note', title: tag }
  })
}
// ข้อความ "การกินล่าสุด" (โชว์อ้างอิงในฟอร์ม) — ค่าเดิมของปู
function lastFeedingText(f: CrabForm): string {
  return f.feedingNote.trim() || '— ยังไม่เคยบันทึก'
}

// ════════════════════════════════════════════════════════════════════
//  แผนให้อาหาร + รอบบันทึกการกิน (Phase 21 — ข้อ 2)
//  ไหลจริง: ให้อาหาร 20:00 → ผ่านไป 2-3 ชม. เดินเก็บเศษ ไล่บันทึกทีละกล่อง
//  แบ่งกันทำ 2 คนได้ — ตัวนับ/ป้ายกล่อง/พลุ ซิงค์ผ่าน WebSocket
// ════════════════════════════════════════════════════════════════════
const feedingPlan = ref<FeedingPlan | null>(null)
const feedingRound = ref<FeedingRound | null>(null)
const planDialog = ref(false)
const recordingId = ref<number | null>(null) // ปูที่กำลังบันทึก (กันกดรัว)
const hudBy = ref<string | null>(null) // ชื่อคนที่เพิ่งบันทึก (ถ้าไม่ใช่เรา)
const celebrateShow = ref(false)
const celebrateRound = ref<FeedingRound | null>(null)
const CELEBRATED_KEY = 'farmland.lastCelebratedRound'

/** มีรอบเปิดอยู่ไหม → โชว์แถบ + ป้ายบนกล่อง */
const roundOpen = computed(() => feedingRound.value?.status === 'OPEN')
/** ปูตัวนี้บันทึกในรอบนี้แล้วหรือยัง */
const recordedCrabIds = computed(
  () => new Set((feedingRound.value?.crabs ?? []).filter((c) => c.recorded).map((c) => c.crabId)),
)
/** กล่องที่ยังบันทึกไม่ครบ → ป้ายเด้ง (ข้อ 2.7) */
const pendingFeedBoxIds = computed(
  () => new Set((feedingRound.value?.boxes ?? []).filter((b) => !b.done).map((b) => b.boxId)),
)
function boxFeedPending(boxId: number): boolean {
  if (!roundOpen.value || !pendingFeedBoxIds.value.has(boxId)) return false
  // แตะแล้วแต่ server ยังไม่ตอบ → ซ่อนป้ายไปก่อนเลย (ไม่งั้นป้ายค้างตอนเน็ตช้า ดูเหมือนกดไม่ติด)
  const list = crabsInBox(boxId)
  return !list.length || list.some((c) => crabResult(c.id) == null)
}

async function loadFeeding() {
  if (activeId.value == null) {
    feedingPlan.value = null
    feedingRound.value = null
    return
  }
  try {
    const res = await feedingApi.current(activeId.value)
    feedingPlan.value = res.plan
    if (!res.round && feedingRound.value?.status === 'OPEN') {
      // เพิ่งปิดรอบระหว่างที่เรา poll อยู่ (WS ใช้ไม่ได้/หลุด) — ดึงสถานะสุดท้ายก่อนเคลียร์ กันพลาดพลุ/สรุปคะแนน
      try {
        applyRound(await feedingApi.get(feedingRound.value.id))
        return
      } catch {
        /* รอบอาจถูกลบไปแล้ว ปล่อยผ่านไป clear ปกติ */
      }
    }
    applyRound(res.round)
  } catch {
    /* ไม่มีสิทธิ์/ยังไม่มีแผน = เงียบ ไม่ block หน้ากล่อง */
  }
}

/** รับ snapshot รอบ (จาก REST หรือ WebSocket) → อัปเดตหน้าจอ + เด้งพลุถ้าเพิ่งครบ */
function applyRound(r: FeedingRound | null, byName?: string | null) {
  feedingRound.value = r
  hudBy.value = byName ?? null
  if (!r || r.status !== 'COMPLETED' || r.remaining > 0) return
  // กันพลุซ้ำตอน refetch/รีโหลดหน้า — จำ id รอบที่ฉลองไปแล้ว (sessionStorage = ต่อแท็บ ไม่ข้ามไปบล็อกแท็บ/จอคนอื่น)
  if (sessionStorage.getItem(CELEBRATED_KEY) === String(r.id)) return
  sessionStorage.setItem(CELEBRATED_KEY, String(r.id))
  celebrateRound.value = r
  celebrateShow.value = true
}

/** จำนวนแท็บที่เลือกป้ายการกินไว้แล้วรอบันทึก (โชว์บนปุ่มบันทึก) */
const pendingFeedCount = computed(() =>
  roundOpen.value ? tabForms.value.filter((f) => f.todayFeeding.length).length : 0,
)

/** บันทึกการกินของปู 1 ตัวเข้ารอบปัจจุบัน — เรียกจาก saveAll เท่านั้น (ข้อ 2 ฟีดแบ็ค 2026-08-12)
 *
 *  ⚠️ ต้องเรียก "ก่อน" crabApi.update เสมอ: recordEntry ฝั่ง server เขียน Crab.feedingNote
 *  + CrabHistory โซน FEEDING ให้อยู่แล้ว พอเรา sync f.feedingNote ให้ตรงกับที่เพิ่งเขียน
 *  แล้วค่อย PATCH ตาม → diff ใน updateCrab เห็นว่าไม่เปลี่ยน จึงไม่เกิดแถวประวัติซ้ำ
 *  (ถ้าสลับเป็น PATCH ก่อน จะเอาโน้ตเก่าไปทับของใหม่) */
async function recordFeedingFor(f: CrabForm): Promise<void> {
  const round = feedingRound.value
  if (!round || f.id == null || !f.todayFeeding.length) return
  recordingId.value = f.id
  try {
    const res = await feedingApi.record(round.id, { crabId: f.id, tags: [...f.todayFeeding] })
    applyRound(res.round) // snapshot สดจาก server (นับรวมของอีกคนแล้ว)
    f.feedingNote = f.todayFeeding.join(', ')
    f.todayFeeding = []
    // ซิงค์ค่าปูในตารางกล่องให้ป้ายอัปเดตทันทีโดยไม่ต้องโหลดใหม่ทั้งหน้า
    const c = crabs.value.find((x) => x.id === f.id)
    if (c) c.feedingNote = f.feedingNote
  } finally {
    recordingId.value = null
  }
}

async function openRoundNow() {
  if (activeId.value == null) return
  try {
    applyRound(await feedingApi.openRound(activeId.value))
    ui.success('เปิดรอบให้อาหารแล้ว — ไล่บันทึกทีละกล่องได้เลย')
  } catch (e) {
    ui.error(e)
  }
}

async function closeFeedingRound() {
  const round = feedingRound.value
  if (!round) return
  if (!(await askConfirm(`ปิดรอบนี้เลย? (ยังบันทึกไม่ครบ เหลือ ${round.remaining} ตัว)`, 'ปิดรอบให้อาหาร'))) return
  try {
    applyRound(await feedingApi.closeRound(round.id))
    ui.success('ปิดรอบแล้ว')
  } catch (e) {
    ui.error(e)
  }
}

/** ข้ามรอบที่เปิดอยู่ — ติดธุระ วันนั้นไม่ได้ให้อาหารเลย
 *  ต่างจาก "ปิดรอบเลย": ปิดรอบ = ให้อาหารแล้วแต่บันทึกไม่ครบ (นับเข้าสถิติ),
 *  ข้ามรอบ = ไม่ได้ให้อาหาร → ไม่นับในหน้าวิเคราะห์อาหาร + ยกเลิกงานเตือน 2 ใบของรอบ */
async function skipFeedingRound() {
  const round = feedingRound.value
  if (!round) return
  const warn = round.recorded ? ` (บันทึกไปแล้ว ${round.recorded} ตัว — รอบนี้จะไม่ถูกนับในสถิติ)` : ''
  if (!(await askConfirm(`ข้ามรอบ ${shortDate(round.dueAt)} ไปเลย? วันนี้ไม่ได้ให้อาหาร${warn}`, 'ข้ามรอบให้อาหาร')))
    return
  try {
    applyRound(await feedingApi.skipRound(round.id))
    await loadFeeding() // ดึงวันของรอบถัดไปมาโชว์แทนแถบรอบ
    ui.success('ข้ามรอบนี้แล้ว — ยกเลิกงานเตือนของรอบนี้ให้ด้วย')
  } catch (e) {
    ui.error(e)
  }
}

/** ข้ามรอบถัดไปล่วงหน้า (ยังไม่ถึงเวลาให้อาหาร แต่รู้แล้วว่าวันนั้นไม่อยู่) */
async function skipNextRound() {
  const plan = feedingPlan.value
  if (activeId.value == null || !plan?.nextDueAt) return
  if (!(await askConfirm(`ข้ามรอบวันที่ ${shortDate(plan.nextDueAt)} ไปเลย? (วันนั้นจะไม่มีรอบให้บันทึก)`, 'ข้ามรอบให้อาหาร')))
    return
  try {
    const res = await feedingApi.skipNext(activeId.value)
    feedingPlan.value = res.plan
    applyRound(res.round)
    ui.success('ข้ามรอบนั้นแล้ว — วันนั้นจะไม่มีงานเตือน/รอบบันทึกการกิน')
  } catch (e) {
    ui.error(e)
  }
}

// ════════════════════════════════════════════════════════════════════
//  ติ๊กการกินทีเดียว (Phase 24 — ฟีดแบ็ค 2026-09-13)
//  เดิม: แตะกล่อง → popup ปู → เลือกป้าย → บันทึกทั้งหมด (3+ คลิก + โหลดหน้าใหม่)
//  ใหม่: เลือกอาหารของรอบครั้งเดียว → แตะกล่องที่มีปูตัวเดียว = กินหมด ✓ ทันที
//        กล่องหลายตัว / แตะกล่องที่บันทึกแล้ว → แผ่นล่างมีปุ่มใหญ่ต่อตัว (แตะ = บันทึก)
// ════════════════════════════════════════════════════════════════════
const QUICK_FEED_KEY = 'farmland.quickFeed'
function readQuickFeedPref(): boolean {
  try {
    return localStorage.getItem(QUICK_FEED_KEY) !== '0'
  } catch {
    return true
  }
}
const quickFeed = ref(readQuickFeedPref())
watch(quickFeed, (v) => {
  try {
    localStorage.setItem(QUICK_FEED_KEY, v ? '1' : '0')
  } catch {
    /* โหมดส่วนตัว — ไม่จำก็ได้ */
  }
})
const quickFeedActive = computed(() => roundOpen.value && quickFeed.value && canEdit.value)

/** ผลที่แตะไปแล้วแต่ server ยังไม่ยืนยัน (null = กดล้าง) — โชว์ก่อนเลยให้ไม่รู้สึกหน่วง */
const pendingResults = ref<Record<number, EatResult | null>>({})
const pendingSeq: Record<number, number> = {}
const roundResultByCrab = computed(
  () =>
    new Map(
      (feedingRound.value?.crabs ?? []).filter((c) => c.recorded).map((c) => [c.crabId, resultFromScore(c.score)]),
    ),
)
function crabResult(crabId: number): EatResult | null {
  if (crabId in pendingResults.value) return pendingResults.value[crabId]
  return roundResultByCrab.value.get(crabId) ?? null
}

// ยิงทีละคำขอตามลำดับที่แตะ — ถ้ายิงขนานกัน คำตอบที่มาช้ากว่า (snapshot เก่า) จะทับของใหม่
// แล้วกล่องที่เพิ่งติ๊กเด้งกลับเป็น "ยังไม่บันทึก" ชั่วครู่
let feedQueue: Promise<void> = Promise.resolve()
function enqueueFeed(changes: { crabId: number; result: EatResult | null }[]) {
  const round = feedingRound.value
  if (!round || !changes.length) return
  const seqs = changes.map((c) => {
    pendingResults.value[c.crabId] = c.result
    pendingSeq[c.crabId] = (pendingSeq[c.crabId] ?? 0) + 1
    return pendingSeq[c.crabId]
  })
  feedQueue = feedQueue.then(async () => {
    try {
      const records = changes.filter((c) => c.result != null) as { crabId: number; result: EatResult }[]
      let snapshot: FeedingRound | null = null
      if (records.length) snapshot = (await feedingApi.recordResults(round.id, records)).round
      for (const c of changes.filter((x) => x.result == null)) {
        snapshot = await feedingApi.unrecord(round.id, c.crabId)
      }
      if (snapshot) {
        applyRound(snapshot)
        syncFeedingNotes(snapshot, changes.map((c) => c.crabId))
      }
    } catch (e) {
      ui.error(e)
    } finally {
      // สำเร็จ = snapshot ใหม่เป็นความจริงแล้ว / พัง = ถอยกลับไปค่าเดิมของ server
      // (ถ้าระหว่างรอผู้ใช้แตะตัวเดิมซ้ำ seq จะไม่ตรง → ปล่อยให้คำขอถัดไปจัดการ)
      changes.forEach((c, i) => {
        if (pendingSeq[c.crabId] === seqs[i]) delete pendingResults.value[c.crabId]
      })
    }
  })
}

/** ป้ายการกินบนกล่อง (Crab.feedingNote) ให้ตรงกับที่เพิ่งบันทึก — ไม่ต้องโหลดปูใหม่ทั้งระบบ */
function syncFeedingNotes(r: FeedingRound, crabIds: number[]) {
  const byId = new Map(r.crabs.map((c) => [c.crabId, c]))
  for (const id of crabIds) {
    const rc = byId.get(id)
    const c = crabs.value.find((x) => x.id === id)
    if (rc?.recorded && c) c.feedingNote = rc.tags.join(', ')
  }
}

// ── อาหารของรอบ ──
const foodDialog = ref(false)
const foodSaving = ref(false)
let afterFoodPicked: (() => void) | null = null

/** ต้องรู้อาหารของรอบก่อนถึงจะติ๊กผลได้ (server แปลงผล → ป้ายปลา/หอย) */
function withRoundFood(run: () => void) {
  if (feedingRound.value?.foodType) return run()
  afterFoodPicked = run
  foodDialog.value = true
}
async function onFoodPicked(p: { foodType: FoodType; foodGrams: number | null }) {
  const run = afterFoodPicked
  foodSaving.value = true
  try {
    await saveRoundFood({ foodType: p.foodType, ...(p.foodGrams != null ? { foodGrams: p.foodGrams } : {}) })
  } catch {
    return // แจ้ง error ไปแล้วใน saveRoundFood — เปิด dialog ค้างไว้ให้กดใหม่
  } finally {
    foodSaving.value = false
  }
  afterFoodPicked = null
  foodDialog.value = false
  run?.() // บันทึกกล่องที่แตะค้างไว้ต่อเลย ไม่ต้องแตะซ้ำ
}
watch(foodDialog, (open) => {
  if (!open) afterFoodPicked = null // ปิดเอง = ยกเลิกกล่องที่แตะค้างไว้
})

async function saveRoundFood(body: { foodType?: FoodType; foodGrams?: number | null }) {
  const round = feedingRound.value
  if (!round) return
  try {
    const r = await feedingApi.setFood(round.id, body)
    applyRound(r)
    if (body.foodType) syncFeedingNotes(r, r.crabs.map((c) => c.crabId)) // เปลี่ยนอาหาร = ป้ายของตัวที่บันทึกแล้วเปลี่ยนตาม
  } catch (e) {
    ui.error(e)
    throw e
  }
}
async function changeRoundFood(foodType: FoodType) {
  const round = feedingRound.value
  if (!round || round.foodType === foodType) return
  if (round.foodType && round.recorded > 0) {
    const ok = await askConfirm(
      `เปลี่ยนอาหารรอบนี้เป็น ${FOOD_META[foodType].label}? ป้ายของปู ${round.recorded} ตัวที่บันทึกแล้วจะเปลี่ยนตาม (ผลกินหมด/กินน้อย/ไม่กิน คงเดิม)`,
      'เปลี่ยนอาหารของรอบ',
    )
    if (!ok) return
  }
  await saveRoundFood({ foodType }).catch(() => {})
}

const gramsInput = ref<number | null>(null)
watch(
  () => [feedingRound.value?.id, feedingRound.value?.foodGrams] as const,
  ([, g]) => {
    gramsInput.value = g ?? null
  },
  { immediate: true },
)
async function commitGrams() {
  const round = feedingRound.value
  if (!round) return
  const g = gramsInput.value
  const next = g != null && Number.isFinite(g) && g >= 0 ? Math.round(g) : null
  if (next === round.foodGrams) return
  await saveRoundFood({ foodGrams: next }).catch(() => {
    gramsInput.value = round.foodGrams
  })
}

// ── แตะกล่องตอนมีรอบเปิด ──
const feedSheet = ref(false)
const feedSheetBoxId = ref<number | null>(null)
let feedSheetAutoClose = false

function quickFeedBox(box: CrabBox) {
  lastBoxId.value = box.id
  withRoundFood(() => {
    const list = crabsInBox(box.id)
    if (list.length === 1 && crabResult(list[0].id) == null) {
      enqueueFeed([{ crabId: list[0].id, result: 'ATE' }])
      return
    }
    feedSheetBoxId.value = box.id
    // เปิดมาตอนยังมีตัวที่ไม่ได้บันทึก → ปิดให้เองเมื่อครบทั้งกล่อง; เปิดมาแก้ของเดิม → ไม่ปิดเอง
    feedSheetAutoClose = list.some((c) => crabResult(c.id) == null)
    feedSheet.value = true
  })
}

const feedSheetBox = computed(() => boxes.value.find((b) => b.id === feedSheetBoxId.value) ?? null)
const feedSheetCrabs = computed(() =>
  feedSheetBoxId.value == null
    ? []
    : crabsInBox(feedSheetBoxId.value).map((c) => ({
        id: c.id,
        color: c.cableTieColor || DEFAULT_DOT,
        sizeText: khitText(c),
        pctText: pctText(c),
        result: crabResult(c.id),
      })),
)
function onSheetSet(crabId: number, result: EatResult) {
  enqueueFeed([{ crabId, result }])
  if (feedSheetAutoClose && feedSheetCrabs.value.every((c) => c.result != null)) {
    window.setTimeout(() => (feedSheet.value = false), 250) // ให้เห็นปุ่มที่เพิ่งกดเปลี่ยนสีก่อน
  }
}
function onSheetSetAll(result: EatResult) {
  enqueueFeed(feedSheetCrabs.value.map((c) => ({ crabId: c.id, result })))
  feedSheet.value = false
}
function onSheetClear(crabId: number) {
  enqueueFeed([{ crabId, result: null }])
}
function onSheetDetail() {
  const box = feedSheetBox.value
  feedSheet.value = false
  if (box) openBox(box)
}

// ── หลอดพลัง (ข้อ 2.3) — เฉลี่ยคะแนนการกิน 5 รอบล่าสุด ──
type ViewMode = 'info' | 'energy'
const viewMode = ref<ViewMode>('info')
const energyList = ref<CrabEnergy[]>([])
const energyMap = computed(() => new Map(energyList.value.map((e) => [e.crabId, e])))

async function loadEnergy() {
  if (activeId.value == null) return
  try {
    energyList.value = await feedingApi.energy(activeId.value, 5)
  } catch (e) {
    ui.error(e)
  }
}
watch(viewMode, (m) => {
  if (m === 'energy') loadEnergy()
})

function energyColor(score: number): string {
  if (score >= 80) return '#43a047'
  if (score >= 50) return '#fbc02d'
  if (score >= 30) return '#fb8c00'
  return '#e53935'
}

// ── realtime: ซิงค์ตัวนับ/ป้าย/พลุ ระหว่างคนที่ช่วยกันบันทึก (ข้อ 2.6) ──
let offRealtime: (() => void) | null = null
let pollTimer: number | null = null

function startFeedingSync() {
  if (activeId.value == null) return
  subscribeSystem(activeId.value)
  offRealtime?.()
  offRealtime = onRealtime((e) => {
    if (e.systemId !== activeId.value) return
    if (e.t === 'realtime.open') {
      void loadFeeding() // ต่อกลับมาได้ → ดึงสถานะล่าสุดปิดช่องว่างตอนสายหลุด
      return
    }
    if (e.t !== 'feeding.opened' && e.t !== 'feeding.progress' && e.t !== 'feeding.completed') return
    const r = e.round as FeedingRound | undefined
    if (!r) return
    // หาชื่อคนที่เพิ่งบันทึก (ถ้าไม่ใช่เรา) → โชว์ใน HUD ว่าอีกฝั่งทำถึงไหน
    const latest = r.crabs
      .filter((c) => c.recorded && c.recordedAt)
      .sort((a, b) => (a.recordedAt! < b.recordedAt! ? 1 : -1))[0]
    const by = latest && latest.recordedByUserId !== auth.user?.id ? latest.recordedByName : null
    applyRound(r, by)
    // อีกเครื่องปิด/ข้ามรอบ → polling หยุดไปแล้ว (ผูกกับ roundOpen) ต้องดึงแผนเองรอบนึง
    // ไม่งั้นป้าย "ให้อาหารรอบถัดไป" ยังค้างเป็นค่าเก่าจนกว่าจะรีเฟรชหน้า
    if (r.status !== 'OPEN') void loadFeeding()
  })

  // fallback: WS ต่อไม่ได้ (Plesk/Passenger ไม่ proxy upgrade) → ยิง REST ซ้ำแทน
  if (pollTimer) window.clearInterval(pollTimer)
  pollTimer = window.setInterval(() => {
    if (realtimeMode.value === 'polling' && roundOpen.value) void loadFeeding()
  }, 5000)
}

function stopFeedingSync() {
  offRealtime?.()
  offRealtime = null
  if (pollTimer) window.clearInterval(pollTimer)
  pollTimer = null
  if (activeId.value != null) unsubscribeSystem(activeId.value)
}

// ── ประวัติแยกโซน (ข้อ 8) ──
const ZONE_TAB_FIELDS: Record<string, { key: string; label: string }[]> = {
  MEASURE: [
    { key: 'weightG', label: 'น้ำหนัก' },
    { key: 'currentFirmnessPct', label: '%ไข่/แน่น' },
    { key: 'lastCheckedAt', label: 'วันเช็ค' },
  ],
  FEEDING: [{ key: 'feedingNote', label: 'การกิน' }],
}
// โหลดประวัติของปู (lazy) เก็บ cache
async function loadHistory(crabId: number) {
  if (historyByCrab.value[crabId]) return
  try {
    const detail = await crabApi.get(crabId)
    historyByCrab.value = { ...historyByCrab.value, [crabId]: detail.history }
  } catch {
    /* ประวัติโหลดไม่ได้ = เงียบ (ไม่ block ฟอร์ม) */
  }
}
function ensureHistoryForActiveTab() {
  const f = tabForms.value[activeTab.value]
  if (f?.id != null) loadHistory(f.id)
}
function zoneHistory(crabId: number | null, zone: string): CrabHistory[] {
  if (crabId == null) return []
  return (historyByCrab.value[crabId] ?? []).filter((h) => h.zone === zone)
}
// ลบประวัติ 1 แถว (ข้อ 8) — ใช้ลบแถวซ้ำ/ผิด
async function removeHistory(crabId: number, historyId: number) {
  if (!(await askConfirm('ลบประวัติรายการนี้?', 'ลบประวัติ'))) return
  try {
    await crabApi.deleteHistory(historyId)
    const list = (historyByCrab.value[crabId] ?? []).filter((h) => h.id !== historyId)
    historyByCrab.value = { ...historyByCrab.value, [crabId]: list }
    ui.success('ลบประวัติแล้ว')
  } catch (e) {
    ui.error(e)
  }
}
// แปลงค่าใน snapshot เป็นข้อความอ่านง่าย
function snapValue(key: string, val: unknown): string {
  if (val == null || val === '') return '—'
  if (key === 'lastCheckedAt') return shortDate(String(val))
  if (key === 'weightG') {
    const k = toKhit(Number(val))
    return k != null ? `${val} ก. (${k} ขีด)` : `${val} ก.`
  }
  if (key === 'currentFirmnessPct') return `${val}%`
  return String(val)
}
// รูปแนบในแถวประวัติ (ถ้ามี)
function snapImage(h: CrabHistory): string | null {
  const v = h.snapshot.imageUrl
  return typeof v === 'string' && v ? v : null
}

// ── รูปรอบวัด (ข้อ 1) + เปรียบเทียบ before/after (ข้อ 2) ──
const imgUploading = ref(false)
async function onPickMeasureImage(f: CrabForm, files: File | File[] | null) {
  const file = Array.isArray(files) ? files[0] : files
  if (!file) return
  imgUploading.value = true
  try {
    const res = await uploadApi.crabImage(file)
    f.measureImageUrl = res.url
    f.measureImagePublicId = res.publicId
    ui.success('อัปโหลดรูปแล้ว — กดบันทึกเพื่อเก็บเข้าประวัติ')
    estimateEggFor(f)
  } catch (e) {
    ui.error(e)
  } finally {
    imgUploading.value = false
  }
}
// AI ดูรูปส่องไข่แล้วเติม % ให้ (ฟีดแบ็ค 2026-10-17 ข้อ 1.2) — ปูขุนเนื้อไม่ได้ส่องไข่ ข้าม
function estimateEggFor(f: CrabForm) {
  if (!f.measureImageUrl || f.type === 'MEAT') return
  void runEggAi(f, f.measureImageUrl, f.id, () => f.currentFirmnessPct, (p) => (f.currentFirmnessPct = p))
}
function clearMeasureImage(f: CrabForm) {
  f.measureImageUrl = null
  f.measureImagePublicId = null
  resetEggAi(f, () => f.currentFirmnessPct, (p) => (f.currentFirmnessPct = p))
}
// รูปล่าสุดจากประวัติ (read-only) — โชว์ในโซนข้อมูลวัด
function latestMeasureImage(crabId: number | null): string | null {
  if (crabId == null) return null
  const h = (historyByCrab.value[crabId] ?? []).find((x) => x.zone === 'MEASURE' && snapImage(x))
  return h ? snapImage(h) : null
}
// แปลงแถวประวัติ MEASURE → MeasureRound (สำหรับ CrabCompare)
function historyToRound(h: CrabHistory): MeasureRound {
  const s = h.snapshot
  const n = (v: unknown) => (v == null ? null : Number(v))
  return {
    recordedAt: h.recordedAt,
    measuredAt: s.lastCheckedAt != null ? String(s.lastCheckedAt) : null,
    weightG: n(s.weightG),
    firmnessPct: n(s.currentFirmnessPct),
    imageUrl: snapImage(h),
  }
}
// dialog เปรียบเทียบรายตัว (เปิดจาก popup กล่องปู)
const compareDialog = ref(false)
const compareBefore = ref<MeasureRound | null>(null)
const compareAfter = ref<MeasureRound | null>(null)
const compareType = ref<CrabType>('UNKNOWN')
async function openCompare(f: CrabForm) {
  if (f.id == null) return
  await loadHistory(f.id)
  const rounds = zoneHistory(f.id, 'MEASURE').map(historyToRound) // ใหม่→เก่า
  compareAfter.value = rounds[0] ?? null
  compareBefore.value = rounds[1] ?? null
  compareType.value = f.type
  compareDialog.value = true
}

// ── แก้ไข "รอบ" ในประวัติ (ข้อ 1) — ตัวเลข/วันที่/รูป ย้อนหลัง โดยไม่สร้างรอบซ้ำ ──
type EditHistForm = {
  id: number
  crabId: number
  type: CrabType // ป้าย % ให้ตรง (ไข่/แน่น)
  weightG: number | null
  currentFirmnessPct: number | null
  lastCheckedAt: string | null
  imageUrl: string | null
  imagePublicId: string | null
  imageChanged: boolean // แก้รูปในรอบนี้หรือยัง (ส่ง field รูปเฉพาะเมื่อ true)
}
const editHistDialog = ref(false)
const editHistSaving = ref(false)
const editHistUploading = ref(false)
const editHistForm = ref<EditHistForm | null>(null)
function openEditHist(crabId: number, type: CrabType, h: CrabHistory) {
  const s = h.snapshot
  editHistForm.value = {
    id: h.id,
    crabId,
    type,
    weightG: s.weightG != null ? Number(s.weightG) : null,
    currentFirmnessPct: s.currentFirmnessPct != null ? Number(s.currentFirmnessPct) : null,
    lastCheckedAt: s.lastCheckedAt ? String(s.lastCheckedAt).slice(0, 10) : null,
    imageUrl: snapImage(h),
    imagePublicId: typeof s.imagePublicId === 'string' ? s.imagePublicId : null,
    imageChanged: false,
  }
  editHistDialog.value = true
}
async function onEditHistImage(files: File | File[] | null) {
  const file = Array.isArray(files) ? files[0] : files
  if (!file || !editHistForm.value) return
  editHistUploading.value = true
  try {
    const res = await uploadApi.crabImage(file)
    editHistForm.value.imageUrl = res.url
    editHistForm.value.imagePublicId = res.publicId
    editHistForm.value.imageChanged = true
  } catch (e) {
    ui.error(e)
  } finally {
    editHistUploading.value = false
  }
}
function removeEditHistImage() {
  if (!editHistForm.value) return
  editHistForm.value.imageUrl = null
  editHistForm.value.imagePublicId = null
  editHistForm.value.imageChanged = true
}
async function saveEditHist() {
  const ef = editHistForm.value
  if (!ef) return
  editHistSaving.value = true
  try {
    const body: {
      weightG: number | null
      currentFirmnessPct: number | null
      lastCheckedAt: string | null
      imageUrl?: string | null
      imagePublicId?: string | null
    } = {
      weightG: numOrNull(ef.weightG),
      currentFirmnessPct: numOrNull(ef.currentFirmnessPct),
      lastCheckedAt: toIso(ef.lastCheckedAt),
    }
    if (ef.imageChanged) {
      body.imageUrl = ef.imageUrl
      body.imagePublicId = ef.imagePublicId
    }
    await crabApi.updateHistory(ef.id, body)
    // อัปเดต cache ประวัติของแถวนี้
    const list = (historyByCrab.value[ef.crabId] ?? []).map((h) =>
      h.id === ef.id
        ? {
            ...h,
            snapshot: {
              ...h.snapshot,
              weightG: body.weightG,
              currentFirmnessPct: body.currentFirmnessPct,
              lastCheckedAt: body.lastCheckedAt,
              ...(ef.imageChanged ? { imageUrl: ef.imageUrl, imagePublicId: ef.imagePublicId } : {}),
            },
          }
        : h,
    )
    historyByCrab.value = { ...historyByCrab.value, [ef.crabId]: list }
    // ถ้าเป็นรอบล่าสุด → ค่าปัจจุบันของปูถูก sync ที่ backend → อัปเดตฟอร์มที่เปิด + refresh กล่อง
    const latestId = list.find((h) => h.zone === 'MEASURE')?.id
    if (latestId === ef.id) {
      const form = tabForms.value.find((t) => t.id === ef.crabId)
      if (form) {
        form.weightG = body.weightG
        form.currentFirmnessPct = body.currentFirmnessPct
        form.lastCheckedAt = ef.lastCheckedAt
      }
      await reload()
    }
    ui.success('แก้ไขรอบแล้ว')
    editHistDialog.value = false
  } catch (e) {
    ui.error(e)
  } finally {
    editHistSaving.value = false
  }
}

// ── แสดงผลบนหน้ากล่อง ──
const typeShort: Record<CrabType, string> = { MEAT: 'เนื้อ', EGG: 'ไข่', UNKNOWN: '' }
const DEFAULT_DOT = '#90a4ae'

// ป้ายชนิด + % (ข้อ 1.3 — โชว์ %ไข่/ความแน่นบนกล่อง)
function crabTypeLabel(c: Crab): string {
  const base = typeShort[c.type]
  if (!base) return c.currentFirmnessPct != null ? `${c.currentFirmnessPct}%` : ''
  return c.currentFirmnessPct != null ? `${base} ${c.currentFirmnessPct}%` : base
}
// ป้ายรวมบนหน้ากล่องแบบกระชับ: "1.6 ขีด · ไข่ 40%" (ข้อ 1.3) — ใช้เป็น title (tooltip)
function crabCellLabel(c: Crab): string {
  const k = toKhit(c.weightG)
  const khit = k != null ? `${k} ขีด` : ''
  const t = crabTypeLabel(c)
  return [khit, t].filter(Boolean).join(' · ') || '—'
}
// แยกไซส์ (ยอมให้ถูกตัดก่อน) กับ %ไข่/แน่น (ห้ามถูกตัด) เพื่อให้เห็น % เสมอ (แก้ข้อ 1)
// เอา "ขีด" + จุดคั่นออก ให้กระชับ ไม่ต้องขยายกล่อง → "1.6 ไข่ 30% 17d"
function khitText(c: Crab): string {
  const k = toKhit(c.weightG)
  return k != null ? `${k}` : ''
}
function pctText(c: Crab): string {
  const base = typeShort[c.type] // เนื้อ / ไข่ / ''
  if (c.currentFirmnessPct != null) return base ? `${base} ${c.currentFirmnessPct}%` : `${c.currentFirmnessPct}%`
  return base
}
function boxLockedBuyer(boxId: number): number | null {
  return crabsInBox(boxId).find((c) => c.lockedForBuyerId != null)?.lockedForBuyerId ?? null
}
const CABLE_COLORS = [
  { name: 'แดง', hex: '#e53935' },
  { name: 'ส้ม', hex: '#fb8c00' },
  { name: 'เหลือง', hex: '#fdd835' },
  { name: 'เขียว', hex: '#43a047' },
  { name: 'ฟ้า', hex: '#1e88e5' },
  { name: 'น้ำเงิน', hex: '#3949ab' },
  { name: 'ม่วง', hex: '#8e24aa' },
  { name: 'ชมพู', hex: '#d81b60' },
  { name: 'ดำ', hex: '#212121' },
  { name: 'ขาว', hex: '#fafafa' },
  { name: 'น้ำตาล', hex: '#6d4c41' },
  { name: 'เทา', hex: '#9e9e9e' },
]
// สีพื้นกล่อง (ข้อ 1.11) — ปรับเองได้ต่อกล่อง
const BOX_COLORS = [
  '#1565c0', '#00897b', '#43a047', '#7cb342', '#fb8c00', '#f4511e',
  '#e53935', '#8e24aa', '#5e35b1', '#3949ab', '#6d4c41', '#546e7a',
]
function boxStyle(box: CrabBox): Record<string, string> | undefined {
  // ทาสีที่ผู้ใช้กำหนดเองเฉพาะกล่องที่ยังมีปูอยู่จริง
  // (แก้บั๊ก ข้อ 2.1: ปูตัวสุดท้ายตาย/ขาย → กล่องต้องกลับเป็นว่าง ไม่ค้างสีเดิม)
  if (crabsInBox(box.id).length === 0) return undefined
  return box.color ? { background: box.color, color: '#fff' } : undefined
}

function contactName(id: number | null | undefined): string {
  if (id == null) return ''
  return contacts.value.find((c) => c.id === id)?.name ?? `#${id}`
}
const regularBuyers = computed(() =>
  contacts.value
    .filter((c) => c.isRegular && (c.type === 'BUYER' || c.type === 'BOTH'))
    .map((c) => ({ title: c.name, value: c.id })),
)

// ป้ายล็อตของปู (ข้อ 4.3) — จัดกลุ่มตาม (วันที่ซื้อ + ผู้ขาย) ให้ตรงกับการจัดล็อตในหน้ารายงาน
function lotLabel(f: CrabForm): string {
  const d = f.purchaseDate ? shortDate(f.purchaseDate) : 'ไม่ระบุวันซื้อ'
  const s = f.sourceSellerId != null ? contactName(f.sourceSellerId) : 'ไม่ระบุผู้ขาย'
  return `${d} · ${s}`
}

// ── confirm dialog (แทน window.confirm ที่บางมือถือกดไม่ได้ ข้อ 1.9) ──
const confirmState = ref<{ show: boolean; title: string; message: string; resolve?: (v: boolean) => void }>({
  show: false,
  title: '',
  message: '',
})
function askConfirm(message: string, title = 'ยืนยัน'): Promise<boolean> {
  return new Promise((resolve) => {
    confirmState.value = { show: true, title, message, resolve }
  })
}
function answerConfirm(v: boolean) {
  confirmState.value.resolve?.(v)
  confirmState.value.show = false
}

const toIso = (d: string | null) => (d ? new Date(d).toISOString() : null)
const todayIso = () => new Date().toISOString().slice(0, 10)

// ── ฟอร์มปู (ตัด ราคาขาย/วันที่ขาย ออกจากรายละเอียดในกล่อง ข้อ 3.5) ──
type CrabForm = {
  id: number | null
  code: string
  cableTieColor: string | null
  feedingNote: string // พฤติกรรมการกิน (ข้อ 4) — ค่าล่าสุดของปู (โชว์อ้างอิง)
  todayFeeding: string[] // ข้อ 4.1: การกินของ "วันนี้" ที่ผู้ใช้เลือก chip (เริ่มว่างทุกครั้งที่เปิด)
  lastCheckedAt: string | null // วันเช็คไข่/เนื้อ (ข้อ 8)
  type: CrabType
  sex: CrabSex
  grade: CrabGrade | null
  status: CrabStatus
  sourceSellerId: number | null // ผู้ขาย/ที่มา (ใช้จัดล็อต — ข้อ 4.3)
  purchasePrice: number | null
  purchaseDate: string | null
  weightG: number | null
  currentFirmnessPct: number | null
  lockedForBuyerId: number | null
  note: string
  // รูปรอบวัดที่เพิ่งอัปในเซสชันนี้ (ข้อ 1) — ส่ง backend เฉพาะเมื่อมีค่า, ไม่ prefill รูปเก่า
  measureImageUrl: string | null
  measureImagePublicId: string | null
  // AI ประเมิน % ไข่จากรูปที่เพิ่งอัป (lib/eggAi.ts)
  eggAi: EggAiState
  pctBaseline: number | null
  pctOriginal: number | null
}
function emptyForm(): CrabForm {
  return {
    id: null, code: '', cableTieColor: null, feedingNote: '', todayFeeding: [], lastCheckedAt: todayIso(),
    type: 'UNKNOWN', sex: 'UNKNOWN', grade: null,
    status: 'FATTENING', sourceSellerId: null, purchasePrice: null, purchaseDate: null, weightG: null,
    currentFirmnessPct: null, lockedForBuyerId: null, note: '',
    measureImageUrl: null, measureImagePublicId: null,
    eggAi: newEggAi(), pctBaseline: null, pctOriginal: null,
  }
}
function formFromCrab(c: Crab): CrabForm {
  return {
    id: c.id,
    code: c.code ?? '',
    cableTieColor: c.cableTieColor,
    feedingNote: c.feedingNote ?? '',
    todayFeeding: [], // ข้อ 4.1: chip เริ่มว่างเสมอ (ไม่ prefill จากค่าล่าสุด)
    lastCheckedAt: c.lastCheckedAt ? c.lastCheckedAt.slice(0, 10) : null,
    type: c.type,
    sex: c.sex,
    grade: c.grade,
    status: c.status,
    sourceSellerId: c.sourceSellerId,
    purchasePrice: c.purchasePrice,
    purchaseDate: c.purchaseDate ? c.purchaseDate.slice(0, 10) : null,
    weightG: c.weightG,
    currentFirmnessPct: c.currentFirmnessPct,
    lockedForBuyerId: c.lockedForBuyerId,
    note: c.note ?? '',
    measureImageUrl: null, // อัปใหม่ทุกครั้งที่ต้องการ ไม่ดึงรูปเก่ามาแปะซ้ำ
    measureImagePublicId: null,
    eggAi: newEggAi(),
    pctBaseline: c.currentFirmnessPct,
    pctOriginal: c.currentFirmnessPct,
  }
}
// ข้อ 1.6.6: ขุนเนื้อ → ตั้งเพศผู้, ขุนไข่ → ตั้งเพศเมีย ให้อัตโนมัติ
function applyTypeSex(f: CrabForm) {
  if (f.type === 'MEAT') f.sex = 'MALE'
  else if (f.type === 'EGG') f.sex = 'FEMALE'
}

// ── dialog รายละเอียดปูแบบรวม (แท็บ = 1 ตัว, บันทึกร่วมกัน ข้อ 1.6) ──
const crabDialog = ref(false)
const crabDialogBox = ref<CrabBox | null>(null)
const tabForms = ref<CrabForm[]>([])
// AI ยังดูรูปอยู่ + ผู้ใช้ยังไม่พิมพ์ % เอง → รอก่อนบันทึก ไม่งั้น % เก่าจะถูกบันทึกทับรอบใหม่
const eggAiPending = computed(() => tabForms.value.some((f) => eggAiWaiting(f, f.currentFirmnessPct)))
const activeTab = ref(0)
const saving = ref(false)

const tabBoxCode = computed(() => crabDialogBox.value?.label || crabDialogBox.value?.code || '')

// ── ข้อ (2026-08-02): เปิดกล่องช่วงมีรอบให้อาหาร → เลื่อนลงไปโซน "การกิน" ให้เองเลย
// (เดิมต้อง scroll หาเองทุกครั้ง) — ref ต่อแท็บ (v-window เก็บทุกแท็บไว้ใน DOM พร้อมกัน)
const feedZoneEls = ref<(Element | null)[]>([])
function scrollToFeedZone() {
  if (!roundOpen.value) return
  const run = () => feedZoneEls.value[activeTab.value]?.scrollIntoView({ behavior: 'smooth', block: 'start' })
  nextTick(run)
  setTimeout(run, 300) // กัน dialog transition mount ช้ากว่า nextTick (mirror withScrollPreserved)
}

// เปิดกล่อง → เห็นรายละเอียดปูทันที (ไม่มี chooser คั่น ข้อ 1.6.1)
function openBox(box: CrabBox) {
  savedWindowY.value = window.scrollY // จับตำแหน่งก่อนเปิด dialog (ข้อ 1)
  const list = crabsInBox(box.id)
  crabDialogBox.value = box
  tabForms.value = list.length ? list.map(formFromCrab) : [{ ...emptyForm() }]
  activeTab.value = 0
  feedZoneEls.value = []
  lastBoxId.value = box.id // ไฮไลต์กล่องที่กำลังทำ (ข้อ 2)
  crabDialog.value = true
  ensureHistoryForActiveTab() // โหลดประวัติแยกโซน (ข้อ 8)
  scrollToFeedZone()
}
// สลับแท็บ → โหลดประวัติของปูตัวนั้น + เลื่อนไปโซนการกินอีกครั้ง (ถ้ามีรอบเปิดอยู่)
watch(activeTab, () => {
  if (crabDialog.value) {
    ensureHistoryForActiveTab()
    scrollToFeedZone()
  }
})
function addTab() {
  tabForms.value.push({ ...emptyForm() })
  activeTab.value = tabForms.value.length - 1
}
async function removeTab(i: number) {
  const f = tabForms.value[i]
  if (f.id == null) {
    // ปูใหม่ที่ยังไม่บันทึก → ลบจากแท็บเฉยๆ
    tabForms.value.splice(i, 1)
    if (tabForms.value.length === 0) crabDialog.value = false
    else if (activeTab.value >= tabForms.value.length) activeTab.value = tabForms.value.length - 1
    return
  }
  if (!(await askConfirm(`ลบปูตัวนี้ในกล่อง ${crabDialogBox.value?.code}? (ยังดูย้อนหลังได้ที่เมนู "ประวัติปูทั้งหมด")`, 'ลบปู'))) return
  try {
    await crabApi.remove(f.id)
    ui.success('ลบปูแล้ว — ดูย้อนหลังได้ที่ "ประวัติปูทั้งหมด"')
    tabForms.value.splice(i, 1)
    if (activeTab.value >= tabForms.value.length) activeTab.value = Math.max(0, tabForms.value.length - 1)
    if (tabForms.value.length === 0) crabDialog.value = false
    await withScrollPreserved(reload)
  } catch (e) {
    ui.error(e)
  }
}
function formToBody(f: CrabForm) {
  const body: Record<string, unknown> = {
    code: f.code || null,
    cableTieColor: f.cableTieColor,
    // ข้อ 4.1: ถ้าเลือก chip การกินวันนี้ → ใช้เป็น feedingNote ใหม่ (บันทึกการกินวันนี้)
    //          ถ้าไม่ได้เลือก chip เลย → คงค่าเดิม (แก้อย่างอื่นไม่กระทบการกิน)
    feedingNote: f.todayFeeding.length ? f.todayFeeding.join(', ') : f.feedingNote.trim() || null,
    lastCheckedAt: toIso(f.lastCheckedAt),
    type: f.type,
    sex: f.sex,
    grade: f.grade,
    status: f.status,
    sourceSellerId: f.sourceSellerId,
    purchasePrice: numOrNull(f.purchasePrice),
    purchaseDate: toIso(f.purchaseDate),
    weightG: numOrNull(f.weightG),
    currentFirmnessPct: numOrNull(f.currentFirmnessPct),
    lockedForBuyerId: f.lockedForBuyerId,
    note: f.note || null,
  }
  // แนบรูปเฉพาะเมื่ออัปใหม่ในเซสชันนี้ (กันสร้างรอบประวัติซ้ำตอน save ปกติ ข้อ 1)
  if (f.measureImageUrl) {
    body.measureImageUrl = f.measureImageUrl
    body.measureImagePublicId = f.measureImagePublicId
    const aiPct = aiPctFor(f, f.measureImageUrl) // เก็บคู่กับ % จริง → วัดความแม่น AI ย้อนหลังได้
    if (aiPct != null) body.measureAiPct = aiPct
  }
  return body
}
// บันทึกร่วมกันทุกแท็บ (ข้อ 1.6.2) + บันทึกการกินเข้ารอบให้ด้วย (ข้อ 2 ฟีดแบ็ค 2026-08-12)
// → ผู้ใช้กดปุ่มเดียวจบ ไม่ต้องกด "บันทึกการกินรอบนี้" แยกอีกปุ่ม
async function saveAll() {
  if (activeId.value == null || crabDialogBox.value == null) return
  saving.value = true
  error.value = null
  try {
    let created = 0
    let updated = 0
    let fed = 0
    for (const f of tabForms.value) {
      const isNew = f.id == null
      if (isNew) {
        // ปูใหม่ต้องมี id ก่อนถึงบันทึกการกินเข้ารอบได้ → สร้างก่อน แล้วรับ id กลับมา
        const c = await crabApi.create({ systemId: activeId.value, boxId: crabDialogBox.value.id, ...formToBody(f) })
        f.id = c.id
        created++
      }
      if (roundOpen.value && f.todayFeeding.length) {
        await recordFeedingFor(f) // ต้องมาก่อน crabApi.update เสมอ (ดูคอมเมนต์ในฟังก์ชัน)
        fed++
      }
      if (!isNew) {
        await crabApi.update(f.id!, formToBody(f))
        updated++
      }
    }
    const parts = [`แก้ ${updated}`, `เพิ่ม ${created} ตัว`]
    if (fed) parts.push(`บันทึกการกิน ${fed} ตัว`)
    ui.success(`บันทึกแล้ว — ${parts.join(' · ')}`)
    crabDialog.value = false
    historyByCrab.value = {} // ประวัติเปลี่ยน → ล้าง cache ให้โหลดใหม่ (ข้อ 8)
    await withScrollPreserved(reload)
  } catch (e) {
    ui.error(e)
  } finally {
    saving.value = false
  }
}

// ── คัดลอก/ย้ายปูไปกล่องอื่น ──
// กดปุ่มในป็อปอัป → ปิดป็อปอัป → เข้าโหมดเลือกกล่องปลายทาง (copy = หลายกล่อง, cut/ย้าย = 1 กล่อง)
type TransferAction = 'copy' | 'cut'
const transfer = ref<{
  action: TransferAction
  crabId: number
  crabLabel: string
  sourceBoxId: number | null
  body: Record<string, unknown> // ข้อมูลปูที่จะคัดลอก (ตัด code ออกเพื่อสร้างรหัสใหม่)
} | null>(null)
const transferTargets = ref<Set<number>>(new Set())
const transferSaving = ref(false)

function startTransfer(action: TransferAction, f: CrabForm) {
  if (f.id == null || activeId.value == null) return
  const body = formToBody(f)
  delete body.code // ให้ backend สร้างรหัสใหม่ที่ไม่ซ้ำในกล่องปลายทาง
  delete body.measureImageUrl
  delete body.measureImagePublicId
  delete body.measureAiPct
  transfer.value = {
    action,
    crabId: f.id,
    crabLabel: f.code || `#${f.id}`,
    sourceBoxId: crabDialogBox.value?.id ?? null,
    body,
  }
  transferTargets.value = new Set()
  crabDialog.value = false
  selectMode.value = false // กันชนกับโหมดรับล็อต
  savedWindowY.value = window.scrollY
}
function cancelTransfer() {
  transfer.value = null
  transferTargets.value = new Set()
}
// คลิกกล่องระหว่างอยู่ในโหมดคัดลอก/ย้าย
function onTransferBoxClick(box: CrabBox) {
  const t = transfer.value
  if (!t) return
  const s = new Set(transferTargets.value)
  if (t.action === 'cut') {
    if (box.id === t.sourceBoxId) {
      ui.notify('ปูตัวนี้อยู่ในกล่องนี้อยู่แล้ว', 'warning')
      return
    }
    s.clear() // ย้าย = ปลายทางเดียว
    s.add(box.id)
  } else {
    if (s.has(box.id)) s.delete(box.id)
    else s.add(box.id)
  }
  transferTargets.value = s
}
async function confirmTransfer() {
  const t = transfer.value
  if (!t || transferTargets.value.size === 0 || activeId.value == null) return
  transferSaving.value = true
  try {
    if (t.action === 'cut') {
      const target = [...transferTargets.value][0]
      await crabApi.update(t.crabId, { boxId: target })
      ui.success('ย้ายปูไปกล่องใหม่แล้ว')
    } else {
      let n = 0
      for (const boxId of transferTargets.value) {
        await crabApi.create({ systemId: activeId.value, boxId, ...t.body })
        n++
      }
      ui.success(`คัดลอกปูไป ${n} กล่องแล้ว`)
    }
    cancelTransfer()
    historyByCrab.value = {} // ปูใหม่/ย้าย → ล้าง cache ประวัติ
    await withScrollPreserved(reload)
  } catch (e) {
    ui.error(e)
  } finally {
    transferSaving.value = false
  }
}

// ── เปลี่ยนชื่อกล่อง (ตั้งชื่อเล่น) ──
const renameBoxId = ref<number | null>(null)
const renameLabel = ref('')
function startRename(box: CrabBox) {
  renameBoxId.value = box.id
  renameLabel.value = box.label ?? ''
}
async function saveRename() {
  if (renameBoxId.value == null) return
  const label = renameLabel.value.trim() || null
  try {
    await boxApi.update(renameBoxId.value, { label })
    const b = boxes.value.find((x) => x.id === renameBoxId.value)
    if (b) b.label = label
    if (crabDialogBox.value?.id === renameBoxId.value) crabDialogBox.value.label = label
    if (addBox.value?.id === renameBoxId.value) addBox.value.label = label
    ui.success('บันทึกชื่อเล่นกล่องแล้ว')
    renameBoxId.value = null
  } catch (e) {
    ui.error(e)
  }
}

// เปลี่ยนสีพื้นกล่อง (ข้อ 1.11)
async function saveBoxColor(color: string | null) {
  if (!crabDialogBox.value) return
  const id = crabDialogBox.value.id
  try {
    await boxApi.update(id, { color })
    const b = boxes.value.find((x) => x.id === id)
    if (b) b.color = color
    crabDialogBox.value.color = color
    ui.success('เปลี่ยนสีกล่องแล้ว')
  } catch (e) {
    ui.error(e)
  }
}

function clickBox(box: CrabBox) {
  if (transfer.value) {
    onTransferBoxClick(box) // อยู่ในโหมดคัดลอก/ย้าย → เลือกกล่องปลายทาง
    return
  }
  if (selectMode.value) {
    if (lastPointerType.value === 'touch') toggleBox(box)
    return
  }
  if (crabsInBox(box.id).length === 0 && !canEdit.value) return // กล่องว่างของคนอื่น
  if (quickFeedActive.value && crabsInBox(box.id).length) {
    quickFeedBox(box) // มีรอบให้อาหารเปิดอยู่ → แตะ = บันทึกการกิน (Phase 24)
    return
  }
  openBox(box)
}

// ── ลบระบบปู ──
async function deleteSystem() {
  if (activeId.value == null) return
  const name = activeSystem.value?.name ?? ''
  if (!(await askConfirm(`ลบระบบ "${name}" ทั้งหมด? กล่อง/ปู/ค่าน้ำในระบบนี้จะถูกลบด้วย — ย้อนกลับไม่ได้`, 'ลบระบบ'))) return
  try {
    await systemApi.remove(activeId.value)
    ui.success('ลบระบบแล้ว')
    activeId.value = null
    await systemStore.load(true)
    await load()
  } catch (e) {
    ui.error(e)
  }
}

// ── โหมดรับปูเข้าล็อต (เลือกหลายกล่อง + จำนวนต่อกล่อง + น้ำหนักรายตัว) ──
const selectMode = ref(false)
const selectedIds = ref<Set<number>>(new Set())
const addBox = ref<CrabBox | null>(null) // (คงไว้เพื่อ saveRename อ้างถึง)

function toggleSelectMode() {
  cancelTransfer() // กันชนกับโหมดคัดลอก/ย้าย
  selectMode.value = !selectMode.value
  selectedIds.value = new Set()
}

// เลือกหลายกล่อง: เมาส์ลากระบาย / มือถือแตะเลือก
const dragging = ref(false)
const dragSelecting = ref(true)
const dragMoved = ref(false)
const dragStartBox = ref<CrabBox | null>(null)
const lastPointerType = ref<string>('mouse')

function applyDrag(boxId: number) {
  const s = new Set(selectedIds.value)
  if (dragSelecting.value) s.add(boxId)
  else s.delete(boxId)
  selectedIds.value = s
}
function toggleBox(box: CrabBox) {
  dragSelecting.value = !selectedIds.value.has(box.id)
  applyDrag(box.id)
}
function onBoxPointerdown(box: CrabBox, e: PointerEvent) {
  lastPointerType.value = e.pointerType
  if (!selectMode.value) return
  if (e.pointerType === 'touch') return
  e.preventDefault()
  dragging.value = true
  dragMoved.value = false
  dragStartBox.value = box
  dragSelecting.value = !selectedIds.value.has(box.id)
}
function onBoxPointerenter(box: CrabBox) {
  if (!dragging.value || !selectMode.value) return
  if (!dragMoved.value) {
    dragMoved.value = true
    if (dragStartBox.value) applyDrag(dragStartBox.value.id)
  }
  applyDrag(box.id)
}
function stopDrag() {
  if (dragging.value && !dragMoved.value && dragStartBox.value) applyDrag(dragStartBox.value.id)
  dragging.value = false
  dragStartBox.value = null
}
onMounted(() => window.addEventListener('pointerup', stopDrag))
onUnmounted(() => {
  window.removeEventListener('pointerup', stopDrag)
  stopFeedingSync() // ปลด listener + หยุด polling ของรอบให้อาหาร (Phase 21)
})

const sellerItems = computed(() =>
  contacts.value
    .filter((c) => c.type === 'SELLER' || c.type === 'BOTH')
    .map((c) => ({ title: c.name, value: c.id })),
)

const selectedBoxes = computed(() =>
  boxes.value.filter((b) => selectedIds.value.has(b.id)).sort((a, b) => a.code.localeCompare(b.code)),
)

// ════════════════════════════════════════════════════════════════════
//  ข้อ 9: รับปูเข้าล็อตแบบ "ทีละตัว" (ตรงกับงานจริง: หยิบทีละตัว → ส่องไข่/
//  แนบรูป/ชั่ง → บันทึกเลย → ตัวถัดไป) แล้ว "คิดต้นทุนทีหลัง" ตอนจบล็อต
//  (แบ่งราคาตามน้ำหนัก) — เลิกใช้แบบเดิมที่ต้องกรอกน้ำหนักครบทุกตัวก่อน
// ════════════════════════════════════════════════════════════════════
function sexForType(t: CrabType): CrabSex {
  if (t === 'MEAT') return 'MALE' // ขุนเนื้อ → ผู้
  if (t === 'EGG') return 'FEMALE' // ขุนไข่ → เมีย
  return 'UNKNOWN'
}

const intakeDialog = ref(false)
const intakeSavingCrab = ref(false) // กำลังบันทึกปูตัวปัจจุบัน
const intakeFinishing = ref(false) // กำลังคิดต้นทุน/ปิดล็อต
// ค่าตั้งต้นของทั้งล็อต (กรอกครั้งเดียว ใช้กับทุกตัว)
const intakeDefaults = ref<{
  sellerId: number | null
  type: CrabType
  grade: CrabGrade | null
  purchaseDate: string | null
}>({ sellerId: null, type: 'UNKNOWN', grade: null, purchaseDate: todayIso() })
// ฟอร์มปูตัวที่กำลังกรอกอยู่ตอนนี้
const intakeCurrent = ref<{
  boxId: number | null
  cableTieColor: string | null
  weightG: number | null
  firmnessPct: number | null
  measureImageUrl: string | null
  measureImagePublicId: string | null
  eggAi: EggAiState
  pctBaseline: number | null
  pctOriginal: number | null
}>({
  boxId: null, cableTieColor: null, weightG: null, firmnessPct: null, measureImageUrl: null, measureImagePublicId: null,
  eggAi: newEggAi(), pctBaseline: null, pctOriginal: null,
})
const intakeEggAiPending = computed(() => eggAiWaiting(intakeCurrent.value, intakeCurrent.value.firmnessPct))
// ปูที่บันทึกไปแล้วในล็อตนี้ (บันทึกเข้า DB ทันทีต่อตัว)
const intakeList = ref<
  { id: number; code: string | null; boxId: number; boxCode: string; weightG: number | null; firmnessPct: number | null; hasImage: boolean }[]
>([])
const intakeTotalCost = ref<number | null>(null)

// กล่องที่ยังไม่ได้ลงปูในล็อตนี้ (จากที่เลือกไว้) — ใช้ default กล่องตัวถัดไป
const intakeUsedBoxIds = computed(() => new Set(intakeList.value.map((c) => c.boxId)))
const intakeQueue = computed(() => selectedBoxes.value.filter((b) => !intakeUsedBoxIds.value.has(b.id)))
// รายการกล่องใน dropdown (ทุกกล่อง + ป้ายจำนวนปูที่มี/สถานะเลือก)
const intakeBoxItems = computed(() =>
  [...boxes.value]
    .sort((a, b) => a.code.localeCompare(b.code))
    .map((b) => {
      const n = crabsInBox(b.id).length
      const picked = selectedIds.value.has(b.id)
      const parts = [b.label || b.code]
      if (n > 0) parts.push(`(มี ${n})`)
      if (picked) parts.push('• เลือกไว้')
      return { title: parts.join(' '), value: b.id }
    }),
)

// คิดราคาต่อตัวตามน้ำหนัก (พรีวิวตอนจบล็อต)
const intakeAllocations = computed(() => {
  const total = numOrNull(intakeTotalCost.value) ?? 0
  const sumW = intakeList.value.reduce((a, c) => a + (c.weightG ?? 0), 0)
  const n = intakeList.value.length
  return intakeList.value.map((c) => {
    const price =
      sumW > 0
        ? Math.round(total * ((c.weightG ?? 0) / sumW) * 100) / 100
        : n > 0
          ? Math.round((total / n) * 100) / 100
          : 0
    return { ...c, price }
  })
})

function resetIntakeCurrent() {
  intakeCurrent.value = {
    boxId: intakeQueue.value[0]?.id ?? null, // default = กล่องถัดไปที่ยังว่างในล็อต
    cableTieColor: null,
    weightG: null,
    firmnessPct: null,
    measureImageUrl: null,
    measureImagePublicId: null,
    eggAi: newEggAi(),
    pctBaseline: null,
    pctOriginal: null,
  }
}

function openIntake() {
  if (activeId.value == null) return
  savedWindowY.value = window.scrollY
  intakeDefaults.value = { sellerId: null, type: 'UNKNOWN', grade: null, purchaseDate: todayIso() }
  intakeList.value = []
  intakeTotalCost.value = null
  resetIntakeCurrent()
  intakeDialog.value = true
}

// อัปโหลดรูปของปูตัวที่กำลังกรอก
async function onPickIntakeImage(files: File | File[] | null) {
  const file = Array.isArray(files) ? files[0] : files
  if (!file) return
  imgUploading.value = true
  try {
    const res = await uploadApi.crabImage(file)
    const cur = intakeCurrent.value // ผลมาช้าหลังกดตัวถัดไป → ไปลงฟอร์มเก่า ไม่ทับตัวใหม่
    cur.measureImageUrl = res.url
    cur.measureImagePublicId = res.publicId
    if (intakeDefaults.value.type !== 'MEAT') {
      void runEggAi(cur, res.url, null, () => cur.firmnessPct, (p) => (cur.firmnessPct = p))
    }
  } catch (e) {
    ui.error(e)
  } finally {
    imgUploading.value = false
  }
}

function retryIntakeEggAi() {
  const cur = intakeCurrent.value
  if (!cur.measureImageUrl) return
  void runEggAi(cur, cur.measureImageUrl, null, () => cur.firmnessPct, (p) => (cur.firmnessPct = p))
}
function clearIntakeImage() {
  const cur = intakeCurrent.value
  cur.measureImageUrl = null
  cur.measureImagePublicId = null
  resetEggAi(cur, () => cur.firmnessPct, (p) => (cur.firmnessPct = p))
}

// บันทึกปูตัวปัจจุบันทันที แล้วเคลียร์ฟอร์มไปตัวถัดไป
async function saveIntakeCrab() {
  if (activeId.value == null) return
  const cur = intakeCurrent.value
  if (cur.boxId == null) {
    ui.notify('เลือกกล่องก่อน', 'warning')
    return
  }
  if (numOrNull(cur.weightG) == null || (cur.weightG ?? 0) <= 0) {
    ui.notify('ใส่น้ำหนักก่อน', 'warning')
    return
  }
  intakeSavingCrab.value = true
  try {
    const body: Record<string, unknown> = {
      systemId: activeId.value,
      boxId: cur.boxId,
      type: intakeDefaults.value.type,
      sex: sexForType(intakeDefaults.value.type),
      grade: intakeDefaults.value.grade,
      status: 'FATTENING',
      sourceSellerId: intakeDefaults.value.sellerId, // ผูกผู้ขาย → จัดล็อตตรงกับหน้ารายงาน (ข้อ 4.3)
      purchaseDate: toIso(intakeDefaults.value.purchaseDate),
      lastCheckedAt: toIso(intakeDefaults.value.purchaseDate ?? todayIso()),
      weightG: numOrNull(cur.weightG),
      currentFirmnessPct: numOrNull(cur.firmnessPct),
      cableTieColor: cur.cableTieColor,
    }
    if (cur.measureImageUrl) {
      body.measureImageUrl = cur.measureImageUrl
      body.measureImagePublicId = cur.measureImagePublicId
      const aiPct = aiPctFor(cur, cur.measureImageUrl)
      if (aiPct != null) body.measureAiPct = aiPct
    }
    const box = boxes.value.find((b) => b.id === cur.boxId)
    const crab = await crabApi.create(body)
    intakeList.value.push({
      id: crab.id,
      code: crab.code ?? null,
      boxId: cur.boxId,
      boxCode: box?.label || box?.code || `#${cur.boxId}`,
      weightG: numOrNull(cur.weightG),
      firmnessPct: numOrNull(cur.firmnessPct),
      hasImage: !!cur.measureImageUrl,
    })
    ui.success(`บันทึกปูตัวที่ ${intakeList.value.length} แล้ว — หยิบตัวถัดไปได้เลย`)
    resetIntakeCurrent()
  } catch (e) {
    ui.error(e)
  } finally {
    intakeSavingCrab.value = false
  }
}

// ลบปูที่เพิ่งบันทึกในล็อตนี้ (กดผิด) — ลบจริงออกจากระบบ
async function removeIntakeCrab(idx: number) {
  const c = intakeList.value[idx]
  if (!c) return
  try {
    await crabApi.remove(c.id)
    intakeList.value.splice(idx, 1)
    ui.success('ลบปูตัวนี้แล้ว')
  } catch (e) {
    ui.error(e)
  }
}

// จบล็อต: คิดต้นทุน (แบ่งตามน้ำหนัก) → อัปเดตราคาซื้อทุกตัว + ลง BUY ให้ผู้ขาย
async function finishIntake() {
  if (activeId.value == null) return
  if (intakeList.value.length === 0) {
    intakeDialog.value = false
    selectMode.value = false
    selectedIds.value = new Set()
    return
  }
  intakeFinishing.value = true
  try {
    const total = numOrNull(intakeTotalCost.value) ?? 0
    if (total > 0) {
      // แบ่งราคาตามน้ำหนักแล้วอัปเดตราคาซื้อของแต่ละตัว (คิดต้นทุนทีหลัง)
      for (const a of intakeAllocations.value) {
        await crabApi.update(a.id, { purchasePrice: a.price })
      }
      // ลง BUY เข้าบัญชี (ถ้าเลือกผู้ขาย)
      if (intakeDefaults.value.sellerId != null) {
        await transactionApi.create({
          contactId: intakeDefaults.value.sellerId,
          kind: 'BUY',
          status: 'DONE',
          crabId: intakeList.value[0].id,
          qty: intakeList.value.length,
          pricePerUnit: Math.round((total / intakeList.value.length) * 100) / 100,
          note: `รับปูเข้าล็อต ${intakeList.value.length} ตัว`,
        })
      }
    }
    ui.success(`รับปูเข้าล็อต ${intakeList.value.length} ตัวเรียบร้อย`)
    intakeDialog.value = false
    selectMode.value = false
    selectedIds.value = new Set()
    historyByCrab.value = {}
    await withScrollPreserved(reload)
  } catch (e) {
    ui.error(e)
  } finally {
    intakeFinishing.value = false
  }
}

// ข้อ 4.2: ปิด dialog กลางคัน (กด X / คลิกนอกกรอบ / ESC) โดยยังไม่กด "จบล็อต" —
// ปูถูกบันทึกลง DB ไปแล้วต่อตัว (saveIntakeCrab) แต่กริดยังไม่รู้ → รีเฟรชให้เห็นปูเข้ากล่อง
// (finishIntake รีเฟรชเองอยู่แล้ว จึงข้ามด้วย !intakeFinishing กันโหลดซ้ำ)
watch(intakeDialog, (open, wasOpen) => {
  if (!open && wasOpen && intakeList.value.length > 0 && !intakeFinishing.value) {
    withScrollPreserved(reload)
  }
})

// ════════════════════════════════════════════════════════════════════
//  ข้อ 4.3: จัดล็อตย้อนหลัง — ปูที่บันทึกเข้ากล่องไปแล้วโดยยังไม่ได้ใส่ราคา
//  เลือกปูที่มาจากล็อตเดียวกัน → กรอกผู้ขาย/วันที่/ราคารวม → แบ่งราคาตามน้ำหนัก
//  (set sourceSellerId + purchaseDate ให้เท่ากัน = จัดเป็นล็อตเดียวในหน้ารายงาน)
// ════════════════════════════════════════════════════════════════════
const retroDialog = ref(false)
const retroSaving = ref(false)
const retroSellerId = ref<number | null>(null)
const retroDate = ref<string | null>(todayIso())
const retroTotal = ref<number | null>(null)
const retroSelected = ref<Set<number>>(new Set())

const boxLabelById = computed(() => {
  const m = new Map<number, string>()
  for (const b of boxes.value) m.set(b.id, b.label || b.code)
  return m
})
// ปูที่ยังเลี้ยงอยู่ (จัดล็อตได้) — เรียงตามกล่อง
const retroCandidates = computed(() =>
  crabs.value
    .filter((c) => c.status !== 'SOLD' && c.status !== 'DEAD')
    .map((c) => ({
      id: c.id,
      code: c.code,
      boxCode: c.boxId != null ? (boxLabelById.value.get(c.boxId) ?? `#${c.boxId}`) : '—',
      weightG: c.weightG,
      purchasePrice: c.purchasePrice,
    }))
    .sort((a, b) => a.boxCode.localeCompare(b.boxCode) || a.id - b.id),
)
const retroSelectedList = computed(() => retroCandidates.value.filter((c) => retroSelected.value.has(c.id)))
// พรีวิวการแบ่งราคาตามน้ำหนัก
const retroAllocations = computed(() => {
  const total = numOrNull(retroTotal.value) ?? 0
  const list = retroSelectedList.value
  const sumW = list.reduce((a, c) => a + (c.weightG ?? 0), 0)
  const n = list.length
  return list.map((c) => {
    const price =
      total <= 0
        ? null
        : sumW > 0
          ? Math.round(total * ((c.weightG ?? 0) / sumW) * 100) / 100
          : n > 0
            ? Math.round((total / n) * 100) / 100
            : 0
    return { ...c, price }
  })
})
const retroPriceMap = computed(() => {
  const m = new Map<number, number | null>()
  for (const a of retroAllocations.value) m.set(a.id, a.price)
  return m
})
function retroPriceFor(id: number): string {
  if (!retroSelected.value.has(id)) return '—'
  const p = retroPriceMap.value.get(id)
  return p != null ? baht(p) : '—'
}
function openRetro() {
  cancelTransfer()
  selectMode.value = false
  retroSellerId.value = null
  retroDate.value = todayIso()
  retroTotal.value = null
  retroSelected.value = new Set()
  savedWindowY.value = window.scrollY
  retroDialog.value = true
}
function toggleRetro(id: number) {
  const s = new Set(retroSelected.value)
  s.has(id) ? s.delete(id) : s.add(id)
  retroSelected.value = s
}
// เลือกเฉพาะปูที่ยังไม่มีราคาซื้อ (จุดที่ตั้งใจจัดล็อตย้อนหลัง)
function retroSelectNoPrice() {
  retroSelected.value = new Set(retroCandidates.value.filter((c) => c.purchasePrice == null).map((c) => c.id))
}
function retroClear() {
  retroSelected.value = new Set()
}
async function saveRetro() {
  if (activeId.value == null) return
  if (retroSelected.value.size === 0) {
    ui.notify('เลือกปูที่จะจัดเข้าล็อตก่อน', 'warning')
    return
  }
  retroSaving.value = true
  try {
    const total = numOrNull(retroTotal.value) ?? 0
    const dateIso = toIso(retroDate.value)
    for (const a of retroAllocations.value) {
      const body: Record<string, unknown> = { sourceSellerId: retroSellerId.value, purchaseDate: dateIso }
      if (total > 0) body.purchasePrice = a.price
      await crabApi.update(a.id, body)
    }
    // ลง BUY เข้าบัญชี (ถ้าเลือกผู้ขาย + มีราคารวม)
    if (total > 0 && retroSellerId.value != null) {
      const ids = retroSelectedList.value.map((c) => c.id)
      await transactionApi.create({
        contactId: retroSellerId.value,
        kind: 'BUY',
        status: 'DONE',
        crabId: ids[0],
        qty: ids.length,
        pricePerUnit: Math.round((total / ids.length) * 100) / 100,
        note: `จัดล็อตย้อนหลัง ${ids.length} ตัว`,
      })
    }
    ui.success(`จัดล็อตย้อนหลัง ${retroSelected.value.size} ตัวแล้ว`)
    retroDialog.value = false
    historyByCrab.value = {}
    await withScrollPreserved(reload)
  } catch (e) {
    ui.error(e)
  } finally {
    retroSaving.value = false
  }
}

// ── สร้างระบบใหม่ ──
const sysDialog = ref(false)
const sysSaving = ref(false)
const sysForm = ref({ name: '', waterVolumeL: null as number | null, rows: 6, cols: 5, notifyEmail: '' })
const sysBoxCount = computed(() => (sysForm.value.rows || 0) * (sysForm.value.cols || 0))

async function createSystem() {
  if (!sysForm.value.name) {
    ui.notify('ใส่ชื่อระบบก่อน', 'warning')
    return
  }
  sysSaving.value = true
  error.value = null
  try {
    await systemStore.createSystem({
      name: sysForm.value.name,
      waterVolumeL: sysForm.value.waterVolumeL,
      rows: sysForm.value.rows,
      cols: sysForm.value.cols,
      notifyEmail: sysForm.value.notifyEmail.trim() || null,
    })
    ui.success('สร้างระบบแล้ว')
    sysDialog.value = false
    sysForm.value = { name: '', waterVolumeL: null, rows: 6, cols: 5, notifyEmail: '' }
    await load()
  } catch (e) {
    ui.error(e)
  } finally {
    sysSaving.value = false
  }
}

// ── ตั้งค่าระบบ (ชื่อ + อีเมลแจ้งเตือนต่อระบบ ข้อ 4) ──
const settingsDialog = ref(false)
const settingsSaving = ref(false)
const settingsForm = ref<{
  name: string
  notifyEmail: string
}>({ name: '', notifyEmail: '' })
function openSettings() {
  if (!activeSystem.value) return
  settingsForm.value = {
    name: activeSystem.value.name,
    notifyEmail: activeSystem.value.notifyEmail ?? '',
  }
  settingsDialog.value = true
}
async function saveSettings() {
  if (activeId.value == null) return
  settingsSaving.value = true
  try {
    await systemApi.update(activeId.value, {
      name: settingsForm.value.name,
      notifyEmail: settingsForm.value.notifyEmail.trim() || null,
    })
    ui.success('บันทึกการตั้งค่าระบบแล้ว')
    settingsDialog.value = false
    await systemStore.load(true)
  } catch (e) {
    ui.error(e)
  } finally {
    settingsSaving.value = false
  }
}
</script>

<template>
  <div>
    <div class="d-flex align-center mb-4 flex-wrap ga-2">
      <h1 class="text-h5 font-weight-bold">กล่องปู</h1>
      <v-chip v-if="boxes.length" variant="tonal" size="small">
        ปู {{ liveCrabCount }} ตัว · ใช้ {{ occupiedCount }}/{{ boxes.length }} กล่อง
      </v-chip>
      <!-- ข้อ 1.2: ย้ายคำอธิบายไปไว้ใน icon info -->
      <v-menu :close-on-content-click="false" location="bottom start">
        <template #activator="{ props }">
          <v-btn icon="mdi-information-outline" size="small" variant="text" v-bind="props" title="คำอธิบายสัญลักษณ์" />
        </template>
        <v-card max-width="320" class="pa-3">
          <div class="text-subtitle-2 mb-2">คำอธิบายสัญลักษณ์</div>
          <div class="d-flex flex-column ga-2 text-caption">
            <span><v-icon icon="mdi-square-rounded" color="grey-lighten-1" size="small" /> กล่องว่าง</span>
            <span><v-icon icon="mdi-square-rounded" color="blue-darken-2" size="small" /> มีปู — คลิกเพื่อดู/แก้</span>
            <v-divider />
            <span>แต่ละตัวในกล่อง:</span>
            <span><span class="crab-dot d-inline-block" style="background:#e53935" /> จุดสี = สีเคเบิ้ลไทล์</span>
            <span><strong>ขีด</strong> = ไซส์ (1 ขีด = 100 ก.)</span>
            <span><strong>เนื้อ/ไข่ %</strong> = ชนิด + %ความแน่น/ไข่</span>
            <span><v-icon icon="mdi-check" size="x-small" /> = พร้อมขาย · <v-icon icon="mdi-lock" size="x-small" /> = ล็อกลูกค้า</span>
            <span class="text-medium-emphasis">1 กล่องมีปูได้หลายตัว</span>
          </div>
        </v-card>
      </v-menu>
      <v-chip v-if="activeId != null && !canEdit" color="warning" variant="tonal" size="small" prepend-icon="mdi-eye">
        ดูอย่างเดียว (ระบบของผู้อื่น)
      </v-chip>
      <v-spacer />
      <!-- ข้อ 1.5: ปุ่มรับปูเข้าล็อตให้เด่นขึ้น -->
      <v-btn
        v-if="boxes.length && canEdit"
        data-tour="intake"
        :color="selectMode ? 'orange-darken-2' : 'secondary'"
        variant="flat"
        prepend-icon="mdi-tray-arrow-down"
        @click="toggleSelectMode"
      >
        {{ selectMode ? 'กำลังเลือก…' : 'รับปูเข้าล็อต' }}
      </v-btn>
      <!-- ข้อ 2.2: แผนการให้อาหาร (N วัน เว้น M วัน) -->
      <v-btn
        v-if="activeId != null && canEdit"
        data-tour="feeding-plan"
        color="teal-darken-1"
        variant="tonal"
        prepend-icon="mdi-food-drumstick"
        title="ตั้งแผนการให้อาหาร (วันเว้นวัน / 2 เว้น 1 / กำหนดเอง)"
        @click="planDialog = true"
      >
        แผนให้อาหาร
      </v-btn>
      <!-- ข้อ 4.3: จัดล็อตย้อนหลัง (ปูที่บันทึกไปแล้วยังไม่ใส่ราคา) -->
      <v-btn
        v-if="boxes.length && canEdit"
        color="secondary"
        variant="tonal"
        prepend-icon="mdi-package-variant-closed"
        title="จัดล็อต + ใส่ราคาย้อนหลังให้ปูที่บันทึกเข้ากล่องไปแล้ว"
        @click="openRetro"
      >
        จัดล็อตย้อนหลัง
      </v-btn>
      <v-btn color="primary" variant="tonal" prepend-icon="mdi-plus-box-multiple" @click="sysDialog = true">
        เพิ่มระบบปู
      </v-btn>
      <v-btn
        v-if="activeId != null && canEdit"
        color="grey"
        variant="text"
        icon="mdi-cog-outline"
        title="ตั้งค่าระบบ (อีเมลแจ้งเตือน)"
        @click="openSettings"
      />
      <v-btn
        v-if="activeId != null && canEdit"
        color="error"
        variant="text"
        icon="mdi-trash-can-outline"
        title="ลบระบบนี้"
        @click="deleteSystem"
      />
    </div>

    <!-- แถบโหมดรับล็อต (ข้อ 9: เลือกกล่องที่จะลงปู แล้วกรอกทีละตัว) -->
    <v-slide-y-transition>
      <v-card v-if="selectMode" color="secondary" variant="tonal" class="mb-3 pa-3 d-flex align-center flex-wrap ga-2">
        <v-icon icon="mdi-cursor-default-click" />
        <span>เลือกกล่องที่จะลงปู (คลิก หรือ<strong>กดค้างแล้วลาก</strong>) — เลือกแล้ว <strong>{{ selectedIds.size }}</strong> กล่อง · แล้วกรอกทีละตัว</span>
        <v-spacer />
        <v-btn variant="text" @click="toggleSelectMode">ยกเลิก</v-btn>
        <v-btn color="primary" variant="flat" prepend-icon="mdi-tray-arrow-down" @click="openIntake">
          เริ่มรับปูทีละตัว<template v-if="selectedIds.size"> ({{ selectedIds.size }} กล่อง)</template>
        </v-btn>
      </v-card>
    </v-slide-y-transition>

    <!-- แถบโหมดคัดลอก/ย้ายปูไปกล่องอื่น -->
    <v-slide-y-transition>
      <v-card
        v-if="transfer"
        :color="transfer.action === 'copy' ? 'primary' : 'deep-purple'"
        variant="tonal"
        class="mb-3 pa-3 d-flex align-center flex-wrap ga-2"
      >
        <v-icon :icon="transfer.action === 'copy' ? 'mdi-content-copy' : 'mdi-content-cut'" />
        <span v-if="transfer.action === 'copy'">
          เลือกกล่องปลายทางที่จะ<strong>คัดลอก</strong>ปู {{ transfer.crabLabel }} ไป (คลิกได้หลายกล่อง) —
          เลือกแล้ว <strong>{{ transferTargets.size }}</strong> กล่อง
        </span>
        <span v-else>
          คลิกกล่องปลายทางที่จะ<strong>ย้าย</strong>ปู {{ transfer.crabLabel }} ไป (เลือก 1 กล่อง)
        </span>
        <v-spacer />
        <v-btn variant="text" @click="cancelTransfer">ยกเลิก</v-btn>
        <v-btn
          :color="transfer.action === 'copy' ? 'primary' : 'deep-purple'"
          variant="flat"
          :loading="transferSaving"
          :disabled="transferTargets.size === 0"
          :prepend-icon="transfer.action === 'copy' ? 'mdi-content-copy' : 'mdi-check'"
          @click="confirmTransfer"
        >
          {{ transfer.action === 'copy' ? `คัดลอก (${transferTargets.size})` : 'ย้ายมาที่นี่' }}
        </v-btn>
      </v-card>
    </v-slide-y-transition>

    <!-- ════ แถบรอบให้อาหาร (ข้อ 2.4/2.7) — โชว์เมื่อถึงรอบเก็บเศษ+บันทึกการกิน ════ -->
    <v-slide-y-transition>
      <v-card v-if="roundOpen && feedingRound" data-tour="feeding-round" color="teal-darken-2" variant="tonal" class="mb-3 pa-3">
        <div class="d-flex align-center flex-wrap ga-2 mb-2">
          <v-icon icon="mdi-food-drumstick" />
          <strong>รอบให้อาหาร {{ shortDate(feedingRound.dueAt) }}</strong>
          <v-chip size="x-small" variant="flat" color="teal">
            บันทึกแล้ว {{ feedingRound.recorded }} / {{ feedingRound.total }}
          </v-chip>
          <v-chip v-if="feedingRound.remaining > 0" size="x-small" variant="tonal" color="warning">
            เหลืออีก {{ feedingRound.remaining }} ตัว
          </v-chip>
          <v-chip v-else size="x-small" variant="flat" color="success" prepend-icon="mdi-check-circle">ครบแล้ว</v-chip>
          <!-- บอกสถานะการซิงค์ ให้รู้ว่าเลขที่เห็นสดแค่ไหนตอนแบ่งกันบันทึก 2 คน -->
          <v-chip
            size="x-small"
            variant="text"
            :prepend-icon="realtimeMode === 'ws' ? 'mdi-lan-connect' : 'mdi-lan-pending'"
            :title="realtimeMode === 'ws' ? 'ซิงค์สดกับอีกเครื่องแบบทันที' : 'ซิงค์แบบดึงข้อมูลซ้ำทุก 5 วินาที'"
          >
            {{ realtimeMode === 'ws' ? 'ซิงค์สด' : 'ซิงค์ทุก 5 วิ' }}
          </v-chip>
          <v-spacer />
          <v-btn
            v-if="canEdit"
            size="small"
            variant="text"
            color="grey"
            prepend-icon="mdi-calendar-remove"
            title="วันนี้ติดธุระ ไม่ได้ให้อาหาร — ข้ามรอบนี้ไปเลย"
            @click="skipFeedingRound"
          >
            ข้ามรอบนี้
          </v-btn>
          <v-btn v-if="canEdit && feedingRound.remaining > 0" size="small" variant="text" @click="closeFeedingRound">
            ปิดรอบเลย
          </v-btn>
        </div>
        <v-progress-linear
          :model-value="feedingRound.total ? (feedingRound.recorded / feedingRound.total) * 100 : 0"
          height="10"
          rounded
          color="teal"
        />

        <!-- อาหารของรอบ (Phase 24) — เลือกครั้งเดียว ใช้แปลงผลการกินเป็นป้าย + วิเคราะห์ปลา vs หอย -->
        <div v-if="canEdit" class="d-flex align-center flex-wrap ga-2 mt-3">
          <span class="text-body-2 font-weight-medium">อาหารรอบนี้:</span>
          <v-chip
            v-for="f in FOOD_OPTIONS"
            :key="f"
            size="small"
            :color="FOOD_META[f].color"
            :variant="feedingRound.foodType === f ? 'flat' : 'outlined'"
            @click="changeRoundFood(f)"
          >
            {{ FOOD_META[f].emoji }} {{ FOOD_META[f].label }}
          </v-chip>
          <v-text-field
            v-model.number="gramsInput"
            type="number"
            min="0"
            inputmode="numeric"
            placeholder="ปริมาณ"
            suffix="กรัม"
            variant="outlined"
            density="compact"
            hide-details
            class="grams-field"
            @blur="commitGrams"
            @keydown.enter="($event.target as HTMLInputElement).blur()"
          />
          <v-spacer />
          <v-switch
            v-model="quickFeed"
            color="teal"
            density="compact"
            hide-details
            inset
            label="แตะกล่อง = บันทึกการกิน"
            class="flex-grow-0"
          />
        </div>
        <div class="text-caption mt-2">
          <template v-if="quickFeed && canEdit">
            แตะกล่องที่มีปูตัวเดียว = <strong>กินหมด ✓</strong> ทันที · แตะกล่องเดิมซ้ำเพื่อแก้เป็นกินน้อย/ไม่กิน ·
            กล่องที่มีหลายตัวจะให้เลือกทีละตัว
          </template>
          <template v-else>แตะกล่องที่มีป้าย 🍤 แล้วเลือกป้ายการกิน → กด "บันทึกทั้งหมด"</template>
        </div>
      </v-card>
    </v-slide-y-transition>

    <!-- ยังไม่มีรอบเปิด แต่มีแผนอยู่ → บอกวันถัดไป + เปิดรอบเองได้
         (ใช้ v-if ไม่ใช่ v-else-if เพราะ v-if ของแถบด้านบนอยู่ใน <v-slide-y-transition> คนละระดับ) -->
    <v-alert
      v-if="!roundOpen && activeId != null && feedingPlan?.active && feedingPlan.nextDueAt"
      type="info"
      variant="tonal"
      density="compact"
      class="mb-3"
    >
      <div class="d-flex align-center flex-wrap ga-2">
        <span>
          ให้อาหารรอบถัดไป: <strong>{{ shortDate(feedingPlan.nextDueAt) }} {{ feedingPlan.timeOfDay }} น.</strong>
          <span class="text-medium-emphasis">
            ({{ feedingPlan.offDays ? `ให้ ${feedingPlan.onDays} วัน เว้น ${feedingPlan.offDays} วัน` : 'ทุกวัน' }})
          </span>
        </span>
        <v-spacer />
        <v-btn v-if="canEdit" size="small" variant="tonal" prepend-icon="mdi-play" @click="openRoundNow">
          เริ่มบันทึกรอบนี้เลย
        </v-btn>
        <v-btn
          v-if="canEdit"
          size="small"
          variant="text"
          prepend-icon="mdi-calendar-remove"
          title="วันนั้นไม่อยู่/ไม่ได้ให้อาหาร — ข้ามรอบนั้นล่วงหน้าได้เลย"
          @click="skipNextRound"
        >
          ข้ามรอบนี้
        </v-btn>
      </div>
    </v-alert>

    <!-- ค่าน้ำล่าสุด (ข้อ 1.2.2) -->
    <v-card
      v-if="activeId != null && waterTests.length"
      variant="tonal"
      :color="outOfRangeCount > 0 ? 'error' : 'success'"
      class="mb-3 pa-3"
    >
      <div class="d-flex align-center flex-wrap ga-2 mb-2">
        <v-icon :icon="outOfRangeCount > 0 ? 'mdi-alert' : 'mdi-water-check'" size="small" />
        <strong>ค่าน้ำล่าสุด</strong>
        <span class="text-caption text-medium-emphasis">วัดเมื่อ {{ waterTestedAt }}</span>
        <v-chip v-if="outOfRangeCount > 0" color="error" size="x-small" variant="flat">
          หลุดเกณฑ์ {{ outOfRangeCount }} ค่า
        </v-chip>
        <v-chip v-else color="success" size="x-small" variant="flat">อยู่ในเกณฑ์</v-chip>
      </div>
      <div class="d-flex flex-wrap ga-2">
        <template v-for="r in waterStatus" :key="r.param">
          <v-chip
            v-if="r.current != null"
            size="small"
            :color="waterStateColor[r.state]"
            :variant="r.state === 'ok' || r.state === 'none' ? 'outlined' : 'flat'"
          >
            <v-icon :icon="waterParamIcon(r.param)" size="small" class="me-1" />
            <strong class="me-1">{{ r.label }}</strong> {{ r.current }}{{ r.unit ? ' ' + r.unit : '' }}
            <v-icon v-if="r.state === 'low'" icon="mdi-arrow-down" size="x-small" class="ms-1" />
            <v-icon v-else-if="r.state === 'high'" icon="mdi-arrow-up" size="x-small" class="ms-1" />
            <v-icon v-if="r.stale" icon="mdi-history" size="x-small" class="ms-1" title="ค่าเดิม — ยังไม่วัดรอบล่าสุด" />
          </v-chip>
        </template>
      </div>
    </v-card>

    <v-alert v-if="error" type="error" variant="tonal" class="mb-4">{{ error }}</v-alert>

    <!-- ไม่มีระบบเลย -->
    <v-card v-if="!systems.length && !loading" class="pa-8 text-center">
      <v-icon icon="mdi-fishbowl-outline" size="64" color="grey" />
      <div class="text-h6 mt-2">ยังไม่มีระบบปู</div>
      <div class="text-medium-emphasis mb-4">สร้างระบบแรก แล้วระบุจำนวนกล่อง (แถว × คอลัมน์)</div>
      <v-btn color="primary" prepend-icon="mdi-plus" @click="sysDialog = true">สร้างระบบปู</v-btn>
    </v-card>

    <template v-else-if="loading">
      <v-skeleton-loader type="image, image, image" />
    </template>

    <!-- ตารางกล่อง -->
    <template v-else>
      <!-- ข้อ 1.4: ตัวกรอง chip — เลื่อนแนวนอนบนมือถือ ไม่ตกบรรทัด (ข้อ 3) -->
      <div class="d-flex align-center ga-2 mb-3 flex-wrap">
        <div class="d-flex align-center ga-2 chip-scroll flex-grow-1">
          <v-chip
            v-for="f in filterChips"
            :key="f.value"
            :color="crabFilter === f.value ? 'primary' : undefined"
            :variant="crabFilter === f.value ? 'flat' : 'tonal'"
            size="small"
            :prepend-icon="f.icon"
            @click="crabFilter = f.value"
          >
            {{ f.label }} ({{ filterCounts[f.value] }})
          </v-chip>
        </div>
        <!-- ข้อ 2.3: สลับมุมมอง ข้อมูลปู ↔ หลอดพลัง (ตัวไหนกินเยอะ/กินน้อย) -->
        <v-btn-toggle v-model="viewMode" data-tour="view-mode" density="compact" variant="outlined" divided mandatory>
          <v-btn value="info" size="small" title="แสดงข้อมูลปูในกล่อง">
            <v-icon icon="mdi-format-list-bulleted" />
          </v-btn>
          <v-btn value="energy" size="small" title="แสดงหลอดพลัง (การกินเฉลี่ย 5 รอบล่าสุด)">
            <v-icon icon="mdi-battery-heart-variant" />
          </v-btn>
        </v-btn-toggle>
      </div>

      <v-alert v-if="viewMode === 'energy'" type="info" variant="tonal" density="compact" class="mb-3">
        <span class="text-caption">
          <strong>หลอดพลัง</strong> = คะแนนการกินเฉลี่ย 5 รอบล่าสุด —
          <span style="color: #43a047">เขียว ≥80 กินดี</span> ·
          <span style="color: #fbc02d">เหลือง 50–79</span> ·
          <span style="color: #fb8c00">ส้ม 30–49</span> ·
          <span style="color: #e53935">แดง &lt;30 กินน้อย/ไม่กิน</span> · เทา = ยังไม่มีข้อมูล
        </span>
      </v-alert>

      <v-card ref="gridCard" data-tour="box-grid" class="box-grid-card" :class="{ 'no-select': selectMode }">
        <div v-for="r in grid.rows" :key="r.row" class="box-row mb-2">
          <div class="row-label text-medium-emphasis font-weight-bold">{{ r.row }}</div>
          <button
            v-for="cell in r.cells"
            :key="cell.box.id"
            type="button"
            class="box-cell"
            :data-box-id="cell.box.id"
            :class="[
              cell.box.status === 'OCCUPIED' ? 'box-occupied' : 'box-empty',
              selectedIds.has(cell.box.id) || transferTargets.has(cell.box.id) ? 'box-selected' : '',
              lastBoxId === cell.box.id ? 'box-recent' : '',
              transfer && transfer.sourceBoxId === cell.box.id ? 'box-source' : '',
              boxDimmed(cell.box) ? 'box-dim' : '',
              boxFeedPending(cell.box.id) ? 'box-feed-due' : '',
            ]"
            :style="boxStyle(cell.box)"
            @click="clickBox(cell.box)"
            @pointerdown="onBoxPointerdown(cell.box, $event)"
            @pointerenter="onBoxPointerenter(cell.box)"
          >
            <!-- ข้อ 5: ปูขยับได้ในกล่อง (SVG/CSS, ไม่เพิ่ม lib) — สีตามเคเบิ้ลไทล์ตัวแรก -->
            <span
              v-if="displayCrabs(cell.box.id).length"
              class="crab-anim"
              aria-hidden="true"
              :style="{ '--crab-color': displayCrabs(cell.box.id)[0].cableTieColor || DEFAULT_DOT, '--crab-delay': (cell.box.id % 6) * -0.53 + 's' }"
            >
              <svg viewBox="0 0 28 20" class="crab-svg">
                <g class="crab-legs">
                  <line x1="9" y1="12" x2="3" y2="15" /><line x1="10" y1="14" x2="4" y2="18" />
                  <line x1="19" y1="12" x2="25" y2="15" /><line x1="18" y1="14" x2="24" y2="18" />
                </g>
                <circle class="crab-claw crab-claw-l" cx="6" cy="7" r="2.6" />
                <circle class="crab-claw crab-claw-r" cx="22" cy="7" r="2.6" />
                <ellipse class="crab-body" cx="14" cy="11" rx="7" ry="5" />
                <circle class="crab-eye" cx="12" cy="8" r="1" /><circle class="crab-eye" cx="16" cy="8" r="1" />
              </svg>
            </span>
            <v-icon
              v-if="boxLockedBuyer(cell.box.id) != null"
              icon="mdi-lock"
              size="x-small"
              class="box-lock"
              :title="'ล็อกให้ ' + contactName(boxLockedBuyer(cell.box.id))"
            />
            <!-- ข้อ 2.7: ป้ายเตือน "ยังไม่บันทึกการกินกล่องนี้" — หายทันทีที่บันทึกครบทุกตัวในกล่อง -->
            <span v-if="boxFeedPending(cell.box.id)" class="box-feed-badge" title="ยังไม่ได้บันทึกการกินครบ">🍤</span>
            <span class="box-code" :class="{ 'box-named': !!cell.box.label }">{{ cell.box.label || cell.box.code }}</span>

            <!-- ── มุมมอง "หลอดพลัง" (ข้อ 2.3) ── -->
            <div v-if="viewMode === 'energy' && displayCrabs(cell.box.id).length" class="box-crabs">
              <span v-for="c in displayCrabs(cell.box.id).slice(0, 4)" :key="c.id" class="energy-row">
                <span class="crab-dot" :style="{ background: c.cableTieColor || DEFAULT_DOT }" />
                <span class="energy-track" :title="energyMap.get(c.id) ? `กินเฉลี่ย ${energyMap.get(c.id)!.avgScore}% จาก ${energyMap.get(c.id)!.samples} รอบ` : 'ยังไม่มีข้อมูลการกิน'">
                  <span
                    v-if="energyMap.get(c.id)"
                    class="energy-fill"
                    :style="{ width: energyMap.get(c.id)!.avgScore + '%', background: energyColor(energyMap.get(c.id)!.avgScore) }"
                  />
                  <span v-else class="energy-empty" />
                </span>
                <span class="energy-num">{{ energyMap.get(c.id) ? energyMap.get(c.id)!.avgScore + '%' : '—' }}</span>
              </span>
              <span v-if="displayCrabs(cell.box.id).length > 4" class="crab-more">
                +{{ displayCrabs(cell.box.id).length - 4 }}
              </span>
            </div>

            <!-- ── มุมมองข้อมูลปกติ ── -->
            <div v-else-if="displayCrabs(cell.box.id).length" class="box-crabs">
              <span
                v-for="c in displayCrabs(cell.box.id).slice(0, 4)"
                :key="c.id"
                class="crab-row"
                :class="{ 'crab-reserved': isReserved(c), 'crab-fed': roundOpen && crabResult(c.id) != null }"
                :title="crabCellLabel(c) + (c.feedingNote ? ' · ' + c.feedingNote : '') + (isReserved(c) ? ' · ถูกจอง' : '')"
              >
                <!-- บรรทัด 1: จุดสี + น้ำหนัก(ขีด) + %ไข่/แน่น (ห้ามถูกตัด — ข้อ 3.4) -->
                <span class="crab-line">
                  <span class="crab-dot" :style="{ background: c.cableTieColor || DEFAULT_DOT }" />
                  <span class="crab-size">{{ khitText(c) }}</span>
                  <span v-if="pctText(c)" class="crab-pct">{{ pctText(c) }}</span>
                </span>
                <!-- บรรทัด 2: อายุ + ป้ายจอง/พร้อม/การกิน (ชิดซ้าย — ข้อ 3.3/3.5) -->
                <span class="crab-line crab-line-badges">
                  <span v-if="ageDays(c) != null" class="crab-age">{{ ageDays(c) }}d</span>
                  <span
                    v-if="roundOpen && crabResult(c.id)"
                    class="crab-badge"
                    :class="'cb-res-' + crabResult(c.id)"
                    :title="'รอบนี้: ' + RESULT_META[crabResult(c.id)!].label"
                    >{{ RESULT_META[crabResult(c.id)!].short }}</span
                  >
                  <span v-if="isReserved(c)" class="crab-badge cb-reserved">จอง</span>
                  <span v-if="c.status === 'READY'" class="crab-badge cb-ready">พร้อม</span>
                  <span
                    v-for="b in roundOpen && crabResult(c.id) ? [] : feedingBadges(c.feedingNote)"
                    :key="b.title"
                    class="crab-badge"
                    :class="b.cls"
                    :title="b.title"
                    >{{ b.text }}</span
                  >
                </span>
              </span>
              <span v-if="displayCrabs(cell.box.id).length > 4" class="crab-more">
                +{{ displayCrabs(cell.box.id).length - 4 }}
              </span>
            </div>
          </button>
        </div>

        <!-- กล่องที่ไม่เข้ารูปแบบตาราง -->
        <div v-if="grid.others.length" class="d-flex ga-2 flex-wrap mt-2">
          <button
            v-for="b in grid.others"
            :key="b.id"
            type="button"
            class="box-cell"
            :data-box-id="b.id"
            :class="[
              b.status === 'OCCUPIED' ? 'box-occupied' : 'box-empty',
              selectedIds.has(b.id) || transferTargets.has(b.id) ? 'box-selected' : '',
              lastBoxId === b.id ? 'box-recent' : '',
              transfer && transfer.sourceBoxId === b.id ? 'box-source' : '',
              boxDimmed(b) ? 'box-dim' : '',
            ]"
            :style="boxStyle(b)"
            @click="clickBox(b)"
            @pointerdown="onBoxPointerdown(b, $event)"
            @pointerenter="onBoxPointerenter(b)"
          >
            <span class="box-code" :class="{ 'box-named': !!b.label }">{{ b.label || b.code }}</span>
          </button>
        </div>

        <div v-if="!boxes.length" class="text-center text-medium-emphasis py-6">
          ระบบนี้ยังไม่มีกล่อง
        </div>
      </v-card>
    </template>

    <!-- ════════ dialog รายละเอียดปู (แท็บ = 1 ตัว, บันทึกร่วม ข้อ 1.6) ════════ -->
    <!-- มือถือ: ปิด scroll-lock (block ทำ html position:fixed → iOS Safari hit-test เพี้ยน/scroll ค้าง)
         + ตัด transition แบบ transform (WebKit ค้าง transform กลางอนิเมชันได้) -->
    <v-dialog
      v-model="crabDialog"
      :fullscreen="mobile"
      :max-width="mobile ? undefined : 720"
      :scroll-strategy="mobile ? 'none' : 'block'"
      :transition="mobile ? false : 'dialog-bottom-transition'"
    >
      <v-card v-if="crabDialogBox" class="d-flex flex-column crab-dialog-card" :class="{ 'is-mobile': mobile }">
        <!-- หัว: ชื่อกล่อง + แท็บ -->
        <v-card-title class="d-flex align-center ga-2 py-2">
          <v-icon icon="mdi-fishbowl" />
          <template v-if="renameBoxId === crabDialogBox.id">
            <v-text-field
              v-model="renameLabel"
              density="compact"
              hide-details
              variant="outlined"
              autofocus
              prepend-inner-icon="mdi-tag-outline"
              placeholder="ชื่อเล่น (เว้นว่าง = ใช้รหัสกล่อง)"
              style="max-width: 240px"
              @keyup.enter="saveRename"
            />
            <v-btn icon="mdi-check" size="small" color="primary" variant="text" @click="saveRename" />
            <v-btn icon="mdi-close" size="small" variant="text" @click="renameBoxId = null" />
          </template>
          <template v-else>
            <span class="text-truncate">กล่อง {{ tabBoxCode }}</span>
            <v-btn
              v-if="canEdit"
              icon="mdi-pencil"
              size="x-small"
              variant="text"
              title="ตั้งชื่อเล่นกล่อง"
              @click="startRename(crabDialogBox)"
            />
            <!-- ข้อ 1.11: เปลี่ยนสีพื้นกล่อง -->
            <v-menu v-if="canEdit" :close-on-content-click="false" location="bottom">
              <template #activator="{ props }">
                <v-btn icon="mdi-palette" size="x-small" variant="text" title="เปลี่ยนสีกล่อง" v-bind="props" />
              </template>
              <v-card class="pa-3">
                <div class="text-caption mb-2">สีพื้นกล่อง</div>
                <div class="d-flex flex-wrap ga-2 align-center" style="max-width: 210px">
                  <button
                    v-for="col in BOX_COLORS"
                    :key="col"
                    type="button"
                    class="tie-swatch"
                    :class="{ 'tie-selected': crabDialogBox.color === col }"
                    :style="{ background: col }"
                    @click="saveBoxColor(col)"
                  />
                  <v-btn size="x-small" variant="text" prepend-icon="mdi-restore" @click="saveBoxColor(null)">
                    ค่าเริ่มต้น
                  </v-btn>
                </div>
              </v-card>
            </v-menu>
            <v-spacer />
            <v-btn icon="mdi-close" size="small" variant="text" @click="crabDialog = false" />
          </template>
        </v-card-title>

        <v-tabs v-model="activeTab" color="primary" density="compact" show-arrows class="flex-grow-0 crab-tabs">
          <v-tab v-for="(f, i) in tabForms" :key="i" :value="i">
            <span class="crab-dot me-2" :style="{ background: f.cableTieColor || DEFAULT_DOT }" />
            {{ f.id ? (f.code || 'ปู #' + f.id) : 'ปูใหม่' }}
          </v-tab>
          <v-btn
            v-if="canEdit"
            icon="mdi-plus"
            size="small"
            variant="text"
            class="align-self-center"
            title="เพิ่มปูอีกตัวในกล่องนี้"
            @click="addTab"
          />
        </v-tabs>
        <v-divider />

        <v-card-text class="crab-dialog-body">
          <v-alert v-if="!canEdit" type="info" variant="tonal" density="compact" class="mb-3">
            ระบบนี้เป็นของผู้อื่น — ดูได้อย่างเดียว แก้ไขไม่ได้
          </v-alert>
          <v-window v-model="activeTab">
            <v-window-item v-for="(f, i) in tabForms" :key="i" :value="i">
              <fieldset :disabled="!canEdit" class="border-0 pa-0 ma-0">
                <!-- ปุ่มจัดการปูมุมขวาบนของแท็บ (คัดลอก/ย้าย/ลบ ข้อ 1.6.3) -->
                <div class="d-flex align-center flex-wrap ga-1 mb-1">
                  <span class="text-caption text-medium-emphasis">ปูตัวที่ {{ i + 1 }} จาก {{ tabForms.length }}</span>
                  <div class="d-flex align-center flex-wrap ga-1 ms-auto">
                    <!-- คัดลอก/ย้ายปูไปกล่องอื่น (เฉพาะปูที่บันทึกแล้ว) -->
                    <v-btn
                      v-if="canEdit && f.id != null"
                      size="small"
                      variant="text"
                      prepend-icon="mdi-content-copy"
                      title="คัดลอกปูตัวนี้ไปกล่องอื่น (เลือกได้หลายกล่อง)"
                      @click="startTransfer('copy', f)"
                    >
                      คัดลอก
                    </v-btn>
                    <v-btn
                      v-if="canEdit && f.id != null"
                      size="small"
                      variant="text"
                      prepend-icon="mdi-content-cut"
                      title="ย้ายปูตัวนี้ไปกล่องอื่น"
                      @click="startTransfer('cut', f)"
                    >
                      ย้าย
                    </v-btn>
                    <v-btn
                      v-if="canEdit"
                      color="error"
                      size="small"
                      variant="text"
                      prepend-icon="mdi-delete"
                      @click="removeTab(i)"
                    >
                      ลบปูตัวนี้
                    </v-btn>
                  </div>
                </div>

                <!-- โซน 1: ข้อมูลวัด (น้ำหนัก + %ไข่ + วันเช็ค ข้อ 1.6.4, 8) -->
                <div class="zone-head">
                  <span class="zone-label">ข้อมูลวัด</span>
                  <v-spacer />
                  <!-- เปรียบเทียบ before/after รายตัว (ข้อ 2) -->
                  <v-btn
                    v-if="f.id != null && zoneHistory(f.id, 'MEASURE').length"
                    size="x-small"
                    variant="tonal"
                    color="primary"
                    prepend-icon="mdi-compare"
                    class="me-1"
                    @click="openCompare(f)"
                  >
                    เทียบ
                  </v-btn>
                  <v-menu v-if="f.id != null && zoneHistory(f.id, 'MEASURE').length" location="bottom end" :close-on-content-click="false">
                    <template #activator="{ props }">
                      <v-btn
                        v-bind="props"
                        prepend-icon="mdi-history"
                        size="x-small"
                        variant="tonal"
                        color="primary"
                        title="ประวัติการบันทึกข้อมูลวัด"
                      >
                        ประวัติ ({{ zoneHistory(f.id, 'MEASURE').length }})
                      </v-btn>
                    </template>
                    <v-card class="pa-2 zone-hist-card">
                      <div class="text-caption font-weight-bold mb-1 px-1">
                        ประวัติข้อมูลวัด <span class="text-medium-emphasis font-weight-regular">— แต่ละแถว = 1 รอบ · กดดินสอเพื่อแก้รอบ</span>
                      </div>
                      <div v-for="h in zoneHistory(f.id, 'MEASURE')" :key="h.id" class="zone-hist-row">
                        <img v-if="snapImage(h)" :src="snapImage(h)!" class="zone-hist-thumb zoomable" @click="openZoom(snapImage(h))" />
                        <div class="zone-hist-main">
                          <div class="text-caption text-medium-emphasis">{{ shortDate(h.recordedAt) }}</div>
                          <div class="text-body-2">
                            <span v-for="fld in ZONE_TAB_FIELDS.MEASURE" :key="fld.key" class="me-3">
                              {{ fld.label }}: <strong>{{ snapValue(fld.key, h.snapshot[fld.key]) }}</strong>
                            </span>
                          </div>
                        </div>
                        <!-- แก้ไขรอบนี้ (ค่า/วันที่/รูป ย้อนหลัง ข้อ 1) -->
                        <v-btn v-if="canEdit" icon="mdi-pencil" size="x-small" variant="text" color="primary" title="แก้ไขรอบนี้ (ค่า/วันที่/รูป)" @click="openEditHist(f.id!, f.type, h)" />
                        <v-btn v-if="canEdit" icon="mdi-delete" size="x-small" variant="text" color="error" title="ลบรอบนี้" @click="removeHistory(f.id!, h.id)" />
                      </div>
                    </v-card>
                  </v-menu>
                </div>
                <div class="text-caption text-medium-emphasis mb-2 measure-hint">
                  <v-icon icon="mdi-information-outline" size="x-small" class="me-1" />
                  กรอกค่าล่าสุดแล้วกด <strong>บันทึก</strong> = เพิ่ม<strong>รอบวัดใหม่</strong> — ถ้าจะแก้/ลบรอบเก่า กดปุ่มประวัติ
                  <v-icon icon="mdi-history" size="x-small" /> ด้านบน
                </div>
                <v-row dense>
                  <v-col cols="6" sm="4">
                    <v-text-field v-model.number="f.weightG" type="number" label="น้ำหนัก (กรัม)" variant="outlined" density="comfortable" suffix="ก." prepend-inner-icon="mdi-scale" />
                  </v-col>
                  <v-col cols="6" sm="4">
                    <v-text-field v-model.number="f.currentFirmnessPct" type="number" :label="f.type === 'EGG' ? 'ไข่ %' : 'ความแน่นเนื้อ %'" variant="outlined" density="comfortable" suffix="%" :prepend-inner-icon="f.type === 'EGG' ? 'mdi-egg' : 'mdi-podium'" :hint="aiFilledHint(f, f.currentFirmnessPct)" persistent-hint />
                  </v-col>
                  <v-col cols="12" sm="4">
                    <v-text-field v-model="f.lastCheckedAt" type="date" label="วันที่เช็คไข่/เนื้อ" variant="outlined" density="comfortable" clearable prepend-inner-icon="mdi-calendar-check" />
                  </v-col>
                </v-row>

                <!-- แนบรูปรอบวัด (ข้อ 1) -->
                <div class="d-flex align-center ga-3 flex-wrap mb-1">
                  <div v-if="f.measureImageUrl" class="measure-img-wrap">
                    <img :src="f.measureImageUrl" class="measure-img zoomable" @click.stop="openZoom(f.measureImageUrl)" />
                    <v-btn
                      v-if="canEdit"
                      icon="mdi-close"
                      size="x-small"
                      color="error"
                      variant="flat"
                      class="measure-img-x"
                      @click.stop="clearMeasureImage(f)"
                    />
                    <span class="measure-img-tag">รูปใหม่</span>
                  </div>
                  <div v-else-if="latestMeasureImage(f.id)" class="measure-img-wrap">
                    <img :src="latestMeasureImage(f.id)!" class="measure-img zoomable" @click.stop="openZoom(latestMeasureImage(f.id))" />
                    <span class="measure-img-tag">รูปล่าสุด</span>
                  </div>
                  <div v-else class="measure-img-wrap measure-img-empty">
                    <v-icon icon="mdi-image-outline" color="grey" />
                  </div>
                  <div v-if="canEdit" class="d-flex flex-column ga-1" style="min-width: 200px">
                    <v-file-input
                      accept="image/*"
                      label="แนบรูปรอบนี้"
                      variant="outlined"
                      density="compact"
                      hide-details
                      prepend-icon="mdi-camera"
                      :loading="imgUploading"
                      :disabled="imgUploading"
                      @update:model-value="onPickMeasureImage(f, $event)"
                    />
                    <span class="text-caption text-medium-emphasis">อัปรูปแล้วกด "บันทึก" = เก็บเป็น<strong>รอบวัดใหม่</strong> (แก้รูปรอบเก่าได้ที่ปุ่มประวัติ)</span>
                  </div>
                </div>
                <EggAiChip
                  :state="f.eggAi"
                  :pct="f.currentFirmnessPct"
                  @apply="f.currentFirmnessPct = $event"
                  @retry="estimateEggFor(f)"
                />

                <!-- โซน 2: ชนิด/เพศ/เกรด/สถานะ -->
                <div class="zone-label">ชนิด & สถานะ</div>
                <v-row dense>
                  <v-col cols="6" sm="3">
                    <v-select v-model="f.type" :items="typeOptions" label="ชนิด" variant="outlined" density="comfortable" prepend-inner-icon="mdi-tag" @update:model-value="applyTypeSex(f)" />
                  </v-col>
                  <v-col cols="6" sm="3">
                    <v-select v-model="f.sex" :items="sexOptions" label="เพศ" variant="outlined" density="comfortable" prepend-inner-icon="mdi-gender-male-female" />
                  </v-col>
                  <v-col cols="6" sm="3">
                    <v-select v-model="f.grade" :items="gradeOptions" label="เกรด" variant="outlined" density="comfortable" prepend-inner-icon="mdi-star-outline" />
                  </v-col>
                  <!-- สถานะโชว์เฉพาะปูที่บันทึกแล้ว — ปูใหม่เริ่ม "กำลังขุน" เสมอ
                       (แก้บั๊ก ข้อ 2.2: กล่องว่างหลังปูตัวสุดท้ายตาย → ฟอร์มเปล่าไม่ต้องขึ้น "กำลังขุน") -->
                  <v-col v-if="f.id != null" cols="6" sm="3">
                    <v-select v-model="f.status" :items="statusOptions" label="สถานะ" variant="outlined" density="comfortable" prepend-inner-icon="mdi-flag-outline" />
                  </v-col>
                </v-row>

                <!-- โซน: พฤติกรรมการกิน (ข้อ 4) -->
                <div class="zone-head" :ref="(el) => (feedZoneEls[i] = el as Element | null)">
                  <span class="zone-label">การกิน</span>
                  <v-menu v-if="f.id != null && zoneHistory(f.id, 'FEEDING').length" location="bottom end" :close-on-content-click="false">
                    <template #activator="{ props }">
                      <v-btn
                        v-bind="props"
                        prepend-icon="mdi-history"
                        size="x-small"
                        variant="tonal"
                        title="ประวัติการบันทึกการกิน"
                      >
                        ประวัติ ({{ zoneHistory(f.id, 'FEEDING').length }})
                      </v-btn>
                    </template>
                    <v-card class="pa-2 zone-hist-card">
                      <div class="text-caption font-weight-bold mb-1 px-1">ประวัติการกิน</div>
                      <div v-for="h in zoneHistory(f.id, 'FEEDING')" :key="h.id" class="zone-hist-row">
                        <div class="zone-hist-main">
                          <div class="text-caption text-medium-emphasis">{{ shortDate(h.recordedAt) }}</div>
                          <div class="text-body-2"><strong>{{ snapValue('feedingNote', h.snapshot.feedingNote) }}</strong></div>
                        </div>
                        <v-btn v-if="canEdit" icon="mdi-delete" size="x-small" variant="text" color="error" @click="removeHistory(f.id!, h.id)" />
                      </div>
                    </v-card>
                  </v-menu>
                </div>
                <!-- ข้อ 4.1: การกินล่าสุด (อ้างอิง) + เลือก chip "วันนี้" (เริ่มว่างเสมอ) → บันทึกพร้อมทั้งหมด -->
                <div class="text-caption text-medium-emphasis mb-1">
                  การกินล่าสุด: <strong>{{ lastFeedingText(f) }}</strong>
                </div>
                <div class="text-caption mb-1">เลือกการกินของ "วันนี้" (บันทึกทับค่าล่าสุดตอนกดบันทึก)</div>
                <div class="d-flex flex-wrap ga-2 mb-2">
                  <v-chip
                    v-for="tag in FEEDING_TAGS"
                    :key="tag"
                    size="small"
                    :color="f.todayFeeding.includes(tag) ? 'primary' : undefined"
                    :variant="f.todayFeeding.includes(tag) ? 'flat' : 'tonal'"
                    @click="toggleFeedingTag(f, tag)"
                  >
                    {{ tag }}
                  </v-chip>
                </div>

                <!-- ข้อ 2 (ฟีดแบ็ค 2026-08-12): เลิกใช้ปุ่ม "บันทึกการกินรอบนี้" แยกต่างหาก
                     → เลือกป้ายแล้วกด "บันทึกทั้งหมด" ทีเดียวจบ (saveAll ยิง feedingApi.record ให้เอง)
                     กล่องนี้เหลือหน้าที่บอกสถานะอย่างเดียว -->
                <div v-if="roundOpen && f.id != null && canEdit" class="feed-record-box mb-2">
                  <template v-if="f.todayFeeding.length">
                    <v-icon icon="mdi-clipboard-check" color="teal-darken-2" size="small" />
                    <span class="text-caption">
                      กด "บันทึกทั้งหมด" ด้านล่างเพื่อบันทึกการกินรอบนี้
                      ({{ feedingRound!.recorded }}/{{ feedingRound!.total }})
                    </span>
                  </template>
                  <template v-else-if="recordedCrabIds.has(f.id)">
                    <v-icon icon="mdi-check-circle" color="success" size="small" />
                    <span class="text-caption">บันทึกการกินรอบนี้แล้ว — เลือกป้ายใหม่แล้วกดบันทึกอีกครั้งเพื่อแก้ได้</span>
                  </template>
                  <template v-else>
                    <v-icon icon="mdi-food-drumstick-off-outline" color="warning" size="small" />
                    <span class="text-caption">
                      ยังไม่ได้บันทึกการกินรอบนี้ — เลือกป้ายด้านบนแล้วกดบันทึก
                      ({{ feedingRound!.recorded }}/{{ feedingRound!.total }})
                    </span>
                  </template>
                </div>

                <v-text-field v-model="f.feedingNote" label="โน้ตการกินล่าสุด (พิมพ์แก้เองได้ / หรือเลือก chip วันนี้ด้านบน)" variant="outlined" density="comfortable" class="mb-1" prepend-inner-icon="mdi-food-drumstick" />

                <!-- โซน 3: สีเคเบิ้ลไทล์ -->
                <div class="zone-label">สีเคเบิ้ลไทล์ (แยกตัวในกล่องเดียวกัน)</div>
                <div class="d-flex flex-wrap ga-2 align-center mb-2">
                  <button
                    v-for="col in CABLE_COLORS"
                    :key="col.hex"
                    type="button"
                    class="tie-swatch"
                    :class="{ 'tie-selected': f.cableTieColor === col.hex }"
                    :style="{ background: col.hex }"
                    :title="col.name"
                    @click="f.cableTieColor = col.hex"
                  />
                  <v-btn v-if="f.cableTieColor" size="x-small" variant="text" prepend-icon="mdi-close" @click="f.cableTieColor = null">
                    ไม่ระบุสี
                  </v-btn>
                </div>

                <!-- โซน 4: ที่มา/ต้นทุน + รหัส + ล็อกลูกค้า -->
                <div class="zone-label">ที่มา & ต้นทุน</div>
                <!-- ข้อ 4.3: ป้ายล็อต (วันที่ซื้อ + ผู้ขาย) ให้เห็นว่าปูตัวนี้อยู่ล็อตไหน -->
                <div class="text-caption text-medium-emphasis mb-2">
                  <v-icon icon="mdi-package-variant-closed" size="x-small" class="me-1" />
                  ล็อต: <strong>{{ lotLabel(f) }}</strong>
                </div>
                <v-row dense>
                  <v-col cols="6">
                    <v-text-field v-model.number="f.purchasePrice" type="number" label="ราคาซื้อ" variant="outlined" density="comfortable" prefix="฿" prepend-inner-icon="mdi-cash" />
                  </v-col>
                  <v-col cols="6">
                    <v-text-field v-model="f.purchaseDate" type="date" label="วันที่ซื้อ" variant="outlined" density="comfortable" clearable prepend-inner-icon="mdi-calendar" />
                  </v-col>
                  <v-col cols="12" sm="6">
                    <v-select v-model="f.sourceSellerId" :items="sellerItems" label="ผู้ขาย (ที่มา/ล็อต)" variant="outlined" density="comfortable" clearable prepend-inner-icon="mdi-account-tie" />
                  </v-col>
                  <v-col cols="12" sm="6">
                    <v-text-field v-model="f.code" label="รหัสปู (เว้นว่าง = สร้างอัตโนมัติ)" variant="outlined" density="comfortable" prepend-inner-icon="mdi-barcode" />
                  </v-col>
                  <v-col cols="12" sm="6">
                    <v-select
                      v-model="f.lockedForBuyerId"
                      :items="regularBuyers"
                      label="ล็อกให้ลูกค้าประจำ"
                      variant="outlined"
                      density="comfortable"
                      clearable
                      prepend-inner-icon="mdi-lock"
                    />
                  </v-col>
                  <v-col cols="12">
                    <v-textarea v-model="f.note" label="หมายเหตุ" variant="outlined" density="comfortable" rows="2" prepend-inner-icon="mdi-note-text-outline" />
                  </v-col>
                </v-row>
              </fieldset>
            </v-window-item>
          </v-window>
        </v-card-text>

        <!-- ปุ่มบันทึกร่วม freeze ล่างสุด (ข้อ 1.6.2, 1.6.3) -->
        <v-divider />
        <v-card-actions class="crab-dialog-actions">
          <v-btn variant="text" @click="crabDialog = false">{{ canEdit ? 'ยกเลิก' : 'ปิด' }}</v-btn>
          <v-spacer />
          <!-- ข้อ 6: กันบันทึกระหว่างรูปยังอัปโหลดไม่เสร็จ (ไม่งั้นรูปไม่ถูกแนบ) -->
          <span v-if="imgUploading" class="text-caption text-medium-emphasis me-2">กำลังอัปโหลดรูป…</span>
          <span v-else-if="eggAiPending" class="text-caption text-medium-emphasis me-2">AI กำลังดูไข่… (พิมพ์ % เองเพื่อข้าม)</span>
          <v-btn
            v-if="canEdit"
            color="primary"
            variant="flat"
            size="large"
            prepend-icon="mdi-content-save"
            :loading="saving"
            :disabled="imgUploading || eggAiPending"
            @click="saveAll"
          >
            บันทึกทั้งหมด ({{ tabForms.length }})<template v-if="pendingFeedCount"> · การกิน {{ pendingFeedCount }} ตัว</template>
          </v-btn>
        </v-card-actions>
      </v-card>
    </v-dialog>

    <!-- ════════ dialog รับปูเข้าล็อตแบบ "ทีละตัว" (ข้อ 9) ════════ -->
    <v-dialog
      v-model="intakeDialog"
      :fullscreen="mobile"
      :max-width="mobile ? undefined : 620"
      :scroll-strategy="mobile ? 'none' : 'block'"
      :transition="mobile ? false : 'dialog-transition'"
      scrollable
    >
      <v-card class="d-flex flex-column">
        <v-card-title class="d-flex align-center ga-2">
          <v-icon icon="mdi-tray-arrow-down" />
          <span>รับปูเข้าล็อต</span>
          <v-chip v-if="intakeList.length" size="small" color="success" variant="flat">บันทึกแล้ว {{ intakeList.length }} ตัว</v-chip>
          <v-spacer />
          <v-btn icon="mdi-close" size="small" variant="text" @click="intakeDialog = false" />
        </v-card-title>
        <v-divider />
        <v-card-text class="flex-grow-1">
          <!-- ค่าตั้งต้นของล็อต (กรอกครั้งเดียว) -->
          <div class="zone-label">ค่าตั้งต้นของล็อตนี้ (ใช้กับทุกตัว)</div>
          <v-row dense>
            <v-col cols="12" sm="6">
              <v-select v-model="intakeDefaults.sellerId" :items="sellerItems" label="ผู้ขาย" variant="outlined" density="comfortable" prepend-inner-icon="mdi-account-tie" clearable />
            </v-col>
            <v-col cols="6" sm="3">
              <v-select v-model="intakeDefaults.type" :items="typeOptions" label="ชนิด" variant="outlined" density="comfortable" prepend-inner-icon="mdi-tag" />
            </v-col>
            <v-col cols="6" sm="3">
              <v-select v-model="intakeDefaults.grade" :items="gradeOptions" label="เกรด" variant="outlined" density="comfortable" prepend-inner-icon="mdi-star-outline" />
            </v-col>
            <v-col cols="12" sm="6">
              <v-text-field v-model="intakeDefaults.purchaseDate" type="date" label="วันที่รับเข้า" variant="outlined" density="comfortable" prepend-inner-icon="mdi-calendar" clearable />
            </v-col>
            <!-- ข้อ 4.1: ราคารวมทั้งล็อตกรอกได้ตั้งแต่ต้น (ไม่ต้องรอบันทึกปูก่อน) — ระบบแบ่งราคาตามน้ำหนักตอนจบล็อต -->
            <v-col cols="12" sm="6">
              <v-text-field
                v-model.number="intakeTotalCost"
                type="number"
                label="ราคารวมทั้งล็อต (รวมค่าส่ง)"
                variant="outlined"
                density="comfortable"
                prepend-inner-icon="mdi-cash-multiple"
                prefix="฿"
                hint="เว้นว่างได้ถ้ายังไม่รู้ — ระบบจะแบ่งราคาให้ปูแต่ละตัวตามน้ำหนักตอนกด 'จบล็อต'"
                persistent-hint
              />
            </v-col>
          </v-row>

          <v-divider class="my-3" />

          <!-- ปูตัวที่กำลังกรอก (หยิบ 1 ตัว → ส่องไข่/แนบรูป/ชั่ง → บันทึก) -->
          <div class="zone-label d-flex align-center ga-2">
            <v-icon icon="mdi-crab" size="small" color="primary" />
            กำลังกรอกปูตัวที่ {{ intakeList.length + 1 }}
          </div>
          <v-row dense>
            <v-col cols="12">
              <v-select
                v-model="intakeCurrent.boxId"
                :items="intakeBoxItems"
                label="กล่องที่จะลงปูตัวนี้"
                variant="outlined"
                density="comfortable"
                prepend-inner-icon="mdi-grid"
              />
            </v-col>
            <v-col cols="6">
              <v-text-field v-model.number="intakeCurrent.weightG" type="number" label="น้ำหนัก" variant="outlined" density="comfortable" prepend-inner-icon="mdi-scale" suffix="ก." autofocus />
            </v-col>
            <v-col cols="6">
              <v-text-field
                v-model.number="intakeCurrent.firmnessPct"
                type="number"
                :label="intakeDefaults.type === 'EGG' ? 'ไข่ %' : 'ความแน่นเนื้อ %'"
                variant="outlined"
                density="comfortable"
                :prepend-inner-icon="intakeDefaults.type === 'EGG' ? 'mdi-egg' : 'mdi-podium'"
                suffix="%"
                :hint="aiFilledHint(intakeCurrent, intakeCurrent.firmnessPct)"
                persistent-hint
              />
            </v-col>
          </v-row>

          <!-- สีเคเบิ้ลไทล์ -->
          <div class="text-caption text-medium-emphasis mb-1">สีเคเบิ้ลไทล์ (ถ้ามี)</div>
          <div class="d-flex flex-wrap ga-2 align-center mb-2">
            <button
              v-for="col in CABLE_COLORS"
              :key="col.hex"
              type="button"
              class="tie-swatch"
              :class="{ 'tie-selected': intakeCurrent.cableTieColor === col.hex }"
              :style="{ background: col.hex }"
              :title="col.name"
              @click="intakeCurrent.cableTieColor = col.hex"
            />
            <v-btn v-if="intakeCurrent.cableTieColor" size="x-small" variant="text" prepend-icon="mdi-close" @click="intakeCurrent.cableTieColor = null">
              ไม่ระบุสี
            </v-btn>
          </div>

          <!-- แนบรูปส่องไข่ -->
          <div class="d-flex align-center ga-3 flex-wrap mb-1">
            <div v-if="intakeCurrent.measureImageUrl" class="measure-img-wrap">
              <img :src="intakeCurrent.measureImageUrl" class="measure-img zoomable" @click.stop="openZoom(intakeCurrent.measureImageUrl)" />
              <v-btn icon="mdi-close" size="x-small" color="error" variant="flat" class="measure-img-x" @click.stop="clearIntakeImage" />
            </div>
            <div v-else class="measure-img-wrap measure-img-empty">
              <v-icon icon="mdi-image-outline" color="grey" />
            </div>
            <div class="d-flex flex-column ga-1" style="min-width: 200px; flex: 1">
              <v-file-input
                accept="image/*"
                label="แนบรูปส่องไข่/ตัวปู"
                variant="outlined"
                density="compact"
                hide-details
                prepend-icon="mdi-camera"
                :loading="imgUploading"
                :disabled="imgUploading"
                @update:model-value="onPickIntakeImage($event)"
              />
            </div>
          </div>
          <EggAiChip
            :state="intakeCurrent.eggAi"
            :pct="intakeCurrent.firmnessPct"
            @apply="intakeCurrent.firmnessPct = $event"
            @retry="retryIntakeEggAi"
          />

          <!-- ข้อ 6: กันบันทึกระหว่างรูปยังอัปโหลดไม่เสร็จ -->
          <v-btn
            block
            color="primary"
            variant="flat"
            size="large"
            class="mt-2"
            prepend-icon="mdi-check-bold"
            :loading="intakeSavingCrab"
            :disabled="imgUploading || intakeEggAiPending"
            @click="saveIntakeCrab"
          >
            {{ imgUploading ? 'กำลังอัปโหลดรูป…' : intakeEggAiPending ? 'AI กำลังดูไข่… (พิมพ์ % เองเพื่อข้าม)' : 'บันทึกปูตัวนี้ & หยิบตัวถัดไป' }}
          </v-btn>

          <!-- รายการปูที่บันทึกไปแล้วในล็อตนี้ -->
          <template v-if="intakeList.length">
            <v-divider class="my-3" />
            <div class="zone-label">ปูที่รับเข้าล็อตนี้แล้ว ({{ intakeList.length }})</div>
            <v-table density="compact" class="intake-list-table">
              <thead>
                <tr><th>#</th><th>กล่อง</th><th class="text-right">น้ำหนัก</th><th>%</th><th>รูป</th><th></th></tr>
              </thead>
              <tbody>
                <tr v-for="(c, idx) in intakeList" :key="c.id">
                  <td>{{ idx + 1 }}</td>
                  <td>{{ c.boxCode }}</td>
                  <td class="text-right">{{ c.weightG ?? '—' }} ก.</td>
                  <td>{{ c.firmnessPct != null ? c.firmnessPct + '%' : '—' }}</td>
                  <td><v-icon :icon="c.hasImage ? 'mdi-image-check' : 'mdi-image-off'" size="small" :color="c.hasImage ? 'success' : 'grey'" /></td>
                  <td><v-btn icon="mdi-delete" size="x-small" variant="text" color="error" @click="removeIntakeCrab(idx)" /></td>
                </tr>
              </tbody>
            </v-table>

            <!-- คิดต้นทุนทีหลัง — พรีวิวการแบ่งราคาตามน้ำหนัก (กรอกราคารวมด้านบน) -->
            <v-divider class="my-3" />
            <div class="zone-label d-flex align-center ga-2">
              <v-icon icon="mdi-cash-multiple" size="small" color="amber-darken-2" />
              การแบ่งราคาตามน้ำหนัก
              <span v-if="(intakeTotalCost ?? 0) <= 0" class="text-caption text-medium-emphasis font-weight-regular">
                — กรอก "ราคารวมทั้งล็อต" ด้านบนเพื่อดูตัวอย่าง
              </span>
            </div>
            <v-table v-if="(intakeTotalCost ?? 0) > 0" density="compact" class="mt-2">
              <thead>
                <tr><th>#</th><th>กล่อง</th><th class="text-right">น้ำหนัก</th><th class="text-right">ต้นทุนที่คิด</th></tr>
              </thead>
              <tbody>
                <tr v-for="(a, idx) in intakeAllocations" :key="a.id">
                  <td>{{ idx + 1 }}</td>
                  <td>{{ a.boxCode }}</td>
                  <td class="text-right">{{ a.weightG ?? '—' }} ก.</td>
                  <td class="text-right">{{ baht(a.price) }}</td>
                </tr>
              </tbody>
            </v-table>
          </template>
        </v-card-text>
        <v-divider />
        <v-card-actions class="crab-dialog-actions">
          <v-spacer />
          <v-btn variant="text" @click="intakeDialog = false">ปิด</v-btn>
          <v-btn color="success" variant="flat" prepend-icon="mdi-check-all" :loading="intakeFinishing" @click="finishIntake">
            จบล็อต<template v-if="intakeList.length"> ({{ intakeList.length }} ตัว)</template>
          </v-btn>
        </v-card-actions>
      </v-card>
    </v-dialog>

    <!-- ════════ dialog จัดล็อตย้อนหลัง (ข้อ 4.3) ════════ -->
    <v-dialog
      v-model="retroDialog"
      :fullscreen="mobile"
      :max-width="mobile ? undefined : 660"
      :scroll-strategy="mobile ? 'none' : 'block'"
      scrollable
    >
      <v-card class="d-flex flex-column">
        <v-card-title class="d-flex align-center ga-2">
          <v-icon icon="mdi-package-variant-closed" />
          <span>จัดล็อตย้อนหลัง</span>
          <v-chip v-if="retroSelected.size" size="small" color="primary" variant="flat">เลือก {{ retroSelected.size }} ตัว</v-chip>
          <v-spacer />
          <v-btn icon="mdi-close" size="small" variant="text" @click="retroDialog = false" />
        </v-card-title>
        <v-divider />
        <v-card-text class="flex-grow-1">
          <v-alert type="info" variant="tonal" density="compact" class="mb-3">
            ใช้กับปูที่บันทึกเข้ากล่องไปแล้วแต่ยังไม่ได้ใส่ราคา — เลือกปูที่มาจากล็อตเดียวกัน กรอกผู้ขาย/วันที่/ราคารวม
            แล้วระบบจะแบ่งราคาให้แต่ละตัวตามน้ำหนัก และจัดเป็นล็อตเดียวกันในหน้ารายงาน
          </v-alert>
          <div class="zone-label">ข้อมูลล็อต</div>
          <v-row dense>
            <v-col cols="12" sm="6">
              <v-select v-model="retroSellerId" :items="sellerItems" label="ผู้ขาย" variant="outlined" density="comfortable" prepend-inner-icon="mdi-account-tie" clearable />
            </v-col>
            <v-col cols="6" sm="3">
              <v-text-field v-model="retroDate" type="date" label="วันที่ซื้อ" variant="outlined" density="comfortable" prepend-inner-icon="mdi-calendar" clearable />
            </v-col>
            <v-col cols="6" sm="3">
              <v-text-field
                v-model.number="retroTotal"
                type="number"
                label="ราคารวมล็อต"
                variant="outlined"
                density="comfortable"
                prefix="฿"
                prepend-inner-icon="mdi-cash-multiple"
                hint="เว้นว่าง = จัดล็อตอย่างเดียว ไม่ตั้งราคา"
                persistent-hint
              />
            </v-col>
          </v-row>

          <div class="zone-head mt-2">
            <span class="zone-label">เลือกปูที่อยู่ในล็อตนี้</span>
            <v-spacer />
            <v-btn size="x-small" variant="text" prepend-icon="mdi-cash-remove" @click="retroSelectNoPrice">เลือกที่ยังไม่มีราคา</v-btn>
            <v-btn size="x-small" variant="text" prepend-icon="mdi-close" @click="retroClear">ล้าง</v-btn>
          </div>
          <v-table density="compact" class="retro-table">
            <thead>
              <tr>
                <th></th><th>กล่อง</th><th>รหัส</th>
                <th class="text-right">น้ำหนัก</th><th class="text-right">ราคาเดิม</th><th class="text-right">ราคาที่จะคิด</th>
              </tr>
            </thead>
            <tbody>
              <tr
                v-for="c in retroCandidates"
                :key="c.id"
                :class="{ 'retro-picked': retroSelected.has(c.id) }"
                style="cursor: pointer"
                @click="toggleRetro(c.id)"
              >
                <td><v-checkbox-btn :model-value="retroSelected.has(c.id)" density="compact" hide-details @click.stop="toggleRetro(c.id)" /></td>
                <td>{{ c.boxCode }}</td>
                <td>{{ c.code || '—' }}</td>
                <td class="text-right">{{ c.weightG ?? '—' }} ก.</td>
                <td class="text-right">{{ c.purchasePrice != null ? baht(c.purchasePrice) : '—' }}</td>
                <td class="text-right font-weight-medium">{{ retroPriceFor(c.id) }}</td>
              </tr>
              <tr v-if="!retroCandidates.length">
                <td colspan="6" class="text-center text-medium-emphasis py-4">ไม่มีปูที่เลี้ยงอยู่</td>
              </tr>
            </tbody>
          </v-table>
        </v-card-text>
        <v-divider />
        <v-card-actions class="crab-dialog-actions">
          <v-spacer />
          <v-btn variant="text" @click="retroDialog = false">ยกเลิก</v-btn>
          <v-btn
            color="primary"
            variant="flat"
            prepend-icon="mdi-check-all"
            :loading="retroSaving"
            :disabled="retroSelected.size === 0"
            @click="saveRetro"
          >
            จัดเข้าล็อต ({{ retroSelected.size }})
          </v-btn>
        </v-card-actions>
      </v-card>
    </v-dialog>

    <!-- dialog สร้างระบบ -->
    <v-dialog v-model="sysDialog" :fullscreen="mobile" :max-width="mobile ? undefined : 460">
      <v-card>
        <v-card-title>สร้างระบบปูใหม่</v-card-title>
        <v-card-text>
          <v-text-field v-model="sysForm.name" label="ชื่อระบบ (เช่น ระบบข้างบ้าน)" variant="outlined" density="comfortable" prepend-inner-icon="mdi-fishbowl-outline" />
          <v-text-field v-model.number="sysForm.waterVolumeL" type="number" label="ปริมาตรน้ำ (ลิตร)" variant="outlined" density="comfortable" suffix="L" prepend-inner-icon="mdi-water" />
          <v-text-field
            v-model="sysForm.notifyEmail"
            type="email"
            label="อีเมลแจ้งเตือนของระบบนี้ (ไม่บังคับ)"
            hint="เว้นว่าง = ใช้อีเมลเจ้าของระบบ"
            persistent-hint
            variant="outlined"
            density="comfortable"
            prepend-inner-icon="mdi-email-alert"
          />
          <div class="text-subtitle-2 mt-2 mb-1">ขนาดตารางกล่อง</div>
          <v-row dense>
            <v-col cols="6"><v-text-field v-model.number="sysForm.rows" type="number" label="แถว (A,B,C..)" variant="outlined" density="comfortable" min="1" max="26" prepend-inner-icon="mdi-table-row" /></v-col>
            <v-col cols="6"><v-text-field v-model.number="sysForm.cols" type="number" label="คอลัมน์ (1,2,3..)" variant="outlined" density="comfortable" min="1" max="50" prepend-inner-icon="mdi-table-column" /></v-col>
          </v-row>
          <v-alert type="info" variant="tonal" density="compact">
            จะสร้าง <strong>{{ sysBoxCount }}</strong> กล่อง:
            A1–A{{ sysForm.cols }} … {{ String.fromCharCode(64 + (sysForm.rows || 1)) }}{{ sysForm.cols }}
          </v-alert>
        </v-card-text>
        <v-card-actions>
          <v-spacer />
          <v-btn @click="sysDialog = false">ยกเลิก</v-btn>
          <v-btn color="primary" :loading="sysSaving" @click="createSystem">สร้างระบบ</v-btn>
        </v-card-actions>
      </v-card>
    </v-dialog>

    <!-- dialog ตั้งค่าระบบ -->
    <v-dialog v-model="settingsDialog" :fullscreen="mobile" :max-width="mobile ? undefined : 460">
      <v-card>
        <v-card-title>ตั้งค่าระบบ</v-card-title>
        <v-card-text>
          <v-text-field v-model="settingsForm.name" label="ชื่อระบบ" variant="outlined" density="comfortable" prepend-inner-icon="mdi-fishbowl-outline" />
          <v-text-field
            v-model="settingsForm.notifyEmail"
            type="email"
            label="อีเมลแจ้งเตือนของระบบนี้"
            hint="เว้นว่าง = ใช้อีเมลเจ้าของระบบ (ข้อ 4)"
            persistent-hint
            variant="outlined"
            density="comfortable"
            prepend-inner-icon="mdi-email-alert"
            clearable
          />
        </v-card-text>
        <v-card-actions>
          <v-spacer />
          <v-btn @click="settingsDialog = false">ยกเลิก</v-btn>
          <v-btn color="primary" :loading="settingsSaving" @click="saveSettings">บันทึก</v-btn>
        </v-card-actions>
      </v-card>
    </v-dialog>

    <!-- dialog เปรียบเทียบ before/after รายตัว (ข้อ 2) -->
    <v-dialog v-model="compareDialog" :fullscreen="mobile" :max-width="mobile ? undefined : 520">
      <v-card>
        <v-card-title class="d-flex align-center">
          <v-icon icon="mdi-compare" class="me-2" />
          <span>เปรียบเทียบพัฒนาการ</span>
          <v-spacer />
          <v-btn icon="mdi-close" size="small" variant="text" @click="compareDialog = false" />
        </v-card-title>
        <v-divider />
        <v-card-text>
          <CrabCompare :before="compareBefore" :after="compareAfter" :type="compareType" />
        </v-card-text>
      </v-card>
    </v-dialog>

    <!-- dialog แก้ไขรอบในประวัติ (ข้อ 1 — ตัวเลข/วันที่/รูป ย้อนหลัง ไม่สร้างรอบซ้ำ) -->
    <v-dialog v-model="editHistDialog" :fullscreen="mobile" :max-width="mobile ? undefined : 480">
      <v-card v-if="editHistForm">
        <v-card-title class="d-flex align-center">
          <v-icon icon="mdi-pencil" class="me-2" />
          <span>แก้ไขรอบวัด</span>
          <v-spacer />
          <v-btn icon="mdi-close" size="small" variant="text" @click="editHistDialog = false" />
        </v-card-title>
        <v-divider />
        <v-card-text>
          <v-alert type="info" variant="tonal" density="compact" class="mb-3">
            แก้ค่าของรอบนี้โดยตรง (ไม่สร้างรอบใหม่) — ถ้าเป็นรอบล่าสุด ค่าบนกล่องจะอัปเดตตาม
          </v-alert>
          <v-row dense>
            <v-col cols="6">
              <v-text-field v-model.number="editHistForm.weightG" type="number" label="น้ำหนัก (กรัม)" variant="outlined" density="comfortable" suffix="ก." prepend-inner-icon="mdi-scale" />
            </v-col>
            <v-col cols="6">
              <v-text-field
                v-model.number="editHistForm.currentFirmnessPct"
                type="number"
                :label="editHistForm.type === 'EGG' ? 'ไข่ %' : 'ความแน่นเนื้อ %'"
                variant="outlined"
                density="comfortable"
                suffix="%"
                :prepend-inner-icon="editHistForm.type === 'EGG' ? 'mdi-egg' : 'mdi-podium'"
              />
            </v-col>
            <v-col cols="12">
              <v-text-field v-model="editHistForm.lastCheckedAt" type="date" label="วันที่วัด/เช็ค" variant="outlined" density="comfortable" clearable prepend-inner-icon="mdi-calendar-check" />
            </v-col>
          </v-row>
          <!-- รูปของรอบนี้ -->
          <div class="d-flex align-center ga-3 flex-wrap mt-1">
            <div v-if="editHistForm.imageUrl" class="measure-img-wrap">
              <img :src="editHistForm.imageUrl" class="measure-img zoomable" @click.stop="openZoom(editHistForm.imageUrl)" />
              <v-btn icon="mdi-close" size="x-small" color="error" variant="flat" class="measure-img-x" @click.stop="removeEditHistImage" />
            </div>
            <div v-else class="measure-img-wrap measure-img-empty">
              <v-icon icon="mdi-image-outline" color="grey" />
            </div>
            <v-file-input
              accept="image/*"
              label="เปลี่ยน/แนบรูปของรอบนี้"
              variant="outlined"
              density="compact"
              hide-details
              prepend-icon="mdi-camera"
              :loading="editHistUploading"
              :disabled="editHistUploading"
              style="min-width: 200px"
              @update:model-value="onEditHistImage($event)"
            />
          </div>
        </v-card-text>
        <v-divider />
        <v-card-actions>
          <v-spacer />
          <v-btn variant="text" @click="editHistDialog = false">ยกเลิก</v-btn>
          <!-- ข้อ 6: กันบันทึกระหว่างรูปยังอัปโหลดไม่เสร็จ -->
          <v-btn color="primary" variant="flat" :loading="editHistSaving" :disabled="editHistUploading" @click="saveEditHist">บันทึกการแก้ไข</v-btn>
        </v-card-actions>
      </v-card>
    </v-dialog>

    <!-- confirm dialog กลาง (ข้อ 1.9 — มือถือกด confirm ได้) -->
    <v-dialog v-model="confirmState.show" max-width="420" persistent>
      <v-card>
        <v-card-title>{{ confirmState.title }}</v-card-title>
        <v-card-text>{{ confirmState.message }}</v-card-text>
        <v-card-actions>
          <v-spacer />
          <v-btn variant="text" @click="answerConfirm(false)">ยกเลิก</v-btn>
          <v-btn color="error" variant="flat" @click="answerConfirm(true)">ยืนยัน</v-btn>
        </v-card-actions>
      </v-card>
    </v-dialog>

    <!-- ════ แผนให้อาหาร + ตัวนับกลางจอ + พลุฉลอง (ข้อ 2.2 / 2.4 / 2.5) ════ -->
    <FeedingPlanDialog
      v-model="planDialog"
      :system-id="activeId"
      :plan="feedingPlan"
      @saved="(p) => { feedingPlan = p; loadFeeding() }"
    />
    <FeedingQuestHud
      v-if="feedingRound"
      :recorded="feedingRound.recorded"
      :total="feedingRound.total"
      :by-name="hudBy"
    />
    <FeedingCelebration v-model="celebrateShow" :round="celebrateRound" />
    <FeedingFoodDialog v-model="foodDialog" :saving="foodSaving" :grams="feedingRound?.foodGrams" @pick="onFoodPicked" />
    <FeedingQuickSheet
      v-model="feedSheet"
      :box-label="feedSheetBox?.label || feedSheetBox?.code || ''"
      :food="feedingRound?.foodType ?? null"
      :crabs="feedSheetCrabs"
      @set="onSheetSet"
      @set-all="onSheetSetAll"
      @clear="onSheetClear"
      @detail="onSheetDetail"
    />
  </div>
</template>

<style scoped>
.box-grid-card {
  overflow-x: auto;
  padding: 12px 12px 12px 0;
}
.box-grid-card.no-select {
  user-select: none;
  -webkit-user-select: none;
}
.box-row {
  display: flex;
  gap: 8px;
  align-items: center;
  width: max-content;
}
.row-label {
  flex: 0 0 34px;
  padding: 0 8px;
  box-sizing: border-box;
  text-align: center;
  position: sticky;
  left: 0;
  z-index: 2;
  background: rgb(var(--v-theme-surface));
  align-self: stretch;
  display: flex;
  align-items: center;
  justify-content: center;
  box-shadow: 4px 0 6px -2px rgba(0, 0, 0, 0.12);
}
/* ข้อ 1.3: กล่องขนาดเดิม (ไม่ขยาย) — %ไข่โชว์ได้เพราะแยก span + เอา "ขีด"/จุดออก */
.box-cell {
  position: relative;
  width: 108px;
  min-height: 74px;
  flex-shrink: 0;
  border-radius: 10px;
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: flex-start;
  gap: 2px;
  padding: 5px 4px;
  cursor: pointer;
  transition: transform 0.08s ease, box-shadow 0.08s ease, opacity 0.12s ease;
  border: none;
}
.box-dim {
  opacity: 0.32;
}
.box-lock {
  position: absolute;
  top: 3px;
  right: 4px;
  opacity: 0.9;
}
.box-crabs {
  display: flex;
  flex-direction: column;
  gap: 1px;
  width: 100%;
  align-items: stretch;
  margin-top: 1px;
  position: relative; /* ให้แถวปูอยู่เหนือปูอนิเมชัน (ข้อ 5) */
  z-index: 1;
}
/* ═══ ข้อ 5: ปูขยับได้ในกล่อง (ตกแต่ง, ไม่รับ pointer) ═══ */
.crab-anim {
  position: absolute;
  bottom: 1px;
  right: 2px;
  width: 20px;
  height: 14px;
  z-index: 0;
  opacity: 0.55;
  pointer-events: none;
  animation: crab-scuttle 3.2s ease-in-out infinite;
  animation-delay: var(--crab-delay, 0s);
}
.crab-svg {
  width: 100%;
  height: 100%;
  overflow: visible;
}
.crab-body,
.crab-claw {
  fill: var(--crab-color, #90a4ae);
}
.crab-eye {
  fill: #fff;
}
.crab-legs line {
  stroke: var(--crab-color, #90a4ae);
  stroke-width: 1.4;
  stroke-linecap: round;
  transform-origin: center;
  animation: crab-legwiggle 0.6s ease-in-out infinite;
  animation-delay: var(--crab-delay, 0s);
}
.crab-claw {
  transform-origin: 14px 11px;
  animation: crab-clawwave 1.6s ease-in-out infinite;
  animation-delay: var(--crab-delay, 0s);
}
.crab-claw-r {
  animation-delay: calc(var(--crab-delay, 0s) - 0.8s);
}
@keyframes crab-scuttle {
  0%,
  100% {
    transform: translateX(0) rotate(0deg);
  }
  25% {
    transform: translateX(-9px) rotate(-4deg);
  }
  50% {
    transform: translateX(-13px) rotate(0deg);
  }
  75% {
    transform: translateX(-6px) rotate(4deg);
  }
}
@keyframes crab-legwiggle {
  0%,
  100% {
    transform: rotate(-6deg);
  }
  50% {
    transform: rotate(6deg);
  }
}
@keyframes crab-clawwave {
  0%,
  100% {
    transform: rotate(-8deg);
  }
  50% {
    transform: rotate(8deg);
  }
}
@media (prefers-reduced-motion: reduce) {
  .crab-anim,
  .crab-legs line,
  .crab-claw {
    animation: none;
  }
}
/* แถวปู 1 ตัว = 2 บรรทัดย่อย ชิดซ้าย (ข้อ 3.4 เลขไม่ถูกบีบ, ข้อ 3.5 ชิดซ้าย) */
.crab-row {
  display: flex;
  flex-direction: column;
  align-items: flex-start;
  font-size: 0.6rem;
  line-height: 1.25;
  padding: 1px 2px;
}
.crab-line {
  display: flex;
  align-items: center;
  justify-content: flex-start;
  gap: 3px;
  max-width: 100%;
}
.crab-line-badges {
  flex-wrap: wrap;
  gap: 2px;
  margin-top: 1px;
}
.crab-dot {
  flex: 0 0 auto;
  width: 9px;
  height: 9px;
  border-radius: 50%;
  border: 1px solid rgba(255, 255, 255, 0.6);
  box-shadow: 0 0 0 0.5px rgba(0, 0, 0, 0.25);
}
/* ไซส์ (ขีด) — ชิดซ้าย ไม่ยืด/ไม่ถูกตัด (แก้ข้อ 3.4 "1..") */
.crab-size {
  flex: 0 0 auto;
  white-space: nowrap;
  font-weight: 600;
  opacity: 0.95;
}
/* %ไข่/แน่น — ห้ามถูกตัด */
.crab-pct {
  flex: 0 0 auto;
  white-space: nowrap;
  font-weight: 700;
}
/* ป้ายสถานะบนกล่อง (ข้อ 3.3) — พื้นทึบ ตัวอักษรสั้น คอนทราสต์ชัด */
.crab-badge {
  flex: 0 0 auto;
  font-size: 0.52rem;
  font-weight: 700;
  line-height: 1.15;
  padding: 0 3px;
  border-radius: 4px;
  white-space: nowrap;
}
.cb-reserved {
  background: #7e57c2;
  color: #fff;
}
.cb-ready {
  background: #43a047;
  color: #fff;
}
.cb-nofish {
  background: #ffcdd2;
  color: #b71c1c;
}
.cb-noshell {
  background: #ffe0b2;
  color: #e65100;
}
.cb-loweat {
  background: #fff9c4;
  color: #f57f17;
}
.cb-eatok {
  background: rgba(255, 255, 255, 0.9);
  color: #2e7d32;
}
.cb-note {
  background: rgba(255, 255, 255, 0.9);
  color: #37474f;
}
.cb-fed {
  background: #26a69a;
  color: #fff;
}
/* ผลการกินรอบนี้ (Phase 24) — เขียว/ส้ม/แดง อ่านจากไกลได้ตอนเดินไล่กล่อง */
.cb-res-ATE {
  background: #43a047;
  color: #fff;
}
.cb-res-LITTLE {
  background: #fb8c00;
  color: #fff;
}
.cb-res-NONE {
  background: #e53935;
  color: #fff;
}
.grams-field {
  max-width: 130px;
}
/* ปูที่ถูกจอง (ข้อ 3.1) — ขอบซ้ายม่วงบอกทั้งแถว */
.crab-reserved {
  border-left: 3px solid #7e57c2;
  padding-left: 3px;
  border-radius: 3px;
}
/* ปูที่บันทึกการกินรอบนี้แล้ว → หรี่ลงนิด ให้ตัวที่ยังไม่บันทึกเด่นกว่า (ข้อ 2.7) */
.crab-fed {
  opacity: 0.55;
}

/* ── ข้อ 2.7: ป้ายเตือน "ยังไม่บันทึกการกิน" บนกล่อง ── */
.box-feed-due {
  outline: 2px solid #26a69a;
  outline-offset: -2px;
}
.box-feed-badge {
  position: absolute;
  top: -6px;
  right: -4px;
  font-size: 0.72rem;
  line-height: 1;
  padding: 3px 4px;
  border-radius: 50%;
  background: #26a69a;
  box-shadow: 0 0 0 2px rgba(255, 255, 255, 0.85);
  animation: feed-badge-pulse 1.6s ease-in-out infinite;
  z-index: 2;
}
@keyframes feed-badge-pulse {
  0%,
  100% {
    transform: scale(1);
  }
  50% {
    transform: scale(1.22);
  }
}

/* ── ข้อ 2.3: หลอดพลัง (การกินเฉลี่ย 5 รอบล่าสุด) ── */
.energy-row {
  display: flex;
  align-items: center;
  gap: 3px;
  width: 100%;
}
.energy-track {
  flex: 1 1 auto;
  height: 9px;
  border-radius: 5px;
  background: rgba(0, 0, 0, 0.22);
  overflow: hidden;
  min-width: 0;
}
.energy-fill {
  display: block;
  height: 100%;
  border-radius: 5px;
  transition: width 0.35s ease;
}
/* ยังไม่มีข้อมูลการกิน = ลายทางเทา (ต่างจาก "กินน้อย" ชัดเจน) */
.energy-empty {
  display: block;
  height: 100%;
  background: repeating-linear-gradient(45deg, rgba(255, 255, 255, 0.32) 0 4px, transparent 4px 8px);
}
.energy-num {
  flex: 0 0 auto;
  font-size: 0.55rem;
  font-weight: 700;
  white-space: nowrap;
}

/* กล่องบันทึกการกินรายตัวใน popup (ข้อ 2.4) */
.feed-record-box {
  display: flex;
  flex-direction: column;
  gap: 4px;
  padding: 8px;
  border-radius: 10px;
  border: 1px dashed #26a69a;
  background: rgba(38, 166, 154, 0.08);
}
.crab-more {
  font-size: 0.6rem;
  opacity: 0.85;
  text-align: center;
}
.tie-swatch {
  width: 26px;
  height: 26px;
  border-radius: 50%;
  border: 2px solid rgba(0, 0, 0, 0.15);
  cursor: pointer;
  padding: 0;
}
.tie-selected {
  outline: 3px solid #1565c0;
  outline-offset: 1px;
}
.box-cell:hover {
  transform: translateY(-2px);
  box-shadow: 0 4px 10px rgba(0, 0, 0, 0.18);
}
.box-code {
  font-weight: 700;
  font-size: 0.9rem;
}
.box-code.box-named {
  font-size: 0.78rem;
  line-height: 1.15;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
  max-width: 100%;
}
.box-empty {
  background: #e0e0e0;
  color: #9e9e9e;
}
.box-occupied {
  background: #1565c0;
  color: #fff;
}
.box-selected {
  outline: 3px solid #ff9800;
  outline-offset: 1px;
}
/* กล่องต้นทางของปูที่กำลังคัดลอก/ย้าย — เส้นประ ให้รู้ว่าปูมาจากกล่องนี้ */
.box-source {
  outline: 2px dashed #ffffff;
  outline-offset: -4px;
}
/* ไฮไลต์กล่องที่เพิ่งกด (ข้อ 2) — คนละสีกับโหมดเลือกล็อต (ส้ม) */
.box-recent {
  outline: 3px solid #ffca28;
  outline-offset: 2px;
  box-shadow: 0 0 0 3px rgba(255, 193, 7, 0.35), 0 4px 10px rgba(0, 0, 0, 0.2);
}
/* ป้ายถึงกำหนดเช็ค (ข้อ 3) — มุมซ้ายบน */
.box-due {
  position: absolute;
  top: 3px;
  left: 4px;
  color: #ffca28;
  filter: drop-shadow(0 0 1px rgba(0, 0, 0, 0.5));
}
/* อายุการเลี้ยง (ข้อ 3) */
.crab-age {
  flex: 0 0 auto;
  font-size: 0.58rem;
  opacity: 0.85;
  font-weight: 600;
}
.crab-feed {
  flex: 0 0 auto;
  opacity: 0.85;
}
/* ปูถึงกำหนดเช็ค → เน้นแถว */
.crab-due .crab-age {
  color: #ffd54f;
  opacity: 1;
}
.crab-due .crab-info {
  font-weight: 700;
}
/* แบ่งโซนในฟอร์มปูให้ชัด (ข้อ 1.6.4) */
.zone-label {
  font-size: 0.72rem;
  font-weight: 700;
  text-transform: uppercase;
  letter-spacing: 0.4px;
  opacity: 0.6;
  margin: 10px 0 4px;
}
/* แถวที่ถูกเลือกในตารางจัดล็อตย้อนหลัง (ข้อ 4.3) */
.retro-table :deep(tr.retro-picked) > td {
  background: color-mix(in srgb, rgb(var(--v-theme-surface)) 84%, rgb(var(--v-theme-primary)));
}
/* หัวโซน + ปุ่มประวัติ (ข้อ 8) */
.zone-head {
  display: flex;
  align-items: center;
  gap: 4px;
  margin: 10px 0 2px;
}
.zone-head .zone-label {
  margin: 0;
}
.zone-hist-card {
  max-width: 320px;
  max-height: 320px;
  overflow-y: auto;
}
.zone-hist-row {
  display: flex;
  align-items: center;
  gap: 6px;
  padding: 4px 6px;
  border-top: 1px solid rgba(128, 128, 128, 0.18);
}
.zone-hist-row:first-of-type {
  border-top: none;
}
.zone-hist-main {
  flex: 1 1 auto;
  min-width: 0;
}
/* ปุ่มบันทึกอยู่ล่างสุด ไม่เลื่อน (ข้อ 1.6.3) — เป็น flex item ที่ไม่หด */
.crab-dialog-actions {
  flex: 0 0 auto;
  background: rgb(var(--v-theme-surface));
  padding: 10px 16px;
}
/* ── ข้อ 2: จัด layout dialog ปูให้แท็บไม่ถูกบีบ ── */
.crab-dialog-card {
  display: flex;
  flex-direction: column;
  /* iOS: ตัด delay double-tap zoom → แตะปุ่มติดทันที (จังหวะจับปูต้องไว) */
  touch-action: manipulation;
}
.crab-dialog-card:not(.is-mobile) {
  max-height: 90vh;
}
.crab-dialog-card.is-mobile {
  height: 100%;
  max-height: 100%;
}
.crab-tabs {
  flex: 0 0 auto;
}
/* พื้นที่เนื้อหาเลื่อนได้ ส่วนหัว(แท็บ)/ท้าย(ปุ่ม)อยู่กับที่ */
.crab-dialog-body {
  flex: 1 1 auto;
  min-height: 0;
  overflow-y: auto;
  /* scroll-strategy=none บนมือถือ → กัน scroll ทะลุไปหน้าหลังด้วย CSS แทน body lock */
  overscroll-behavior: contain;
  -webkit-overflow-scrolling: touch;
}
/* ข้อ 3: แถว chip กรองเลื่อนแนวนอนได้ (มือถือไม่ตกบรรทัด) */
.chip-scroll {
  flex-wrap: nowrap;
  overflow-x: auto;
  -webkit-overflow-scrolling: touch;
  scrollbar-width: none;
}
.chip-scroll::-webkit-scrollbar {
  display: none;
}
.chip-scroll > * {
  flex: 0 0 auto;
}
/* รูปรอบวัด (ข้อ 1) */
.measure-img-wrap {
  position: relative;
  width: 84px;
  height: 84px;
  border-radius: 10px;
  overflow: hidden;
  flex: 0 0 auto;
  border: 1px solid rgba(128, 128, 128, 0.25);
}
.measure-img {
  width: 100%;
  height: 100%;
  object-fit: cover;
}
.measure-img-empty {
  display: flex;
  align-items: center;
  justify-content: center;
  background: rgba(128, 128, 128, 0.12);
}
.measure-img-x {
  position: absolute;
  top: 2px;
  right: 2px;
}
.measure-img-tag {
  position: absolute;
  left: 0;
  bottom: 0;
  right: 0;
  font-size: 0.6rem;
  text-align: center;
  background: rgba(0, 0, 0, 0.55);
  color: #fff;
  padding: 1px 0;
}
/* thumbnail ในแถวประวัติ */
.zone-hist-thumb {
  width: 40px;
  height: 40px;
  border-radius: 6px;
  object-fit: cover;
  flex: 0 0 auto;
}
/* รูปที่กดขยายได้ (ข้อ 1) */
.zoomable {
  cursor: zoom-in;
}
</style>
