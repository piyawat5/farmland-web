<script setup lang="ts">
import { computed, nextTick, onMounted, ref, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { useToast } from 'primevue/usetoast'
import { api, errorMessage } from '@/api'
import type { BoxSide, CrabBox, EatResult, GridCrab, SaleDetail } from '@/api/types'
import FeedingBar from '@/components/feed/FeedingBar.vue'
import WaterStatusBar from '@/components/water/WaterStatusBar.vue'
import RoundEditDialog from '@/components/feed/RoundEditDialog.vue'
import VoiceFeedMode from '@/components/feed/VoiceFeedMode.vue'
import type { FeedMark, SellMark } from '@/components/farm/CrabGrid.vue'
import SellBar from '@/components/sale/SellBar.vue'
import SaleDialog, { type SaleDraft } from '@/components/sale/SaleDialog.vue'
import AttentionMark from '@/components/AttentionMark.vue'
import ScrollHint from '@/components/ScrollHint.vue'
import AddCrabDialog from '@/components/farm/AddCrabDialog.vue'
import CrabDialog from '@/components/farm/CrabDialog.vue'
import CrabGrid from '@/components/farm/CrabGrid.vue'
import IntakeDialog from '@/components/farm/IntakeDialog.vue'
import LayoutIcon from '@/components/farm/LayoutIcon.vue'
import LotsDialog from '@/components/farm/LotsDialog.vue'
import TipCards from '@/components/learn/TipCards.vue'
import { useAttentionStore } from '@/stores/attention'
import { useAuthStore } from '@/stores/auth'
import { useFarmStore } from '@/stores/farm'
import { useFeedingStore } from '@/stores/feeding'
import { useTipsStore } from '@/stores/tips'
import { CRAB_TYPES, boxLabel, crabTypeOf, isCheckDue, layoutOf, rowOfCode, rowRange } from '@/lib/farm'
import { fmtPieces, itemName, nextResult, resultOf, speakFood, type TapMode, type VoiceStop } from '@/lib/feed'
import { fmtWeight } from '@/lib/format'
import { fmtKg, isFree, matchesFilter, type SaleLine, type SellFilter } from '@/lib/sale'

// ════════════════════════════════════════════════════════════════════
//  หน้ากล่องปู (ข้อ 4.6) — หน้าที่ผู้ใช้เปิดบ่อยที่สุด
//  ปุ่มหลัก: ➕ รับปูเข้า · 📦 ล็อตปู (⚠ ถ้ามีล็อตยังไม่ใส่ราคา)
//  แตะกล่อง: ว่าง → เพิ่มปู · 1 ตัว → ป๊อปอัปปู · หลายตัว → เลือกตัว
//  แถบให้อาหาร (P4): ตอนรอบเปิด แตะกล่อง = บันทึกการกิน (กินหมด → ไม่กิน → กินน้อย) / เลือกกล่องแบ่งอาหาร
//  สถานะน้ำ (P5) · 💰 ขายปู (P6): ผังเข้าโหมดเลือก → ลูกค้า + ราคา → จองไว้/ขายแล้ว → ใบเสร็จมีรูป
// ════════════════════════════════════════════════════════════════════

const farm = useFarmStore()
const auth = useAuthStore()
const attention = useAttentionStore()
const route = useRoute()
const router = useRouter()
const toast = useToast()
const feeding = useFeedingStore()
const tips = useTipsStore()

const side = ref<BoxSide>('FRONT')
const intakeOpen = ref(false)
const lotsOpen = ref(false)
const focusLotId = ref<number | null>(null)
const focusLotEdit = ref(false)
const addBox = ref<CrabBox | null>(null)
const crabId = ref<number | null>(null)
const chooser = ref<{ box: CrabBox; crabs: GridCrab[] } | null>(null)

onMounted(async () => {
  await farm.ensureLoaded()
  // ผังที่จำไว้โชว์ก่อนได้ แต่ต้องโหลดใหม่เสมอ — หน้าอื่นเปลี่ยนปูได้ (เช่น ยกเลิกการขาย/ใส่ราคาล็อตจากหน้าบัญชี)
  if (!farm.grid || farm.grid.system.id !== farm.current?.id) await farm.loadGrid()
  else void farm.loadGrid()
  // มาจากหน้าแรก "ทำเลย"
  const action = route.query.action
  if (action === 'system') farm.openSystemDialog()
  else if (action === 'intake' && farm.current) intakeOpen.value = true
  else if (action === 'feed') {
    // มาจากแจ้งเตือน "ให้อาหารปู" / หน้าอาหาร → รอแถบให้อาหารโหลดก่อนค่อยเลื่อนไป (เดิมเลื่อนตอนแถบยังไม่ขึ้น = ไม่ไปไหน)
    await feeding.load()
    await nextTick()
    // ⚠️ querySelector('a, b') คืนตัวแรกตามลำดับในหน้า ไม่ใช่ตามลำดับ selector → หาการ์ดรอบก่อน (การ์ดรอยืนยันอยู่ข้างบน)
    const el = document.querySelector('.fd-feed.is-feed, .fd-feed.is-record') ?? document.querySelector('.fd-feed')
    if (el) {
      const topbar = document.querySelector('.layout-topbar')?.getBoundingClientRect().bottom ?? 0
      const target = () => el.getBoundingClientRect().top + window.scrollY - topbar - 8
      window.scrollTo({ top: target() })
      // ของข้างบน (แถบน้ำ / การ์ดรอยืนยัน) โหลดเสร็จทีหลังแล้วดันแถบลง → เลื่อนตามอีกครั้ง (ถ้าผู้ใช้ยังไม่ได้เลื่อนเอง)
      const y = window.scrollY
      setTimeout(() => {
        if (Math.abs(window.scrollY - y) < 4 && el.isConnected) window.scrollTo({ top: target(), behavior: 'smooth' })
      }, 700)
    }
  } else if (action === 'lots' && farm.current) {
    // มาจากงานแจ้งเตือน "ใส่ราคาล็อต" → กางล็อตนั้นให้เลย
    focusLotId.value = route.query.lot ? Number(route.query.lot) : null
    focusLotEdit.value = route.query.edit === '1' // จากประวัติปู "แก้ไขล็อต"
    lotsOpen.value = true
  } else if (action === 'sell' && farm.current) {
    startSell()
    // มาจากการ์ด "ปูพร้อมขาย" บนหน้าแรก → กรอง % ไว้ให้แล้ว
    const pct = Number(route.query.pct)
    if (pct) sellFilter.value = { type: null, minPct: pct }
  }
  // มาจากหน้าแรก / ประวัติปู → เปิดป๊อปอัปปูตัวนั้น
  const crabQ = Number(route.query.crab)
  if (crabQ) crabId.value = crabQ
  // มาจากหน้าบัญชี "เลือกปูบนผังใหม่" ให้ใบจอง
  const saleQ = Number(route.query.sale)
  if (saleQ) {
    try {
      await repick(await api.sales.get(saleQ))
    } catch (e) {
      toast.add({ severity: 'error', summary: errorMessage(e), life: 4000 })
    }
  }
  if (action || saleQ || crabQ) router.replace({ query: {} })
})

watch(
  () => farm.current?.id,
  () => (side.value = 'FRONT'),
)

// การ์ดแนะนำ (L3 + L5): โหลดใหม่เมื่อผังโหลดใหม่ (สร้างระบบ · รับปูเข้า · เช็คปู · ปูตาย)
// และเมื่อรอบให้อาหารที่เปิดอยู่เปลี่ยน (ปิดรอบ = ตัวตรวจ "ไม่กิน" ดูรอบที่เพิ่งปิด)
watch(
  () => [farm.systems.length, farm.grid, tips.enabled, feeding.round?.id ?? 0],
  () => void tips.load(),
  { immediate: true },
)

const grid = computed(() => farm.grid)
const isDouble = computed(() => grid.value?.system.layout === 'CONDO_DOUBLE')
const sideBoxes = computed(() => (grid.value?.boxes ?? []).filter((b) => b.side === side.value))
/** ปุ่มสลับด้าน บอกช่วงแถวด้วย "ด้านหน้า A-D" / "ด้านหลัง E-H" (เดิม 2 ด้านหน้าตาเหมือนกันจนงง) */
const sideOptions = computed(() =>
  (['FRONT', 'BACK'] as const).map((v) => {
    const range = rowRange((grid.value?.boxes ?? []).filter((b) => b.side === v))
    return { value: v, label: `${v === 'FRONT' ? 'ด้านหน้า' : 'ด้านหลัง'}${range ? ` ${range}` : ''}` }
  }),
)
const crabsOnSide = (s: BoxSide) => (grid.value?.crabs ?? []).filter((c) => grid.value?.boxes.find((b) => b.id === c.boxId)?.side === s).length

const summary = computed(() => {
  const crabs = grid.value?.crabs ?? []
  return {
    total: crabs.length,
    byType: CRAB_TYPES.map((t) => ({ ...t, n: crabs.filter((c) => c.type === t.value).length })).filter((t) => t.n),
    due: crabs.filter((c) => isCheckDue(c, grid.value?.checkEveryDays ?? null)).length,
    weight: crabs.reduce((s, c) => s + (c.lastWeightG ?? 0), 0),
  }
})
const lotsMissing = computed(() => attention.items.find((i) => i.key === 'lot_cost_missing')?.count ?? 0)

// ── ให้อาหาร (P4) ──
const tapMode = ref<TapMode>('crab')
const picked = ref<Set<number>>(new Set())
const voiceMode = ref<InstanceType<typeof VoiceFeedMode> | null>(null)
const voiceKind = ref<'feed' | 'collect'>('feed')
const editRoundId = ref<number | null>(null)
onMounted(() => void feeding.load())
// ให้อาหารแล้ว = ช่วงบันทึกการกิน → แตะกล่องเพื่อบันทึกเลย · ไม่มีรอบ = กลับเป็นดูปู
// ขั้นให้อาหาร (ยังไม่กด "ให้อาหารครบแล้ว") ไม่มีโหมดบันทึกการกิน (คนที่ไม่เคยใช้งงว่ายังไม่ให้แล้วจะบันทึกอะไร)
watch(
  () => feeding.phase,
  (p) => {
    if (p === 'record') tapMode.value = 'record'
    else if (p === 'idle' || tapMode.value === 'record') tapMode.value = 'crab'
  },
  { immediate: true },
)
watch(
  () => farm.current?.id,
  () => (picked.value = new Set()),
)

const crabsIn = (boxId: number) => (grid.value?.crabs ?? []).filter((c) => c.boxId === boxId)
const RANK: Record<EatResult, number> = { ATE: 0, LITTLE: 1, NONE: 2 }
/** ผลการกินของกล่อง = ตัวที่แย่สุดในกล่อง */
function boxResult(boxId: number): EatResult {
  let worst: EatResult = 'ATE'
  for (const c of crabsIn(boxId)) {
    const r = feeding.entryByCrab.get(c.id)?.result ?? 'ATE'
    if (RANK[r] > RANK[worst]) worst = r
  }
  return worst
}

const feedMarks = computed<Map<number, FeedMark> | undefined>(() => {
  if (!feeding.round || tapMode.value === 'crab' || sellOn.value) return undefined
  const multiFood = feeding.roundFoods.length > 1 || tapMode.value === 'food'
  const m = new Map<number, FeedMark>()
  for (const b of grid.value?.boxes ?? []) {
    const cs = crabsIn(b.id)
    if (!cs.length) continue
    const e = feeding.entryByCrab.get(cs[0].id)
    m.set(b.id, {
      result: boxResult(b.id),
      food: multiFood ? (itemName(feeding.items, e?.itemId)?.emoji ?? undefined) : undefined,
      picked: picked.value.has(b.id),
    })
  }
  return m
})

const rowsWithCrabs = computed(() => {
  const rows = new Set<number>()
  for (const b of sideBoxes.value) if (crabsIn(b.id).length) rows.add(b.row)
  return [...rows].sort((a, b) => a - b).map((r) => rowOfCode(sideBoxes.value.find((b) => b.row === r)!.code))
})
function pickRow(letter: string) {
  const next = new Set(picked.value)
  for (const b of sideBoxes.value) if (rowOfCode(b.code) === letter && crabsIn(b.id).length) next.add(b.id)
  picked.value = next
}
async function applyFood(itemId: number) {
  const crabIds = [...picked.value].flatMap((id) => crabsIn(id).map((c) => c.id))
  try {
    await feeding.setFood(crabIds, itemId)
    toast.add({ severity: 'success', summary: `ให้${itemName(feeding.items, itemId)?.name} ${picked.value.size} กล่อง`, life: 2500 })
    picked.value = new Set()
  } catch (e) {
    toast.add({ severity: 'error', summary: errorMessage(e), life: 4000 })
  }
}

function setResult(crabIds: number[], result: EatResult) {
  feeding.setResult(crabIds, result)?.catch((e) => toast.add({ severity: 'error', summary: errorMessage(e), life: 4000 }))
}

/** จุดแวะของโหมดเสียง: กล่องที่มีปู เรียงตามผังจริง (ด้านหน้าก่อน แล้วด้านหลัง) */
const voiceStops = computed<VoiceStop[]>(() => {
  const boxes = [...(grid.value?.boxes ?? [])].sort(
    (a, b) => (a.side === b.side ? 0 : a.side === 'FRONT' ? -1 : 1) || a.row - b.row || a.col - b.col,
  )
  const out: VoiceStop[] = []
  for (const b of boxes) {
    const cs = crabsIn(b.id)
    if (!cs.length) continue
    const e = feeding.entryByCrab.get(cs[0].id)
    const it = itemName(feeding.items, e?.itemId)
    const qty = e ? fmtPieces(e.pieces, it?.unit) : ''
    const last = cs.map((c) => feeding.lastByCrab.get(c.id)).find((r) => r && r !== 'ATE')
    out.push({
      boxId: b.id,
      code: b.code,
      side: b.side,
      crabIds: cs.map((c) => c.id),
      crabNames: cs.map((c) => c.name),
      food: it ? `${it.emoji ?? ''} ${it.name} ${qty}`.trim() : qty,
      foodSpeak: it && e ? speakFood(it.name, e.pieces, it.unit) : '',
      note: last ? `รอบก่อน${resultOf(last).label}` : '',
      result: boxResult(b.id),
    })
  }
  return out
})
function openVoice(kind: 'feed' | 'collect') {
  voiceKind.value = kind
  voiceMode.value?.start(kind) // ต้องเรียกตรงๆ ในจังหวะแตะ (พูดประโยคแรกทันที) ไม่งั้นมือถือเงียบทั้งรอบ
}
async function onVoiceFinish() {
  try {
    if (voiceKind.value === 'feed') await feeding.fed()
    else await feeding.close()
    toast.add({ severity: 'success', summary: voiceKind.value === 'feed' ? 'บันทึกว่าให้อาหารแล้ว' : 'ปิดรอบให้อาหารแล้ว', life: 2500 })
  } catch (e) {
    toast.add({ severity: 'error', summary: errorMessage(e), life: 4000 })
  }
}

// ── ขายปู (P6) ──
const sellOn = ref(false)
const sellPicked = ref<Set<number>>(new Set())
const sellFilter = ref<SellFilter>({ type: null, minPct: null })
const editingSale = ref<{ id: number; no: number; customer: string | null } | null>(null)
const saleOpen = ref(false)
const saleDraft = ref<SaleDraft | null>(null)
const saleViewId = ref<number | null>(null)
const editingId = computed(() => editingSale.value?.id ?? null)

function startSell() {
  sellOn.value = true
  sellPicked.value = new Set()
  sellFilter.value = { type: null, minPct: null }
  editingSale.value = null
}
function stopSell() {
  sellPop.value?.hide()
  sellOn.value = false
  sellPicked.value = new Set()
  editingSale.value = null
}
watch(
  () => farm.current?.id,
  () => {
    if (!editingSale.value) sellPicked.value = new Set()
  },
)

const sellMarks = computed<Map<number, SellMark> | undefined>(() => {
  if (!sellOn.value) return undefined
  const m = new Map<number, SellMark>()
  for (const b of grid.value?.boxes ?? []) {
    const cs = crabsIn(b.id)
    if (!cs.length) continue
    const free = cs.filter((c) => isFree(c, editingId.value))
    const n = cs.filter((c) => sellPicked.value.has(c.id)).length
    const picked = n > 0
    m.set(b.id, { picked, dim: !picked && !free.some((c) => matchesFilter(c, sellFilter.value)), label: cs.length > 1 && picked ? `${n}/${cs.length}` : undefined })
  }
  return m
})
const pickedCrabs = computed(() => (grid.value?.crabs ?? []).filter((c) => sellPicked.value.has(c.id)))
const pickedWeight = computed(() => pickedCrabs.value.reduce((s, c) => s + (c.lastWeightG ?? 0), 0))

// กล่องที่มีปูหลายตัว: แตะ = ป๊อปโอเวอร์ชี้กล่องนั้น ติ๊กเลือกทีละตัว (เดิมติ๊กกล่อง = ได้ทุกตัวในกล่อง)
const sellPop = ref<{ show: (e: Event, target?: HTMLElement) => void; hide: () => void } | null>(null)
const sellBox = ref<{ box: CrabBox; crabs: GridCrab[] } | null>(null)
const sellPopOpen = ref(false)

function toggleSellBox(box: CrabBox, el?: HTMLElement) {
  const cs = crabsIn(box.id)
  const free = cs.filter((c) => isFree(c, editingId.value))
  if (!free.length) {
    const held = cs.find((c) => c.sale)?.sale
    toast.add({ severity: 'info', summary: `กล่องนี้จองไว้ให้${held?.customer ?? 'ลูกค้า'}แล้ว (ใบที่ ${held?.no})`, life: 3000 })
    return
  }
  if (cs.length > 1 && el) {
    // แตะกล่องเดิมซ้ำ = ปิด · แตะกล่องอื่น = ย้ายไปชี้กล่องนั้น (รอให้ตัวปิดเมื่อแตะนอกป๊อปโอเวอร์ทำงานก่อน)
    const same = sellPopOpen.value && sellBox.value?.box.id === box.id
    sellPop.value?.hide()
    if (same) return
    sellBox.value = { box, crabs: cs }
    setTimeout(() => sellPop.value?.show(new MouseEvent('click'), el), 0)
    return
  }
  const next = new Set(sellPicked.value)
  const allIn = free.every((c) => next.has(c.id))
  free.forEach((c) => (allIn ? next.delete(c.id) : next.add(c.id)))
  sellPicked.value = next
}
function toggleSellCrab(c: GridCrab) {
  if (!isFree(c, editingId.value)) return
  const next = new Set(sellPicked.value)
  if (next.has(c.id)) next.delete(c.id)
  else next.add(c.id)
  sellPicked.value = next
}
function toggleSellAll() {
  const free = (sellBox.value?.crabs ?? []).filter((c) => isFree(c, editingId.value))
  const next = new Set(sellPicked.value)
  const allIn = free.every((c) => next.has(c.id))
  free.forEach((c) => (allIn ? next.delete(c.id) : next.add(c.id)))
  sellPicked.value = next
}
function addPicks(ids: number[]) {
  sellPicked.value = new Set([...sellPicked.value, ...ids])
}
function selectMatching() {
  addPicks((grid.value?.crabs ?? []).filter((c) => isFree(c, editingId.value) && matchesFilter(c, sellFilter.value)).map((c) => c.id))
}
function toLine(c: GridCrab): SaleLine {
  const box = grid.value?.boxes.find((b) => b.id === c.boxId)
  return {
    crabId: c.id,
    name: c.name,
    place: box && grid.value ? boxLabel(grid.value.system.layout, box.side, box.code) : '',
    type: c.type,
    weightG: c.lastWeightG,
    pct: c.lastPct,
    photoUrl: c.lastPhotoUrl,
    lot: c.lot,
    price: null,
    manual: false,
  }
}
function sellNext() {
  if (!farm.current || !pickedCrabs.value.length) return
  saleViewId.value = null
  saleDraft.value = { systemId: farm.current.id, lines: pickedCrabs.value.map(toLine), editSaleId: editingId.value }
  saleOpen.value = true
}
function openSale(id: number) {
  crabId.value = null
  saleDraft.value = null
  saleViewId.value = id
  saleOpen.value = true
}
/** เลือกปูบนผังใหม่ให้ใบจองเดิม */
async function repick(s: SaleDetail) {
  if (s.status !== 'RESERVED') return
  if (farm.current?.id !== s.system.id) {
    farm.select(s.system.id, false)
    await farm.loadGrid()
  }
  sellOn.value = true
  sellFilter.value = { type: null, minPct: null }
  editingSale.value = { id: s.id, no: s.no, customer: s.customer?.name ?? null }
  sellPicked.value = new Set(s.items.map((i) => i.crabId))
}

function onPick(box: CrabBox, el?: HTMLElement) {
  if (sellOn.value) return toggleSellBox(box, el)
  const crabs = (grid.value?.crabs ?? []).filter((c) => c.boxId === box.id)
  if (feeding.round && crabs.length && tapMode.value === 'record') {
    setResult(
      crabs.map((c) => c.id),
      nextResult(boxResult(box.id)),
    )
    return
  }
  if (feeding.round && crabs.length && tapMode.value === 'food') {
    const next = new Set(picked.value)
    if (next.has(box.id)) next.delete(box.id)
    else next.add(box.id)
    picked.value = next
    return
  }
  if (!crabs.length) addBox.value = box
  else if (crabs.length === 1) crabId.value = crabs[0].id
  else chooser.value = { box, crabs }
}

/** edit = เปิดฟอร์มแก้ล็อตนั้นเลย (จากป๊อปอัปปู "แก้ไขล็อต") */
function openLots(lotId: number | null = null, edit = false) {
  focusLotId.value = lotId
  focusLotEdit.value = edit
  crabId.value = null
  lotsOpen.value = true
}

const place = (b: CrabBox) => (grid.value ? boxLabel(grid.value.system.layout, b.side, b.code) : b.code)
</script>

<template>
  <!-- ยังไม่มีระบบปู -->
  <div v-if="farm.loaded && !farm.current" class="card fd-empty">
    <div class="flex gap-3 justify-center flex-wrap">
      <LayoutIcon layout="CONDO_SINGLE" />
      <LayoutIcon layout="CONDO_DOUBLE" />
      <LayoutIcon layout="BASKET" />
    </div>
    <h1 class="page-title">เริ่มจากสร้างระบบปูก่อน</h1>
    <p class="text-muted-color text-lg m-0">บอกระบบว่าเลี้ยงแบบไหน มีกี่ชั้น กี่ช่อง แล้วจะได้ผังกล่องไว้ใส่ปู</p>
    <AttentionMark k="crabs-add-system" bubble>
      <Button label="สร้างระบบปู" icon="pi pi-plus" size="large" @click="farm.openSystemDialog()" />
    </AttentionMark>
  </div>

  <div v-else-if="farm.current" class="flex flex-col gap-3">
    <!-- หัว: ชื่อระบบ + สรุป -->
    <div class="card fd-head">
      <div class="flex items-start gap-3">
        <div class="flex-1 min-w-0">
          <h1 class="page-title truncate">{{ farm.current.name }}</h1>
          <p class="page-sub">{{ layoutOf(farm.current.layout).label }}</p>
        </div>
        <Button icon="pi pi-cog" severity="secondary" text rounded aria-label="ตั้งค่าผังกล่อง" v-tooltip.left="'ผังกล่อง'" @click="farm.openSystemDialog(farm.current)" />
      </div>
      <div class="fd-chips">
        <span class="fd-chip"><b>{{ summary.total }}</b> ตัว</span>
        <span v-for="t in summary.byType" :key="t.value" class="fd-chip" :style="{ '--c': t.color }">
          <i class="fd-chip-dot" />{{ t.label }} {{ t.n }}
        </span>
        <span v-if="summary.weight" class="fd-chip">{{ fmtWeight(summary.weight, auth.weightUnit) }}</span>
        <span v-if="summary.due" class="fd-chip is-warn"><i class="pi pi-exclamation-triangle" /> ถึงรอบเช็ค {{ summary.due }}</span>
      </div>
      <!-- สถานะน้ำ (P5) -->
      <WaterStatusBar :system-id="farm.current.id" class="mt-3" data-tour="water-status" />
    </div>

    <!-- การ์ดแนะนำ (L3 + L5) · แตะชื่อปูในการ์ด = เปิดปูตัวนั้น -->
    <TipCards :system-id="farm.current.id" place="crabs" @crab="(id) => (crabId = id)" />

    <!-- โหมดขาย (P6) -->
    <SellBar
      v-if="sellOn && grid"
      v-model:filter="sellFilter"
      :crabs="grid.crabs"
      :picked-count="sellPicked.size"
      :editing="editingSale"
      @pick="addPicks"
      @select-matching="selectMatching"
      @clear="sellPicked = new Set()"
    />

    <!-- รอบให้อาหาร (P4) -->
    <FeedingBar
      v-show="!sellOn"
      data-tour="feeding-bar"
      v-model:mode="tapMode"
      :picked-count="picked.size"
      :rows="rowsWithCrabs"
      @voice="openVoice"
      @pick-row="pickRow"
      @clear-picked="picked = new Set()"
      @apply-food="applyFood"
      @edit-round="(id) => (editRoundId = id)"
    />

    <!-- ปุ่มหลัก (มือถือ: ติดขอบล่างจอ) -->
    <div v-if="sellOn" class="fd-actionbar fd-sellbar" aria-live="polite">
      <div class="fd-sellbar-sum">
        <b>เลือก {{ sellPicked.size }} ตัว</b>
        <span v-if="pickedWeight" class="text-muted-color"> · {{ fmtKg(pickedWeight) }}</span>
      </div>
      <Button label="ยกเลิก" severity="secondary" text size="large" @click="stopSell" />
      <Button label="ถัดไป" icon="pi pi-arrow-right" icon-pos="right" size="large" :disabled="!sellPicked.size" @click="sellNext" />
    </div>
    <div v-else class="fd-actionbar">
      <AttentionMark k="crabs-intake" bubble align="start" class="flex-1">
        <Button label="รับปูเข้า" icon="pi pi-plus" size="large" class="w-full fd-act" @click="intakeOpen = true" />
      </AttentionMark>
      <Button label="ขายปู" icon="pi pi-wallet" size="large" severity="success" class="flex-1 fd-act" data-tour="crabs-sell" :disabled="!summary.total" @click="startSell" />
      <AttentionMark k="crabs-lots" bubble align="end" class="flex-1">
        <Button label="ล็อตปู" icon="pi pi-box" size="large" severity="secondary" class="w-full fd-act" :badge="lotsMissing ? String(lotsMissing) : undefined" badge-severity="warn" @click="openLots()" />
      </AttentionMark>
    </div>

    <!-- ผังกล่อง -->
    <div class="card fd-grid-card" :class="isDouble ? `is-side-${side.toLowerCase()}` : ''" data-tour="crab-grid">
      <!-- ปุ่มสลับด้านแบบเล็ก (ผู้ใช้: แบบการ์ดใหญ่ 2 ปุ่ม + แถบ "กำลังดู" เกะกะ) · ยังบอกช่วงแถว + สีคนละโทน -->
      <div v-if="isDouble" class="flex flex-wrap items-center gap-x-3 gap-y-1 mb-3">
        <SelectButton
          v-model="side"
          :options="sideOptions"
          option-label="label"
          option-value="value"
          :allow-empty="false"
          class="fd-side"
          :class="`is-${side.toLowerCase()}`"
          aria-label="ด้านของชั้นวาง"
        >
          <template #option="{ option }">
            <span class="inline-flex items-center gap-1.5">
              <span>{{ option.label }}</span>
              <span class="fd-side-n">{{ crabsOnSide(option.value) }}</span>
            </span>
          </template>
        </SelectButton>
        <span class="text-sm text-muted-color">มองจากฝั่ง{{ side === 'FRONT' ? 'หน้า' : 'หลัง' }}ของชั้นวาง</span>
      </div>
      <div v-if="farm.gridLoading && !grid" class="flex justify-center py-8"><ProgressSpinner style="width: 2.5rem; height: 2.5rem" /></div>
      <CrabGrid
        v-else-if="grid"
        :layout="grid.system.layout"
        :boxes="sideBoxes"
        :crabs="grid.crabs"
        :check-days="grid.checkEveryDays"
        :feed-marks="feedMarks"
        :sell-marks="sellMarks"
        @pick="onPick"
      />

      <div class="fd-legend">
        <span v-for="t in CRAB_TYPES" :key="t.value"><i :style="{ background: t.color }" />{{ t.label }}</span>
        <span><i class="pi pi-exclamation-triangle text-amber-500" /> ถึงรอบเช็ค</span>
        <span>🔖 จองไว้</span>
        <span v-if="!sellOn">แตะกล่องว่างเพื่อเพิ่มปู</span>
      </div>
    </div>
  </div>

  <div v-else class="flex justify-center py-10"><ProgressSpinner style="width: 3rem; height: 3rem" /></div>

  <!-- มือถือ: ผังกล่องอยู่ใต้แถบน้ำ/ให้อาหาร คนที่เข้ามาครั้งแรกไม่รู้ว่าเลื่อนลงได้ (ผู้ใช้ 2026-11-22) -->
  <ScrollHint v-if="farm.current && grid" page mobile-only avoid=".fd-actionbar" to='[data-tour="crab-grid"]' label="เลื่อนลงดูกล่องปู" />

  <IntakeDialog v-model:visible="intakeOpen" />
  <VoiceFeedMode ref="voiceMode" :stops="voiceStops" :double="isDouble" @set-result="setResult" @finish="onVoiceFinish" />
  <RoundEditDialog v-model:round-id="editRoundId" :items="feeding.items" @saved="feeding.afterChange()" />
  <LotsDialog v-model:visible="lotsOpen" :focus-lot-id="focusLotId" :focus-edit="focusLotEdit" />
  <AddCrabDialog v-model:box="addBox" @added="(id) => { farm.refresh(); crabId = id }" />
  <CrabDialog v-model:crab-id="crabId" @changed="farm.refresh()" @open-lots="openLots" @open-sale="openSale" />
  <SaleDialog v-model:visible="saleOpen" :draft="saleDraft" :sale-id="saleViewId" @changed="farm.refresh()" @saved="stopSell" @repick="repick" />

  <!-- โหมดขาย: กล่องที่มีปูหลายตัว เลือกทีละตัว -->
  <Popover ref="sellPop" @show="sellPopOpen = true" @hide="sellPopOpen = false">
    <div v-if="sellBox" class="fd-sellpop">
      <div class="fd-sellpop-head">
        <b>กล่อง {{ place(sellBox.box) }}</b>
        <span class="text-sm text-muted-color">มี {{ sellBox.crabs.length }} ตัว เลือกตัวที่จะขาย</span>
      </div>
      <button
        v-for="c in sellBox.crabs"
        :key="c.id"
        type="button"
        class="fd-sellpop-row"
        :class="{ 'is-on': sellPicked.has(c.id) }"
        :disabled="!isFree(c, editingId)"
        @click="toggleSellCrab(c)"
      >
        <i class="pi" :class="sellPicked.has(c.id) ? 'pi-check-square' : 'pi-stop'" />
        <span class="fd-pick-tie" :style="{ background: c.cableTieColor ?? 'transparent' }" />
        <span class="flex-1 min-w-0 text-left">
          <span class="font-medium">{{ c.name }}</span>
          <span class="text-sm text-muted-color"> · {{ crabTypeOf(c.type).short }}<template v-if="c.lastPct != null"> {{ c.lastPct }}%</template></span>
          <span v-if="!isFree(c, editingId)" class="block text-sm text-muted-color">🔖 จองให้{{ c.sale?.customer ?? 'ลูกค้า' }}แล้ว</span>
        </span>
        <span>{{ c.lastWeightG != null ? fmtWeight(c.lastWeightG, auth.weightUnit) : '-' }}</span>
      </button>
      <div class="flex gap-2 mt-1">
        <Button label="ทั้งกล่อง" severity="secondary" outlined size="small" class="flex-1" @click="toggleSellAll" />
        <Button label="เสร็จ" size="small" class="flex-1" @click="sellPop?.hide()" />
      </div>
    </div>
  </Popover>

  <!-- กล่องที่มีปูหลายตัว -->
  <Dialog :visible="!!chooser" modal header="เลือกปู" :style="{ width: '26rem' }" :breakpoints="{ '480px': '94vw' }" :dismissable-mask="true" @update:visible="chooser = null">
    <div v-if="chooser" class="flex flex-col gap-2">
      <div class="text-muted-color mb-1">กล่อง {{ place(chooser.box) }} มีปู {{ chooser.crabs.length }} ตัว</div>
      <button
        v-for="c in chooser.crabs"
        :key="c.id"
        type="button"
        class="fd-pick"
        @click="
          crabId = c.id;
          chooser = null
        "
      >
        <span class="fd-pick-tie" :style="{ background: c.cableTieColor ?? 'transparent' }" />
        <span class="flex-1 text-left">
          <span class="font-medium">{{ c.name }}</span>
          <span class="text-sm text-muted-color"> · {{ crabTypeOf(c.type).label }}</span>
        </span>
        <span>{{ c.lastWeightG != null ? fmtWeight(c.lastWeightG, auth.weightUnit) : '-' }}</span>
      </button>
      <Button
        label="เพิ่มปูอีกตัวในกล่องนี้"
        icon="pi pi-plus"
        severity="secondary"
        outlined
        class="mt-2"
        @click="
          addBox = chooser.box;
          chooser = null
        "
      />
    </div>
  </Dialog>
</template>

<style scoped lang="scss">
.card {
  margin-bottom: 0;
}

.fd-empty {
  display: flex;
  flex-direction: column;
  align-items: center;
  text-align: center;
  gap: 1rem;
  padding-block: 2.5rem;

  :deep(svg) {
    width: 7rem;
  }
}

.fd-head {
  padding: 1.25rem 1.25rem 1rem;
}

.fd-chips {
  display: flex;
  flex-wrap: wrap;
  gap: 0.4rem;
  margin-top: 0.75rem;
}

.fd-chip {
  display: inline-flex;
  align-items: center;
  gap: 0.35rem;
  padding: 0.3rem 0.75rem;
  border-radius: 999px;
  background: var(--surface-hover);
  font-size: 0.95rem;

  &.is-warn {
    background: rgba(245, 158, 11, 0.16);
    color: #b45309;
  }
}
:global(.app-dark .fd-chip.is-warn) {
  color: #fcd34d;
}

.fd-chip-dot {
  width: 0.6rem;
  height: 0.6rem;
  border-radius: 999px;
  background: var(--c);
}

.fd-actionbar {
  display: flex;
  align-items: flex-start;
  gap: 0.6rem;

  @media (max-width: 991px) {
    position: sticky;
    bottom: 0;
    z-index: 5;
    padding: 0.6rem 0 calc(0.6rem + env(safe-area-inset-bottom, 0px));
    background: var(--fd-ground);
  }
}

.fd-grid-card {
  padding: 1rem;
}

// มือถือแคบ: 3 ปุ่มต้องอยู่แถวเดียว
@media (max-width: 420px) {
  .fd-actionbar :deep(.fd-act) {
    padding-inline: 0.5rem;
    font-size: 1rem;
    gap: 0.3rem;
  }
}

.fd-sellbar {
  align-items: center;
}
.fd-sellbar-sum {
  flex: 1;
  min-width: 0;
  font-size: 1.05rem;
}

// ด้านหน้า = สีหลัก (teal) · ด้านหลัง = ม่วง: สีตัวหนังสือของปุ่มที่เลือก + ขอบบนของผัง
.fd-side {
  --side: var(--p-primary-color);
  &.is-back {
    --side: #a855f7;
  }
  :deep(.p-togglebutton) {
    min-height: 2.5rem;
  }
  :deep(.p-togglebutton-checked) {
    color: var(--side);
    font-weight: 600;
  }
}
.fd-side-n {
  min-width: 1.35rem;
  padding: 0 0.35rem;
  border-radius: 999px;
  font-size: 0.75rem;
  line-height: 1.25rem;
  text-align: center;
  background: color-mix(in srgb, currentColor 16%, transparent);
}
.fd-grid-card.is-side-front {
  border-top: 4px solid var(--p-primary-color);
}
.fd-grid-card.is-side-back {
  border-top: 4px solid #a855f7;
}

.fd-sellpop {
  display: flex;
  flex-direction: column;
  gap: 0.45rem;
  width: min(20rem, 84vw);
}
.fd-sellpop-head {
  display: flex;
  flex-direction: column;
}
.fd-sellpop-row {
  display: flex;
  align-items: center;
  gap: 0.6rem;
  min-height: 3rem;
  padding: 0.45rem 0.65rem;
  border-radius: 0.7rem;
  border: 2px solid var(--surface-border);
  background: transparent;
  color: inherit;
  font: inherit;
  cursor: pointer;

  > .pi {
    font-size: 1.2rem;
    color: var(--text-color-secondary);
  }
  &.is-on {
    border-color: var(--p-primary-color);
    background: color-mix(in srgb, var(--p-primary-500) 14%, transparent);
    > .pi {
      color: var(--p-primary-color);
    }
  }
  &:disabled {
    opacity: 0.5;
    cursor: not-allowed;
  }
}

.fd-legend {
  display: flex;
  flex-wrap: wrap;
  gap: 0.4rem 1rem;
  margin-top: 0.9rem;
  font-size: 0.85rem;
  color: var(--text-color-secondary);

  span {
    display: inline-flex;
    align-items: center;
    gap: 0.35rem;
  }
  i:not(.pi) {
    width: 0.7rem;
    height: 0.7rem;
    border-radius: 0.2rem;
    display: inline-block;
  }
}

.fd-pick {
  display: flex;
  align-items: center;
  gap: 0.75rem;
  min-height: 3.25rem;
  padding: 0.5rem 0.75rem;
  border-radius: 0.75rem;
  border: 1px solid var(--surface-border);
  background: var(--surface-card);
  color: inherit;
  font: inherit;
  cursor: pointer;

  &:hover {
    background: var(--surface-hover);
  }
}

.fd-pick-tie {
  width: 1rem;
  height: 1rem;
  border-radius: 999px;
  border: 1px solid var(--surface-border);
}
</style>
