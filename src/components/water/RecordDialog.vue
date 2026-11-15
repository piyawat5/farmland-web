<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { useConfirm } from 'primevue/useconfirm'
import { useToast } from 'primevue/usetoast'
import { api, errorMessage } from '@/api'
import type { WaterParam, WaterState, WaterTestRow } from '@/api/types'
import AdviceList from './AdviceList.vue'
import WaterBottle from './WaterBottle.vue'
import { fmtDayLong, fmtTime, relDay } from '@/lib/date'
import { STATUS_TEXT, fmtNum, rangeText, statusOf } from '@/lib/water'

// ════════════════════════════════════════════════════════════════════
//  บันทึกค่าน้ำ — ช่องใหญ่ทีละค่า (ไม่ได้วัดค่าไหนเว้นว่างไว้ ระบบใช้ค่าเดิม) → ผลทันที
//  test = แก้ผลวัดเก่า (จากประวัติ) — มีปุ่มลบ ไม่มีหน้าผล
// ════════════════════════════════════════════════════════════════════

const visible = defineModel<boolean>('visible', { required: true })
const props = defineProps<{ systemId: number; state: WaterState; test?: WaterTestRow | null }>()
const emit = defineEmits<{ saved: []; rule: [paramId: number] }>()
const toast = useToast()
const confirm = useConfirm()

const values = ref<Record<number, number | null>>({})
const note = ref('')
const at = ref<Date | null>(null) // null = ตอนนี้
const pickTime = ref(false)
const saving = ref(false)
const result = ref<WaterState | null>(null)

const editing = computed(() => !!props.test)
/** ค่าที่ให้กรอก: ค่าที่วัดอยู่ (แก้ผลเก่า = รวมค่าที่ซ่อนไปแล้วแต่ผลนั้นมี) */
const rows = computed<WaterParam[]>(() => props.state.params.filter((p) => p.active || props.test?.readings.some((r) => r.paramId === p.id)))
const latestOf = (id: number) => props.state.latest.find((l) => l.paramId === id) ?? null
const filled = computed(() => rows.value.filter((p) => values.value[p.id] != null).length)
const now = () => new Date()

watch(visible, (v) => {
  if (!v) return
  result.value = null
  pickTime.value = false
  if (props.test) {
    values.value = Object.fromEntries(props.test.readings.map((r) => [r.paramId, r.value]))
    note.value = props.test.note ?? ''
    at.value = new Date(props.test.testedAt)
  } else {
    values.value = {}
    note.value = ''
    at.value = null
  }
})

function liveStatus(p: WaterParam) {
  const v = values.value[p.id]
  if (v == null) return null
  const s = statusOf(v, p.min, p.max)
  return s === 'NA' ? null : { text: STATUS_TEXT[s], sev: s === 'OK' ? 'success' : 'warn' }
}

async function save() {
  if (!filled.value) return
  saving.value = true
  try {
    const testedAt = at.value ? at.value.toISOString() : undefined
    if (props.test) {
      await api.water.updateTest(props.test.id, {
        testedAt,
        note: note.value || null,
        values: rows.value.map((p) => ({ paramId: p.id, value: values.value[p.id] ?? null })),
      })
      toast.add({ severity: 'success', summary: 'แก้ผลวัดแล้ว', life: 2500 })
      visible.value = false
    } else {
      const vals = rows.value.filter((p) => values.value[p.id] != null).map((p) => ({ paramId: p.id, value: values.value[p.id]! }))
      result.value = await api.water.record({ systemId: props.systemId, testedAt, note: note.value || null, values: vals })
    }
    emit('saved')
  } catch (e) {
    toast.add({ severity: 'error', summary: errorMessage(e), life: 4000 })
  } finally {
    saving.value = false
  }
}

async function reloadResult() {
  try {
    result.value = await api.water.state(props.systemId)
    emit('saved')
  } catch (e) {
    toast.add({ severity: 'error', summary: errorMessage(e), life: 4000 })
  }
}

function remove() {
  const t = props.test
  if (!t) return
  confirm.require({
    header: 'ลบผลวัดนี้?',
    message: `ผลวัด${fmtDayLong(t.testedAt)} ${fmtTime(t.testedAt)} จะหายไปทั้งหมด`,
    acceptLabel: 'ลบผลวัดนี้',
    rejectLabel: 'ไม่',
    acceptProps: { severity: 'danger' },
    accept: async () => {
      try {
        await api.water.deleteTest(t.id)
        visible.value = false
        emit('saved')
      } catch (e) {
        toast.add({ severity: 'error', summary: errorMessage(e), life: 4000 })
      }
    },
  })
}

const resultOk = computed(() => result.value && !result.value.advice.length)
const header = computed(() => (result.value ? 'ผลวัดค่าน้ำ' : editing.value && props.test ? `แก้ผลวัด${fmtDayLong(props.test.testedAt)}` : 'บันทึกค่าน้ำ'))
</script>

<template>
  <Dialog v-model:visible="visible" modal :header="header" :style="{ width: '34rem' }" :breakpoints="{ '640px': '100vw' }" :dismissable-mask="!!result" class="fd-record-dlg">
    <!-- ผล -->
    <div v-if="result" class="flex flex-col gap-3">
      <div v-if="resultOk" class="fd-ok">
        <span class="fd-ok-icon">✓</span>
        <div>
          <div class="text-2xl font-semibold">ปกติทุกค่า</div>
          <div class="text-muted-color">ไม่ต้องใส่อะไรเพิ่ม</div>
        </div>
      </div>
      <template v-else>
        <p class="m-0 text-lg">ค่าที่หลุดเกณฑ์ และสิ่งที่ต้องทำ</p>
        <AdviceList :state="result" @changed="reloadResult" @rule="(id) => emit('rule', id)" />
      </template>
    </div>

    <!-- กรอกค่า -->
    <div v-else class="flex flex-col gap-3">
      <div class="fd-when">
        <i class="pi pi-clock" />
        <template v-if="!pickTime">
          <span class="flex-1">{{ at ? `${relDay(at) === 'วันนี้' ? 'วันนี้' : fmtDayLong(at)} ${fmtTime(at)}` : `ตอนนี้ ${fmtTime(now())}` }}</span>
          <button type="button" class="fd-link" @click="pickTime = true">{{ editing ? 'เปลี่ยนเวลา' : 'ไม่ใช่ตอนนี้?' }}</button>
        </template>
        <DatePicker v-else v-model="at" :max-date="now()" show-time hour-format="24" date-format="d/m/yy" show-icon class="flex-1" placeholder="วันเวลาที่วัด" />
      </div>
      <p v-if="!editing" class="m-0 text-sm text-muted-color">ค่าไหนไม่ได้วัด เว้นว่างไว้ได้ — ระบบใช้ค่าเดิม</p>

      <div class="fd-rows">
        <label v-for="p in rows" :key="p.id" class="fd-row" :class="{ 'is-filled': values[p.id] != null }">
          <WaterBottle :color="p.color" size="2.4rem" />
          <span class="fd-row-text">
            <span class="fd-row-name">{{ p.name }}</span>
            <span class="fd-row-sub">
              {{ rangeText(p) }}
              <template v-if="!editing && latestOf(p.id)"> · ครั้งก่อน {{ fmtNum(latestOf(p.id)!.value) }}</template>
            </span>
          </span>
          <span class="fd-row-input">
            <InputNumber
              v-model="values[p.id]"
              :min-fraction-digits="0"
              :max-fraction-digits="3"
              :use-grouping="false"
              locale="en-US"
              inputmode="decimal"
              :placeholder="latestOf(p.id) && !editing ? fmtNum(latestOf(p.id)!.value) : '–'"
              input-class="fd-row-num"
              :aria-label="p.name"
            />
            <span class="fd-row-unit">{{ p.unit }}</span>
          </span>
          <Tag v-if="liveStatus(p)" :value="liveStatus(p)!.text" :severity="liveStatus(p)!.sev" class="fd-row-tag" />
        </label>
      </div>

      <InputText v-model="note" maxlength="500" placeholder="หมายเหตุ (ไม่ใส่ก็ได้)" />
    </div>

    <template #footer>
      <template v-if="result">
        <Button label="เสร็จ" icon="pi pi-check" @click="visible = false" />
      </template>
      <template v-else>
        <Button v-if="editing" label="ลบ" icon="pi pi-trash" severity="danger" text class="mr-auto" @click="remove" />
        <Button label="ยกเลิก" severity="secondary" text :disabled="saving" @click="visible = false" />
        <Button :label="filled ? `บันทึก (${filled} ค่า)` : 'บันทึก'" icon="pi pi-check" :disabled="!filled" :loading="saving" @click="save" />
      </template>
    </template>
  </Dialog>
</template>

<style scoped lang="scss">
.fd-when {
  display: flex;
  align-items: center;
  gap: 0.6rem;
  font-size: 1.05rem;
  .pi {
    color: var(--p-primary-color);
  }
}
.fd-rows {
  display: flex;
  flex-direction: column;
  gap: 0.45rem;
}
.fd-row {
  display: grid;
  grid-template-columns: auto minmax(0, 1fr) auto;
  grid-template-areas: 'icon text input' 'icon tag input';
  align-items: center;
  column-gap: 0.7rem;
  padding: 0.5rem 0.7rem;
  border-radius: 0.9rem;
  border: 1px solid var(--surface-border);
  &.is-filled {
    border-color: color-mix(in srgb, var(--p-primary-color) 55%, var(--surface-border));
  }
  > :first-child {
    grid-area: icon;
  }
}
.fd-row-text {
  grid-area: text;
  display: flex;
  flex-direction: column;
  min-width: 0;
}
.fd-row-name {
  font-weight: 600;
  font-size: 1.05rem;
}
.fd-row-sub {
  font-size: 0.85rem;
  color: var(--text-color-secondary);
}
.fd-row-tag {
  grid-area: tag;
  justify-self: start;
}
.fd-row-input {
  grid-area: input;
  display: flex;
  align-items: center;
  gap: 0.35rem;
}
:deep(.fd-row-num) {
  width: 6.5rem;
  font-size: 1.4rem;
  text-align: center;
  padding-block: 0.55rem;
}
.fd-row-unit {
  min-width: 2.2rem;
  font-size: 0.9rem;
  color: var(--text-color-secondary);
}
.fd-ok {
  display: flex;
  align-items: center;
  gap: 1rem;
  padding: 1.2rem;
  border-radius: 1rem;
  background: color-mix(in srgb, #22c55e 12%, var(--surface-card));
}
.fd-ok-icon {
  display: grid;
  place-items: center;
  width: 3.2rem;
  height: 3.2rem;
  border-radius: 999px;
  background: #22c55e;
  color: #fff;
  font-size: 1.8rem;
  font-weight: 700;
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
@media (max-width: 420px) {
  :deep(.fd-row-num) {
    width: 5rem;
  }
}
</style>
