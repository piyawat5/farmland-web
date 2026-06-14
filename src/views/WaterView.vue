<script setup lang="ts">
import { onMounted, ref, watch } from 'vue'
import { storeToRefs } from 'pinia'
import { waterApi } from '@/services'
import { apiErrorMessage } from '@/lib/api'
import { num, shortDate, numOrNull } from '@/lib/format'
import { useSystemStore } from '@/stores/system'
import type { WaterTest, WaterTarget, WaterParam, DosingRecommendation } from '@/types/api'

const systemStore = useSystemStore()
const { activeId } = storeToRefs(systemStore)

const error = ref<string | null>(null)
const loading = ref(true)

// 7 พารามิเตอร์ — key (field ใน WaterTest) ↔ param (enum WaterTarget)
const PARAMS: { key: keyof WaterValues; param: WaterParam; label: string }[] = [
  { key: 'ph', param: 'PH', label: 'pH' },
  { key: 'alkalinity', param: 'ALKALINITY', label: 'Alkalinity' },
  { key: 'magnesium', param: 'MAGNESIUM', label: 'Magnesium' },
  { key: 'calcium', param: 'CALCIUM', label: 'Calcium' },
  { key: 'salinity', param: 'SALINITY', label: 'Salinity' },
  { key: 'ammonia', param: 'AMMONIA', label: 'Ammonia' },
  { key: 'nitrite', param: 'NITRITE', label: 'Nitrite' },
]
type WaterValues = {
  ph: number | null
  alkalinity: number | null
  magnesium: number | null
  calcium: number | null
  salinity: number | null
  ammonia: number | null
  nitrite: number | null
}
const emptyValues = (): WaterValues => ({
  ph: null, alkalinity: null, magnesium: null, calcium: null, salinity: null, ammonia: null, nitrite: null,
})

const values = ref<WaterValues>(emptyValues())
// แปลงช่องว่าง '' → null ก่อนส่ง (v-model.number คืน '' เมื่อว่าง)
function cleanValues(): WaterValues {
  const v = values.value
  return {
    ph: numOrNull(v.ph), alkalinity: numOrNull(v.alkalinity), magnesium: numOrNull(v.magnesium),
    calcium: numOrNull(v.calcium), salinity: numOrNull(v.salinity), ammonia: numOrNull(v.ammonia),
    nitrite: numOrNull(v.nitrite),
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
      waterApi.tests(activeId.value, { take: 10 }),
    ])
    targets.value = tg
    tests.value = ts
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
                  variant="outlined"
                  density="comfortable"
                  hide-details
                />
              </v-col>
            </v-row>
            <v-textarea v-model="note" label="หมายเหตุ" variant="outlined" density="comfortable" rows="2" class="mt-3" hide-details />
          </v-card-text>
          <v-card-actions class="px-4 pb-4">
            <v-btn variant="text" prepend-icon="mdi-calculator" @click="previewDosing">ดูคำแนะนำ (ไม่บันทึก)</v-btn>
            <v-spacer />
            <v-btn color="primary" prepend-icon="mdi-content-save" :loading="saving" @click="saveTest">บันทึกผลวัด</v-btn>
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
          <v-table density="compact">
            <thead>
              <tr><th>พารามิเตอร์</th><th class="text-right">ช่วง</th><th></th></tr>
            </thead>
            <tbody>
              <tr v-for="p in PARAMS" :key="p.param">
                <td>{{ p.label }}</td>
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
          <v-card-title class="text-subtitle-1">ประวัติการวัดล่าสุด</v-card-title>
          <v-divider />
          <v-list v-if="!loading && tests.length" density="compact">
            <v-list-item v-for="t in tests" :key="t.id">
              <v-list-item-title>{{ shortDate(t.testedAt) }}</v-list-item-title>
              <v-list-item-subtitle>
                pH {{ num(t.ph) }} · Alk {{ num(t.alkalinity) }} · Sal {{ num(t.salinity) }}
              </v-list-item-subtitle>
            </v-list-item>
          </v-list>
          <v-card-text v-else-if="!loading" class="text-medium-emphasis">ยังไม่มีประวัติ</v-card-text>
        </v-card>
      </v-col>
    </v-row>

    <!-- dialog ตั้งค่าเป้าหมาย -->
    <v-dialog v-model="targetDialog" max-width="400">
      <v-card>
        <v-card-title>ตั้งค่าเป้าหมาย — {{ targetForm.parameter }}</v-card-title>
        <v-card-text>
          <v-row dense>
            <v-col cols="6"><v-text-field v-model.number="targetForm.minTarget" type="number" label="ต่ำสุด" variant="outlined" density="comfortable" /></v-col>
            <v-col cols="6"><v-text-field v-model.number="targetForm.maxTarget" type="number" label="สูงสุด" variant="outlined" density="comfortable" /></v-col>
            <v-col cols="12"><v-text-field v-model="targetForm.unit" label="หน่วย" variant="outlined" density="comfortable" /></v-col>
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
