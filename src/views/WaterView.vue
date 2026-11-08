<script setup lang="ts">
import { onMounted, ref, watch, computed } from 'vue'
import { storeToRefs } from 'pinia'
import { useDisplay } from 'vuetify'
import { waterApi } from '@/services'
import { apiErrorMessage } from '@/lib/api'
import { num, shortDate, numOrNull } from '@/lib/format'
import { useSystemStore } from '@/stores/system'
import { waterParamIcon } from '@/plugins/waterBottleIcons'
import type { WaterTest, WaterTarget, WaterParam, DosingRecommendation } from '@/types/api'

const systemStore = useSystemStore()
const { activeId } = storeToRefs(systemStore)
const { mobile } = useDisplay() // dialog เต็มจอบนมือถือ (ข้อ 7)

const error = ref<string | null>(null)
const loading = ref(true)

// 8 พารามิเตอร์ — key (field ใน WaterTest) ↔ param (enum WaterTarget); ไอคอน = ขวดสารสีตามพารามิเตอร์ (waterParamIcon)
const PARAMS: { key: keyof WaterValues; param: WaterParam; label: string; icon: string }[] = [
  { key: 'ph', param: 'PH', label: 'pH', icon: waterParamIcon('PH') },
  { key: 'alkalinity', param: 'ALKALINITY', label: 'Alkalinity', icon: waterParamIcon('ALKALINITY') },
  { key: 'magnesium', param: 'MAGNESIUM', label: 'Magnesium', icon: waterParamIcon('MAGNESIUM') },
  { key: 'calcium', param: 'CALCIUM', label: 'Calcium', icon: waterParamIcon('CALCIUM') },
  { key: 'potassium', param: 'POTASSIUM', label: 'Potassium (K)', icon: waterParamIcon('POTASSIUM') },
  { key: 'salinity', param: 'SALINITY', label: 'Salinity', icon: waterParamIcon('SALINITY') },
  { key: 'ammonia', param: 'AMMONIA', label: 'Ammonia', icon: waterParamIcon('AMMONIA') },
  { key: 'nitrite', param: 'NITRITE', label: 'Nitrite', icon: waterParamIcon('NITRITE') },
]
type WaterValues = {
  ph: number | null
  alkalinity: number | null
  magnesium: number | null
  calcium: number | null
  potassium: number | null
  salinity: number | null
  ammonia: number | null
  nitrite: number | null
}
const emptyValues = (): WaterValues => ({
  ph: null, alkalinity: null, magnesium: null, calcium: null, potassium: null, salinity: null, ammonia: null, nitrite: null,
})

const values = ref<WaterValues>(emptyValues())
// แปลงช่องว่าง '' → null ก่อนส่ง (v-model.number คืน '' เมื่อว่าง)
function cleanValues(): WaterValues {
  const v = values.value
  return {
    ph: numOrNull(v.ph), alkalinity: numOrNull(v.alkalinity), magnesium: numOrNull(v.magnesium),
    calcium: numOrNull(v.calcium), potassium: numOrNull(v.potassium), salinity: numOrNull(v.salinity),
    ammonia: numOrNull(v.ammonia), nitrite: numOrNull(v.nitrite),
  }
}
const note = ref('')
const recommendations = ref<DosingRecommendation[] | null>(null)
const lastResult = ref<{ closedTaskId?: number | null; dosingTaskId?: number | null } | null>(null)
const saving = ref(false)

const targets = ref<WaterTarget[]>([])
const tests = ref<WaterTest[]>([])

function targetFor(param: WaterParam) {
  return targets.value.find((t) => t.parameter === param)
}

async function load() {
  if (activeId.value == null) return
  loading.value = true
  error.value = null
  try {
    const [tg, ts] = await Promise.all([
      waterApi.targets(activeId.value),
      waterApi.tests(activeId.value, { take: 200 }),
    ])
    targets.value = tg
    tests.value = ts
    historyPage.value = 1 // รีเซ็ตหน้าเมื่อโหลดใหม่ (ข้อ 3.1)
  } catch (e) {
    error.value = apiErrorMessage(e)
  } finally {
    loading.value = false
  }
}
onMounted(() => systemStore.load().then(load))
watch(activeId, load)

// ดูคำแนะนำโดยไม่บันทึก
async function previewDosing() {
  if (activeId.value == null) return
  error.value = null
  try {
    recommendations.value = await waterApi.dosingPreview(activeId.value, cleanValues())
    lastResult.value = null
  } catch (e) {
    error.value = apiErrorMessage(e)
  }
}

// บันทึกผลวัด → ปิด Task + ได้คำแนะนำ + อาจเกิด Task ปรุงน้ำ
async function saveTest() {
  if (activeId.value == null) return
  saving.value = true
  error.value = null
  try {
    const res = await waterApi.createTest(activeId.value, { ...cleanValues(), note: note.value || null })
    recommendations.value = res.recommendations
    lastResult.value = { closedTaskId: res.closedTaskId, dosingTaskId: res.dosingTaskId }
    values.value = emptyValues()
    note.value = ''
    await load()
  } catch (e) {
    error.value = apiErrorMessage(e)
  } finally {
    saving.value = false
  }
}

// ── แก้ค่าเป้าหมาย ──
const targetDialog = ref(false)
const targetSaving = ref(false)
const targetForm = ref<{ parameter: WaterParam; minTarget: number | null; maxTarget: number | null; unit: string }>({
  parameter: 'PH', minTarget: null, maxTarget: null, unit: '',
})
function openTarget(param: WaterParam) {
  const t = targetFor(param)
  targetForm.value = { parameter: param, minTarget: t?.minTarget ?? null, maxTarget: t?.maxTarget ?? null, unit: t?.unit ?? '' }
  targetDialog.value = true
}
async function saveTarget() {
  if (activeId.value == null) return
  targetSaving.value = true
  error.value = null
  try {
    await waterApi.upsertTarget(activeId.value, {
      parameter: targetForm.value.parameter,
      minTarget: numOrNull(targetForm.value.minTarget),
      maxTarget: numOrNull(targetForm.value.maxTarget),
      unit: targetForm.value.unit || null,
    })
    targetDialog.value = false
    await load()
  } catch (e) {
    error.value = apiErrorMessage(e)
  } finally {
    targetSaving.value = false
  }
}

const statusLabel: Record<string, string> = { BELOW_MIN: 'ต่ำกว่าเป้า', ABOVE_MAX: 'สูงกว่าเป้า' }

// ── ประวัติ: เทียบรอบก่อน (7.4) + คำแนะนำปรุงน้ำย้อนหลัง (7.5) ──
const recsByTest = ref<Record<number, DosingRecommendation[]>>({})
const recsLoading = ref<Record<number, boolean>>({})

// ── แบ่งหน้าประวัติการวัด (ข้อ 3.1) — ทำ client-side เพื่อให้ "เทียบรอบก่อน" ข้ามหน้าได้ถูกต้อง ──
const historyPage = ref(1)
const historyPageSize = ref(5)
const pageSizeOptions = [5, 10, 20, 50]
const historyPageCount = computed(() =>
  Math.max(1, Math.ceil(tests.value.length / historyPageSize.value)),
)
// รายการหน้านี้ พร้อม index สัมบูรณ์ (ใช้กับ deltaFor ให้เทียบรอบก่อนจริง แม้อยู่คนละหน้า)
const pagedTests = computed(() => {
  const start = (historyPage.value - 1) * historyPageSize.value
  return tests.value
    .slice(start, start + historyPageSize.value)
    .map((t, i) => ({ t, index: start + i }))
})
watch(historyPageSize, () => {
  historyPage.value = 1
})

function testToValues(t: WaterTest): WaterValues {
  return {
    ph: t.ph, alkalinity: t.alkalinity, magnesium: t.magnesium, calcium: t.calcium,
    potassium: t.potassium, salinity: t.salinity, ammonia: t.ammonia, nitrite: t.nitrite,
  }
}
// คำนวณคำแนะนำของรอบนั้นใหม่ตามเป้า/สูตรปัจจุบัน (ระบบเคยคำนวณให้ — เอามาโชว์ในประวัติ)
async function loadRecsFor(t: WaterTest) {
  if (activeId.value == null || recsByTest.value[t.id]) return
  recsLoading.value = { ...recsLoading.value, [t.id]: true }
  try {
    const r = await waterApi.dosingPreview(activeId.value, testToValues(t))
    recsByTest.value = { ...recsByTest.value, [t.id]: r }
  } catch (e) {
    error.value = apiErrorMessage(e)
  } finally {
    recsLoading.value = { ...recsLoading.value, [t.id]: false }
  }
}

// จำนวนค่าที่วัดในรอบนั้น (7.2 — วัดไม่ครบก็ได้)
function measuredCount(t: WaterTest): number {
  return PARAMS.filter((p) => t[p.key] != null).length
}
// ส่วนต่างจากรอบก่อน — tests เรียงใหม่→เก่า ดังนั้นรอบก่อน = index ถัดไป (7.4)
function deltaFor(index: number, key: keyof WaterValues): number | null {
  const cur = tests.value[index]?.[key]
  const prev = tests.value[index + 1]?.[key]
  if (cur == null || prev == null) return null
  return Math.round((Number(cur) - Number(prev)) * 1000) / 1000
}
// คำแนะนำเฉพาะที่ต้องลงมือ (ตัด OK/ไม่มีเป้า)
const actionableRecs = (id: number) =>
  (recsByTest.value[id] ?? []).filter((r) => r.status === 'BELOW_MIN' || r.status === 'ABOVE_MAX')
</script>

<template>
  <div>
    <h1 class="text-h5 font-weight-bold mb-4">น้ำ & ปรุงน้ำ</h1>
    <v-alert v-if="error" type="error" variant="tonal" class="mb-4">{{ error }}</v-alert>

    <v-row>
      <!-- ฟอร์มบันทึกผลวัด -->
      <v-col cols="12" md="7">
        <v-card>
          <v-card-title class="text-subtitle-1">บันทึกผลวัดค่าน้ำ</v-card-title>
          <v-divider />
          <v-card-text>
            <v-row dense>
              <v-col v-for="p in PARAMS" :key="p.key" cols="6" sm="4">
                <v-text-field
                  v-model.number="values[p.key]"
                  type="number"
                  :label="p.label"
                  :suffix="targetFor(p.param)?.unit ?? ''"
                  :prepend-inner-icon="p.icon"
                  variant="outlined"
                  density="comfortable"
                  hide-details
                />
              </v-col>
            </v-row>
            <div class="text-caption text-medium-emphasis mt-2">
              <v-icon icon="mdi-information-outline" size="x-small" /> วัดไม่ครบทุกค่าก็บันทึกได้ — เว้นว่างช่องที่ไม่ได้วัด
            </div>
            <v-textarea v-model="note" label="หมายเหตุ" variant="outlined" density="comfortable" rows="2" class="mt-3" prepend-inner-icon="mdi-note-text-outline" hide-details />
          </v-card-text>
          <v-card-actions class="px-4 pb-4">
            <v-btn variant="text" prepend-icon="mdi-calculator" @click="previewDosing">ดูคำแนะนำ (ไม่บันทึก)</v-btn>
            <v-spacer />
            <v-btn data-tour="water-save" color="primary" prepend-icon="mdi-content-save" :loading="saving" @click="saveTest">บันทึกผลวัด</v-btn>
          </v-card-actions>
        </v-card>

        <!-- คำแนะนำปรุงน้ำ -->
        <v-card v-if="recommendations" class="mt-4">
          <v-card-title class="text-subtitle-1">คำแนะนำการปรุงน้ำ</v-card-title>
          <v-divider />
          <v-alert v-if="lastResult?.dosingTaskId" type="warning" variant="tonal" density="compact" class="ma-3">
            สร้างงาน "ปรุงน้ำ" ให้แล้ว (Task #{{ lastResult.dosingTaskId }}) — ดูที่เมนูงานที่ต้องทำ
          </v-alert>
          <v-list v-if="recommendations.length" lines="two">
            <v-list-item v-for="(r, i) in recommendations" :key="i">
              <template #prepend>
                <v-icon :icon="r.status === 'BELOW_MIN' ? 'mdi-arrow-down-bold' : 'mdi-arrow-up-bold'" :color="r.status === 'BELOW_MIN' ? 'warning' : 'error'" />
              </template>
              <v-list-item-title>
                {{ r.parameter }} = {{ num(r.current) }}
                <v-chip size="x-small" label class="ml-1">{{ statusLabel[r.status] ?? r.status }}</v-chip>
                <v-chip v-if="r.stale" size="x-small" label color="warning" variant="tonal" class="ml-1">
                  ค่าเดิม — ยังไม่วัดรอบนี้
                </v-chip>
              </v-list-item-title>
              <v-list-item-subtitle>
                <template v-if="r.dose != null">
                  เติม <strong>{{ r.substance?.name }} {{ num(r.dose) }} {{ r.doseUnit }}</strong>
                </template>
                <template v-else>{{ r.message ?? 'ไม่มีคำแนะนำเฉพาะ' }}</template>
              </v-list-item-subtitle>
            </v-list-item>
          </v-list>
          <v-card-text v-else class="text-success">
            <v-icon icon="mdi-check-circle" /> ค่าน้ำทุกตัวอยู่ในเกณฑ์ ไม่ต้องปรุง
          </v-card-text>
        </v-card>
      </v-col>

      <!-- ค่าเป้าหมาย + ประวัติ -->
      <v-col cols="12" md="5">
        <v-card>
          <v-card-title class="text-subtitle-1">ค่าเป้าหมาย (min–max)</v-card-title>
          <v-divider />
          <v-table density="compact" class="freeze-first">
            <thead>
              <tr><th>พารามิเตอร์</th><th class="text-right">ช่วง</th><th></th></tr>
            </thead>
            <tbody>
              <tr v-for="p in PARAMS" :key="p.param">
                <td><v-icon :icon="p.icon" size="small" class="me-1" />{{ p.label }}</td>
                <td class="text-right">
                  <template v-if="targetFor(p.param)?.minTarget != null || targetFor(p.param)?.maxTarget != null">
                    {{ num(targetFor(p.param)?.minTarget) }}–{{ num(targetFor(p.param)?.maxTarget) }}
                    {{ targetFor(p.param)?.unit }}
                  </template>
                  <span v-else class="text-medium-emphasis">ยังไม่ตั้ง</span>
                </td>
                <td class="text-right">
                  <v-btn icon="mdi-pencil" size="x-small" variant="text" @click="openTarget(p.param)" />
                </td>
              </tr>
            </tbody>
          </v-table>
        </v-card>

        <v-card class="mt-4">
          <v-card-title class="text-subtitle-1 d-flex align-center">
            <span>ประวัติการวัด (เทียบรอบก่อน)</span>
            <v-spacer />
            <v-chip v-if="tests.length" size="x-small" variant="tonal">{{ tests.length }} รอบ</v-chip>
          </v-card-title>
          <v-divider />
          <!-- ข้อ 3.1: เลือกจำนวนต่อหน้า -->
          <div v-if="!loading && tests.length" class="d-flex align-center ga-2 px-4 py-2">
            <span class="text-caption text-medium-emphasis">ต่อหน้า</span>
            <v-select
              v-model="historyPageSize"
              :items="pageSizeOptions"
              density="compact"
              variant="outlined"
              hide-details
              prepend-inner-icon="mdi-format-list-numbered"
              style="max-width: 120px"
            />
          </div>
          <v-expansion-panels v-if="!loading && tests.length" variant="accordion" multiple>
            <v-expansion-panel v-for="{ t, index: i } in pagedTests" :key="t.id">
              <v-expansion-panel-title>
                <div class="d-flex align-center" style="width: 100%">
                  <div>
                    <div class="font-weight-medium">{{ shortDate(t.testedAt) }}</div>
                    <div class="text-caption text-medium-emphasis">วัด {{ measuredCount(t) }} ค่า</div>
                  </div>
                  <v-spacer />
                  <span v-if="t.ph != null" class="text-caption me-2">pH {{ num(t.ph) }}</span>
                  <span v-if="t.alkalinity != null" class="text-caption">Alk {{ num(t.alkalinity) }}</span>
                </div>
              </v-expansion-panel-title>
              <v-expansion-panel-text>
                <v-table density="compact" class="freeze-first">
                  <thead>
                    <tr><th>ค่า</th><th class="text-right">รอบนี้</th><th class="text-right">เทียบรอบก่อน</th></tr>
                  </thead>
                  <tbody>
                    <tr v-for="p in PARAMS" :key="p.key">
                      <td><v-icon :icon="p.icon" size="small" class="me-1" />{{ p.label }}</td>
                      <td class="text-right" :class="{ 'text-medium-emphasis': t[p.key] == null }">
                        {{ t[p.key] != null ? num(t[p.key]) : '—' }}
                      </td>
                      <td class="text-right">
                        <template v-if="deltaFor(i, p.key) != null">
                          <span :class="(deltaFor(i, p.key) ?? 0) > 0 ? 'text-success' : (deltaFor(i, p.key) ?? 0) < 0 ? 'text-error' : 'text-medium-emphasis'">
                            <v-icon v-if="(deltaFor(i, p.key) ?? 0) !== 0" :icon="(deltaFor(i, p.key) ?? 0) > 0 ? 'mdi-arrow-up' : 'mdi-arrow-down'" size="x-small" />
                            {{ (deltaFor(i, p.key) ?? 0) > 0 ? '+' : '' }}{{ num(deltaFor(i, p.key)) }}
                          </span>
                        </template>
                        <span v-else class="text-medium-emphasis">—</span>
                      </td>
                    </tr>
                  </tbody>
                </v-table>
                <div v-if="t.note" class="text-caption mt-2"><strong>หมายเหตุ:</strong> {{ t.note }}</div>

                <!-- 7.5: คำแนะนำการปรุงน้ำของรอบนี้ -->
                <div class="mt-3">
                  <v-btn
                    v-if="!recsByTest[t.id]"
                    size="small"
                    variant="tonal"
                    prepend-icon="mdi-calculator"
                    :loading="recsLoading[t.id]"
                    @click="loadRecsFor(t)"
                  >
                    ดูคำแนะนำปรุงน้ำรอบนี้
                  </v-btn>
                  <template v-else>
                    <div class="text-caption font-weight-medium mb-1">คำแนะนำปรุงน้ำรอบนี้</div>
                    <div v-if="actionableRecs(t.id).length" class="text-body-2">
                      <div v-for="(r, ri) in actionableRecs(t.id)" :key="ri">
                        • {{ r.parameter }} ({{ statusLabel[r.status] ?? r.status }})
                        <template v-if="r.dose != null"> → เติม <strong>{{ r.substance?.name }} {{ num(r.dose) }} {{ r.doseUnit }}</strong></template>
                        <template v-else-if="r.message"> → {{ r.message }}</template>
                      </div>
                    </div>
                    <div v-else class="text-success text-body-2"><v-icon icon="mdi-check-circle" size="small" /> ค่าน้ำรอบนี้อยู่ในเกณฑ์</div>
                  </template>
                </div>
              </v-expansion-panel-text>
            </v-expansion-panel>
          </v-expansion-panels>
          <!-- ข้อ 3.1: ตัวแบ่งหน้า -->
          <div v-if="!loading && historyPageCount > 1" class="d-flex justify-center py-2">
            <v-pagination
              v-model="historyPage"
              :length="historyPageCount"
              :total-visible="5"
              density="comfortable"
              size="small"
            />
          </div>
          <v-card-text v-else-if="!loading && !tests.length" class="text-medium-emphasis">ยังไม่มีประวัติ</v-card-text>
        </v-card>
      </v-col>
    </v-row>

    <!-- dialog ตั้งค่าเป้าหมาย -->
    <v-dialog v-model="targetDialog" :fullscreen="mobile" :max-width="mobile ? undefined : 400">
      <v-card>
        <v-card-title>
          <v-icon :icon="waterParamIcon(targetForm.parameter)" size="small" class="me-1" />
          ตั้งค่าเป้าหมาย — {{ targetForm.parameter }}
        </v-card-title>
        <v-card-text>
          <v-row dense>
            <v-col cols="6"><v-text-field v-model.number="targetForm.minTarget" type="number" label="ต่ำสุด" variant="outlined" density="comfortable" prepend-inner-icon="mdi-arrow-down-bold" /></v-col>
            <v-col cols="6"><v-text-field v-model.number="targetForm.maxTarget" type="number" label="สูงสุด" variant="outlined" density="comfortable" prepend-inner-icon="mdi-arrow-up-bold" /></v-col>
            <v-col cols="12"><v-text-field v-model="targetForm.unit" label="หน่วย" variant="outlined" density="comfortable" prepend-inner-icon="mdi-ruler" /></v-col>
          </v-row>
        </v-card-text>
        <v-card-actions>
          <v-spacer />
          <v-btn @click="targetDialog = false">ยกเลิก</v-btn>
          <v-btn color="primary" :loading="targetSaving" @click="saveTarget">บันทึก</v-btn>
        </v-card-actions>
      </v-card>
    </v-dialog>
  </div>
</template>
