<script setup lang="ts">
import { computed, nextTick, ref, watch } from 'vue'
import { useConfirm } from 'primevue/useconfirm'
import { useToast } from 'primevue/usetoast'
import { api, errorMessage } from '@/api'
import type { WaterParam, WaterState, WaterTestRow } from '@/api/types'
import AdviceList from './AdviceList.vue'
import WaterBottle from './WaterBottle.vue'
import ZoneNotes from './ZoneNotes.vue'
import { fmtDayLong, fmtTime, relDay } from '@/lib/date'
import { STATUS_TEXT, WATCH_TEXT, ZONE_COLOR, ZONE_SEVERITY, ZONE_TEXT, ammoniaNote, assess, fmtNum, rangeText, swatchesFor, type ParamLite } from '@/lib/water'
import { useAuthStore } from '@/stores/auth'

// ════════════════════════════════════════════════════════════════════
//  บันทึกค่าน้ำ — ช่องใหญ่ทีละค่า (ไม่ได้วัดค่าไหนเว้นว่างไว้ ระบบใช้ค่าเดิม) → ผลทันที
//  test = แก้ผลวัดเก่า (จากประวัติ) — มีปุ่มลบ ไม่มีหน้าผล
//  ค่าน้ำแบบใหม่ (L2 · state.v2): pH/แอมโมเนีย/ไนไตรท์ มีแถบสีตามการ์ด MONITOR แตะสี = ใส่ตัวเลข
//    ป้ายโซน (ดี/เฝ้าดู/ต้องแก้/อันตราย) คิดสดจากค่าที่กรอกในหน้านี้ (แอมโมเนียใช้ pH/อุณหภูมิที่กรอกคู่กัน)
//    แตะ "เกณฑ์ ✏️" = แก้เกณฑ์ตรงนี้เลย · หน้าผลมีกล่องแดงเมื่อแอมโมเนีย/ไนไตรท์อันตราย
// ════════════════════════════════════════════════════════════════════

const visible = defineModel<boolean>('visible', { required: true })
const props = defineProps<{ systemId: number; state: WaterState; test?: WaterTestRow | null }>()
const emit = defineEmits<{ saved: []; rule: [paramId: number] }>()
const toast = useToast()
const confirm = useConfirm()
const auth = useAuthStore()

const values = ref<Record<number, number | null>>({})
const note = ref('')
const at = ref<Date | null>(null) // null = ตอนนี้
const pickTime = ref(false)
const saving = ref(false)
const result = ref<WaterState | null>(null)
/** ผลวัดที่เพิ่งบันทึก (กล่องอันตราย/เฝ้าดูดูเฉพาะครั้งนี้) */
const resultTestId = ref<number | null>(null)
const resultTop = ref<HTMLElement | null>(null)

const editing = computed(() => !!props.test)
/** ค่าที่ให้กรอก: ค่าที่วัดอยู่ (แก้ผลเก่า = รวมค่าที่ซ่อนไปแล้วแต่ผลนั้นมี) */
const rows = computed<WaterParam[]>(() => props.state.params.filter((p) => p.active || props.test?.readings.some((r) => r.paramId === p.id)))
const latestOf = (id: number) => props.state.latest.find((l) => l.paramId === id) ?? null
const filled = computed(() => rows.value.filter((p) => values.value[p.id] != null).length)
const now = () => new Date()

watch(visible, (v) => {
  if (!v) return
  result.value = null
  resultTestId.value = null
  editTarget.value = null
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

const v2 = computed(() => !!props.state.v2)
const lite = computed<ParamLite[]>(() => props.state.params.map((p) => ({ id: p.id, key: p.key, unit: p.unit, min: p.min, max: p.max })))
const liteOf = (p: WaterParam) => lite.value.find((x) => x.id === p.id)!
/** ค่าที่กรอกในหน้านี้ = บริบทของการวัดครั้งเดียวกัน (pH/อุณหภูมิของแอมโมเนีย · ความเค็มของไนไตรท์) */
const formReadings = computed(() => rows.value.filter((p) => values.value[p.id] != null).map((p) => ({ paramId: p.id, value: values.value[p.id]! })))
const assessAt = (p: WaterParam, v: number) => assess(liteOf(p), v, formReadings.value, lite.value, v2.value)

function live(p: WaterParam) {
  const v = values.value[p.id]
  if (v == null) return null
  const a = assessAt(p, v)
  if (a.zone) return { text: ZONE_TEXT[a.zone], sev: ZONE_SEVERITY[a.zone], a }
  return a.status === 'NA' ? null : { text: STATUS_TEXT[a.status], sev: a.status === 'OK' ? 'success' : 'warn', a }
}

// ── แถบสีตามการ์ด (ค่าน้ำแบบใหม่) ──
const stripOf = (p: WaterParam) => (v2.value ? swatchesFor(p) : null)
/** สีขอบใต้ช่องสี = โซนของค่านั้น (แอมโมเนียเปลี่ยนตาม pH ที่กรอก) */
const swatchZone = (p: WaterParam, v: number) => assessAt(p, v).zone
const showStripTip = computed(() => v2.value && !auth.me?.uiPrefs?.waterStripTip && rows.value.some((p) => !!stripOf(p)))
const hideStripTip = () => auth.savePrefs({ waterStripTip: true })

// ── แก้เกณฑ์ตรงนี้ (ตัวเลขแตะแล้วแก้ได้ · ข้อ 5.3) ──
const editTarget = ref<{ id: number; min: number | null; max: number | null } | null>(null)
const savingTarget = ref(false)
function openTarget(p: WaterParam) {
  editTarget.value = { id: p.id, min: p.min, max: p.max }
}
async function saveTarget() {
  const t = editTarget.value
  if (!t || savingTarget.value) return
  if (t.min != null && t.max != null && t.min > t.max) {
    toast.add({ severity: 'warn', summary: 'ต่ำสุดต้องไม่มากกว่าสูงสุด', life: 3000 })
    return
  }
  savingTarget.value = true
  try {
    await api.water.updateParam(t.id, { min: t.min, max: t.max })
    editTarget.value = null
    toast.add({ severity: 'success', summary: 'แก้เกณฑ์แล้ว', life: 2000 })
    emit('saved')
  } catch (e) {
    toast.add({ severity: 'error', summary: errorMessage(e), life: 4000 })
  } finally {
    savingTarget.value = false
  }
}

async function save() {
  if (!filled.value || saving.value) return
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
      const r = await api.water.record({ systemId: props.systemId, testedAt, note: note.value || null, values: vals })
      resultTestId.value = r.testId
      result.value = r
      // ฟอร์มถูกเลื่อนลงมาตอนกรอก → หน้าผลค้างตำแหน่งเดิม มองไม่เห็นกล่องอันตรายที่อยู่บนสุด
      await nextTick()
      resultTop.value?.closest('.p-dialog-content')?.scrollTo({ top: 0 })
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
const watchOnly = computed(() => !!result.value?.latest.some((l) => l.testId === resultTestId.value && l.zone === 'watch'))
const header = computed(() => (result.value ? 'ผลวัดค่าน้ำ' : editing.value && props.test ? `แก้ผลวัด${fmtDayLong(props.test.testedAt)}` : 'บันทึกค่าน้ำ'))
</script>

<template>
  <Dialog v-model:visible="visible" modal :header="header" :style="{ width: '34rem' }" :breakpoints="{ '640px': '100vw' }" :dismissable-mask="!!result" class="fd-record-dlg">
    <!-- ผล -->
    <div v-if="result" ref="resultTop" class="flex flex-col gap-3">
      <ZoneNotes v-if="result.v2" :state="result" :test-id="resultTestId" />
      <div v-if="resultOk" class="fd-ok">
        <span class="fd-ok-icon">✓</span>
        <div>
          <div class="text-2xl font-semibold">ปกติทุกค่า</div>
          <div class="text-muted-color">{{ watchOnly ? 'ไม่ต้องใส่อะไรเพิ่ม แค่เฝ้าดูตามด้านบน' : 'ไม่ต้องใส่อะไรเพิ่ม' }}</div>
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
      <p v-if="!editing" class="m-0 text-sm text-muted-color">ค่าไหนไม่ได้วัด เว้นว่างไว้ได้ ระบบใช้ค่าเดิม</p>

      <div v-if="showStripTip" class="fd-tip">
        <span class="flex-1">แตะสีที่ตรงกับการ์ดของชุดตรวจ หรือพิมพ์ตัวเลขเองก็ได้ · สีบนจอไม่ตรงกับการ์ดจริง 100% ให้เทียบกับการ์ดที่มากับชุดตรวจ แถบนี้บอกว่าสีนั้นแปลว่าอะไร</span>
        <Button label="เข้าใจแล้ว" size="small" severity="secondary" text @click="hideStripTip" />
      </div>

      <div class="fd-rows">
        <div v-for="p in rows" :key="p.id" class="fd-row" :class="{ 'is-filled': values[p.id] != null }">
          <label class="fd-row-main">
            <WaterBottle :color="p.color" size="2.4rem" />
            <span class="fd-row-text">
              <span class="fd-row-name">{{ p.name }}</span>
              <span class="fd-row-sub">
                <button v-if="v2" type="button" class="fd-target" :aria-label="`แก้เกณฑ์${p.name}`" @click.prevent="openTarget(p)">{{ rangeText(p) }} <i class="pi pi-pencil" /></button>
                <template v-else>{{ rangeText(p) }}</template>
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
                :placeholder="latestOf(p.id) && !editing ? fmtNum(latestOf(p.id)!.value) : '-'"
                input-class="fd-row-num"
                :aria-label="p.name"
              />
              <span class="fd-row-unit">{{ p.unit }}</span>
            </span>
            <Tag v-if="live(p)" :value="live(p)!.text" :severity="live(p)!.sev" class="fd-row-tag" />
          </label>

          <!-- แก้เกณฑ์ตรงนี้ -->
          <div v-if="editTarget?.id === p.id" class="fd-tedit">
            <InputNumber v-model="editTarget.min" :min-fraction-digits="0" :max-fraction-digits="3" :use-grouping="false" locale="en-US" inputmode="decimal" placeholder="ต่ำสุด" input-class="w-full" aria-label="ต่ำสุด" />
            <span class="text-muted-color">-</span>
            <InputNumber v-model="editTarget.max" :min-fraction-digits="0" :max-fraction-digits="3" :use-grouping="false" locale="en-US" inputmode="decimal" placeholder="สูงสุด" input-class="w-full" aria-label="สูงสุด" />
            <Button label="บันทึกเกณฑ์" size="small" :loading="savingTarget" @click="saveTarget" />
            <Button label="ยกเลิก" size="small" severity="secondary" text @click="editTarget = null" />
          </div>

          <!-- แถบสีตามการ์ด MONITOR -->
          <div v-if="stripOf(p)" class="fd-strip" role="group" :aria-label="`เลือกสีของ${p.name}`">
            <button
              v-for="sw in stripOf(p)!"
              :key="sw.v"
              type="button"
              class="fd-sw"
              :class="{ 'is-on': values[p.id] === sw.v }"
              :aria-label="`${p.name} ${sw.v}`"
              :aria-pressed="values[p.id] === sw.v"
              @click="values[p.id] = sw.v"
            >
              <span class="fd-sw-color" :style="{ background: sw.c }"><i v-if="values[p.id] === sw.v" class="pi pi-check" /></span>
              <span class="fd-sw-zone" :style="{ background: swatchZone(p, sw.v) ? ZONE_COLOR[swatchZone(p, sw.v)!] : 'transparent' }" />
              <span class="fd-sw-v">{{ sw.v }}</span>
            </button>
          </div>

          <!-- แอมโมเนียคิดตาม pH · เฝ้าดู -->
          <div v-if="live(p)?.a.ammonia" class="fd-row-note">{{ ammoniaNote(live(p)!.a.ammonia!) }}</div>
          <div v-if="live(p)?.a.zone === 'watch'" class="fd-row-note">👀 {{ WATCH_TEXT }}</div>
        </div>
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
  display: flex;
  flex-direction: column;
  gap: 0.45rem;
  padding: 0.5rem 0.7rem;
  border-radius: 0.9rem;
  border: 1px solid var(--surface-border);
  &.is-filled {
    border-color: color-mix(in srgb, var(--p-primary-color) 55%, var(--surface-border));
  }
}
.fd-row-main {
  display: grid;
  grid-template-columns: auto minmax(0, 1fr) auto;
  grid-template-areas: 'icon text input' 'icon tag input';
  align-items: center;
  column-gap: 0.7rem;
  > :first-child {
    grid-area: icon;
  }
}
.fd-target {
  border: 0;
  background: none;
  padding: 0;
  font: inherit;
  color: var(--p-primary-color);
  text-decoration: underline dotted;
  cursor: pointer;
  .pi {
    font-size: 0.75rem;
  }
}
.fd-tedit {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 0.4rem;
  :deep(.p-inputnumber) {
    width: 6rem;
  }
}
.fd-strip {
  display: flex;
  gap: 0.25rem;
}
.fd-sw {
  flex: 1 1 0;
  min-width: 0;
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 0.15rem;
  padding: 0.2rem 0 0.1rem;
  border: 0;
  border-radius: 0.5rem;
  background: none;
  color: inherit;
  font: inherit;
  cursor: pointer;
  &.is-on {
    background: color-mix(in srgb, var(--p-primary-color) 16%, transparent);
    .fd-sw-v {
      font-weight: 700;
      color: var(--text-color);
    }
  }
}
.fd-sw-color {
  display: grid;
  place-items: center;
  width: 100%;
  max-width: 2.6rem;
  aspect-ratio: 1;
  border-radius: 999px;
  box-shadow: 0 0 0 1px rgba(127, 127, 127, 0.45);
  color: #fff;
  .pi {
    font-size: 0.9rem;
    font-weight: 700;
    text-shadow: 0 0 3px rgba(0, 0, 0, 0.8);
  }
}
.fd-sw.is-on .fd-sw-color {
  box-shadow: 0 0 0 3px var(--p-primary-color);
}
.fd-sw-zone {
  width: 70%;
  height: 4px;
  border-radius: 999px;
}
.fd-sw-v {
  font-size: 0.78rem;
  color: var(--text-color-secondary);
  white-space: nowrap;
}
.fd-row-note {
  font-size: 0.88rem;
  color: var(--text-color-secondary);
}
.fd-tip {
  display: flex;
  align-items: center;
  gap: 0.5rem;
  padding: 0.55rem 0.8rem;
  border-radius: 0.9rem;
  font-size: 0.9rem;
  background: color-mix(in srgb, var(--p-primary-500) 9%, transparent);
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
