<script setup lang="ts">
import { onMounted, ref, computed, watch } from 'vue'
import { storeToRefs } from 'pinia'
import { useDisplay } from 'vuetify'
import { dosingApi, substanceApi } from '@/services'
import { num } from '@/lib/format'
import { useUiStore } from '@/stores/ui'
import { useSystemStore } from '@/stores/system'
import { waterParamIcon } from '@/plugins/waterBottleIcons'
import type {
  DosingCalibration,
  DosingRule,
  Substance,
  WaterParam,
  RuleCondition,
  DosingActionType,
} from '@/types/api'

const ui = useUiStore()
const systemStore = useSystemStore()
const { activeId } = storeToRefs(systemStore)
const { mobile } = useDisplay() // dialog เต็มจอบนมือถือ (ข้อ 7)

const loading = ref(true)
const calibrations = ref<DosingCalibration[]>([])
const rules = ref<DosingRule[]>([])
const substances = ref<Substance[]>([])

const paramOptions: { title: string; value: WaterParam }[] = [
  { title: 'pH', value: 'PH' },
  { title: 'Alkalinity', value: 'ALKALINITY' },
  { title: 'Magnesium', value: 'MAGNESIUM' },
  { title: 'Calcium', value: 'CALCIUM' },
  { title: 'Potassium (K)', value: 'POTASSIUM' },
  { title: 'Salinity', value: 'SALINITY' },
  { title: 'Ammonia', value: 'AMMONIA' },
  { title: 'Nitrite', value: 'NITRITE' },
]
const conditionOptions: { title: string; value: RuleCondition }[] = [
  { title: 'ต่ำกว่าเป้า (min)', value: 'BELOW_MIN' },
  { title: 'สูงกว่าเป้า (max)', value: 'ABOVE_MAX' },
]
const actionOptions: { title: string; value: DosingActionType }[] = [
  { title: 'เติมสาร (คำนวณปริมาณให้)', value: 'DOSE' },
  { title: 'แนะนำให้วัดค่าต่อ', value: 'MEASURE_NEXT' },
  { title: 'แค่ขึ้นข้อความเตือน', value: 'NOTE' },
]
const substanceItems = computed(() => substances.value.map((s) => ({ title: s.name, value: s.id })))
const substanceName = (id: number | null) => substances.value.find((s) => s.id === id)?.name ?? '—'
const paramLabel = (p: WaterParam) => paramOptions.find((o) => o.value === p)?.title ?? p

async function load() {
  if (activeId.value == null) return
  loading.value = true
  try {
    const [cal, rul, sub] = await Promise.all([
      dosingApi.calibrations(activeId.value),
      dosingApi.rules(activeId.value),
      substanceApi.list(),
    ])
    calibrations.value = cal
    rules.value = rul
    substances.value = sub
  } catch (e) {
    ui.error(e)
  } finally {
    loading.value = false
  }
}
onMounted(() => systemStore.load().then(load))
watch(activeId, load)

// ── Calibration ──
const calDialog = ref(false)
const calSaving = ref(false)
const calForm = ref<{ substanceId: number | null; parameter: WaterParam; effectPerUnit: number | null; unit: string; note: string }>({
  substanceId: null, parameter: 'ALKALINITY', effectPerUnit: null, unit: '', note: '',
})
function openCal() {
  calForm.value = { substanceId: null, parameter: 'ALKALINITY', effectPerUnit: null, unit: '', note: '' }
  calDialog.value = true
}
function editCal(c: DosingCalibration) {
  calForm.value = { substanceId: c.substanceId, parameter: c.parameter, effectPerUnit: c.effectPerUnit, unit: c.unit, note: c.note ?? '' }
  calDialog.value = true
}
// เติม unit ตามสารที่เลือกอัตโนมัติ
watch(() => calForm.value.substanceId, (id) => {
  if (!calForm.value.unit) {
    const s = substances.value.find((x) => x.id === id)
    if (s) calForm.value.unit = s.unit
  }
})
async function saveCal() {
  if (calForm.value.substanceId == null || !calForm.value.effectPerUnit || !calForm.value.unit) {
    ui.notify('เลือกสาร + ใส่ผลต่อหน่วย + หน่วย', 'warning')
    return
  }
  if (activeId.value == null) return
  calSaving.value = true
  try {
    await dosingApi.upsertCalibration(activeId.value, {
      substanceId: calForm.value.substanceId,
      parameter: calForm.value.parameter,
      effectPerUnit: calForm.value.effectPerUnit,
      unit: calForm.value.unit,
      note: calForm.value.note || null,
    })
    ui.success('บันทึก calibration แล้ว')
    calDialog.value = false
    await load()
  } catch (e) {
    ui.error(e)
  } finally {
    calSaving.value = false
  }
}
async function removeCal(c: DosingCalibration) {
  if (!confirm('ลบ calibration นี้?')) return
  try {
    await dosingApi.removeCalibration(c.id)
    ui.success('ลบแล้ว')
    await load()
  } catch (e) {
    ui.error(e)
  }
}

// ── Rule ──
const ruleDialog = ref(false)
const ruleSaving = ref(false)
const ruleForm = ref<{
  id: number | null
  parameter: WaterParam
  condition: RuleCondition
  actionType: DosingActionType
  substanceId: number | null
  fixedDose: number | null
  message: string
  active: boolean
}>({ id: null, parameter: 'ALKALINITY', condition: 'BELOW_MIN', actionType: 'DOSE', substanceId: null, fixedDose: null, message: '', active: true })
function openRule() {
  ruleForm.value = { id: null, parameter: 'ALKALINITY', condition: 'BELOW_MIN', actionType: 'DOSE', substanceId: null, fixedDose: null, message: '', active: true }
  ruleDialog.value = true
}
function editRule(r: DosingRule) {
  ruleForm.value = { id: r.id, parameter: r.parameter, condition: r.condition, actionType: r.actionType, substanceId: r.substanceId, fixedDose: r.fixedDose, message: r.message ?? '', active: r.active }
  ruleDialog.value = true
}
async function saveRule() {
  if (activeId.value == null) return
  ruleSaving.value = true
  const body: Partial<DosingRule> = {
    parameter: ruleForm.value.parameter,
    condition: ruleForm.value.condition,
    actionType: ruleForm.value.actionType,
    substanceId: ruleForm.value.actionType === 'DOSE' ? ruleForm.value.substanceId : null,
    fixedDose: ruleForm.value.fixedDose,
    message: ruleForm.value.actionType !== 'DOSE' ? ruleForm.value.message || null : null,
    active: ruleForm.value.active,
  }
  try {
    if (ruleForm.value.id != null) await dosingApi.updateRule(ruleForm.value.id, body)
    else await dosingApi.createRule(activeId.value, body)
    ui.success('บันทึกกฎแล้ว')
    ruleDialog.value = false
    await load()
  } catch (e) {
    ui.error(e)
  } finally {
    ruleSaving.value = false
  }
}
async function removeRule(r: DosingRule) {
  if (!confirm('ลบกฎนี้?')) return
  try {
    await dosingApi.removeRule(r.id)
    ui.success('ลบแล้ว')
    await load()
  } catch (e) {
    ui.error(e)
  }
}
const actionLabel = (a: DosingActionType) => actionOptions.find((o) => o.value === a)?.title ?? a
</script>

<template>
  <div>
    <h1 class="text-h5 font-weight-bold mb-2">สูตรปรุงน้ำ</h1>
    <v-alert type="info" variant="tonal" density="compact" class="mb-4">
      ตั้งค่าที่นี่แล้ว หน้า <strong>"น้ำ & ปรุงน้ำ"</strong> จะคำนวณปริมาณสารให้อัตโนมัติเมื่อค่าน้ำหลุดเกณฑ์
      <br />สูตร: <code>ปริมาณ = (เป้าหมายสูงสุด − ค่าปัจจุบัน) ÷ ผลต่อหน่วย</code>
      เช่น (14 − 8) ÷ 1.5 = <strong>4 ช้อนแกง</strong>
    </v-alert>

    <!-- Calibration -->
    <v-card class="mb-4">
      <v-card-title class="text-subtitle-1 d-flex align-center">
        ค่าเทียบสาร (calibration) — "สาร 1 หน่วย → ค่าเปลี่ยนเท่าไร"
        <v-spacer />
        <v-btn size="small" color="primary" prepend-icon="mdi-plus" @click="openCal">เพิ่ม</v-btn>
      </v-card-title>
      <v-divider />
      <v-table v-if="!loading" density="comfortable" class="freeze-first">
        <thead>
          <tr><th>สาร</th><th>พารามิเตอร์</th><th>1 หน่วย →</th><th>หน่วย</th><th class="text-right">จัดการ</th></tr>
        </thead>
        <tbody>
          <tr v-for="c in calibrations" :key="c.id">
            <td class="font-weight-medium">{{ substanceName(c.substanceId) }}</td>
            <td><v-icon :icon="waterParamIcon(c.parameter)" size="small" class="me-1" />{{ paramLabel(c.parameter) }}</td>
            <td>+{{ num(c.effectPerUnit) }}</td>
            <td>{{ c.unit }}</td>
            <td class="text-right text-no-wrap">
              <v-btn icon="mdi-pencil" size="x-small" variant="text" @click="editCal(c)" />
              <v-btn icon="mdi-delete" size="x-small" variant="text" color="error" @click="removeCal(c)" />
            </td>
          </tr>
          <tr v-if="!calibrations.length"><td colspan="5" class="text-center text-medium-emphasis py-4">ยังไม่ได้ตั้ง — เพิ่มเช่น "เบกกิ้งโซดา 1 ช้อนแกง → Alkalinity +1.5"</td></tr>
        </tbody>
      </v-table>
      <v-card-text v-else><v-skeleton-loader type="table-row@2" /></v-card-text>
    </v-card>

    <!-- Rule -->
    <v-card>
      <v-card-title class="text-subtitle-1 d-flex align-center">
        กฎการปรุงน้ำ — "ถ้าค่าหลุดเกณฑ์ → ทำอะไร"
        <v-spacer />
        <v-btn size="small" color="primary" prepend-icon="mdi-plus" @click="openRule">เพิ่ม</v-btn>
      </v-card-title>
      <v-divider />
      <v-table v-if="!loading" density="comfortable" class="freeze-first">
        <thead>
          <tr><th>พารามิเตอร์</th><th>เงื่อนไข</th><th>การทำ</th><th>สาร/ข้อความ</th><th class="text-center">เปิด</th><th class="text-right">จัดการ</th></tr>
        </thead>
        <tbody>
          <tr v-for="r in rules" :key="r.id">
            <td class="font-weight-medium"><v-icon :icon="waterParamIcon(r.parameter)" size="small" class="me-1" />{{ paramLabel(r.parameter) }}</td>
            <td>{{ r.condition === 'BELOW_MIN' ? 'ต่ำกว่า min' : 'สูงกว่า max' }}</td>
            <td>{{ actionLabel(r.actionType) }}</td>
            <td>{{ r.actionType === 'DOSE' ? substanceName(r.substanceId) : (r.message ?? '—') }}</td>
            <td class="text-center"><v-icon :icon="r.active ? 'mdi-check-circle' : 'mdi-circle-outline'" :color="r.active ? 'success' : 'grey'" size="small" /></td>
            <td class="text-right text-no-wrap">
              <v-btn icon="mdi-pencil" size="x-small" variant="text" @click="editRule(r)" />
              <v-btn icon="mdi-delete" size="x-small" variant="text" color="error" @click="removeRule(r)" />
            </td>
          </tr>
          <tr v-if="!rules.length"><td colspan="6" class="text-center text-medium-emphasis py-4">ยังไม่มีกฎ — เพิ่มเช่น "Alkalinity ต่ำกว่า min → เติมเบกกิ้งโซดา"</td></tr>
        </tbody>
      </v-table>
      <v-card-text v-else><v-skeleton-loader type="table-row@2" /></v-card-text>
    </v-card>

    <!-- dialog calibration -->
    <v-dialog v-model="calDialog" :fullscreen="mobile" :max-width="mobile ? undefined : 460">
      <v-card>
        <v-card-title>ค่าเทียบสาร</v-card-title>
        <v-card-text>
          <v-select v-model="calForm.substanceId" :items="substanceItems" label="สาร" variant="outlined" density="comfortable" prepend-inner-icon="mdi-bottle-tonic-outline" />
          <v-select v-model="calForm.parameter" :items="paramOptions" label="พารามิเตอร์ที่มีผล" variant="outlined" density="comfortable" :prepend-inner-icon="waterParamIcon(calForm.parameter)" />
          <v-row dense>
            <v-col cols="7"><v-text-field v-model.number="calForm.effectPerUnit" type="number" label="1 หน่วย เพิ่มค่าเท่าไร (เช่น 1.5)" variant="outlined" density="comfortable" prepend-inner-icon="mdi-chart-line" /></v-col>
            <v-col cols="5"><v-text-field v-model="calForm.unit" label="หน่วยสาร" variant="outlined" density="comfortable" prepend-inner-icon="mdi-ruler" /></v-col>
          </v-row>
          <v-text-field v-model="calForm.note" label="หมายเหตุ" variant="outlined" density="comfortable" prepend-inner-icon="mdi-note-text-outline" />
        </v-card-text>
        <v-card-actions>
          <v-spacer /><v-btn @click="calDialog = false">ยกเลิก</v-btn>
          <v-btn color="primary" :loading="calSaving" @click="saveCal">บันทึก</v-btn>
        </v-card-actions>
      </v-card>
    </v-dialog>

    <!-- dialog rule -->
    <v-dialog v-model="ruleDialog" :fullscreen="mobile" :max-width="mobile ? undefined : 460">
      <v-card>
        <v-card-title>{{ ruleForm.id ? 'แก้ไขกฎ' : 'เพิ่มกฎ' }}</v-card-title>
        <v-card-text>
          <v-select v-model="ruleForm.parameter" :items="paramOptions" label="พารามิเตอร์" variant="outlined" density="comfortable" :prepend-inner-icon="waterParamIcon(ruleForm.parameter)" />
          <v-select v-model="ruleForm.condition" :items="conditionOptions" label="เงื่อนไข" variant="outlined" density="comfortable" prepend-inner-icon="mdi-code-equal" />
          <v-select v-model="ruleForm.actionType" :items="actionOptions" label="ให้ทำอะไร" variant="outlined" density="comfortable" prepend-inner-icon="mdi-lightning-bolt-outline" />
          <v-select v-if="ruleForm.actionType === 'DOSE'" v-model="ruleForm.substanceId" :items="substanceItems" label="สารที่เติม" variant="outlined" density="comfortable" prepend-inner-icon="mdi-bottle-tonic-outline" />
          <v-text-field v-if="ruleForm.actionType === 'DOSE'" v-model.number="ruleForm.fixedDose" type="number" label="ปริมาณ fix (ใช้เมื่อไม่มี calibration เช่น biodigest) — เว้นว่างได้" variant="outlined" density="comfortable" prepend-inner-icon="mdi-cup-water" />
          <v-textarea v-if="ruleForm.actionType !== 'DOSE'" v-model="ruleForm.message" label="ข้อความ (เช่น Ph ต่ำ ควรวัด... ต่อ)" variant="outlined" density="comfortable" rows="2" prepend-inner-icon="mdi-message-text-outline" />
          <v-switch v-model="ruleForm.active" label="เปิดใช้งาน" color="primary" density="compact" hide-details />
        </v-card-text>
        <v-card-actions>
          <v-spacer /><v-btn @click="ruleDialog = false">ยกเลิก</v-btn>
          <v-btn color="primary" :loading="ruleSaving" @click="saveRule">บันทึก</v-btn>
        </v-card-actions>
      </v-card>
    </v-dialog>
  </div>
</template>
