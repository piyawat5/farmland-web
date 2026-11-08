<script setup lang="ts">
import { computed, onMounted, reactive, ref, watch, nextTick, onBeforeUnmount } from 'vue'
import { storeToRefs } from 'pinia'
import { useDisplay } from 'vuetify'
import * as XLSX from 'xlsx'
import Spreadsheet from 'x-data-spreadsheet'
import type { SheetData } from 'x-data-spreadsheet'
import { crabApi, systemApi, transactionApi, contactApi } from '@/services'
import { apiErrorMessage } from '@/lib/api'
import { baht, shortDate, numOrNull } from '@/lib/format'
import { parseReservationContacts } from '@/lib/reservations'
import { useSystemStore } from '@/stores/system'
import { useUiStore } from '@/stores/ui'
import ScrollHint from '@/components/ScrollHint.vue'
import type {
  Crab,
  CrabBox,
  CrabStatus,
  Contact,
  Transaction,
  ReportSettings,
  ReportFixedCost,
  ReportSizeTier,
} from '@/types/api'

const { mobile } = useDisplay()
const systemStore = useSystemStore()
const ui = useUiStore()
const { systems, activeId, activeSystem } = storeToRefs(systemStore)

const loading = ref(true)
const error = ref<string | null>(null)
const crabs = ref<Crab[]>([])
const boxes = ref<CrabBox[]>([])
const txns = ref<Transaction[]>([])
const contacts = ref<Contact[]>([])

// ── ค่าดีฟอลต์ (ใช้เมื่อระบบยังไม่เคยตั้งค่ารายงาน) ──
const DEFAULT_FIXED: ReportFixedCost[] = [
  { label: 'ค่าไฟ', monthly: 0 },
  { label: 'ค่าแร่ธาตุ', monthly: 0 },
  { label: 'ค่าอาหาร', monthly: 0 },
  { label: 'ค่าแรง', monthly: 0 },
]
// เรทไซส์ดีฟอลต์ตามตารางที่ผู้ใช้เขียนมา (SS..XXL)
// A = จำนวนตัว/กก. (ใช้ตัวที่ใหญ่กว่า เช่น "3-4 ตัวโล" → 3), B = 1000 ÷ A, C = ราคา
const DEFAULT_TIERS: ReportSizeTier[] = [
  { label: 'SS', minG: 100, maxG: 118, perKilo: 9, pricePerKilo: 290, divisorG: 111 },
  { label: 'S', minG: 119, maxG: 154, perKilo: 7, pricePerKilo: 450, divisorG: 143 },
  { label: 'M', minG: 155, maxG: 225, perKilo: 5, pricePerKilo: 650, divisorG: 200 },
  { label: 'L', minG: 226, maxG: 416, perKilo: 3, pricePerKilo: 850, divisorG: 333 },
  { label: 'XL', minG: 417, maxG: 900, perKilo: 2, pricePerKilo: 1000, divisorG: 500 },
  { label: 'XXL', minG: 901, maxG: 3000, perKilo: 1, pricePerKilo: 1200, divisorG: 1000 },
]

// รวม reportSettings ของระบบเข้ากับดีฟอลต์ (ฟิลด์ที่ว่างใช้ดีฟอลต์)
interface ResolvedSettings {
  fixedCosts: ReportFixedCost[]
  daysPerMonth: number
  boxCount: number
  sizeTiers: ReportSizeTier[]
}
const settings = computed<ResolvedSettings>(() => {
  const r = activeSystem.value?.reportSettings ?? null
  return {
    fixedCosts: r?.fixedCosts?.length ? r.fixedCosts : DEFAULT_FIXED,
    daysPerMonth: r?.daysPerMonth ?? 30,
    boxCount: r?.boxCount ?? (boxes.value.length || 48),
    sizeTiers: r?.sizeTiers?.length ? r.sizeTiers : DEFAULT_TIERS,
  }
})

// ── ข้อ 1: ต้นทุนต่อเดือน → ต่อวัน (÷ daysPerMonth) → ต่อกล่อง (÷ boxCount) ──
const round2 = (n: number) => Math.round(n * 100) / 100
const totalMonthly = computed(() => settings.value.fixedCosts.reduce((s, c) => s + (c.monthly || 0), 0))
const costPerDay = computed(() => round2(totalMonthly.value / (settings.value.daysPerMonth || 30)))
const costPerBoxDaily = computed(() =>
  round2(totalMonthly.value / (settings.value.daysPerMonth || 30) / (settings.value.boxCount || 48)),
)

// รายการต้นทุนพร้อมค่าเฉลี่ยต่อวัน/ต่อกล่อง (โชว์ในการ์ดสรุป)
const costBreakdown = computed(() =>
  settings.value.fixedCosts.map((c) => ({
    label: c.label,
    monthly: c.monthly || 0,
    perDay: round2((c.monthly || 0) / (settings.value.daysPerMonth || 30)),
    perBox: round2((c.monthly || 0) / (settings.value.daysPerMonth || 30) / (settings.value.boxCount || 48)),
  })),
)

// ── helper ──
const boxCodeById = computed(() => {
  const m = new Map<number, string>()
  for (const b of boxes.value) m.set(b.id, b.code)
  return m
})
const contactNameById = computed(() => {
  const m = new Map<number, string>()
  for (const c of contacts.value) m.set(c.id, c.name)
  return m
})
const reservationContacts = computed(() => parseReservationContacts(txns.value)) // crabId → contactId

function tierFor(weightG: number | null): ReportSizeTier | null {
  if (weightG == null) return null
  return settings.value.sizeTiers.find((t) => weightG >= t.minG && weightG <= t.maxG) ?? null
}
const MS_DAY = 86400000
function daysBetween(aIso: string | null, bIso: string | null): number | null {
  if (!aIso) return null
  const a = new Date(aIso).getTime()
  const b = bIso ? new Date(bIso).getTime() : Date.now()
  return Math.max(0, Math.round((b - a) / MS_DAY))
}

// ── ล็อต: จัดกลุ่มปูตาม (วันที่รับ | ผู้ขาย) — ราคาล็อต = ผลรวมต้นทุนปูในล็อต ──
function lotKeyOf(c: Crab): string {
  return `${c.purchaseDate ? c.purchaseDate.slice(0, 10) : 'no-date'}|${c.sourceSellerId ?? 'no-seller'}`
}

interface ReportRow {
  id: number
  lotKey: string
  lotPrice: number
  boxCode: string
  crabCode: string
  weightG: number | null
  cost: number | null
  tierLabel: string
  purchaseDate: string | null
  sellDate: string | null
  day: number | null
  profit: number | null // ข้อ 3.8 = ค่าดำเนินการ (ต่อกล่อง/วัน × Day)
  costPrice: number | null // ข้อ 3.9 = profit + ต้นทุนปู
  marketPrice: number | null // ข้อ 3.10 = (น้ำหนัก × (C ÷ A)) ÷ B
  reserver: string
  status: CrabStatus
}

// แถวรายงานทั้งหมด (ยังไม่กรอง) — เรียงตามล็อตให้ต่อเนื่อง แล้วตามรหัสกล่อง
const allRows = computed<ReportRow[]>(() => {
  // ราคาล็อต: รวมต้นทุนปูทุกตัวในล็อตเดียวกัน (ปูตาย/หนีก็ยังนับต้นทุน)
  const lotSum = new Map<string, number>()
  for (const c of crabs.value) {
    const k = lotKeyOf(c)
    lotSum.set(k, (lotSum.get(k) ?? 0) + (c.purchasePrice ?? 0))
  }
  const perBox = costPerBoxDaily.value
  const rows = crabs.value.map<ReportRow>((c) => {
    const tier = tierFor(c.weightG)
    const day = daysBetween(c.purchaseDate, c.sellDate)
    const profit = day == null ? null : round2(perBox * day)
    const cost = c.purchasePrice ?? null
    const costPrice = profit == null ? null : round2(profit + (cost ?? 0))
    // สูตรตามกระดาษของผู้ใช้: (น้ำหนักจริง × (C ÷ A)) ÷ B  [A = ตัว/กก., B = ค่าเฉลี่ยจำนวน, C = ราคา]
    // tier เก่าที่บันทึกไว้ก่อนมีคอลัมน์ A (divisorG เป็น maxG = ต้นเหตุที่ราคาพุ่ง) → ถอยไปใช้ น้ำหนัก(กก.) × ราคา/กก.
    const marketPrice =
      c.weightG == null || !tier
        ? null
        : tier.perKilo != null && tier.perKilo > 0 && tier.divisorG > 0
          ? round2((c.weightG * (tier.pricePerKilo / tier.perKilo)) / tier.divisorG)
          : round2((c.weightG / 1000) * tier.pricePerKilo)
    // ผู้จอง/ผู้ซื้อ: ปูที่ขายแล้วจะมี buyerId ตรง ๆ (source of truth) — ถ้าไม่มีค่อยดูจากใบจอง/เสนอราคา (ข้อ 2)
    const contactId = c.buyerId ?? reservationContacts.value.get(c.id) ?? null
    return {
      id: c.id,
      lotKey: lotKeyOf(c),
      lotPrice: round2(lotSum.get(lotKeyOf(c)) ?? 0),
      boxCode: c.boxId != null ? (boxCodeById.value.get(c.boxId) ?? '—') : '—',
      crabCode: c.code ?? '—',
      weightG: c.weightG ?? null,
      cost,
      tierLabel: tier?.label ?? '—',
      purchaseDate: c.purchaseDate,
      sellDate: c.sellDate,
      day,
      profit,
      costPrice,
      marketPrice,
      reserver: contactId != null ? (contactNameById.value.get(contactId) ?? 'จองแล้ว') : '',
      status: c.status,
    }
  })
  rows.sort((a, b) => a.lotKey.localeCompare(b.lotKey) || a.boxCode.localeCompare(b.boxCode) || a.id - b.id)
  return rows
})

// ── ตัวกรอง ──
const search = ref('')
const statusFilter = ref<Set<CrabStatus>>(new Set()) // ว่าง = ทั้งหมด
const STATUS_META: Record<CrabStatus, { label: string; color: string }> = {
  FATTENING: { label: 'กำลังขุน', color: 'orange' },
  READY: { label: 'พร้อมขาย', color: 'green' },
  SOLD: { label: 'ขายแล้ว', color: 'blue-grey' },
  DEAD: { label: 'ตาย', color: 'red' },
}
const statusCounts = computed(() => {
  const m: Record<string, number> = {}
  for (const r of allRows.value) m[r.status] = (m[r.status] ?? 0) + 1
  return m
})
function toggleStatus(s: CrabStatus) {
  const set = new Set(statusFilter.value)
  set.has(s) ? set.delete(s) : set.add(s)
  statusFilter.value = set
}

// กรองรายคอลัมน์ (Excel-like) — เก็บ "ค่าที่ซ่อน" ต่อคอลัมน์ (tier / reserver)
const excluded = reactive<{ tier: Set<string>; reserver: Set<string> }>({
  tier: new Set(),
  reserver: new Set(),
})
const reserverLabel = (r: ReportRow) => r.reserver || '— (ยังไม่จอง)'
function distinct(key: 'tier' | 'reserver'): string[] {
  const s = new Set<string>()
  for (const r of allRows.value) s.add(key === 'tier' ? r.tierLabel : reserverLabel(r))
  return [...s].sort()
}
function toggleExcluded(key: 'tier' | 'reserver', val: string) {
  excluded[key].has(val) ? excluded[key].delete(val) : excluded[key].add(val)
}

const filteredRows = computed<ReportRow[]>(() => {
  const q = search.value.trim().toLowerCase()
  return allRows.value.filter((r) => {
    if (statusFilter.value.size && !statusFilter.value.has(r.status)) return false
    if (excluded.tier.has(r.tierLabel)) return false
    if (excluded.reserver.has(reserverLabel(r))) return false
    if (q) {
      const hay = `${r.boxCode} ${r.crabCode} ${r.tierLabel} ${r.reserver}`.toLowerCase()
      if (!hay.includes(q)) return false
    }
    return true
  })
})

// จัดกลุ่มล็อตบนแถวที่แสดง (สำหรับ rowspan ของคอลัมน์ราคาล็อต)
const tableGroups = computed(() => {
  const rows = filteredRows.value
  const out: { row: ReportRow; showLot: boolean; span: number }[] = []
  let i = 0
  while (i < rows.length) {
    let j = i
    while (j < rows.length && rows[j].lotKey === rows[i].lotKey) j++
    for (let k = i; k < j; k++) out.push({ row: rows[k], showLot: k === i, span: j - i })
    i = j
  }
  return out
})

// ── โหลดข้อมูล ──
async function load() {
  if (activeId.value == null) {
    crabs.value = []
    boxes.value = []
    txns.value = []
    loading.value = false
    return
  }
  loading.value = true
  error.value = null
  try {
    const [cs, bs, ts, cts] = await Promise.all([
      crabApi.list({ systemId: activeId.value }),
      systemApi.boxes(activeId.value),
      transactionApi.list(),
      contactApi.list(),
    ])
    crabs.value = cs
    boxes.value = bs
    txns.value = ts
    contacts.value = cts
  } catch (e) {
    error.value = apiErrorMessage(e)
  } finally {
    loading.value = false
  }
}
watch(activeId, () => load())
onMounted(async () => {
  await systemStore.load()
  await load()
})

// ════════ ตั้งค่าต้นทุน (ข้อ 1) ════════
const costDialog = ref(false)
const costForm = ref<{ fixedCosts: ReportFixedCost[]; daysPerMonth: number; boxCount: number }>({
  fixedCosts: [],
  daysPerMonth: 30,
  boxCount: 48,
})
function openCostDialog() {
  costForm.value = {
    fixedCosts: settings.value.fixedCosts.map((c) => ({ ...c })),
    daysPerMonth: settings.value.daysPerMonth,
    boxCount: settings.value.boxCount,
  }
  costDialog.value = true
}
function addCostRow() {
  costForm.value.fixedCosts.push({ label: '', monthly: 0 })
}
function removeCostRow(i: number) {
  costForm.value.fixedCosts.splice(i, 1)
}

// ════════ ตั้งค่าไซส์/ราคา (ข้อ 2) ════════
const tierDialog = ref(false)
const tierForm = ref<ReportSizeTier[]>([])
function openTierDialog() {
  tierForm.value = settings.value.sizeTiers.map((t) => ({ ...t }))
  tierDialog.value = true
}
function addTierRow() {
  // A=1 / B=1000 = "1 ตัวโล" — ค่าเริ่มต้นที่ปลอดภัย (ของเดิมตั้ง divisorG=1 ทำให้ราคาพุ่งเป็นพันเท่า)
  tierForm.value.push({ label: '', minG: 0, maxG: 0, perKilo: 1, pricePerKilo: 0, divisorG: 1000 })
}
function removeTierRow(i: number) {
  tierForm.value.splice(i, 1)
}
// แก้ A แล้วเติม B = 1000 ÷ A ให้อัตโนมัติ (ยังพิมพ์ทับเองได้)
function syncDivisor(t: ReportSizeTier) {
  const a = numOrNull(t.perKilo)
  if (a != null && a > 0) t.divisorG = Math.round(1000 / a)
}
// ดึงตารางเรทมาตรฐานกลับมา — ระบบที่เคยบันทึกก่อนมีคอลัมน์ A จะมี tier เก่าค้างใน DB
function resetTiers() {
  tierForm.value = DEFAULT_TIERS.map((t) => ({ ...t }))
}

const saving = ref(false)
async function persist(patch: Partial<ReportSettings>) {
  if (activeId.value == null) return
  saving.value = true
  try {
    const merged: ReportSettings = {
      fixedCosts: settings.value.fixedCosts,
      daysPerMonth: settings.value.daysPerMonth,
      boxCount: settings.value.boxCount,
      sizeTiers: settings.value.sizeTiers,
      ...patch,
    }
    await systemApi.update(activeId.value, { reportSettings: merged })
    await systemStore.load(true)
    ui.success('บันทึกการตั้งค่าแล้ว')
  } catch (e) {
    ui.error(e)
  } finally {
    saving.value = false
  }
}
async function saveCost() {
  await persist({
    fixedCosts: costForm.value.fixedCosts
      .filter((c) => c.label.trim())
      .map((c) => ({ label: c.label.trim(), monthly: numOrNull(c.monthly) ?? 0 })),
    daysPerMonth: numOrNull(costForm.value.daysPerMonth) ?? 30,
    boxCount: numOrNull(costForm.value.boxCount) ?? 48,
  })
  costDialog.value = false
}
async function saveTiers() {
  await persist({
    sizeTiers: tierForm.value
      .filter((t) => t.label.trim())
      .map((t) => {
        const perKilo = numOrNull(t.perKilo)
        const a = perKilo != null && perKilo > 0 ? perKilo : 1
        return {
          label: t.label.trim(),
          minG: numOrNull(t.minG) ?? 0,
          maxG: numOrNull(t.maxG) ?? 0,
          perKilo: a,
          pricePerKilo: numOrNull(t.pricePerKilo) ?? 0,
          // เว้น B ไว้ → คำนวณจาก A (ห้าม fallback เป็น 1 เพราะราคาจะพุ่งเป็นพันเท่า)
          divisorG: numOrNull(t.divisorG) || Math.round(1000 / a),
        }
      }),
  })
  tierDialog.value = false
}

// ════════ ข้อ 4.2: ส่งออก Excel (.xlsx) ════════
const COLS = [
  'ราคาล็อต',
  'กล่อง No',
  'No',
  'น้ำหนัก (ก.)',
  'ต้นทุนปู',
  'เรท',
  'วันที่รับ',
  'วันที่ขาย',
  'Day',
  'กำไร (ค่าดำเนินการ)',
  'ราคาต้นทุนทั้งหมด',
  'ราคาตลาด',
  'ผู้จอง/ผู้ซื้อ',
]
function rowToArray(r: ReportRow): (string | number | null)[] {
  return [
    r.lotPrice,
    r.boxCode,
    r.crabCode,
    r.weightG,
    r.cost,
    r.tierLabel,
    r.purchaseDate ? r.purchaseDate.slice(0, 10) : '',
    r.sellDate ? r.sellDate.slice(0, 10) : '',
    r.day,
    r.profit,
    r.costPrice,
    r.marketPrice,
    r.reserver,
  ]
}
function exportExcel() {
  const wb = XLSX.utils.book_new()
  // sheet หลัก
  const aoa: (string | number | null)[][] = [COLS, ...filteredRows.value.map(rowToArray)]
  const ws = XLSX.utils.aoa_to_sheet(aoa)
  XLSX.utils.book_append_sheet(wb, ws, 'รายงาน')
  // sheet สรุปต้นทุน
  const costAoa: (string | number)[][] = [
    ['รายการ', 'ต่อเดือน', 'ต่อวัน', 'ต่อกล่อง'],
    ...costBreakdown.value.map((c): (string | number)[] => [c.label, c.monthly, c.perDay, c.perBox]),
    ['รวม', totalMonthly.value, costPerDay.value, costPerBoxDaily.value],
    [],
    ['หารต่อวัน', settings.value.daysPerMonth],
    ['จำนวนกล่อง', settings.value.boxCount],
  ]
  XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet(costAoa), 'ต้นทุน')
  // sheet เรทไซส์
  const tierAoa: (string | number)[][] = [
    ['เรท', 'น้ำหนักต่ำสุด (ก.)', 'น้ำหนักสูงสุด (ก.)', 'A (ตัว/กก.)', 'B (ตัวหาร)', 'C (ราคา)'],
    ...settings.value.sizeTiers.map((t): (string | number)[] => [
      t.label,
      t.minG,
      t.maxG,
      t.perKilo ?? '',
      t.divisorG,
      t.pricePerKilo,
    ]),
  ]
  XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet(tierAoa), 'เรทไซส์')

  const name = (activeSystem.value?.name ?? 'ระบบ').replace(/[\\/:*?"<>|]/g, '_')
  const today = new Date().toISOString().slice(0, 10)
  XLSX.writeFile(wb, `รายงานปู-${name}-${today}.xlsx`)
}

// ════════ ข้อ 4.3: โหมด spreadsheet เต็ม (x-data-spreadsheet) ════════
const sheetMode = ref(false)
const sheetEl = ref<HTMLDivElement | null>(null)

function buildSheetData(): SheetData {
  const rows: SheetData['rows'] = {}
  // header
  rows[0] = { cells: Object.fromEntries(COLS.map((c, i) => [i, { text: c, style: 0 }])) }
  filteredRows.value.forEach((r, ri) => {
    const arr = rowToArray(r)
    rows[ri + 1] = {
      cells: Object.fromEntries(
        arr.map((v, ci) => [ci, { text: v == null ? '' : String(v) }]),
      ),
    }
  })
  ;(rows as unknown as { len: number }).len = filteredRows.value.length + 1
  return {
    name: 'รายงาน',
    freeze: 'B2', // ตรึงหัวตาราง (แถว 1) + คอลัมน์แรก (ราคาล็อต)
    styles: [{ bgcolor: '#0d47a1', color: '#ffffff', font: { bold: true }, align: 'center' }],
    cols: { len: COLS.length },
    rows,
  }
}
function renderSheet() {
  if (!sheetEl.value) return
  sheetEl.value.innerHTML = ''
  new Spreadsheet(sheetEl.value, {
    mode: 'read',
    showToolbar: false,
    showBottomBar: false,
    view: { height: () => 560, width: () => sheetEl.value?.clientWidth ?? 800 },
  }).loadData(buildSheetData())
}
function destroySheet() {
  if (sheetEl.value) sheetEl.value.innerHTML = ''
}
watch(sheetMode, async (on) => {
  if (on) {
    await nextTick()
    renderSheet()
  } else {
    destroySheet()
  }
})
onBeforeUnmount(destroySheet)
</script>

<template>
  <div>
    <div class="d-flex align-center flex-wrap ga-2 mb-4">
      <h1 class="text-h5 font-weight-bold">รายงาน</h1>
      <v-chip v-if="activeSystem" size="small" color="primary" variant="tonal" prepend-icon="mdi-fishbowl-outline">
        {{ activeSystem.name }}
      </v-chip>
      <v-spacer />
      <v-select
        v-if="systems.length > 1"
        v-model="activeId"
        :items="systems.map((s) => ({ title: s.name, value: s.id }))"
        density="compact"
        variant="outlined"
        hide-details
        style="max-width: 220px"
        prepend-inner-icon="mdi-fishbowl-outline"
      />
    </div>

    <v-alert v-if="error" type="error" variant="tonal" class="mb-4">{{ error }}</v-alert>

    <!-- ════════ ข้อ 1: สรุปต้นทุน (ต่อเดือน → ต่อวัน → ต่อกล่อง) ════════ -->
    <v-card class="mb-4">
      <v-card-title class="d-flex align-center">
        <v-icon icon="mdi-calculator-variant-outline" class="me-2" />
        <span>ต้นทุนดำเนินการ</span>
        <v-spacer />
        <v-btn size="small" variant="tonal" prepend-icon="mdi-cog" @click="openCostDialog">ตั้งค่าต้นทุน</v-btn>
      </v-card-title>
      <v-card-text>
        <v-row dense>
          <v-col cols="12" sm="4">
            <div class="stat-tile">
              <div class="stat-label">รวมต่อเดือน</div>
              <div class="stat-value">{{ baht(totalMonthly) }}</div>
            </div>
          </v-col>
          <v-col cols="6" sm="4">
            <div class="stat-tile">
              <div class="stat-label">ต่อวัน (÷{{ settings.daysPerMonth }})</div>
              <div class="stat-value">{{ baht(costPerDay) }}</div>
            </div>
          </v-col>
          <v-col cols="6" sm="4">
            <div class="stat-tile stat-hi">
              <div class="stat-label">ต่อกล่อง/วัน (÷{{ settings.boxCount }})</div>
              <div class="stat-value">{{ baht(costPerBoxDaily) }}</div>
            </div>
          </v-col>
        </v-row>
        <v-table density="compact" class="mt-2 breakdown">
          <thead>
            <tr>
              <th>รายการ</th>
              <th class="text-right">ต่อเดือน</th>
              <th class="text-right">ต่อวัน</th>
              <th class="text-right">ต่อกล่อง</th>
            </tr>
          </thead>
          <tbody>
            <tr v-for="c in costBreakdown" :key="c.label">
              <td>{{ c.label }}</td>
              <td class="text-right">{{ baht(c.monthly) }}</td>
              <td class="text-right">{{ baht(c.perDay) }}</td>
              <td class="text-right">{{ baht(c.perBox) }}</td>
            </tr>
          </tbody>
        </v-table>
      </v-card-text>
    </v-card>

    <!-- ════════ ตารางรายงานปูรายตัว (ข้อ 3, 4) ════════ -->
    <v-card>
      <v-card-title class="d-flex align-center flex-wrap ga-2">
        <v-icon icon="mdi-table-large" class="me-1" />
        <span>ตารางคำนวณราคาปู</span>
        <v-spacer />
        <v-text-field
          v-model="search"
          density="compact"
          variant="outlined"
          hide-details
          placeholder="ค้นหา กล่อง/รหัส/เรท/ผู้จอง"
          prepend-inner-icon="mdi-magnify"
          style="max-width: 240px"
        />
        <v-btn size="small" variant="tonal" prepend-icon="mdi-ruler-square" @click="openTierDialog">ตั้งค่าไซส์/ราคา</v-btn>
        <v-btn-toggle v-model="sheetMode" density="compact" variant="outlined" divided>
          <v-btn :value="false" size="small"><v-icon icon="mdi-table" /></v-btn>
          <v-btn :value="true" size="small"><v-icon icon="mdi-microsoft-excel" /></v-btn>
        </v-btn-toggle>
        <v-btn size="small" color="green-darken-2" variant="flat" prepend-icon="mdi-file-excel" @click="exportExcel">
          ดาวน์โหลด Excel
        </v-btn>
      </v-card-title>

      <!-- chip กรองสถานะ -->
      <v-card-text class="py-2">
        <v-chip-group column>
          <v-chip
            v-for="(meta, s) in STATUS_META"
            :key="s"
            :color="meta.color"
            size="small"
            :variant="statusFilter.has(s as CrabStatus) ? 'flat' : 'outlined'"
            @click="toggleStatus(s as CrabStatus)"
          >
            {{ meta.label }} ({{ statusCounts[s] ?? 0 }})
          </v-chip>
        </v-chip-group>
      </v-card-text>

      <!-- โหมด spreadsheet เต็ม -->
      <div v-show="sheetMode" class="pa-2">
        <div ref="sheetEl" class="sheet-host"></div>
      </div>

      <!-- โหมดตารางปกติ -->
      <div v-show="!sheetMode">
        <div v-if="loading" class="pa-4"><v-skeleton-loader type="table-row@6" /></div>
        <ScrollHint v-else target=".v-table__wrapper">
        <v-table class="freeze-first report-table">
          <thead>
            <tr>
              <th>ราคาล็อต</th>
              <th>กล่อง No</th>
              <th>No</th>
              <th class="text-right">น้ำหนัก (ก.)</th>
              <th class="text-right">ต้นทุนปู</th>
              <th>
                เรท
                <v-menu :close-on-content-click="false">
                  <template #activator="{ props }">
                    <v-icon v-bind="props" :icon="excluded.tier.size ? 'mdi-filter' : 'mdi-filter-outline'" size="14" class="ms-1" :color="excluded.tier.size ? 'primary' : undefined" />
                  </template>
                  <v-list density="compact" max-height="320">
                    <v-list-item v-for="v in distinct('tier')" :key="v" @click="toggleExcluded('tier', v)">
                      <template #prepend>
                        <v-icon :icon="excluded.tier.has(v) ? 'mdi-checkbox-blank-outline' : 'mdi-checkbox-marked'" size="18" />
                      </template>
                      <v-list-item-title>{{ v }}</v-list-item-title>
                    </v-list-item>
                  </v-list>
                </v-menu>
              </th>
              <th>วันที่รับ</th>
              <th>วันที่ขาย</th>
              <th class="text-right">Day</th>
              <th class="text-right">กำไร</th>
              <th class="text-right">ราคาต้นทุนทั้งหมด</th>
              <th class="text-right">ราคาตลาด</th>
              <th>
                ผู้จอง/ผู้ซื้อ
                <v-menu :close-on-content-click="false">
                  <template #activator="{ props }">
                    <v-icon v-bind="props" :icon="excluded.reserver.size ? 'mdi-filter' : 'mdi-filter-outline'" size="14" class="ms-1" :color="excluded.reserver.size ? 'primary' : undefined" />
                  </template>
                  <v-list density="compact" max-height="320">
                    <v-list-item v-for="v in distinct('reserver')" :key="v" @click="toggleExcluded('reserver', v)">
                      <template #prepend>
                        <v-icon :icon="excluded.reserver.has(v) ? 'mdi-checkbox-blank-outline' : 'mdi-checkbox-marked'" size="18" />
                      </template>
                      <v-list-item-title>{{ v }}</v-list-item-title>
                    </v-list-item>
                  </v-list>
                </v-menu>
              </th>
            </tr>
          </thead>
          <tbody>
            <template v-for="g in tableGroups" :key="g.row.id">
              <tr>
                <td v-if="g.showLot" :rowspan="g.span" class="lot-cell text-right">{{ baht(g.row.lotPrice) }}</td>
                <td>
                  {{ g.row.boxCode }}
                  <v-icon
                    :icon="'mdi-circle'"
                    :color="STATUS_META[g.row.status].color"
                    size="9"
                    class="ms-1"
                    :title="STATUS_META[g.row.status].label"
                  />
                </td>
                <td>{{ g.row.crabCode }}</td>
                <td class="text-right">{{ g.row.weightG ?? '—' }}</td>
                <td class="text-right">{{ baht(g.row.cost) }}</td>
                <td>{{ g.row.tierLabel }}</td>
                <td>{{ shortDate(g.row.purchaseDate) }}</td>
                <td>{{ shortDate(g.row.sellDate) }}</td>
                <td class="text-right">{{ g.row.day ?? '—' }}</td>
                <td class="text-right">{{ baht(g.row.profit) }}</td>
                <td class="text-right font-weight-medium">{{ baht(g.row.costPrice) }}</td>
                <td class="text-right text-success font-weight-medium">{{ baht(g.row.marketPrice) }}</td>
                <td>
                  <v-chip v-if="g.row.reserver" size="x-small" color="purple" variant="tonal">{{ g.row.reserver }}</v-chip>
                  <span v-else class="text-medium-emphasis">—</span>
                </td>
              </tr>
            </template>
            <tr v-if="!tableGroups.length">
              <td colspan="13" class="text-center text-medium-emphasis py-6">ไม่มีข้อมูลปูตามตัวกรอง</td>
            </tr>
          </tbody>
        </v-table>
        </ScrollHint>
      </div>
    </v-card>

    <!-- ════════ dialog ตั้งค่าต้นทุน (ข้อ 1) ════════ -->
    <v-dialog v-model="costDialog" :fullscreen="mobile" :max-width="mobile ? undefined : 560">
      <v-card>
        <v-card-title>ตั้งค่าต้นทุนดำเนินการ (รายเดือน)</v-card-title>
        <v-card-text>
          <v-row dense class="mb-1">
            <v-col cols="6">
              <v-text-field v-model.number="costForm.daysPerMonth" type="number" label="หารต่อวัน (วัน/เดือน)" variant="outlined" density="comfortable" prepend-inner-icon="mdi-calendar-range" />
            </v-col>
            <v-col cols="6">
              <v-text-field v-model.number="costForm.boxCount" type="number" label="จำนวนกล่อง (ตัวหารต่อกล่อง)" variant="outlined" density="comfortable" prepend-inner-icon="mdi-grid" />
            </v-col>
          </v-row>
          <div class="text-caption text-medium-emphasis mb-2">ต้นทุนต่อกล่อง/วัน = รวมต่อเดือน ÷ วัน/เดือน ÷ จำนวนกล่อง</div>
          <ScrollHint target=".v-table__wrapper">
            <v-table density="compact" class="cost-table">
              <thead>
                <tr><th>รายการ</th><th style="width: 150px">ต่อเดือน (บาท)</th><th style="width: 44px"></th></tr>
              </thead>
              <tbody>
                <tr v-for="(c, i) in costForm.fixedCosts" :key="i">
                  <td><v-text-field v-model="c.label" density="compact" variant="outlined" hide-details placeholder="เช่น ค่าไฟ" /></td>
                  <td><v-text-field v-model.number="c.monthly" type="number" density="compact" variant="outlined" hide-details /></td>
                  <td><v-btn icon="mdi-delete" size="x-small" variant="text" color="error" @click="removeCostRow(i)" /></td>
                </tr>
              </tbody>
            </v-table>
          </ScrollHint>
          <v-btn size="small" variant="text" prepend-icon="mdi-plus" class="mt-2" @click="addCostRow">เพิ่มรายการ</v-btn>
        </v-card-text>
        <v-card-actions>
          <v-spacer />
          <v-btn @click="costDialog = false">ยกเลิก</v-btn>
          <v-btn color="primary" :loading="saving" @click="saveCost">บันทึก</v-btn>
        </v-card-actions>
      </v-card>
    </v-dialog>

    <!-- ════════ dialog ตั้งค่าไซส์/ราคา (ข้อ 2) ════════ -->
    <v-dialog v-model="tierDialog" :fullscreen="mobile" :max-width="mobile ? undefined : 720">
      <v-card>
        <v-card-title>ตั้งค่าเรทน้ำหนัก & ราคา</v-card-title>
        <v-card-text>
          <div class="text-caption text-medium-emphasis mb-2">
            ราคาตลาด = (น้ำหนัก(ก.) × (C ÷ A)) ÷ B — <strong>A</strong> = จำนวนตัว/กก. (ใช้ตัวที่ใหญ่กว่า เช่น "3-4 ตัวโล" ใส่ 3),
            <strong>B</strong> ≈ 1000 ÷ A (เติมให้อัตโนมัติเมื่อกรอก A), <strong>C</strong> = ราคาของเรท
          </div>
          <div v-if="mobile" class="text-caption d-flex align-center ga-1 mb-2 text-primary">
            <v-icon icon="mdi-gesture-swipe-horizontal" size="16" /> เลื่อนตารางไปทางขวาเพื่อดูช่อง A / B / C
          </div>
          <!-- ข้อ 4: ขยายช่อง input (min-width ต่อคอลัมน์) + ลูกศรลอยบอกว่าเลื่อนขวาได้ -->
          <ScrollHint target=".v-table__wrapper">
            <v-table density="compact" class="tier-table">
              <thead>
                <tr>
                  <th>เรท</th><th>ต่ำสุด(ก.)</th><th>สูงสุด(ก.)</th><th>A ตัว/กก.</th><th>B ตัวหาร</th><th>C ราคา</th><th style="width: 44px"></th>
                </tr>
              </thead>
              <tbody>
                <tr v-for="(t, i) in tierForm" :key="i">
                  <td><v-text-field v-model="t.label" density="compact" variant="outlined" hide-details placeholder="L" /></td>
                  <td><v-text-field v-model.number="t.minG" type="number" density="compact" variant="outlined" hide-details /></td>
                  <td><v-text-field v-model.number="t.maxG" type="number" density="compact" variant="outlined" hide-details /></td>
                  <td><v-text-field v-model.number="t.perKilo" type="number" density="compact" variant="outlined" hide-details @update:model-value="syncDivisor(t)" /></td>
                  <td><v-text-field v-model.number="t.divisorG" type="number" density="compact" variant="outlined" hide-details /></td>
                  <td><v-text-field v-model.number="t.pricePerKilo" type="number" density="compact" variant="outlined" hide-details /></td>
                  <td><v-btn icon="mdi-delete" size="x-small" variant="text" color="error" @click="removeTierRow(i)" /></td>
                </tr>
              </tbody>
            </v-table>
          </ScrollHint>
          <v-btn size="small" variant="text" prepend-icon="mdi-plus" class="mt-2" @click="addTierRow">เพิ่มเรท</v-btn>
        </v-card-text>
        <v-card-actions>
          <v-btn size="small" variant="text" prepend-icon="mdi-backup-restore" @click="resetTiers">คืนค่าเรทเริ่มต้น</v-btn>
          <v-spacer />
          <v-btn @click="tierDialog = false">ยกเลิก</v-btn>
          <v-btn color="primary" :loading="saving" @click="saveTiers">บันทึก</v-btn>
        </v-card-actions>
      </v-card>
    </v-dialog>
  </div>
</template>

<style scoped>
.stat-tile {
  border: 1px solid rgba(128, 128, 128, 0.25);
  border-radius: 10px;
  padding: 10px 14px;
  height: 100%;
}
.stat-hi {
  border-color: rgb(var(--v-theme-primary));
  background: color-mix(in srgb, rgb(var(--v-theme-surface)) 88%, rgb(var(--v-theme-primary)));
}
.stat-label {
  font-size: 0.78rem;
  color: rgba(var(--v-theme-on-surface), 0.7);
}
.stat-value {
  font-size: 1.25rem;
  font-weight: 700;
}
.report-table :deep(table) {
  min-width: 1100px;
}
/* ข้อ 4: บนมือถือช่อง input ถูกบีบจนอ่านเลขไม่ออก → บังคับความกว้างขั้นต่ำแล้วให้เลื่อนแนวนอนแทน */
.tier-table :deep(table) {
  min-width: 730px;
}
.tier-table :deep(th),
.tier-table :deep(td) {
  padding-inline: 6px;
}
.tier-table :deep(td:first-child) {
  min-width: 94px;
}
.tier-table :deep(td:not(:first-child):not(:last-child)) {
  min-width: 104px;
}
.cost-table :deep(table) {
  min-width: 420px;
}
.cost-table :deep(td:first-child) {
  min-width: 160px;
}
.lot-cell {
  font-weight: 700;
  vertical-align: middle;
  background: color-mix(in srgb, rgb(var(--v-theme-surface)) 82%, rgb(var(--v-theme-primary))) !important;
}
.breakdown :deep(th),
.breakdown :deep(td) {
  font-size: 0.82rem;
}
.sheet-host {
  width: 100%;
  min-height: 560px;
}
</style>
