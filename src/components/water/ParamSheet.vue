<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { useToast } from 'primevue/usetoast'
import { api, errorMessage } from '@/api'
import type { WaterDo, WaterParam, WaterRuleInput, WaterState, WaterWhen } from '@/api/types'
import ComboSelect from '@/components/ComboSelect.vue'
import Sparkline from './Sparkline.vue'
import WaterBottle from './WaterBottle.vue'
import { fmtDayLong, relDay } from '@/lib/date'
import { BOTTLE_COLORS, DOSE_UNITS, PARAM_UNITS, adviceLabel, ammoniaNote, doseFor, fmtNum, isMgL } from '@/lib/water'
import { useFarmStore } from '@/stores/farm'

// ════════════════════════════════════════════════════════════════════
//  ค่าที่วัด 1 ค่า (ข้อ 4.10.2–4.10.3) — เกณฑ์ + กฎปรุงน้ำเป็นประโยคเดียว:
//    "ถ้า [Mg] ต่ำกว่า [24] → ใส่ [แมกนีเซียม] [1] [ช้อนแกง] ค่าจะขึ้น [2]"
//  ตัวเลขเกณฑ์อยู่ในประโยคเลย (= ต่ำสุด/สูงสุดของค่านั้น) · paramId = null → เพิ่มค่าที่วัดเอง
// ════════════════════════════════════════════════════════════════════

const visible = defineModel<boolean>('visible', { required: true })
const props = defineProps<{ systemId: number; state: WaterState; paramId: number | null; points: { t: string; v: number }[] }>()
const emit = defineEmits<{ saved: [] }>()
const toast = useToast()
const farm = useFarmStore()
const liters = computed(() => farm.systems.find((s) => s.id === props.systemId)?.waterLiters ?? null)

type Side = { when: WaterWhen; action: WaterDo | null; substance: string; amount: number | null; doseUnit: string; effect: number | null; note: string }
const ACTIONS: { value: WaterDo; label: string }[] = [
  { value: 'WARN', label: 'เตือน' },
  { value: 'DOSE', label: 'ใส่สาร' },
  { value: 'RETEST', label: 'วัดซ้ำพรุ่งนี้' },
]

const param = computed<WaterParam | null>(() => props.state.params.find((p) => p.id === props.paramId) ?? null)
const name = ref('')
const color = ref(BOTTLE_COLORS[0])
const unit = ref('')
const min = ref<number | null>(null)
const max = ref<number | null>(null)
const sides = ref<Side[]>([])
const saving = ref(false)
const showLook = ref(false)

const subName = (id: number | null) => props.state.substances.find((s) => s.id === id)?.name ?? ''

watch(visible, (v) => {
  if (!v) return
  const p = param.value
  name.value = p?.name ?? ''
  color.value = p?.color ?? BOTTLE_COLORS[props.state.params.length % BOTTLE_COLORS.length]
  unit.value = p?.unit ?? ''
  min.value = p?.min ?? null
  max.value = p?.max ?? null
  showLook.value = !p
  sides.value = (['LOW', 'HIGH'] as const).map((when) => {
    const r = p?.rules.find((x) => x.when === when)
    return {
      when,
      action: r?.action ?? null,
      substance: subName(r?.substanceId ?? null),
      amount: r?.amount ?? 1,
      doseUnit: r?.doseUnit ?? 'ช้อนแกง',
      effect: r?.effect ?? null,
      note: r?.note ?? '',
    }
  })
})

const threshold = (s: Side) => (s.when === 'LOW' ? min.value : max.value)
const latest = computed(() => props.state.latest.find((l) => l.paramId === props.paramId) ?? null)
/** ค่าน้ำแบบใหม่: แอมโมเนีย (mg/L) เทียบเกณฑ์หลังคิดตาม pH แล้ว → บอกใต้ประโยคกฎ */
const ammoniaRule = computed(() => !!props.state.v2 && param.value?.key === 'NH3' && isMgL(unit.value ?? ''))

/** กฎเดิมของด้านนั้น (ไว้เทียบว่าแก้ไหม — ไม่แก้ = ไม่บันทึกซ้ำ กฎมาตรฐานจะได้คิดตามลิตรต่อ) */
const original = (when: WaterWhen) => param.value?.rules.find((r) => r.when === when) ?? null
function changed(s: Side): boolean {
  const r = original(s.when)
  if (!r) return !!s.action
  if (s.action !== r.action || s.note.trim() !== (r.note ?? '')) return true
  if (s.action !== 'DOSE') return false
  return s.substance.trim() !== subName(r.substanceId) || s.amount !== r.amount || s.doseUnit.trim() !== (r.doseUnit ?? '') || (s.effect ?? null) !== (r.effect ?? null)
}
/** กฎใส่สารมาตรฐานที่ยังไม่ได้แก้ → บอกว่าคิดจากกี่ลิตร */
function autoHint(s: Side): string | null {
  const r = original(s.when)
  if (!r?.auto || r.action !== 'DOSE' || changed(s)) return null
  return liters.value ? `ค่ามาตรฐาน คิดจากน้ำ ${fmtNum(liters.value)} ลิตร · ใส่จริงแล้วค่าขึ้นไม่เท่านี้ แก้ตัวเลขได้เลย` : 'ใส่ปริมาณน้ำของระบบ (หน้าน้ำ) แล้วระบบจะคำนวณ "ค่าจะขึ้น" ให้'
}

/** ตัวอย่างการคำนวณใต้ประโยค: ใช้ค่าล่าสุดถ้าหลุดด้านนั้น ไม่งั้นสมมติค่าที่เลยเกณฑ์ไปนิดหน่อย */
function example(s: Side): string | null {
  const th = threshold(s)
  if (s.action !== 'DOSE' || th == null || !s.amount || !s.substance.trim()) return null
  const l = latest.value
  const step = s.effect && s.amount ? s.effect / s.amount : 1
  const sample = l && (s.when === 'LOW' ? l.value < th : l.value > th) ? l.value : Math.round((s.when === 'LOW' ? th - step : th + step) * 100) / 100
  const amount = doseFor(sample, min.value, max.value, { when: s.when, amount: s.amount, effect: s.effect })
  return `วัดได้ ${fmtNum(sample)} → ${adviceLabel({ action: 'DOSE', substanceName: s.substance.trim(), amount, unit: s.doseUnit, note: null })}`
}

const problem = computed(() => {
  if (!name.value.trim()) return 'ตั้งชื่อค่าที่วัด'
  if (min.value != null && max.value != null && min.value > max.value) return 'ต่ำสุดต้องไม่มากกว่าสูงสุด'
  for (const s of sides.value) {
    if (s.action !== 'DOSE') continue
    if (threshold(s) == null) return `ใส่ตัวเลข${s.when === 'LOW' ? 'ต่ำสุด' : 'สูงสุด'}ก่อน`
    if (!s.substance.trim()) return 'เลือกสารที่จะใส่'
    if (!s.amount || s.amount <= 0) return 'ใส่จำนวนที่ใส่ต่อครั้ง'
    if (!s.doseUnit.trim()) return 'เลือกหน่วยของสาร'
  }
  return null
})

function ruleInput(s: Side): WaterRuleInput {
  if (s.action !== 'DOSE') return { action: s.action!, note: s.note.trim() || null }
  const sub = props.state.substances.find((x) => x.name === s.substance.trim())
  return {
    action: 'DOSE',
    substanceId: sub?.id ?? null,
    substanceName: sub ? null : s.substance.trim(),
    amount: s.amount,
    doseUnit: s.doseUnit.trim(),
    effect: s.effect,
    note: s.note.trim() || null,
  }
}

async function save() {
  if (problem.value) return
  saving.value = true
  try {
    let id = props.paramId
    const base = { name: name.value.trim(), unit: unit.value ?? '', color: color.value, min: min.value, max: max.value }
    if (id) await api.water.updateParam(id, base)
    else id = (await api.water.addParam({ systemId: props.systemId, ...base })).id
    for (const s of sides.value) {
      const had = param.value?.rules.some((r) => r.when === s.when)
      if (s.action) {
        if (changed(s)) await api.water.saveRule(id, s.when, ruleInput(s))
      }
      else if (had) await api.water.deleteRule(id, s.when)
    }
    toast.add({ severity: 'success', summary: `บันทึก${base.name}แล้ว`, life: 2500 })
    visible.value = false
    emit('saved')
  } catch (e) {
    toast.add({ severity: 'error', summary: errorMessage(e), life: 4000 })
  } finally {
    saving.value = false
  }
}

async function setActive(active: boolean) {
  if (!props.paramId) return
  saving.value = true
  try {
    await api.water.updateParam(props.paramId, { active })
    toast.add({ severity: 'success', summary: active ? `กลับมาวัด${name.value}แล้ว` : `ซ่อน${name.value}แล้ว (ประวัติยังอยู่)`, life: 2500 })
    visible.value = false
    emit('saved')
  } catch (e) {
    toast.add({ severity: 'error', summary: errorMessage(e), life: 4000 })
  } finally {
    saving.value = false
  }
}

const substanceNames = computed(() => props.state.substances.map((s) => s.name))
const shownName = computed(() => name.value.trim() || 'ค่านี้')
</script>

<template>
  <Dialog v-model:visible="visible" modal :style="{ width: '36rem' }" :breakpoints="{ '640px': '100vw' }" class="fd-param-dlg">
    <template #header>
      <div class="flex items-center gap-3 min-w-0">
        <WaterBottle :color="color" size="2.4rem" />
        <div class="min-w-0">
          <div class="text-xl font-semibold truncate">{{ paramId ? name || param?.name : 'เพิ่มค่าที่วัด' }}</div>
          <div v-if="latest" class="text-sm text-muted-color">
            ล่าสุด {{ fmtNum(latest.value) }} {{ unit }} · {{ relDay(latest.testedAt) === 'วันนี้' ? 'วันนี้' : fmtDayLong(latest.testedAt) }}
          </div>
        </div>
      </div>
    </template>

    <div class="flex flex-col gap-4">
      <!-- กราฟ -->
      <div v-if="points.length > 1" class="fd-chart">
        <Sparkline :points="points" :min="min" :max="max" :height="90" dots />
        <div class="fd-chart-axis">
          <span>{{ fmtDayLong(points[0].t) }}</span>
          <span>{{ points.length }} ครั้งล่าสุด</span>
        </div>
      </div>

      <!-- ชื่อ + สี (เพิ่มใหม่ = เปิดไว้) -->
      <div v-if="showLook" class="flex flex-col gap-2">
        <label class="flex flex-col gap-1">
          <span>ชื่อค่าที่วัด</span>
          <InputText v-model="name" maxlength="40" placeholder="เช่น ฟอสเฟต" />
        </label>
        <span class="text-sm text-muted-color">สีขวดน้ำยา</span>
        <div class="flex flex-wrap gap-2">
          <button v-for="c in BOTTLE_COLORS" :key="c" type="button" class="fd-swatch" :class="{ 'is-on': color === c }" :aria-label="`สี ${c}`" @click="color = c">
            <WaterBottle :color="c" size="1.9rem" />
          </button>
        </div>
      </div>

      <label class="fd-unit">
        <span>หน่วย</span>
        <ComboSelect v-model="unit" :options="PARAM_UNITS" placeholder="เช่น หยด" class="flex-1" />
      </label>

      <p v-if="ammoniaRule" class="fd-ammonia m-0">
        <i class="pi pi-info-circle" /> แอมโมเนียเทียบเกณฑ์หลังคิดตาม pH และอุณหภูมิของการวัดครั้งเดียวกันแล้ว (pH สูง = เป็นพิษขึ้น) · ไม่ได้วัด pH คิดที่ 8.0
        <template v-if="latest?.ammonia"><br />ล่าสุด: {{ ammoniaNote(latest.ammonia) }}</template>
      </p>

      <!-- ประโยคกฎ: ต่ำ / สูง -->
      <div v-for="s in sides" :key="s.when" class="fd-rule" :class="{ 'is-set': !!s.action }">
        <div class="fd-sentence">
          <span>ถ้า <b>{{ shownName }}</b> {{ s.when === 'LOW' ? 'ต่ำกว่า' : 'สูงกว่า' }}</span>
          <InputNumber
            v-if="s.when === 'LOW'"
            v-model="min"
            :min-fraction-digits="0"
            :max-fraction-digits="3"
            :use-grouping="false"
            locale="en-US"
            inputmode="decimal"
            placeholder="ต่ำสุด"
            input-class="fd-th"
            aria-label="ต่ำสุด"
          />
          <InputNumber
            v-else
            v-model="max"
            :min-fraction-digits="0"
            :max-fraction-digits="3"
            :use-grouping="false"
            locale="en-US"
            inputmode="decimal"
            placeholder="สูงสุด"
            input-class="fd-th"
            aria-label="สูงสุด"
          />
          <span v-if="unit">{{ unit }}</span>
        </div>
        <div class="fd-then">
          <span class="fd-arrow">→</span>
          <SelectButton v-model="s.action" :options="ACTIONS" option-label="label" option-value="value" :aria-label="`ถ้า${s.when === 'LOW' ? 'ต่ำ' : 'สูง'}ให้ทำอะไร`" class="fd-actions" />
        </div>
        <p v-if="!s.action" class="m-0 text-sm text-muted-color">ยังไม่ได้ตั้ง ระบบแค่บอกว่า{{ s.when === 'LOW' ? 'ต่ำ' : 'สูง' }}</p>

        <template v-if="s.action === 'DOSE'">
          <div class="fd-dose">
            <span>ใส่</span>
            <ComboSelect v-model="s.substance" :options="substanceNames" placeholder="สาร (พิมพ์ชื่อใหม่ได้)" class="fd-sub" />
            <InputNumber v-model="s.amount" :min="0" :min-fraction-digits="0" :max-fraction-digits="2" :use-grouping="false" locale="en-US" inputmode="decimal" input-class="fd-amt" aria-label="จำนวน" />
            <ComboSelect v-model="s.doseUnit" :options="DOSE_UNITS" class="fd-dunit" aria-label="หน่วยของสาร" />
          </div>
          <div class="fd-dose">
            <span>ค่าจะ{{ s.when === 'LOW' ? 'ขึ้น' : 'ลง' }}</span>
            <InputNumber v-model="s.effect" :min="0" :min-fraction-digits="0" :max-fraction-digits="3" :use-grouping="false" locale="en-US" inputmode="decimal" placeholder="เท่าไร" input-class="fd-amt" aria-label="ค่าที่เปลี่ยน" />
            <span>{{ unit }}</span>
          </div>
          <p class="m-0 text-sm text-muted-color">
            {{ s.effect ? `ระบบคำนวณให้ว่าต้องใส่เท่าไรถึงจะ${s.when === 'LOW' ? 'ขึ้นถึงสูงสุด' : 'ลงถึงต่ำสุด'}` : 'ไม่ใส่ "ค่าจะขึ้น" = ใส่เท่านี้ทุกครั้ง' }}
          </p>
          <p v-if="autoHint(s)" class="fd-auto m-0"><i class="pi pi-check-circle" /> {{ autoHint(s) }}</p>
          <p v-if="example(s)" class="fd-example m-0"><i class="pi pi-lightbulb" /> ตัวอย่าง: {{ example(s) }}</p>
        </template>
        <InputText v-if="s.action" v-model="s.note" maxlength="200" :placeholder="s.action === 'WARN' ? 'บอกว่าต้องทำอะไร เช่น เปลี่ยนน้ำ 30%' : s.action === 'RETEST' ? 'ต้องทำอะไรก่อนวัดซ้ำ เช่น เปลี่ยนน้ำ 20% (ไม่ใส่ก็ได้)' : 'ข้อความเพิ่ม (ไม่ใส่ก็ได้)'" />
      </div>

      <div v-if="paramId" class="flex flex-wrap gap-2">
        <Button v-if="!showLook" label="เปลี่ยนชื่อ / สีขวด" icon="pi pi-palette" severity="secondary" text size="small" @click="showLook = true" />
        <Button v-if="param?.active" label="ไม่ได้วัดค่านี้ (ซ่อน)" icon="pi pi-eye-slash" severity="secondary" text size="small" :disabled="saving" @click="setActive(false)" />
        <Button v-else label="กลับมาวัดค่านี้" icon="pi pi-eye" severity="secondary" outlined size="small" :disabled="saving" @click="setActive(true)" />
      </div>
    </div>

    <template #footer>
      <small v-if="problem" class="mr-auto text-amber-600">{{ problem }}</small>
      <Button label="ยกเลิก" severity="secondary" text :disabled="saving" @click="visible = false" />
      <Button label="บันทึก" icon="pi pi-check" :disabled="!!problem" :loading="saving" @click="save" />
    </template>
  </Dialog>
</template>

<style scoped lang="scss">
.fd-chart {
  padding: 0.6rem 0.75rem 0.4rem;
  border-radius: 0.9rem;
  background: var(--surface-ground, rgba(127, 127, 127, 0.06));
}
.fd-chart-axis {
  display: flex;
  justify-content: space-between;
  font-size: 0.78rem;
  color: var(--text-color-secondary);
  margin-top: 0.2rem;
}
.fd-swatch {
  padding: 0.3rem;
  border-radius: 0.7rem;
  border: 2px solid transparent;
  background: var(--surface-ground, rgba(127, 127, 127, 0.08));
  cursor: pointer;
  &.is-on {
    border-color: var(--p-primary-color);
  }
}
.fd-unit {
  display: flex;
  align-items: center;
  gap: 0.75rem;
}
.fd-rule {
  display: flex;
  flex-direction: column;
  gap: 0.6rem;
  padding: 0.9rem;
  border-radius: 1rem;
  border: 1px dashed var(--surface-border);
  &.is-set {
    border-style: solid;
    border-color: color-mix(in srgb, var(--p-primary-color) 45%, var(--surface-border));
  }
}
.fd-sentence,
.fd-dose,
.fd-then {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 0.45rem;
  font-size: 1.05rem;
}
.fd-arrow {
  font-size: 1.2rem;
  color: var(--text-color-secondary);
}
:deep(.fd-th) {
  width: 5.5rem;
  font-size: 1.15rem;
  text-align: center;
}
:deep(.fd-amt) {
  width: 4.5rem;
  text-align: center;
}
.fd-sub {
  flex: 1 1 10rem;
  min-width: 0;
}
.fd-dunit {
  width: 9.5rem;
}
.fd-actions {
  flex-wrap: wrap;
}
.fd-example {
  padding: 0.5rem 0.7rem;
  border-radius: 0.7rem;
  background: color-mix(in srgb, var(--p-primary-500) 10%, transparent);
  .pi {
    color: #f59e0b;
  }
}
.fd-auto {
  font-size: 0.88rem;
  color: var(--text-color-secondary);
  .pi {
    color: #16a34a;
    margin-right: 0.2rem;
  }
}
.fd-ammonia {
  font-size: 0.88rem;
  padding: 0.55rem 0.75rem;
  border-radius: 0.75rem;
  background: color-mix(in srgb, #16a34a 9%, transparent);
}
</style>
