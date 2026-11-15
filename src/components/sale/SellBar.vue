<script setup lang="ts">
import { computed, ref } from 'vue'
import type { CrabType, GridCrab } from '@/api/types'
import { CRAB_TYPES, pctLabel } from '@/lib/farm'
import { inputNum } from '@/lib/format'
import { PCT_CHIPS, autoPick, fmtKg, isFree, matchesFilter, type SellFilter } from '@/lib/sale'

// ════════════════════════════════════════════════════════════════════
//  โหมดขายบนผังกล่อง (ข้อ 4.14) — แถบบน: ชิปกรอง · ช่วยเลือกให้ · เลือกทุกตัวที่ตรง
//  (สรุป "เลือก 5 ตัว · 1.8 กก. [ถัดไป]" อยู่แถบล่างของหน้ากล่องปู)
// ════════════════════════════════════════════════════════════════════

const filter = defineModel<SellFilter>('filter', { required: true })
const props = defineProps<{
  crabs: GridCrab[]
  pickedCount: number
  /** แก้ใบจองเดิม: ปูในใบนี้เลือกได้ */
  editing: { id: number; no: number; customer: string | null } | null
}>()
const emit = defineEmits<{ pick: [crabIds: number[]]; selectMatching: []; clear: [] }>()

const types = computed(() => CRAB_TYPES.filter((t) => props.crabs.some((c) => c.type === t.value)))
const showPct = computed(() => {
  const t = filter.value.type
  return t ? !!pctLabel(t) : props.crabs.some((c) => pctLabel(c.type))
})
const pctWord = computed(() => (filter.value.type === 'MEAT' ? 'เนื้อ' : filter.value.type === 'EGG' ? 'ไข่' : ''))
const matching = computed(() => props.crabs.filter((c) => isFree(c, props.editing?.id ?? null) && matchesFilter(c, filter.value)).length)

function setType(t: CrabType | null) {
  filter.value = { ...filter.value, type: t, minPct: t && !pctLabel(t) ? null : filter.value.minPct }
}
function setPct(p: number) {
  filter.value = { ...filter.value, minPct: filter.value.minPct === p ? null : p }
}

// ── ช่วยเลือกให้ ──
const helper = ref(false)
const want = ref<{ type: CrabType | null; amount: number | null; unit: 'count' | 'kg'; minPct: number | null }>({ type: null, amount: null, unit: 'count', minPct: null })
const UNITS = [
  { label: 'ตัว', value: 'count' },
  { label: 'กก.', value: 'kg' },
]
function openHelper() {
  want.value = { type: filter.value.type, amount: null, unit: 'count', minPct: filter.value.minPct }
  helper.value = true
}
const preview = computed(() => {
  const w = want.value
  if (!w.amount) return null
  const ids = autoPick(props.crabs, { type: w.type, minPct: w.minPct, count: w.unit === 'count' ? w.amount : null, kg: w.unit === 'kg' ? w.amount : null }, props.editing?.id ?? null)
  const g = props.crabs.filter((c) => ids.includes(c.id)).reduce((s, c) => s + (c.lastWeightG ?? 0), 0)
  return { ids, g }
})
function applyHelper() {
  if (!preview.value?.ids.length) return
  emit('pick', preview.value.ids)
  helper.value = false
}
</script>

<template>
  <div class="fd-sell">
    <div class="fd-sell-head">
      <span class="fd-sell-icon" aria-hidden="true">💰</span>
      <div class="min-w-0 flex-1">
        <div class="fd-sell-title">{{ editing ? `เลือกปูใหม่ให้ใบจองที่ ${editing.no}${editing.customer ? ` · ${editing.customer}` : ''}` : 'เลือกปูที่จะขาย' }}</div>
        <div class="fd-sell-sub">แตะกล่องเพื่อเลือก / แตะซ้ำเพื่อเอาออก</div>
      </div>
    </div>

    <div class="fd-chips" role="group" aria-label="กรองชนิดปู">
      <button type="button" class="fd-chip" :class="{ on: !filter.type }" @click="setType(null)">ทุกชนิด</button>
      <button v-for="t in types" :key="t.value" type="button" class="fd-chip" :class="{ on: filter.type === t.value }" @click="setType(t.value)">
        <i class="fd-dot" :style="{ background: t.color }" />{{ t.label }}
      </button>
    </div>
    <div v-if="showPct" class="fd-chips" role="group" aria-label="กรองตาม %">
      <button v-for="p in PCT_CHIPS" :key="p" type="button" class="fd-chip" :class="{ on: filter.minPct === p }" @click="setPct(p)">{{ pctWord ? `${pctWord} ` : '' }}≥ {{ p }}%</button>
    </div>

    <div class="fd-sell-actions">
      <Button label="ช่วยเลือกให้" icon="pi pi-sparkles" severity="secondary" outlined @click="openHelper" />
      <Button :label="`เลือกทุกตัวที่ตรง (${matching})`" severity="secondary" text :disabled="!matching" @click="emit('selectMatching')" />
      <Button v-if="pickedCount" label="ล้าง" severity="secondary" text @click="emit('clear')" />
    </div>

    <Dialog v-model:visible="helper" modal header="ช่วยเลือกให้" :style="{ width: '26rem' }" :breakpoints="{ '480px': '94vw' }">
      <div class="flex flex-col gap-4">
        <p class="m-0 text-muted-color">ระบบเลือกตัวที่พร้อมขายที่สุดก่อน (% สูงสุด แล้วอยู่ในฟาร์มนานสุด)</p>
        <div class="flex flex-col gap-2">
          <span class="font-medium">ปูแบบไหน</span>
          <div class="fd-chips">
            <button type="button" class="fd-chip" :class="{ on: !want.type }" @click="want.type = null">ทุกชนิด</button>
            <button v-for="t in types" :key="t.value" type="button" class="fd-chip" :class="{ on: want.type === t.value }" @click="want.type = t.value">
              <i class="fd-dot" :style="{ background: t.color }" />{{ t.label }}
            </button>
          </div>
        </div>
        <div class="flex flex-col gap-2">
          <span class="font-medium">ต้องการ</span>
          <div class="flex gap-2 items-center">
            <InputNumber v-model="want.amount" :min="0" :max-fraction-digits="want.unit === 'kg' ? 2 : 0" inputmode="decimal" placeholder="เช่น 5" input-class="fd-big-num" class="flex-1" aria-label="จำนวน" @input="(e) => (want.amount = inputNum(e.value))" />
            <SelectButton v-model="want.unit" :options="UNITS" option-label="label" option-value="value" :allow-empty="false" />
          </div>
        </div>
        <div v-if="!want.type || pctLabel(want.type)" class="flex flex-col gap-2">
          <span class="font-medium">% {{ want.type === 'MEAT' ? 'เนื้อ' : want.type === 'EGG' ? 'ไข่' : '' }}ตั้งแต่ (ไม่ใส่ก็ได้)</span>
          <div class="fd-chips">
            <button v-for="p in PCT_CHIPS" :key="p" type="button" class="fd-chip" :class="{ on: want.minPct === p }" @click="want.minPct = want.minPct === p ? null : p">≥ {{ p }}%</button>
          </div>
        </div>
        <div v-if="preview" class="fd-preview" :class="{ empty: !preview.ids.length }">
          <template v-if="preview.ids.length">จะได้ <b>{{ preview.ids.length }} ตัว</b><template v-if="preview.g"> · {{ fmtKg(preview.g) }}</template></template>
          <template v-else>ไม่มีปูที่ตรงเงื่อนไข</template>
        </div>
      </div>
      <template #footer>
        <Button label="ยกเลิก" severity="secondary" text @click="helper = false" />
        <Button label="เลือกให้" icon="pi pi-check" :disabled="!preview?.ids.length" @click="applyHelper" />
      </template>
    </Dialog>
  </div>
</template>

<style scoped lang="scss">
.fd-sell {
  display: flex;
  flex-direction: column;
  gap: 0.7rem;
  padding: 1rem;
  border-radius: 1rem;
  background: var(--surface-card);
  border: 1px solid var(--surface-border);
  border-left: 6px solid #22c55e;
}
.fd-sell-head {
  display: flex;
  align-items: center;
  gap: 0.75rem;
}
.fd-sell-icon {
  font-size: 1.9rem;
  line-height: 1;
}
.fd-sell-title {
  font-size: 1.15rem;
  font-weight: 600;
}
.fd-sell-sub {
  color: var(--text-color-secondary);
  font-size: 0.95rem;
}
.fd-chips {
  display: flex;
  flex-wrap: wrap;
  gap: 0.4rem;
}
.fd-chip {
  display: inline-flex;
  align-items: center;
  gap: 0.35rem;
  min-height: 2.5rem;
  padding: 0 0.9rem;
  border-radius: 999px;
  border: 1px solid var(--surface-border);
  background: var(--surface-card);
  color: inherit;
  font: inherit;
  cursor: pointer;

  &.on {
    border-color: var(--p-primary-color);
    background: color-mix(in srgb, var(--p-primary-500) 16%, var(--surface-card));
    color: var(--p-primary-color);
    font-weight: 600;
  }
}
.fd-dot {
  width: 0.6rem;
  height: 0.6rem;
  border-radius: 999px;
}
.fd-sell-actions {
  display: flex;
  flex-wrap: wrap;
  gap: 0.4rem;

  :deep(.p-button) {
    min-height: 2.75rem;
  }
}
:deep(.fd-big-num) {
  width: 100%;
  font-size: 1.3rem;
  text-align: center;
}
.fd-preview {
  padding: 0.7rem 0.9rem;
  border-radius: 0.75rem;
  background: color-mix(in srgb, #22c55e 12%, var(--surface-card));
  font-size: 1.05rem;

  &.empty {
    background: var(--surface-hover);
    color: var(--text-color-secondary);
  }
}
</style>
