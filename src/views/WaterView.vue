<script setup lang="ts">
import { computed, onMounted, ref, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { useToast } from 'primevue/usetoast'
import { api, errorMessage } from '@/api'
import type { WaterLatest, WaterParam, WaterState, WaterTestRow } from '@/api/types'
import AttentionMark from '@/components/AttentionMark.vue'
import TipCards from '@/components/learn/TipCards.vue'
import AdviceList from '@/components/water/AdviceList.vue'
import ParamSheet from '@/components/water/ParamSheet.vue'
import RecordDialog from '@/components/water/RecordDialog.vue'
import Sparkline from '@/components/water/Sparkline.vue'
import TargetsDialog from '@/components/water/TargetsDialog.vue'
import TestKitsDialog from '@/components/water/TestKitsDialog.vue'
import WaterBottle from '@/components/water/WaterBottle.vue'
import ZoneNotes from '@/components/water/ZoneNotes.vue'
import { fmtDayLong, fmtTime, relDay } from '@/lib/date'
import { STATUS_TEXT, ZONE_SEVERITY, ZONE_TEXT, assess, fmtAdj, fmtNum, hasTarget, isPending, rangeText, shortName, type ParamLite } from '@/lib/water'
import { useAttentionStore } from '@/stores/attention'
import { useAuthStore } from '@/stores/auth'
import { useFarmStore } from '@/stores/farm'
import { useRemindersStore } from '@/stores/reminders'
import { useTipsStore } from '@/stores/tips'

// ════════════════════════════════════════════════════════════════════
//  น้ำ (P5 · ข้อ 4.10) — แทน "สูตรปรุงน้ำ" + "คลังสาร" ของ v1
//  1) สถานะตอนนี้: ✓ ปกติทุกค่า / ค่าที่หลุด → ต้องใส่อะไรเท่าไร [ใส่แล้ว ✓]
//  2) ค่าที่วัด: การ์ดละค่า (ค่าล่าสุด · เกณฑ์ · กราฟเล็ก) แตะ = ตั้งเกณฑ์ + กฎปรุงน้ำเป็นประโยคเดียว
//  3) ประวัติ: การ์ดรายวัน ชิปเขียว=ปกติ แดง=หลุด แตะ = แก้/ลบ
// ════════════════════════════════════════════════════════════════════

const farm = useFarmStore()
const attention = useAttentionStore()
const reminders = useRemindersStore()
const tips = useTipsStore()
const route = useRoute()
const router = useRouter()
const toast = useToast()

const state = ref<WaterState | null>(null)
const tests = ref<WaterTestRow[]>([])
const hasMore = ref(false)
const loading = ref(false)
const tab = ref<'now' | 'history'>('now')
const recordOpen = ref(false)
const editTest = ref<WaterTestRow | null>(null)
const editOpen = ref(false)
const targetsOpen = ref(false)
const kitsOpen = ref(false)
const sheet = ref<{ open: boolean; paramId: number | null }>({ open: false, paramId: null })

const PAGE = 20

async function load() {
  const id = farm.current?.id
  if (!id) return
  loading.value = true
  try {
    const [st, ts] = await Promise.all([api.water.state(id), api.water.tests(id, { take: PAGE })])
    state.value = st
    tests.value = ts
    hasMore.value = ts.length === PAGE
    // การ์ดแนะนำ L5 (อัลคาไลน์ต่ำติด · ค่าแกว่ง ฯลฯ) คิดจากผลวัด → โหลดใหม่ทุกครั้งที่ผลวัดเปลี่ยน
    void tips.load()
  } catch (e) {
    toast.add({ severity: 'error', summary: errorMessage(e), life: 4000 })
  } finally {
    loading.value = false
  }
}

async function more() {
  const id = farm.current?.id
  const last = tests.value[tests.value.length - 1]
  if (!id || !last) return
  try {
    const ts = await api.water.tests(id, { take: PAGE, before: last.testedAt })
    tests.value = [...tests.value, ...ts]
    hasMore.value = ts.length === PAGE
  } catch (e) {
    toast.add({ severity: 'error', summary: errorMessage(e), life: 4000 })
  }
}

onMounted(async () => {
  await farm.ensureLoaded()
  await load()
  if (farm.current && state.value) {
    if (route.query.action === 'record') recordOpen.value = true
    if (route.query.action === 'targets') targetsOpen.value = true
  }
  if (route.query.action) router.replace({ query: {} })
})
watch(() => farm.current?.id, load)

async function afterChange() {
  await load()
  void attention.load()
  void reminders.load(true)
}

const active = computed(() => state.value?.params.filter((p) => p.active) ?? [])
const hidden = computed(() => state.value?.params.filter((p) => !p.active) ?? [])
const latestOf = (id: number): WaterLatest | null => state.value?.latest.find((l) => l.paramId === id) ?? null
const missing = computed(() => active.value.filter((p) => !hasTarget(p)).length)
const auth = useAuthStore()
/** L4: เกณฑ์มาตรฐานที่ระบบตั้งให้ตอนสร้างระบบ ยังไม่ได้ตรวจ */
const confirmTargets = computed(() => auth.has('starter') && !!state.value?.confirmNeeded)
const pending = computed(() => state.value?.advice.filter(isPending).length ?? 0)
const paramOf = (id: number) => state.value?.params.find((p) => p.id === id) ?? null

// ── ปริมาณน้ำ: กฎใส่สารมาตรฐานคิดจำนวนจากลิตร · ระบบเก่ายังไม่ได้ใส่ → ถามตรงนี้ครั้งเดียว ──
const needLiters = computed(() => !!farm.current && farm.current.waterLiters == null && !!state.value?.params.some((p) => p.rules.some((r) => r.auto && r.action === 'DOSE')))
const litersIn = ref<number | null>(null)
const savingLiters = ref(false)
async function saveLiters() {
  const id = farm.current?.id
  if (savingLiters.value || !id || !litersIn.value || litersIn.value < 10) return
  savingLiters.value = true
  try {
    await farm.updateSystem(id, { waterLiters: litersIn.value })
    toast.add({ severity: 'success', summary: 'บันทึกปริมาณน้ำแล้ว', detail: 'ระบบคำนวณจำนวนสารปรุงน้ำให้แล้ว', life: 3000 })
    await afterChange()
  } catch (e) {
    toast.add({ severity: 'error', summary: errorMessage(e), life: 4000 })
  } finally {
    savingLiters.value = false
  }
}

/** จุดกราฟของค่า 1 ค่า (เก่า → ใหม่) จากประวัติที่โหลดมา */
function pointsOf(id: number) {
  const pts: { t: string; v: number }[] = []
  for (const t of tests.value) {
    const r = t.readings.find((x) => x.paramId === id)
    if (r) pts.push({ t: t.testedAt, v: r.value })
    if (pts.length >= 20) break
  }
  return pts.reverse()
}

const tone = (p: WaterParam) => {
  const l = latestOf(p.id)
  if (!l) return 'none'
  // ค่าน้ำแบบใหม่: โซนบอกสี (เฝ้าดู = เหลือง · อันตราย = แดง)
  if (l.zone === 'danger') return 'danger'
  if (l.zone === 'watch') return 'watch'
  return l.status === 'LOW' || l.status === 'HIGH' ? 'off' : l.status === 'OK' ? 'ok' : 'none'
}
/** ป้ายบนการ์ด: โซน (ค่าน้ำแบบใหม่) หรือ ต่ำ/สูง/ปกติ */
function tagOf(p: WaterParam) {
  const l = latestOf(p.id)
  if (!l) return null
  if (l.zone) return { text: ZONE_TEXT[l.zone], sev: ZONE_SEVERITY[l.zone] }
  if (l.status === 'NA') return null
  return { text: STATUS_TEXT[l.status], sev: tone(p) === 'off' ? 'warn' : 'success' }
}
const when = (d: string) => (relDay(d) === 'วันนี้' ? `วันนี้ ${fmtTime(d)}` : relDay(d) === 'เมื่อวาน' ? `เมื่อวาน ${fmtTime(d)}` : fmtDayLong(d))

function openSheet(paramId: number | null) {
  sheet.value = { open: true, paramId }
}
function openTest(t: WaterTestRow) {
  editTest.value = t
  editOpen.value = true
}
function onTargets(st: WaterState) {
  state.value = st
  void afterChange()
}

// ── ประวัติ: จัดกลุ่มตามวัน ──
const days = computed(() => {
  const out: { day: string; tests: WaterTestRow[] }[] = []
  for (const t of tests.value) {
    const day = fmtDayLong(t.testedAt)
    const g = out[out.length - 1]
    if (g?.day === day) g.tests.push(t)
    else out.push({ day, tests: [t] })
  }
  return out
})
const lite = computed<ParamLite[]>(() => state.value?.params.map((p) => ({ id: p.id, key: p.key, unit: p.unit, min: p.min, max: p.max })) ?? [])
/** ชิปของผลวัด 1 ครั้ง (ค่าน้ำแบบใหม่: แอมโมเนียคิดตาม pH ของครั้งนั้น · อันตราย = แดงเข้ม) */
function chip(r: { paramId: number; value: number }, t: WaterTestRow) {
  const p = paramOf(r.paramId)
  const pl = lite.value.find((x) => x.id === r.paramId)
  if (!p || !pl) return null
  const a = assess(pl, r.value, t.readings, lite.value, !!state.value?.v2)
  const off = a.status === 'LOW' || a.status === 'HIGH'
  return {
    p,
    text: `${shortName(p)} ${fmtNum(r.value)}`,
    tone: a.zone === 'danger' ? 'danger' : off ? 'off' : a.status === 'OK' ? 'ok' : 'na',
    title: `${p.name} ${a.zone ? ZONE_TEXT[a.zone] : STATUS_TEXT[a.status]}`,
  }
}
const chipsOf = (t: WaterTestRow) => {
  const order = new Map(state.value?.params.map((p, i) => [p.id, i]) ?? [])
  return [...t.readings]
    .sort((a, b) => (order.get(a.paramId) ?? 0) - (order.get(b.paramId) ?? 0))
    .map((r) => chip(r, t))
    .filter((c) => !!c)
}
</script>

<template>
  <div class="flex flex-col gap-4">
    <div class="card fd-section">
      <div class="fd-top">
        <div class="min-w-0 flex-1">
          <h1 class="page-title">น้ำ</h1>
          <p class="page-sub">วัดแล้วบันทึก ระบบบอกทันทีว่าต้องใส่อะไรเท่าไร</p>
        </div>
        <!-- ⚠ ตั้งเกณฑ์แล้วแต่ยังไม่เคยวัด (water_first_test) → ชี้ปุ่มนี้ต่อจาก "ตั้งเกณฑ์" -->
        <AttentionMark v-if="farm.current && state" k="water-record" align="end">
          <Button label="บันทึกค่าน้ำ" icon="pi pi-plus" size="large" data-tour="water-record" @click="recordOpen = true" />
        </AttentionMark>
      </div>
      <span v-if="farm.systems.length > 1 && farm.current" class="text-sm text-muted-color">{{ farm.current.name }}</span>
    </div>

    <!-- ยังไม่มีระบบ -->
    <div v-if="farm.loaded && !farm.current" class="card fd-section fd-empty">
      <p class="text-lg m-0">สร้างระบบปูก่อน แล้วค่อยตั้งค่าน้ำ</p>
      <Button label="สร้างระบบปู" icon="pi pi-plus" @click="farm.openSystemDialog()" />
    </div>

    <template v-else-if="state">
      <!-- ยังไม่ได้ตั้งเกณฑ์ -->
      <div v-if="missing" class="card fd-section fd-setup">
        <div class="flex items-center gap-3">
          <span class="text-3xl" aria-hidden="true">🎯</span>
          <div class="flex-1 min-w-0">
            <div class="text-lg font-semibold">ยังไม่ได้ตั้งเกณฑ์ {{ missing }} ค่า</div>
            <div class="text-muted-color">ใส่ช่วงที่ต้องการตามหน่วยของชุดทดสอบ ระบบจะบอกได้ว่าค่าไหนต่ำ/สูง</div>
          </div>
        </div>
        <AttentionMark k="water-targets" bubble>
          <Button label="ตั้งเกณฑ์ค่าน้ำ" icon="pi pi-sliders-h" @click="targetsOpen = true" />
        </AttentionMark>
      </div>
      <!-- ตั้งเกณฑ์มาตรฐานไว้ให้แล้ว ยังไม่ได้ตรวจ (L4) -->
      <div v-else-if="confirmTargets" class="card fd-section fd-setup">
        <div class="flex items-center gap-3">
          <span class="text-3xl" aria-hidden="true">🎯</span>
          <div class="flex-1 min-w-0">
            <div class="text-lg font-semibold">ตั้งเกณฑ์มาตรฐานไว้ให้แล้ว</div>
            <div class="text-muted-color">ดูว่าตรงกับชุดตรวจที่คุณใช้ แล้วกด "ใช้เกณฑ์นี้"</div>
          </div>
        </div>
        <AttentionMark k="water-targets" bubble>
          <Button label="ตรวจเกณฑ์ค่าน้ำ" icon="pi pi-check-square" @click="targetsOpen = true" />
        </AttentionMark>
      </div>

      <!-- ปริมาณน้ำ (ระบบเก่า) -->
      <div v-if="needLiters" class="card fd-section fd-liters">
        <div class="flex items-center gap-3">
          <span class="text-3xl" aria-hidden="true">🪣</span>
          <div class="flex-1 min-w-0">
            <div class="text-lg font-semibold">น้ำทั้งระบบประมาณกี่ลิตร?</div>
            <div class="text-muted-color">รวมกล่องปู + ถังกรอง ระบบจะคำนวณให้ว่าต้องใส่สารปรุงน้ำกี่ช้อน (ตอนนี้แนะนำทีละ 1 ช้อน)</div>
          </div>
        </div>
        <div class="flex flex-wrap items-center gap-2">
          <InputNumber v-model="litersIn" :min="10" :max="100000" :max-fraction-digits="0" suffix=" ลิตร" placeholder="เช่น 400 ลิตร" inputmode="numeric" input-class="w-40" aria-label="ปริมาณน้ำ (ลิตร)" />
          <Button label="บันทึก" icon="pi pi-check" :disabled="!litersIn || litersIn < 10" :loading="savingLiters" @click="saveLiters" />
        </div>
      </div>

      <!-- 1) ตอนนี้ -->
      <div class="card fd-section">
        <div class="fd-sec-head">
          <h2 class="fd-h"><span aria-hidden="true">💧</span> ตอนนี้</h2>
          <span v-if="state.lastTest" class="text-sm text-muted-color">วัดล่าสุด {{ when(state.lastTest.testedAt) }}</span>
        </div>
        <ZoneNotes v-if="state.v2" :state="state" />
        <div v-if="!state.lastTest" class="fd-empty">
          <p class="m-0 text-lg">ยังไม่เคยวัดค่าน้ำ</p>
          <AttentionMark k="water-record" bubble>
            <Button label="บันทึกค่าน้ำครั้งแรก" icon="pi pi-plus" @click="recordOpen = true" />
          </AttentionMark>
          <Button label="ยังไม่มีชุดตรวจน้ำ? ดูชุดที่แนะนำ" icon="pi pi-shopping-bag" severity="secondary" text @click="kitsOpen = true" />
        </div>
        <div v-else-if="!state.advice.length" class="fd-ok">
          <span class="fd-ok-icon">✓</span>
          <div>
            <div class="text-xl font-semibold">ปกติทุกค่า</div>
            <div class="text-muted-color">ไม่ต้องใส่อะไรเพิ่ม</div>
          </div>
        </div>
        <template v-else>
          <p v-if="pending" class="m-0 text-muted-color">ทำแล้วกด ✓ ระบบจะจดไว้ให้ (ดูย้อนหลังได้ในประวัติ)</p>
          <AdviceList :state="state" @changed="afterChange" @rule="openSheet" />
        </template>
      </div>

      <!-- การ์ดแนะนำจากผลวัดย้อนหลัง (L5) -->
      <TipCards :system-id="farm.current?.id ?? null" place="water" />

      <!-- แท็บ -->
      <SelectButton
        v-model="tab"
        :options="[
          { v: 'now', l: 'ค่าที่วัด' },
          { v: 'history', l: `ประวัติ${tests.length ? ` (${tests.length}${hasMore ? '+' : ''})` : ''}` },
        ]"
        option-label="l"
        option-value="v"
        :allow-empty="false"
        class="fd-tabs"
        data-tour="water-tabs"
      />

      <!-- 2) ค่าที่วัด -->
      <div v-if="tab === 'now'" class="card fd-section">
        <div class="fd-sec-head">
          <h2 class="fd-h"><span aria-hidden="true">🧪</span> ค่าที่วัด</h2>
          <AttentionMark k="water-targets">
            <Button label="ตั้งเกณฑ์ทั้งหมด" icon="pi pi-sliders-h" severity="secondary" text @click="targetsOpen = true" />
          </AttentionMark>
        </div>
        <p class="m-0 text-sm text-muted-color">
          แตะการ์ดเพื่อดู/แก้เกณฑ์ และสิ่งที่ต้องทำเมื่อค่าต่ำ/สูง ·
          <button type="button" class="fd-link" @click="kitsOpen = true">ชุดตรวจน้ำที่แนะนำ</button>
        </p>
        <div class="fd-params">
          <button v-for="p in active" :key="p.id" type="button" class="fd-pcard" :class="`is-${tone(p)}`" @click="openSheet(p.id)">
            <div class="fd-pcard-top">
              <WaterBottle :color="p.color" size="2rem" />
              <span class="fd-pcard-name">{{ p.name }}</span>
              <Tag v-if="tagOf(p)" :value="tagOf(p)!.text" :severity="tagOf(p)!.sev" />
            </div>
            <div class="fd-pcard-val">
              <template v-if="latestOf(p.id)">
                <b>{{ fmtNum(latestOf(p.id)!.value) }}</b> <span>{{ p.unit }}</span>
              </template>
              <span v-else class="text-muted-color">ยังไม่เคยวัด</span>
            </div>
            <div v-if="latestOf(p.id)?.ammonia && latestOf(p.id)!.ammonia!.factor !== 1" class="fd-pcard-sub">
              เท่ากับ {{ fmtAdj(latestOf(p.id)!.ammonia!) }} ที่ pH 8.0 (pH {{ fmtNum(latestOf(p.id)!.ammonia!.ph) }})
            </div>
            <div class="fd-pcard-sub">
              <span :class="{ 'text-amber-600': !hasTarget(p) }">{{ hasTarget(p) ? `เกณฑ์ ${rangeText(p)}` : 'ยังไม่ตั้งเกณฑ์' }}</span>
              <span v-if="latestOf(p.id)?.stale"> · ค่าเดิม {{ relDay(latestOf(p.id)!.testedAt) }}</span>
            </div>
            <Sparkline v-if="pointsOf(p.id).length > 1" :points="pointsOf(p.id)" :min="p.min" :max="p.max" :height="30" />
            <div v-if="p.rules.length" class="fd-pcard-rules"><i class="pi pi-bolt" /> ตั้งกฎไว้ {{ p.rules.length }} ข้อ</div>
          </button>
          <button type="button" class="fd-pcard fd-pcard-add" @click="openSheet(null)">
            <i class="pi pi-plus" />
            <span>เพิ่มค่าที่วัด</span>
          </button>
        </div>
        <div v-if="hidden.length" class="fd-hidden">
          <span class="text-sm text-muted-color">ไม่ได้วัด:</span>
          <Button v-for="p in hidden" :key="p.id" :label="p.name" size="small" severity="secondary" outlined @click="openSheet(p.id)" />
        </div>
      </div>

      <!-- 3) ประวัติ -->
      <div v-else class="card fd-section">
        <h2 class="fd-h"><span aria-hidden="true">📅</span> ประวัติ</h2>
        <p v-if="!tests.length" class="m-0 text-muted-color">ยังไม่มีผลวัด</p>
        <div v-for="g in days" :key="g.day" class="fd-day">
          <div class="fd-day-head">{{ g.day }} <small class="text-muted-color">{{ relDay(g.tests[0].testedAt) }}</small></div>
          <button v-for="t in g.tests" :key="t.id" type="button" class="fd-test" @click="openTest(t)">
            <div class="fd-test-time">{{ fmtTime(t.testedAt) }}</div>
            <div class="fd-test-chips">
              <span v-for="c in chipsOf(t)" :key="c!.p.id" class="fd-tchip" :class="`is-${c!.tone}`" :title="c!.title">
                <i class="fd-tchip-dot" :style="{ background: c!.p.color }" />{{ c!.text }}
              </span>
            </div>
            <div v-for="a in t.actions" :key="a.id" class="fd-test-act"><i class="pi pi-check" /> {{ a.label }}</div>
            <div v-if="t.note" class="fd-test-note">{{ t.note }}</div>
          </button>
        </div>
        <Button v-if="hasMore" label="ดูเก่ากว่านี้" severity="secondary" outlined @click="more" />
      </div>
    </template>

    <div v-else-if="loading" class="card fd-section"><Skeleton height="8rem" border-radius="1rem" /></div>

    <template v-if="farm.current && state">
      <RecordDialog v-model:visible="recordOpen" :system-id="farm.current.id" :state="state" @saved="afterChange" @rule="openSheet" />
      <RecordDialog v-model:visible="editOpen" :system-id="farm.current.id" :state="state" :test="editTest" @saved="afterChange" />
      <TargetsDialog v-model:visible="targetsOpen" :system-id="farm.current.id" :state="state" @saved="onTargets" />
      <TestKitsDialog v-model:visible="kitsOpen" />
      <ParamSheet v-model:visible="sheet.open" :system-id="farm.current.id" :state="state" :param-id="sheet.paramId" :points="sheet.paramId ? pointsOf(sheet.paramId) : []" @saved="afterChange" />
    </template>
  </div>
</template>

<style scoped lang="scss">
.fd-section {
  margin-bottom: 0;
  display: flex;
  flex-direction: column;
  gap: 0.9rem;
}
.fd-top {
  display: flex;
  align-items: center;
  gap: 0.75rem;
  flex-wrap: wrap;
}
.fd-sec-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 0.75rem;
  flex-wrap: wrap;
}
.fd-h {
  display: flex;
  align-items: center;
  gap: 0.5rem;
  font-size: 1.25rem;
  font-weight: 600;
  margin: 0;
}
.fd-empty {
  display: flex;
  flex-direction: column;
  align-items: flex-start;
  gap: 0.9rem;
}
.fd-setup {
  border-left: 6px solid #f59e0b;
}
.fd-liters {
  border-left: 6px solid #0ea5e9;
}
.fd-link {
  background: none;
  border: 0;
  padding: 0;
  color: var(--p-primary-color);
  font: inherit;
  text-decoration: underline;
  cursor: pointer;
}
.fd-ok {
  display: flex;
  align-items: center;
  gap: 1rem;
  padding: 1rem 1.2rem;
  border-radius: 1rem;
  background: color-mix(in srgb, #22c55e 12%, var(--surface-card));
}
.fd-ok-icon {
  display: grid;
  place-items: center;
  width: 2.8rem;
  height: 2.8rem;
  border-radius: 999px;
  background: #22c55e;
  color: #fff;
  font-size: 1.5rem;
  font-weight: 700;
}
.fd-tabs {
  align-self: flex-start;
}
.fd-params {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(11.5rem, 1fr));
  gap: 0.7rem;
}
.fd-pcard {
  display: flex;
  flex-direction: column;
  gap: 0.35rem;
  padding: 0.85rem 0.9rem;
  border-radius: 1rem;
  border: 1px solid var(--surface-border);
  border-left: 6px solid var(--surface-border);
  background: var(--surface-card);
  color: inherit;
  font: inherit;
  text-align: left;
  cursor: pointer;
  &.is-ok {
    border-left-color: #22c55e;
  }
  &.is-off {
    border-left-color: #f59e0b;
    background: color-mix(in srgb, #f59e0b 6%, var(--surface-card));
  }
  &.is-watch {
    border-left-color: #eab308;
  }
  &.is-danger {
    border-color: #dc2626;
    border-left-color: #dc2626;
    background: color-mix(in srgb, #dc2626 8%, var(--surface-card));
  }
}
.fd-pcard-top {
  display: flex;
  align-items: center;
  gap: 0.45rem;
}
.fd-pcard-name {
  flex: 1;
  min-width: 0;
  font-weight: 600;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.fd-pcard-val b {
  font-size: 1.7rem;
}
.fd-pcard-sub {
  font-size: 0.82rem;
  color: var(--text-color-secondary);
}
.fd-pcard-rules {
  font-size: 0.78rem;
  color: var(--p-primary-color);
}
.fd-pcard-add {
  align-items: center;
  justify-content: center;
  min-height: 7rem;
  border-style: dashed;
  border-left-width: 1px;
  color: var(--p-primary-color);
  font-weight: 600;
  .pi {
    font-size: 1.4rem;
  }
}
.fd-hidden {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 0.4rem;
}
.fd-day {
  display: flex;
  flex-direction: column;
  gap: 0.4rem;
}
.fd-day-head {
  font-weight: 600;
  font-size: 1.05rem;
}
.fd-test {
  display: flex;
  flex-direction: column;
  gap: 0.4rem;
  padding: 0.7rem 0.85rem;
  border-radius: 0.9rem;
  border: 1px solid var(--surface-border);
  background: var(--surface-card);
  color: inherit;
  font: inherit;
  text-align: left;
  cursor: pointer;
}
.fd-test-time {
  font-size: 0.85rem;
  color: var(--text-color-secondary);
}
.fd-test-chips {
  display: flex;
  flex-wrap: wrap;
  gap: 0.35rem;
}
.fd-tchip {
  display: inline-flex;
  align-items: center;
  gap: 0.3rem;
  padding: 0.2rem 0.55rem;
  border-radius: 999px;
  font-size: 0.88rem;
  background: var(--surface-ground, rgba(127, 127, 127, 0.08));
  &.is-ok {
    background: color-mix(in srgb, #22c55e 16%, var(--surface-card));
  }
  &.is-off {
    background: color-mix(in srgb, #ef4444 18%, var(--surface-card));
    font-weight: 600;
  }
  &.is-danger {
    background: #dc2626;
    color: #fff;
    font-weight: 700;
  }
}
.fd-tchip-dot {
  width: 0.6rem;
  height: 0.6rem;
  border-radius: 999px;
  box-shadow: 0 0 0 1px rgba(0, 0, 0, 0.25);
}
.fd-test-act {
  font-size: 0.9rem;
  color: #16a34a;
}
.fd-test-note {
  font-size: 0.88rem;
  color: var(--text-color-secondary);
}
</style>
