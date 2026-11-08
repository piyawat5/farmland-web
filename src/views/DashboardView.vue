<script setup lang="ts">
import { onMounted, ref, watch, computed } from 'vue'
import { storeToRefs } from 'pinia'
import { useDisplay } from 'vuetify'
import VueApexCharts from 'vue3-apexcharts'
import type { ApexOptions } from 'apexcharts'
import { dashboardApi, crabApi, systemApi, transactionApi } from '@/services'
import { apiErrorMessage } from '@/lib/api'
import { baht, num } from '@/lib/format'
import { useSystemStore } from '@/stores/system'
import { useUiStore } from '@/stores/ui'
import { useAuthStore } from '@/stores/auth'
import { useAppTheme } from '@/lib/theme'
import { parseReservedCrabIds } from '@/lib/reservations'
import WeatherCard from '@/components/WeatherCard.vue'
import type { DashboardOverview, FinanceSummary, CrabAnalytics, Crab, CrabType, SizeBucket } from '@/types/api'

const systemStore = useSystemStore()
const { activeId, activeSystem } = storeToRefs(systemStore)
const ui = useUiStore()
const auth = useAuthStore()
const { mobile } = useDisplay()
const { isDark } = useAppTheme()

const canEdit = computed(() => auth.canEditSystem(activeSystem.value))
const chartMode = computed<'light' | 'dark'>(() => (isDark.value ? 'dark' : 'light'))

const loading = ref(true)
const error = ref<string | null>(null)
const overview = ref<DashboardOverview | null>(null)
const finance = ref<FinanceSummary | null>(null)
const crabs = ref<CrabAnalytics | null>(null)
const crabList = ref<Crab[]>([]) // ปูดิบ (คำนวณสต็อกสด + ข้อความโพสต์ ข้อ 5)

// ปูที่ถูกจอง (ข้อ 3.1 — โชว์ในแดชบอร์ดด้วย)
const reservedIds = ref<Set<number>>(new Set())

async function load() {
  loading.value = true
  error.value = null
  try {
    const sid = activeId.value ?? undefined
    const [o, f, c, list, resv] = await Promise.all([
      dashboardApi.overview(sid),
      dashboardApi.finance({ systemId: sid }),
      dashboardApi.crabs(sid),
      crabApi.list({ systemId: sid }),
      transactionApi.list({ kind: 'SELL', status: 'CONFIRMED' }),
    ])
    overview.value = o
    finance.value = f
    crabs.value = c
    crabList.value = list
    reservedIds.value = new Set(parseReservedCrabIds(resv).keys())
    postText.value = buildPostText()
  } catch (e) {
    error.value = apiErrorMessage(e)
  } finally {
    loading.value = false
  }
}

onMounted(() => systemStore.load().then(load))
watch(activeId, load)

const categoryLabel: Record<string, string> = {
  CRAB_SALE: 'ขายปู',
  CRAB_PURCHASE: 'ซื้อปู',
  FOOD: 'อาหาร',
  SUBSTANCE: 'สาร/จุลินทรีย์',
  EQUIPMENT: 'อุปกรณ์',
  OTHER: 'อื่นๆ',
}
const typeLabel: Record<CrabType, string> = { MEAT: 'ปูเนื้อ', EGG: 'ปูไข่', UNKNOWN: 'ไม่ระบุ' }

// ── สต็อกสด (ข้อ 5) ──
const MS_DAY = 86400000
function ageOf(c: Crab): number | null {
  if (!c.purchaseDate) return null
  return Math.floor((Date.now() - new Date(c.purchaseDate).getTime()) / MS_DAY)
}
const liveCrabs = computed(() => crabList.value.filter((c) => c.status !== 'SOLD' && c.status !== 'DEAD'))
const stock = computed(() => {
  const live = liveCrabs.value
  const ages = live.map(ageOf).filter((d): d is number => d != null)
  const avgAge = ages.length ? Math.round(ages.reduce((a, b) => a + b, 0) / ages.length) : null
  return {
    total: live.length,
    egg: live.filter((c) => c.type === 'EGG').length,
    meat: live.filter((c) => c.type === 'MEAT').length,
    ready: live.filter((c) => c.status === 'READY').length,
    fattening: live.filter((c) => c.status === 'FATTENING').length,
    reserved: live.filter((c) => reservedIds.value.has(c.id)).length,
    avgAge,
    oldestAge: ages.length ? Math.max(...ages) : null,
  }
})

// ── กราฟ (ข้อ 2.1) ────────────────────────────────────────────────────
type ChartType = NonNullable<ApexOptions['chart']>['type']
const baseChart = (type: ChartType, height = 260) => ({
  type,
  height,
  toolbar: { show: false },
  background: 'transparent',
  fontFamily: 'inherit',
})
const compact = (v: number) => new Intl.NumberFormat('th-TH', { notation: 'compact' }).format(v)

// รายรับ-รายจ่าย รายเดือน (area)
const hasMonth = computed(() => (finance.value?.byMonth.length ?? 0) > 0)
const monthSeries = computed(() => [
  { name: 'รายรับ', data: finance.value?.byMonth.map((m) => m.income) ?? [] },
  { name: 'รายจ่าย', data: finance.value?.byMonth.map((m) => m.expense) ?? [] },
])
const monthOptions = computed<ApexOptions>(() => ({
  chart: baseChart('area'),
  theme: { mode: chartMode.value },
  colors: ['#2e9e44', '#e53935'],
  dataLabels: { enabled: false },
  stroke: { curve: 'smooth', width: 2 },
  fill: { type: 'gradient', gradient: { opacityFrom: 0.35, opacityTo: 0.05 } },
  xaxis: { categories: finance.value?.byMonth.map((m) => m.month) ?? [] },
  yaxis: { labels: { formatter: compact } },
  tooltip: { y: { formatter: (v: number) => baht(v) } },
  legend: { position: 'top' as const },
  grid: { borderColor: 'rgba(128,128,128,0.15)' },
}))

// รายจ่ายแยกหมวด (donut)
const expenseCats = computed(() => (finance.value?.byCategory ?? []).filter((c) => c.expense > 0))
const hasExpense = computed(() => expenseCats.value.length > 0)
const donutSeries = computed(() => expenseCats.value.map((c) => c.expense))
const donutOptions = computed<ApexOptions>(() => ({
  chart: baseChart('donut'),
  theme: { mode: chartMode.value },
  labels: expenseCats.value.map((c) => categoryLabel[c.category] ?? c.category),
  legend: { position: 'bottom' as const },
  dataLabels: { enabled: true, formatter: (val: number) => `${Math.round(val)}%` },
  tooltip: { y: { formatter: (v: number) => baht(v) } },
  colors: ['#e53935', '#fb8c00', '#6d4c41', '#5e35b1', '#00838f', '#546e7a'],
  plotOptions: {
    pie: {
      donut: {
        labels: {
          show: true,
          total: { show: true, label: 'รายจ่ายรวม', formatter: () => baht(finance.value?.totalExpense) },
        },
      },
    },
  },
}))

// สต็อกปูแยกกลุ่ม (bar แนวนอน)
const stockSeries = computed(() => [
  { name: 'จำนวน', data: [stock.value.egg, stock.value.meat, stock.value.ready, stock.value.reserved, stock.value.fattening] },
])
const stockOptions = computed<ApexOptions>(() => ({
  chart: baseChart('bar'),
  theme: { mode: chartMode.value },
  plotOptions: { bar: { horizontal: true, borderRadius: 4, distributed: true, barHeight: '65%' } },
  colors: ['#8d6e63', '#c62828', '#43a047', '#7e57c2', '#fb8c00'],
  dataLabels: { enabled: true },
  xaxis: { categories: ['ปูไข่', 'ปูเนื้อ', 'พร้อมขาย', 'ถูกจอง', 'กำลังขุน'] },
  legend: { show: false },
  grid: { borderColor: 'rgba(128,128,128,0.15)' },
}))

// ── ข้อความโพสต์ขาย (ข้อ 5) ──
const DEFAULT_BUCKETS: SizeBucket[] = [
  { minPerKilo: 4, maxPerKilo: 5 },
  { minPerKilo: 6, maxPerKilo: 7 },
  { minPerKilo: 8, maxPerKilo: 10 },
]
const buckets = computed<SizeBucket[]>(() =>
  activeSystem.value?.sizeBuckets?.length ? activeSystem.value.sizeBuckets : DEFAULT_BUCKETS,
)
const round1 = (n: number) => Math.round(n * 10) / 10

function buildPostText(): string {
  // ข้อ 4: ตัดปูที่ถูกจองแล้วออกจากข้อความประกาศขาย (ไม่ประกาศปูที่มีคนจอง)
  const ready = crabList.value.filter(
    (c) => c.status === 'READY' && c.weightG && c.weightG > 0 && !reservedIds.value.has(c.id),
  )
  const lines: string[] = []
  for (const t of ['EGG', 'MEAT'] as CrabType[]) {
    for (const b of buckets.value) {
      const inB = ready.filter((c) => {
        if (c.type !== t) return false
        const perKilo = 1000 / (c.weightG as number)
        return perKilo >= b.minPerKilo && perKilo <= b.maxPerKilo
      })
      if (!inB.length) continue
      const kg = inB.reduce((s, c) => s + (c.weightG as number), 0) / 1000
      lines.push(`${typeLabel[t]} ไซส์ ${b.minPerKilo}-${b.maxPerKilo} ตัวโล ว่าง ${round1(kg)} โล`)
    }
  }
  return lines.length ? lines.join('\n') : 'ยังไม่มีปูพร้อมขายในช่วงไซส์ที่กำหนด'
}
const postText = ref('')
function regeneratePost() {
  postText.value = buildPostText()
}
async function copyPost() {
  try {
    await navigator.clipboard.writeText(postText.value)
    ui.success('คัดลอกข้อความแล้ว')
  } catch {
    ui.notify('คัดลอกไม่สำเร็จ — คัดลอกด้วยมือจากกล่องข้อความ', 'warning')
  }
}

// ── แก้ช่วงไซส์ (ตัวโล) — persist ที่ระบบ (ข้อ 5) ──
const bucketDialog = ref(false)
const bucketRows = ref<SizeBucket[]>([])
const bucketSaving = ref(false)
function openBucketDialog() {
  bucketRows.value = buckets.value.map((b) => ({ ...b }))
  bucketDialog.value = true
}
function addBucketRow() {
  bucketRows.value.push({ minPerKilo: 1, maxPerKilo: 1 })
}
function removeBucketRow(i: number) {
  bucketRows.value.splice(i, 1)
}
async function saveBuckets() {
  if (activeId.value == null) return
  bucketSaving.value = true
  try {
    const clean = bucketRows.value
      .map((b) => ({ minPerKilo: Number(b.minPerKilo), maxPerKilo: Number(b.maxPerKilo) }))
      .filter((b) => b.minPerKilo > 0 && b.maxPerKilo >= b.minPerKilo)
    await systemApi.update(activeId.value, { sizeBuckets: clean })
    await systemStore.load(true)
    regeneratePost()
    ui.success('บันทึกช่วงไซส์แล้ว')
    bucketDialog.value = false
  } catch (e) {
    ui.error(e)
  } finally {
    bucketSaving.value = false
  }
}

// ── ตั้งค่าพิกัดสภาพอากาศ (ข้อ 2.2 + item 6: config inline) ──
const weatherDialog = ref(false)
const weatherForm = ref<{ place: string; lat: number | null; lng: number | null }>({ place: '', lat: null, lng: null })
const weatherSaving = ref(false)
function openWeatherDialog() {
  weatherForm.value = {
    place: activeSystem.value?.weatherPlace ?? '',
    lat: activeSystem.value?.weatherLat ?? null,
    lng: activeSystem.value?.weatherLng ?? null,
  }
  weatherDialog.value = true
}
function useMyLocation() {
  if (!navigator.geolocation) {
    ui.notify('เบราว์เซอร์ไม่รองรับการขอตำแหน่ง', 'warning')
    return
  }
  navigator.geolocation.getCurrentPosition(
    (pos) => {
      weatherForm.value.lat = Number(pos.coords.latitude.toFixed(4))
      weatherForm.value.lng = Number(pos.coords.longitude.toFixed(4))
      ui.success('ดึงตำแหน่งปัจจุบันแล้ว')
    },
    () => ui.notify('ขอตำแหน่งไม่สำเร็จ — กรอกพิกัดเองได้', 'warning'),
  )
}
async function saveWeather() {
  if (activeId.value == null) return
  weatherSaving.value = true
  try {
    await systemApi.update(activeId.value, {
      weatherPlace: weatherForm.value.place.trim() || null,
      weatherLat: weatherForm.value.lat,
      weatherLng: weatherForm.value.lng,
    })
    await systemStore.load(true)
    ui.success('บันทึกตำแหน่งสภาพอากาศแล้ว')
    weatherDialog.value = false
  } catch (e) {
    ui.error(e)
  } finally {
    weatherSaving.value = false
  }
}

// ── ส่งออกรายงาน CSV (ข้อ 6) ──
const exporting = ref(false)
async function exportCsv() {
  exporting.value = true
  try {
    const blob = await crabApi.exportCsv(activeId.value ?? undefined)
    const url = URL.createObjectURL(blob)
    const a = document.createElement('a')
    a.href = url
    a.download = `crabs-${new Date().toISOString().slice(0, 10)}.csv`
    a.click()
    URL.revokeObjectURL(url)
  } catch (e) {
    ui.error(e)
  } finally {
    exporting.value = false
  }
}

// การ์ด KPI (restyle ข้อ 2.1)
const kpis = computed(() => [
  { label: 'รายรับรวม', value: baht(finance.value?.totalIncome), icon: 'mdi-cash-plus', color: '#2e9e44' },
  { label: 'รายจ่ายรวม', value: baht(finance.value?.totalExpense), icon: 'mdi-cash-minus', color: '#e53935' },
  {
    label: 'กำไรสุทธิ',
    value: baht(finance.value?.net),
    icon: 'mdi-finance',
    color: (finance.value?.net ?? 0) >= 0 ? '#1565c0' : '#e53935',
  },
  { label: 'งานค้าง', value: `${num(overview.value?.pendingTasks)} รายการ`, icon: 'mdi-bell-alert', color: '#f57f17' },
])

// ป้ายชนิดปูมีสี+ไอคอน (ตกแต่งตาราง ข้อ 4.1)
const typeChip: Record<CrabType, { color: string; icon: string; label: string }> = {
  EGG: { color: '#8d6e63', icon: 'mdi-egg', label: 'ปูไข่' },
  MEAT: { color: '#c62828', icon: 'mdi-food-drumstick', label: 'ปูเนื้อ' },
  UNKNOWN: { color: 'grey', icon: 'mdi-help-circle-outline', label: 'ไม่ระบุ' },
}
const categoryIcon: Record<string, string> = {
  CRAB_SALE: 'mdi-cash',
  CRAB_PURCHASE: 'mdi-cart',
  FOOD: 'mdi-food',
  SUBSTANCE: 'mdi-flask',
  EQUIPMENT: 'mdi-tools',
  OTHER: 'mdi-dots-horizontal',
}

// ── pagination ตารางกำไรต่อวันเลี้ยง (ข้อ 1.3) ──
const profitPage = ref(1)
const profitPageSize = ref(10)
const profitPageSizes = [5, 10, 20, 50]
const profitItems = computed(() => crabs.value?.items ?? [])
const profitPageCount = computed(() => Math.max(1, Math.ceil(profitItems.value.length / profitPageSize.value)))
const pagedProfitItems = computed(() => {
  const start = (profitPage.value - 1) * profitPageSize.value
  return profitItems.value.slice(start, start + profitPageSize.value)
})
watch([profitPageSize, () => profitItems.value.length], () => {
  if (profitPage.value > profitPageCount.value) profitPage.value = profitPageCount.value
})
</script>

<template>
  <div>
    <div class="d-flex align-center mb-4 flex-wrap ga-2">
      <h1 class="text-h5 font-weight-bold">แดชบอร์ด</h1>
      <v-spacer />
      <v-btn variant="text" prepend-icon="mdi-download" :loading="exporting" @click="exportCsv">ส่งออก CSV</v-btn>
      <v-btn variant="text" prepend-icon="mdi-refresh" :loading="loading" @click="load">รีเฟรช</v-btn>
    </div>

    <v-alert v-if="error" type="error" variant="tonal" class="mb-4">
      โหลดข้อมูลไม่สำเร็จ: {{ error }}
      <div class="text-caption mt-1">ตรวจว่า backend รันอยู่ที่ http://localhost:3000 และตั้ง VITE_API_BASE_URL ถูก</div>
    </v-alert>

    <template v-if="loading">
      <v-skeleton-loader type="card, card, card" />
    </template>

    <template v-else>
      <!-- ═══ SECTION 1: ภาพรวม (KPI + อากาศ) ═══ -->
      <section class="dash-section">
        <div class="dash-section__head">
          <v-icon icon="mdi-view-dashboard-variant" />
          <span>ภาพรวม</span>
        </div>
        <v-row>
          <!-- KPI 2x2 — สูงคงที่ ไม่ยืดเป็นการ์ดยักษ์ (ข้อ 1.3) กระจายเต็มความสูงให้เท่าการ์ดอากาศ -->
          <v-col cols="12" md="8" class="d-flex">
            <v-row class="flex-grow-1 kpi-grid" align-content="space-between">
              <v-col v-for="k in kpis" :key="k.label" cols="6">
                <v-card class="kpi-tile" :elevation="2" :style="{ '--kpi': k.color }">
                  <v-avatar :color="k.color" size="44" variant="flat" class="flex-shrink-0">
                    <v-icon :icon="k.icon" color="white" size="24" />
                  </v-avatar>
                  <div class="min-w-0">
                    <div class="text-caption text-medium-emphasis">{{ k.label }}</div>
                    <div class="kpi-value font-weight-bold text-truncate">{{ k.value }}</div>
                  </div>
                </v-card>
              </v-col>
            </v-row>
          </v-col>
          <v-col cols="12" md="4">
            <WeatherCard
              :lat="activeSystem?.weatherLat ?? null"
              :lng="activeSystem?.weatherLng ?? null"
              :place="activeSystem?.weatherPlace ?? null"
              :can-config="canEdit"
              @configure="openWeatherDialog"
            />
          </v-col>
        </v-row>
      </section>

      <!-- ═══ SECTION 2: การเงิน (รายรับ-รายจ่าย) ═══ -->
      <section class="dash-section">
        <div class="dash-section__head">
          <v-icon icon="mdi-finance" />
          <span>การเงิน</span>
        </div>
        <v-row>
          <v-col cols="12" md="7" class="d-flex">
            <v-card :elevation="2" class="flex-grow-1">
              <v-card-title class="text-subtitle-1">รายรับ-รายจ่าย รายเดือน</v-card-title>
              <v-divider />
              <v-card-text>
                <VueApexCharts v-if="hasMonth" type="area" height="260" :options="monthOptions" :series="monthSeries" />
                <div v-else class="text-medium-emphasis text-center py-8">ยังไม่มีข้อมูลบัญชี</div>
              </v-card-text>
            </v-card>
          </v-col>
          <v-col cols="12" md="5" class="d-flex">
            <v-card :elevation="2" class="flex-grow-1">
              <v-card-title class="text-subtitle-1">รายจ่ายแยกหมวด</v-card-title>
              <v-divider />
              <v-card-text>
                <VueApexCharts v-if="hasExpense" type="donut" height="260" :options="donutOptions" :series="donutSeries" />
                <div v-else class="text-medium-emphasis text-center py-8">ยังไม่มีรายจ่าย</div>
              </v-card-text>
            </v-card>
          </v-col>

          <!-- รายรับ-จ่าย แยกหมวด (ตาราง) -->
          <v-col v-if="finance?.byCategory.length" cols="12">
            <v-card :elevation="2">
              <v-card-title class="text-subtitle-1">รายรับ-รายจ่าย แยกหมวด</v-card-title>
              <v-divider />
              <v-table density="comfortable" class="freeze-first">
                <thead>
                  <tr><th>หมวด</th><th class="text-right">รายรับ</th><th class="text-right">รายจ่าย</th><th class="text-right">สุทธิ</th></tr>
                </thead>
                <tbody>
                  <tr v-for="c in finance.byCategory" :key="c.category">
                    <td>
                      <v-icon :icon="categoryIcon[c.category] ?? 'mdi-tag'" size="18" class="me-2 text-medium-emphasis" />
                      {{ categoryLabel[c.category] ?? c.category }}
                    </td>
                    <td class="text-right text-success">{{ baht(c.income) }}</td>
                    <td class="text-right text-error">{{ baht(c.expense) }}</td>
                    <td class="text-right font-weight-bold" :class="c.net >= 0 ? 'text-success' : 'text-error'">{{ baht(c.net) }}</td>
                  </tr>
                </tbody>
              </v-table>
            </v-card>
          </v-col>
        </v-row>
      </section>

      <!-- ═══ SECTION 3: สต็อกปู ═══ -->
      <section class="dash-section">
        <div class="dash-section__head">
          <v-icon icon="mdi-fishbowl" />
          <span>สต็อกปู</span>
        </div>
        <v-row>
          <v-col cols="12" md="7" class="d-flex">
            <v-card :elevation="2" class="flex-grow-1">
              <v-card-title class="text-subtitle-1">สต็อกปูปัจจุบัน</v-card-title>
              <v-divider />
              <v-card-text>
                <v-row dense>
                  <v-col cols="6" sm="4"><div class="text-caption">ปูทั้งหมด</div><div class="text-h6">{{ stock.total }} ตัว</div></v-col>
                  <v-col cols="6" sm="4"><div class="text-caption">ปูไข่</div><div class="text-h6">{{ stock.egg }} ตัว</div></v-col>
                  <v-col cols="6" sm="4"><div class="text-caption">ปูเนื้อ</div><div class="text-h6">{{ stock.meat }} ตัว</div></v-col>
                  <v-col cols="6" sm="4"><div class="text-caption">พร้อมขาย</div><div class="text-h6 text-success">{{ stock.ready }} ตัว</div></v-col>
                  <v-col cols="6" sm="4"><div class="text-caption">ถูกจอง</div><div class="text-h6" style="color:#7e57c2">{{ stock.reserved }} ตัว</div></v-col>
                  <v-col cols="6" sm="4"><div class="text-caption">อายุเลี้ยงเฉลี่ย</div><div class="text-h6">{{ stock.avgAge != null ? stock.avgAge + ' วัน' : '—' }}</div></v-col>
                </v-row>
              </v-card-text>
            </v-card>
          </v-col>
          <v-col cols="12" md="5" class="d-flex">
            <v-card :elevation="2" class="flex-grow-1">
              <v-card-title class="text-subtitle-1">องค์ประกอบสต็อก</v-card-title>
              <v-divider />
              <v-card-text>
                <VueApexCharts type="bar" height="240" :options="stockOptions" :series="stockSeries" />
              </v-card-text>
            </v-card>
          </v-col>

          <!-- ข้อความโพสต์ขาย (ข้อ 5) -->
          <v-col cols="12">
            <v-card :elevation="2">
              <v-card-title class="d-flex align-center flex-wrap ga-2">
                <span class="text-subtitle-1">ข้อความประกาศขาย (คัดลอกไปโพสต์ได้เลย)</span>
                <v-spacer />
                <v-btn size="small" variant="text" prepend-icon="mdi-tune" @click="openBucketDialog">ตั้งช่วงไซส์</v-btn>
                <v-btn size="small" variant="text" prepend-icon="mdi-refresh" @click="regeneratePost">สร้างใหม่</v-btn>
              </v-card-title>
              <v-divider />
              <v-card-text>
                <div class="text-caption text-medium-emphasis mb-2">
                  สรุปจากปู <strong>พร้อมขาย</strong> แยกตามช่วงไซส์ (ตัวโล) — แก้ข้อความได้ก่อนคัดลอก
                </div>
                <v-textarea v-model="postText" variant="outlined" rows="4" auto-grow hide-details prepend-inner-icon="mdi-message-text-outline" />
                <div class="d-flex mt-2">
                  <v-spacer />
                  <v-btn color="primary" variant="flat" prepend-icon="mdi-content-copy" @click="copyPost">คัดลอกข้อความ</v-btn>
                </div>
              </v-card-text>
            </v-card>
          </v-col>
        </v-row>
      </section>

      <!-- ═══ SECTION 4: สรุปการขุน (ปูที่ขายแล้ว) ═══ -->
      <section class="dash-section">
        <div class="dash-section__head">
          <v-icon icon="mdi-chart-line" />
          <span>สรุปการขุน (ปูที่ขายแล้ว)</span>
        </div>
        <!-- สรุปการขุน = การ์ดสถิติเล็ก 4 ใบ (pain point #3) -->
        <v-row>
          <v-col cols="6" md="3" class="d-flex">
            <v-card :elevation="2" class="stat-tile flex-grow-1"><div class="text-caption text-medium-emphasis">ขายแล้ว</div><div class="text-h6 font-weight-bold">{{ num(crabs?.soldCount) }} ตัว</div></v-card>
          </v-col>
          <v-col cols="6" md="3" class="d-flex">
            <v-card :elevation="2" class="stat-tile flex-grow-1"><div class="text-caption text-medium-emphasis">กำไรรวม</div><div class="text-h6 font-weight-bold text-success">{{ baht(crabs?.totalProfit) }}</div></v-card>
          </v-col>
          <v-col cols="6" md="3" class="d-flex">
            <v-card :elevation="2" class="stat-tile flex-grow-1"><div class="text-caption text-medium-emphasis">วันเลี้ยงเฉลี่ย</div><div class="text-h6 font-weight-bold">{{ num(crabs?.avgDurationDays, ' วัน') }}</div></v-card>
          </v-col>
          <v-col cols="6" md="3" class="d-flex">
            <v-card :elevation="2" class="stat-tile flex-grow-1"><div class="text-caption text-medium-emphasis">กำไร/วัน เฉลี่ย</div><div class="text-h6 font-weight-bold">{{ baht(crabs?.avgProfitPerDay) }}</div></v-card>
          </v-col>
        </v-row>

        <!-- ตารางกำไรต่อวันของปูที่ขายแล้ว + pagination (ข้อ 1.3) -->
        <v-card v-if="profitItems.length" :elevation="2" class="mt-1">
          <v-card-title class="text-subtitle-1">กำไรต่อวันเลี้ยง</v-card-title>
          <v-divider />
          <v-table density="comfortable" class="freeze-first">
            <thead>
              <tr>
                <th>รหัส</th><th>ชนิด</th><th class="text-right">น้ำหนัก(ก.)</th>
                <th class="text-right">วันเลี้ยง</th><th class="text-right">กำไร</th><th class="text-right">กำไร/วัน</th>
              </tr>
            </thead>
            <tbody>
              <tr v-for="it in pagedProfitItems" :key="it.id">
                <td class="font-weight-medium">{{ it.code ?? '#' + it.id }}</td>
                <td>
                  <v-chip :color="typeChip[it.type].color" size="small" label variant="tonal">
                    <v-icon :icon="typeChip[it.type].icon" size="16" start />
                    {{ typeChip[it.type].label }}
                  </v-chip>
                </td>
                <td class="text-right">{{ it.weightG ?? '—' }}</td>
                <td class="text-right">{{ it.durationDays ?? '—' }}</td>
                <td class="text-right font-weight-medium" :class="(it.profit ?? 0) >= 0 ? 'text-success' : 'text-error'">{{ baht(it.profit) }}</td>
                <td class="text-right font-weight-bold">{{ baht(it.profitPerDay) }}</td>
              </tr>
            </tbody>
          </v-table>
          <!-- ตัวควบคุมหน้า + ขนาดหน้า (ข้อ 1.3) -->
          <div class="d-flex align-center flex-wrap ga-3 pa-3">
            <v-select
              v-model="profitPageSize"
              :items="profitPageSizes"
              density="compact"
              variant="outlined"
              hide-details
              prepend-inner-icon="mdi-format-list-numbered"
              style="max-width: 130px"
              label="ต่อหน้า"
            />
            <span class="text-caption text-medium-emphasis">ทั้งหมด {{ profitItems.length }} ตัว</span>
            <v-spacer />
            <v-pagination v-model="profitPage" :length="profitPageCount" density="comfortable" total-visible="5" />
          </div>
        </v-card>
      </section>
    </template>

    <!-- dialog ตั้งช่วงไซส์ (ตัวโล) -->
    <v-dialog v-model="bucketDialog" :fullscreen="mobile" :max-width="mobile ? undefined : 460">
      <v-card>
        <v-card-title>ตั้งช่วงไซส์ (ตัวโล)</v-card-title>
        <v-card-text>
          <div class="text-caption text-medium-emphasis mb-2">
            กำหนดช่วงจำนวนปูต่อกิโล เช่น 4–5 ตัวโล (ปูตัวใหญ่), 8–10 ตัวโล (ปูตัวเล็ก)
          </div>
          <v-row v-for="(b, i) in bucketRows" :key="i" dense align="center">
            <v-col cols="5"><v-text-field v-model.number="b.minPerKilo" type="number" label="ตั้งแต่ (ตัวโล)" variant="outlined" density="compact" hide-details min="1" prepend-inner-icon="mdi-arrow-down-bold" /></v-col>
            <v-col cols="5"><v-text-field v-model.number="b.maxPerKilo" type="number" label="ถึง (ตัวโล)" variant="outlined" density="compact" hide-details min="1" prepend-inner-icon="mdi-arrow-up-bold" /></v-col>
            <v-col cols="2" class="text-center"><v-btn icon="mdi-delete" size="small" variant="text" color="error" @click="removeBucketRow(i)" /></v-col>
          </v-row>
          <v-btn class="mt-2" size="small" variant="text" prepend-icon="mdi-plus" @click="addBucketRow">เพิ่มช่วง</v-btn>
        </v-card-text>
        <v-card-actions>
          <v-spacer />
          <v-btn @click="bucketDialog = false">ยกเลิก</v-btn>
          <v-btn color="primary" :loading="bucketSaving" @click="saveBuckets">บันทึก</v-btn>
        </v-card-actions>
      </v-card>
    </v-dialog>

    <!-- dialog ตั้งค่าตำแหน่งสภาพอากาศ (ข้อ 2.2) -->
    <v-dialog v-model="weatherDialog" :fullscreen="mobile" :max-width="mobile ? undefined : 440">
      <v-card>
        <v-card-title>ตั้งค่าตำแหน่งสภาพอากาศ</v-card-title>
        <v-card-text>
          <v-text-field v-model="weatherForm.place" label="ชื่อสถานที่ (แสดงบนการ์ด)" variant="outlined" density="comfortable" placeholder="เช่น สมุทรสาคร" prepend-inner-icon="mdi-map-marker" />
          <v-row dense>
            <v-col cols="6"><v-text-field v-model.number="weatherForm.lat" type="number" label="ละติจูด" variant="outlined" density="comfortable" prepend-inner-icon="mdi-latitude" /></v-col>
            <v-col cols="6"><v-text-field v-model.number="weatherForm.lng" type="number" label="ลองจิจูด" variant="outlined" density="comfortable" prepend-inner-icon="mdi-longitude" /></v-col>
          </v-row>
          <v-btn variant="tonal" size="small" prepend-icon="mdi-crosshairs-gps" @click="useMyLocation">ใช้ตำแหน่งปัจจุบัน</v-btn>
          <div class="text-caption text-medium-emphasis mt-2">เว้นว่าง = ใช้ค่าเริ่มต้น (กรุงเทพฯ)</div>
        </v-card-text>
        <v-card-actions>
          <v-spacer />
          <v-btn @click="weatherDialog = false">ยกเลิก</v-btn>
          <v-btn color="primary" :loading="weatherSaving" @click="saveWeather">บันทึก</v-btn>
        </v-card-actions>
      </v-card>
    </v-dialog>
  </div>
</template>

<style scoped>
/* ── section ใหญ่ (ข้อ 1.1) — หัวข้อมีเส้นใต้สีธีม แบ่งกลุ่มให้ชัด ── */
.dash-section {
  margin-bottom: 28px;
}
.dash-section__head {
  display: flex;
  align-items: center;
  gap: 8px;
  font-size: 1.05rem;
  font-weight: 800;
  color: rgb(var(--v-theme-primary));
  padding-bottom: 8px;
  margin-bottom: 12px;
  border-bottom: 2px solid rgba(var(--v-theme-primary), 0.18);
}
.dash-section__head .v-icon {
  font-size: 22px;
}

/* ── KPI tile (ข้อ 1.3) — สูงคงที่ ไม่ยืดเป็นการ์ดยักษ์, มีแถบสีซ้าย ── */
.kpi-grid {
  height: 100%;
}
.kpi-tile {
  display: flex;
  align-items: center;
  gap: 12px;
  padding: 14px 16px;
  min-height: 82px;
  border-left: 4px solid var(--kpi, rgb(var(--v-theme-primary)));
}
.kpi-value {
  font-size: 1.15rem;
  line-height: 1.3;
}
.min-w-0 {
  min-width: 0;
}

/* ── การ์ดสถิติเล็ก (สรุปการขุน) ── */
.stat-tile {
  padding: 14px 16px;
}
</style>
