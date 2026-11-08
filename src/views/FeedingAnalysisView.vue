<script setup lang="ts">
import { computed, onMounted, ref, watch } from 'vue'
import { storeToRefs } from 'pinia'
import { useDisplay, useTheme } from 'vuetify'
import VueApexCharts from 'vue3-apexcharts'
import type { ApexOptions } from 'apexcharts'
import { feedingApi } from '@/services'
import { apiErrorMessage } from '@/lib/api'
import { shortDate } from '@/lib/format'
import { useSystemStore } from '@/stores/system'
import { useUiStore } from '@/stores/ui'
import { useAuthStore } from '@/stores/auth'
import { useAppTheme } from '@/lib/theme'
import { FOOD_META, FOOD_OPTIONS } from '@/lib/feedingFood'
import type {
  CrabType,
  FeedingAnalysis,
  FeedingAnalysisRound,
  FeedingGrowthSummary,
  FoodKey,
  FoodType,
} from '@/types/api'

// ════════════════════════════════════════════════════════════════════
//  หน้า "วิเคราะห์อาหาร" (Phase 24 — ฟีดแบ็ค 2026-09-13)
//  1) ให้ปลา/หอยไปเท่าไร (รอบ/กรัม/กินหมดกี่ %)
//  2) %ไข่ขึ้นต่อสัปดาห์ ช่วงที่กินปลาเป็นหลัก vs หอยเป็นหลัก (คำนวณที่ backend จากรอบวัด × มื้อที่กินจริง)
//  3) ตารางรอบ — กรอกอาหาร/กรัมย้อนหลังได้ (รอบเก่ายังไม่เคยเลือกอาหาร ระบบเดาจากป้ายการกินให้)
// ════════════════════════════════════════════════════════════════════
const systemStore = useSystemStore()
const { activeId, activeSystem } = storeToRefs(systemStore)
const ui = useUiStore()
const auth = useAuthStore()
const { mobile } = useDisplay()
const { isDark } = useAppTheme()
const vTheme = useTheme()
const canEdit = computed(() => auth.canEditSystem(activeSystem.value))

// เกณฑ์ขั้นต่ำก่อนจะสรุปว่าอาหารไหนดีกว่า — %ไข่วัดทีละ 10% ข้อมูลน้อยจะเหวี่ยงมาก
const MIN_INTERVALS = 5
const MIN_CRABS = 3
const TIE_PCT_PER_WEEK = 1

// ── ช่วงเวลา ──
type RangeKey = '30' | '90' | 'all'
const RANGES: { value: RangeKey; label: string }[] = [
  { value: '30', label: '30 วัน' },
  { value: '90', label: '90 วัน' },
  { value: 'all', label: 'ทั้งหมด' },
]
const range = ref<RangeKey>('all')

function ymdLocal(d: Date): string {
  const p = (n: number) => String(n).padStart(2, '0')
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`
}
function rangeParams(): { from?: string } {
  if (range.value === 'all') return {}
  const d = new Date()
  d.setDate(d.getDate() - Number(range.value))
  return { from: ymdLocal(d) }
}

const loading = ref(true)
const error = ref<string | null>(null)
const data = ref<FeedingAnalysis | null>(null)

async function load() {
  if (activeId.value == null) {
    data.value = null
    loading.value = false
    return
  }
  loading.value = true
  error.value = null
  try {
    data.value = await feedingApi.analysis(activeId.value, rangeParams())
  } catch (e) {
    error.value = apiErrorMessage(e)
  } finally {
    loading.value = false
  }
}
onMounted(() => systemStore.load().then(load))
watch([activeId, range], load)

const pct = (n: number, d: number) => (d ? Math.round((n / d) * 100) : null)
const signed = (n: number | null, digits = 1) =>
  n == null ? '—' : `${n > 0 ? '+' : ''}${n.toLocaleString('th-TH', { maximumFractionDigits: digits })}`
const weekLabel = (ymd: string) =>
  new Date(`${ymd}T00:00:00`).toLocaleDateString('th-TH', { day: 'numeric', month: 'short' })

// ════════════════════ 1) ให้อาหารไปเท่าไร ════════════════════
const hasRounds = computed(() => (data.value?.rounds.length ?? 0) > 0)
const foodTiles = computed(() => {
  const totals = data.value?.totals
  if (!totals) return []
  return FOOD_OPTIONS.filter((f) => f !== 'MIXED' || totals.MIXED.rounds > 0).map((f) => ({
    food: f,
    meta: FOOD_META[f],
    t: totals[f],
  }))
})
const hasGrams = computed(() => FOOD_OPTIONS.some((f) => (data.value?.totals[f].roundsWithGrams ?? 0) > 0))

type Metric = 'rounds' | 'grams'
const metric = ref<Metric>('rounds')
watch(hasGrams, (g) => {
  if (!g) metric.value = 'rounds'
})

/** สีตามอาหาร ไม่ใช่ตามลำดับซีรีส์ — ซ่อน "ผสม" แล้วปลา/หอยต้องสีเดิม */
const chartKeys = computed<FoodKey[]>(() => {
  const totals = data.value?.totals
  if (!totals) return []
  return (['FISH', 'SHELLFISH', 'MIXED', 'UNKNOWN'] as FoodKey[]).filter(
    (k) => k === 'FISH' || k === 'SHELLFISH' || totals[k].rounds > 0,
  )
})
const weekSeries = computed(() =>
  chartKeys.value.map((k) => ({
    name: `${FOOD_META[k].emoji} ${FOOD_META[k].label}`,
    data: (data.value?.byWeek ?? []).map((w) => w[k][metric.value]),
  })),
)
const weekOptions = computed<ApexOptions>(() => {
  const surface = vTheme.current.value.colors.surface
  const muted = isDark.value ? '#c3c2b7' : '#52514e'
  const unit = metric.value === 'rounds' ? 'รอบ' : 'กรัม'
  return {
    chart: { type: 'bar', stacked: true, toolbar: { show: false }, background: 'transparent', fontFamily: 'inherit' },
    theme: { mode: isDark.value ? 'dark' : 'light' },
    colors: chartKeys.value.map((k) => (isDark.value ? FOOD_META[k].dark : FOOD_META[k].color)),
    plotOptions: {
      bar: {
        columnWidth: '55%',
        borderRadius: 4,
        borderRadiusApplication: 'end',
        borderRadiusWhenStacked: 'last',
        dataLabels: {
          total: {
            enabled: true,
            formatter: (v?: string) => (v ? Number(v).toLocaleString('th-TH') : ''),
            style: { fontSize: '11px', fontWeight: 600, color: muted },
          },
        },
      },
    },
    stroke: { show: true, width: 2, colors: [surface] }, // ช่องไฟระหว่างชั้นของแท่ง
    dataLabels: { enabled: false },
    xaxis: {
      categories: (data.value?.byWeek ?? []).map((w) => weekLabel(w.week)),
      axisBorder: { show: false },
      axisTicks: { show: false },
    },
    yaxis: {
      labels: { formatter: (v: number) => Math.round(v).toLocaleString('th-TH') },
      title: { text: unit, style: { fontWeight: 400, color: muted } },
    },
    tooltip: {
      shared: true,
      intersect: false,
      x: { formatter: (v: number) => `สัปดาห์เริ่ม ${v}` },
      y: { formatter: (v: number) => `${v.toLocaleString('th-TH')} ${unit}` },
    },
    legend: { position: 'top', horizontalAlign: 'left' },
    grid: { borderColor: 'rgba(128,128,128,0.15)' },
  }
})

// ════════════════════ 2) อาหารไหนทำให้ไข่ขึ้นดีกว่า ════════════════════
const growthTypes = computed(() => (['EGG', 'MEAT'] as CrabType[]).filter((t) => data.value?.growth[t]))
const growthType = ref<CrabType>('EGG')
watch(growthTypes, (ts) => {
  if (ts.length && !ts.includes(growthType.value)) growthType.value = ts[0]
})
const pctWord = computed(() => (growthType.value === 'MEAT' ? '%เนื้อแน่น' : '%ไข่'))

const EMPTY_GROWTH: FeedingGrowthSummary = {
  intervals: 0,
  crabs: 0,
  avgDays: null,
  pctSamples: 0,
  avgPctPerWeek: null,
  medianPctPerWeek: null,
  weightSamples: 0,
  avgWeightPerWeek: null,
  gramsSamples: 0,
  gramsPerPct: null,
}
const growth = computed<Record<FoodType, FeedingGrowthSummary>>(
  () => data.value?.growth[growthType.value] ?? { FISH: EMPTY_GROWTH, SHELLFISH: EMPTY_GROWTH, MIXED: EMPTY_GROWTH },
)

const enough = (s: FeedingGrowthSummary) => s.pctSamples >= MIN_INTERVALS && s.crabs >= MIN_CRABS

type Verdict =
  | { kind: 'insufficient' }
  | { kind: 'unclear' }
  | { kind: 'tie' }
  | { kind: 'winner'; food: 'FISH' | 'SHELLFISH'; diff: number }
const verdict = computed<Verdict>(() => {
  const { FISH: fish, SHELLFISH: shell } = growth.value
  if (!enough(fish) || !enough(shell)) return { kind: 'insufficient' }
  const diffAvg = fish.avgPctPerWeek! - shell.avgPctPerWeek!
  const diffMedian = fish.medianPctPerWeek! - shell.medianPctPerWeek!
  if (Math.abs(diffAvg) < TIE_PCT_PER_WEEK) return { kind: 'tie' }
  // ค่าเฉลี่ยกับมัธยฐานชี้คนละทาง = มีปูไม่กี่ตัวดึงค่าเฉลี่ย → ยังไม่ควรฟันธง
  if (Math.sign(diffAvg) !== Math.sign(diffMedian)) return { kind: 'unclear' }
  return { kind: 'winner', food: diffAvg > 0 ? 'FISH' : 'SHELLFISH', diff: Math.abs(diffAvg) }
})

const showIntervals = ref(false)
const intervalPage = ref(1)
const INTERVAL_PAGE_SIZE = 10
const typeIntervals = computed(() => (data.value?.intervals ?? []).filter((i) => i.crabType === growthType.value))
const pagedIntervals = computed(() =>
  typeIntervals.value.slice((intervalPage.value - 1) * INTERVAL_PAGE_SIZE, intervalPage.value * INTERVAL_PAGE_SIZE),
)
watch([growthType, data], () => (intervalPage.value = 1))

// ════════════════════ 3) ตารางรอบ (กรอกย้อนหลัง) ════════════════════
const roundPage = ref(1)
const ROUND_PAGE_SIZE = 10
const pagedRounds = computed(() =>
  (data.value?.rounds ?? []).slice((roundPage.value - 1) * ROUND_PAGE_SIZE, roundPage.value * ROUND_PAGE_SIZE),
)
const foodItems = FOOD_OPTIONS.map((f) => ({ value: f, title: `${FOOD_META[f].emoji} ${FOOD_META[f].label}` }))

const gramsDraft = ref<Record<number, number | '' | null>>({})
watch(data, (d) => {
  gramsDraft.value = Object.fromEntries((d?.rounds ?? []).map((r) => [r.id, r.foodGrams]))
})

const savingRoundId = ref<number | null>(null)
async function saveRound(r: FeedingAnalysisRound, body: { foodType?: FoodType; foodGrams?: number | null }) {
  savingRoundId.value = r.id
  try {
    await feedingApi.setFood(r.id, body)
    await load() // อาหาร/กรัมเปลี่ยน → สรุปและการเติบโตคำนวณใหม่ทั้งหน้า
  } catch (e) {
    ui.error(e)
  } finally {
    savingRoundId.value = null
  }
}

async function onFoodChange(r: FeedingAnalysisRound, food: FoodType) {
  if (food === r.foodType) return
  if (r.recorded > 0 && food !== r.effectiveFood) {
    const ok = await askConfirm(
      `เปลี่ยนอาหารรอบ ${shortDate(r.feedDate)} เป็น ${FOOD_META[food].label}? ป้ายการกินของปู ${r.recorded} ตัวในรอบนั้นจะเปลี่ยนตาม (ผลกินหมด/กินน้อย/ไม่กิน คงเดิม)`,
    )
    if (!ok) return // v-select ผูก :model-value จากข้อมูล server → ยกเลิกแล้วกลับเป็นค่าเดิมเอง
  }
  await saveRound(r, { foodType: food })
}

async function onGramsCommit(r: FeedingAnalysisRound) {
  const v = gramsDraft.value[r.id]
  const next = typeof v === 'number' && Number.isFinite(v) && v >= 0 ? Math.round(v) : null
  if (next === r.foodGrams) return
  await saveRound(r, { foodGrams: next })
}

// ── ยืนยันในแอป (window.confirm กดไม่ได้บางมือถือ) ──
const confirmState = ref<{ message: string; resolve: (v: boolean) => void } | null>(null)
function askConfirm(message: string): Promise<boolean> {
  return new Promise((resolve) => (confirmState.value = { message, resolve }))
}
function closeConfirm(v: boolean) {
  confirmState.value?.resolve(v)
  confirmState.value = null
}
</script>

<template>
  <div>
    <div class="d-flex align-center mb-4 flex-wrap ga-2">
      <h1 class="text-h5 font-weight-bold">วิเคราะห์อาหาร</h1>
      <v-spacer />
      <v-btn-toggle v-model="range" density="compact" variant="outlined" divided mandatory>
        <v-btn v-for="r in RANGES" :key="r.value" :value="r.value" size="small">{{ r.label }}</v-btn>
      </v-btn-toggle>
      <v-btn variant="text" prepend-icon="mdi-refresh" :loading="loading" @click="load">รีเฟรช</v-btn>
    </div>

    <v-alert v-if="error" type="error" variant="tonal" class="mb-4">{{ error }}</v-alert>

    <v-skeleton-loader v-if="loading && !data" type="card, card, table" />

    <v-card v-else-if="!hasRounds" class="pa-8 text-center">
      <v-icon icon="mdi-food-drumstick-off-outline" size="56" color="grey" />
      <div class="text-h6 mt-2">ยังไม่มีรอบให้อาหารในช่วงนี้</div>
      <div class="text-medium-emphasis mb-4">ตั้งแผนให้อาหารและบันทึกการกินที่หน้า "ปู" แล้วข้อมูลจะมาขึ้นที่นี่</div>
      <v-btn color="primary" variant="tonal" to="/crabs" prepend-icon="mdi-fishbowl">ไปหน้าปู</v-btn>
    </v-card>

    <template v-else-if="data">
      <!-- ════ 1) ให้อาหารไปเท่าไร ════ -->
      <section class="mb-6">
        <div class="section-head">
          <v-icon icon="mdi-scale" />
          <h2 class="text-subtitle-1 font-weight-bold">ให้ปลา-หอยไปเท่าไร</h2>
        </div>

        <v-row dense class="mb-2">
          <v-col v-for="tile in foodTiles" :key="tile.food" cols="12" sm="4">
            <v-card class="food-tile pa-3 h-100" :style="{ '--food': tile.meta.color }">
              <div class="d-flex align-center ga-2 mb-1">
                <span class="tile-emoji">{{ tile.meta.emoji }}</span>
                <strong>{{ tile.meta.label }}</strong>
              </div>
              <div class="tile-value">{{ tile.t.rounds.toLocaleString('th-TH') }} <span class="tile-unit">รอบ</span></div>
              <div class="text-body-2">
                <template v-if="tile.t.roundsWithGrams">
                  {{ tile.t.grams.toLocaleString('th-TH') }} กรัม
                  <span class="text-medium-emphasis">(กรอกแล้ว {{ tile.t.roundsWithGrams }}/{{ tile.t.rounds }} รอบ)</span>
                </template>
                <span v-else class="text-medium-emphasis">ยังไม่ได้กรอกกรัม</span>
              </div>
              <div v-if="tile.t.entries" class="text-body-2 text-medium-emphasis">
                กินหมด {{ pct(tile.t.ate, tile.t.entries) }}% · กินน้อย {{ tile.t.little }} · ไม่กิน {{ tile.t.none }}
              </div>
            </v-card>
          </v-col>
        </v-row>

        <v-card class="pa-3">
          <div class="d-flex align-center flex-wrap ga-2 mb-1">
            <span class="text-body-2 font-weight-medium">รายสัปดาห์</span>
            <v-spacer />
            <v-btn-toggle v-model="metric" density="compact" variant="outlined" divided mandatory>
              <v-btn value="rounds" size="small">จำนวนรอบ</v-btn>
              <v-btn value="grams" size="small" :disabled="!hasGrams" :title="hasGrams ? '' : 'ยังไม่มีรอบที่กรอกกรัม'">กรัม</v-btn>
            </v-btn-toggle>
          </div>
          <VueApexCharts type="bar" height="260" :options="weekOptions" :series="weekSeries" />
        </v-card>
      </section>

      <!-- ════ 2) อาหารไหนทำให้ไข่ขึ้นดีกว่า ════ -->
      <section class="mb-6">
        <div class="section-head">
          <v-icon icon="mdi-egg" />
          <h2 class="text-subtitle-1 font-weight-bold">กินปลาหรือหอย {{ pctWord }}ขึ้นเร็วกว่า</h2>
          <v-spacer />
          <v-btn-toggle v-if="growthTypes.length > 1" v-model="growthType" density="compact" variant="outlined" divided mandatory>
            <v-btn value="EGG" size="small">ปูไข่</v-btn>
            <v-btn value="MEAT" size="small">ปูเนื้อ</v-btn>
          </v-btn-toggle>
        </div>

        <!-- ข้อสรุป -->
        <v-alert v-if="verdict.kind === 'winner'" type="success" variant="tonal" class="mb-3">
          ช่วงที่กิน<strong>{{ FOOD_META[verdict.food].label }}</strong>เป็นหลัก {{ pctWord }}ขึ้นเร็วกว่า
          <strong>~{{ verdict.diff.toLocaleString('th-TH', { maximumFractionDigits: 1 }) }}% ต่อสัปดาห์</strong>
          <div class="text-caption mt-1">
            ช่วงกินปลากับช่วงกินหอยเป็นคนละช่วงเวลา — อายุปู/ค่าน้ำ/อากาศต่างกันได้ ถ้าจะให้ชัวร์ ลองให้ 2 ชนิดสลับกันอีกรอบแล้วดูว่าผลยังออกทางเดิมไหม
          </div>
        </v-alert>
        <v-alert v-else-if="verdict.kind === 'tie'" type="info" variant="tonal" class="mb-3">
          {{ pctWord }}ขึ้นใกล้เคียงกัน (ต่างกันไม่ถึง {{ TIE_PCT_PER_WEEK }}% ต่อสัปดาห์) — เลือกอาหารจากราคา/ความสะดวกได้เลย
        </v-alert>
        <v-alert v-else-if="verdict.kind === 'unclear'" type="warning" variant="tonal" class="mb-3">
          ยังสรุปไม่ได้ — ค่าเฉลี่ยกับค่ากลางชี้คนละทาง แปลว่ามีปูไม่กี่ตัวดึงผล เก็บข้อมูลเพิ่มอีกสักระยะ
        </v-alert>
        <v-alert v-else type="warning" variant="tonal" class="mb-3">
          <strong>ข้อมูลยังไม่พอเทียบ</strong> — ต้องมีช่วงวัดที่กินปลาเป็นหลัก และกินหอยเป็นหลัก ฝั่งละอย่างน้อย
          {{ MIN_INTERVALS }} ช่วง จากปู {{ MIN_CRABS }} ตัวขึ้นไป (ตอนนี้ ปลา {{ growth.FISH.pctSamples }} · หอย
          {{ growth.SHELLFISH.pctSamples }}<span v-if="growth.MIXED.intervals"> · ผสม {{ growth.MIXED.intervals }}</span> ช่วง)
          <div class="text-body-2 mt-2">วิธีเก็บข้อมูลให้เทียบได้:</div>
          <ul class="text-body-2 ps-5">
            <li>วัด{{ pctWord }}ทุก ~7 วัน (บันทึกในกล่องปูตามปกติ)</li>
            <li>ให้อาหารชนิดเดียวติดกันอย่างน้อย 2 สัปดาห์ แล้วค่อยสลับ</li>
            <li>วัดตรงวันที่สลับอาหารด้วย — ช่วงวัดที่คร่อมทั้งปลาและหอยจะถูกนับเป็น "ผสม" เอามาเทียบไม่ได้</li>
          </ul>
        </v-alert>

        <v-row dense>
          <v-col v-for="f in FOOD_OPTIONS" :key="f" cols="12" sm="4">
            <v-card class="food-tile pa-3 h-100" :class="{ 'tile-muted': f === 'MIXED' }" :style="{ '--food': FOOD_META[f].color }">
              <div class="d-flex align-center ga-2 mb-1">
                <span class="tile-emoji">{{ FOOD_META[f].emoji }}</span>
                <strong>{{ f === 'MIXED' ? 'ผสม (ไม่นำมาเทียบ)' : `กิน${FOOD_META[f].label}เป็นหลัก` }}</strong>
              </div>
              <template v-if="growth[f].pctSamples">
                <div class="tile-value">
                  {{ signed(growth[f].avgPctPerWeek) }}% <span class="tile-unit">{{ pctWord }} / สัปดาห์</span>
                </div>
                <div class="text-body-2 text-medium-emphasis">
                  ค่ากลาง {{ signed(growth[f].medianPctPerWeek) }}% · {{ growth[f].pctSamples }} ช่วง จากปู {{ growth[f].crabs }} ตัว
                </div>
                <div v-if="growth[f].avgWeightPerWeek != null" class="text-body-2 text-medium-emphasis">
                  น้ำหนัก {{ signed(growth[f].avgWeightPerWeek) }} กรัม / สัปดาห์
                </div>
                <div v-if="growth[f].gramsPerPct != null" class="text-body-2 text-medium-emphasis">
                  ใช้อาหาร ~{{ growth[f].gramsPerPct!.toLocaleString('th-TH') }} กรัม ต่อ {{ pctWord }} 1%
                </div>
              </template>
              <div v-else class="text-body-2 text-medium-emphasis">ยังไม่มีช่วงวัดที่เข้าเกณฑ์</div>
            </v-card>
          </v-col>
        </v-row>

        <div class="text-caption text-medium-emphasis mt-2">
          คิดจากรอบวัดที่ติดกันของปูแต่ละตัว (ห่างกัน ≥{{ data.settings.minIntervalDays }} วัน) เทียบกับมื้อที่ปูตัวนั้นกินจริงในช่วงนั้น —
          กินปลา ≥{{ Math.round(data.settings.majorityShare * 100) }}% ของมื้อ = "กินปลาเป็นหลัก"
        </div>

        <v-btn
          v-if="typeIntervals.length"
          variant="text"
          size="small"
          class="mt-1 px-0"
          :append-icon="showIntervals ? 'mdi-chevron-up' : 'mdi-chevron-down'"
          @click="showIntervals = !showIntervals"
        >
          ดูทีละช่วงวัด ({{ typeIntervals.length }})
        </v-btn>
        <v-expand-transition>
          <v-card v-if="showIntervals" class="mt-2">
            <v-table density="compact" class="freeze-first">
              <thead>
                <tr>
                  <th>ปู</th>
                  <th>ช่วงวัด</th>
                  <th class="text-right">{{ pctWord }}</th>
                  <th class="text-right">ต่อสัปดาห์</th>
                  <th class="text-right">มื้อปลา / หอย</th>
                  <th>นับเป็น</th>
                </tr>
              </thead>
              <tbody>
                <tr v-for="i in pagedIntervals" :key="`${i.crabId}-${i.from}`">
                  <td>{{ i.boxCode || i.crabCode || '#' + i.crabId }}</td>
                  <td>{{ shortDate(i.from) }} → {{ shortDate(i.to) }} ({{ i.days }} วัน)</td>
                  <td class="text-right">{{ i.pctFrom ?? '—' }} → {{ i.pctTo ?? '—' }}</td>
                  <td class="text-right">{{ i.pctPerWeek != null ? signed(i.pctPerWeek) + '%' : '—' }}</td>
                  <td class="text-right">{{ i.fishMeals }} / {{ i.shellMeals }}</td>
                  <td>
                    <v-chip size="x-small" variant="tonal" :color="FOOD_META[i.group].color">
                      {{ FOOD_META[i.group].emoji }} {{ FOOD_META[i.group].label }}
                    </v-chip>
                  </td>
                </tr>
              </tbody>
            </v-table>
            <v-pagination
              v-if="typeIntervals.length > INTERVAL_PAGE_SIZE"
              v-model="intervalPage"
              :length="Math.ceil(typeIntervals.length / INTERVAL_PAGE_SIZE)"
              density="compact"
              :total-visible="mobile ? 3 : 7"
              class="py-2"
            />
          </v-card>
        </v-expand-transition>
      </section>

      <!-- ════ 3) รอบให้อาหาร ════ -->
      <section>
        <div class="section-head">
          <v-icon icon="mdi-calendar-check" />
          <h2 class="text-subtitle-1 font-weight-bold">รอบให้อาหาร</h2>
        </div>
        <div class="text-caption text-medium-emphasis mb-2">
          รอบก่อนมีช่องเลือกอาหาร ระบบเดาจากป้ายการกิน (ขึ้นว่า "เดาจากป้าย") — แก้อาหารหรือกรอกกรัมย้อนหลังได้ในตารางนี้
        </div>
        <v-card>
          <v-table density="compact" class="freeze-first">
            <thead>
              <tr>
                <th>วันที่</th>
                <th>อาหาร</th>
                <th>กรัม</th>
                <th class="text-right">กินหมด / น้อย / ไม่กิน</th>
                <th class="text-right">คะแนน</th>
              </tr>
            </thead>
            <tbody>
              <tr v-for="r in pagedRounds" :key="r.id">
                <td>{{ shortDate(r.feedDate) }}</td>
                <td class="food-cell">
                  <v-select
                    v-if="canEdit"
                    :model-value="r.foodType ?? (r.effectiveFood !== 'UNKNOWN' ? r.effectiveFood : null)"
                    :items="foodItems"
                    placeholder="เลือก"
                    density="compact"
                    variant="outlined"
                    hide-details
                    :loading="savingRoundId === r.id"
                    @update:model-value="(v: FoodType | null) => v && onFoodChange(r, v)"
                  />
                  <span v-else>{{ FOOD_META[r.effectiveFood].emoji }} {{ FOOD_META[r.effectiveFood].label }}</span>
                  <div v-if="r.inferred" class="text-caption text-medium-emphasis">เดาจากป้าย</div>
                </td>
                <td class="grams-cell">
                  <v-text-field
                    v-if="canEdit"
                    v-model.number="gramsDraft[r.id]"
                    type="number"
                    min="0"
                    inputmode="numeric"
                    density="compact"
                    variant="outlined"
                    hide-details
                    @blur="onGramsCommit(r)"
                    @keydown.enter="($event.target as HTMLInputElement).blur()"
                  />
                  <span v-else>{{ r.foodGrams?.toLocaleString('th-TH') ?? '—' }}</span>
                </td>
                <td class="text-right">
                  <template v-if="r.recorded">{{ r.ate }} / {{ r.little }} / {{ r.none }}</template>
                  <span v-else class="text-medium-emphasis">ไม่มีบันทึก</span>
                </td>
                <td class="text-right">{{ r.avgScore ?? '—' }}</td>
              </tr>
            </tbody>
          </v-table>
          <v-pagination
            v-if="data.rounds.length > ROUND_PAGE_SIZE"
            v-model="roundPage"
            :length="Math.ceil(data.rounds.length / ROUND_PAGE_SIZE)"
            density="compact"
            :total-visible="mobile ? 3 : 7"
            class="py-2"
          />
        </v-card>
      </section>
    </template>

    <v-dialog :model-value="!!confirmState" max-width="420" persistent>
      <v-card class="pa-4">
        <div class="text-h6 mb-2">เปลี่ยนอาหารของรอบ</div>
        <div class="text-body-2 mb-4">{{ confirmState?.message }}</div>
        <div class="d-flex justify-end ga-2">
          <v-btn variant="text" @click="closeConfirm(false)">ยกเลิก</v-btn>
          <v-btn color="primary" variant="flat" @click="closeConfirm(true)">เปลี่ยน</v-btn>
        </div>
      </v-card>
    </v-dialog>
  </div>
</template>

<style scoped>
.section-head {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 8px;
  margin-bottom: 10px;
  padding-bottom: 6px;
  border-bottom: 2px solid rgba(var(--v-theme-primary), 0.35);
}
.section-head h2 {
  margin: 0;
}
.food-tile {
  border-left: 4px solid var(--food);
}
.tile-muted {
  opacity: 0.75;
}
.tile-emoji {
  font-size: 1.3rem;
  line-height: 1;
}
.tile-value {
  font-size: 1.5rem;
  font-weight: 800;
  line-height: 1.25;
}
.tile-unit {
  font-size: 0.8rem;
  font-weight: 500;
  opacity: 0.7;
}
.food-cell {
  min-width: 150px;
  padding-block: 4px !important;
}
.grams-cell {
  min-width: 110px;
}
</style>
