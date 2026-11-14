<script setup lang="ts">
import { computed } from 'vue'
import { useToast } from 'primevue/usetoast'
import { errorMessage } from '@/api'
import type { WeightUnit } from '@/api/types'
import { useAuthStore } from '@/stores/auth'
import { WEIGHT_UNITS, fromGrams, toGrams } from '@/lib/format'

// ════════════════════════════════════════════════════════════════════
//  ช่องน้ำหนัก (ข้อ 4.6.13.3) — v-model เป็น "กรัม" เสมอ
//  ปุ่มสลับ ขีด | กรัม ติดอยู่ที่ช่อง กดแล้วเปลี่ยนทั้งระบบ (จำในบัญชี) ตัวเลขที่พิมพ์ไว้แปลงให้เอง
// ════════════════════════════════════════════════════════════════════

const grams = defineModel<number | null>({ required: true })
defineProps<{ invalid?: boolean }>()

const auth = useAuthStore()
const toast = useToast()
const unit = computed(() => auth.weightUnit)

const shown = computed<number | null>({
  get: () => (grams.value == null ? null : Math.round(fromGrams(grams.value, unit.value) * 100) / 100),
  set: (v) => {
    grams.value = v == null ? null : toGrams(v, unit.value)
  },
})

async function setUnit(u: WeightUnit | null) {
  if (!u || u === unit.value) return
  try {
    await auth.updateProfile({ weightUnit: u })
  } catch (e) {
    toast.add({ severity: 'error', summary: errorMessage(e), life: 3000 })
  }
}
</script>

<template>
  <div class="fd-weight">
    <InputNumber
      v-model="shown"
      :min-fraction-digits="0"
      :max-fraction-digits="unit === 'KHIT' ? 2 : 0"
      :use-grouping="false"
      locale="en-US"
      inputmode="decimal"
      :min="0"
      :placeholder="unit === 'KHIT' ? 'เช่น 3.5' : 'เช่น 350'"
      :invalid="invalid"
      class="flex-1 min-w-0"
      input-class="w-full fd-weight-input"
    />
    <SelectButton
      :model-value="unit"
      :options="WEIGHT_UNITS"
      option-label="label"
      option-value="value"
      :allow-empty="false"
      aria-label="หน่วยน้ำหนัก"
      @update:model-value="setUnit"
    />
  </div>
</template>

<style scoped>
.fd-weight {
  display: flex;
  gap: 0.5rem;
  align-items: stretch;
}
:deep(.fd-weight-input) {
  font-size: 1.15rem;
}
</style>
