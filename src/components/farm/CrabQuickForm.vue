<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import type { CrabGrade, CrabSex, CrabType } from '@/api/types'
import type { CheckDraft } from '@/lib/checkDraft'
import type { CrabPick } from '@/stores/farm'
import { CRAB_GRADES, CRAB_SEXES, CRAB_TYPES, TIE_COLORS, defaultSexFor } from '@/lib/farm'
import CheckFields from './CheckFields.vue'

// ════════════════════════════════════════════════════════════════════
//  ฟอร์มปู 1 ตัว (ใช้ตอนรับปูเข้า / เพิ่มปูลงกล่อง)
//  ชนิด/เพศ/เกรดเริ่มจากค่าที่เลือกล่าสุด (ข้อ 4.6.13.7) · สีเคเบิ้ลไทล์โชว์เองถ้ากล่องมีปูอยู่แล้ว
// ════════════════════════════════════════════════════════════════════

const pick = defineModel<CrabPick>('pick', { required: true })
const tie = defineModel<string | null>('tie', { required: true })
const draft = defineModel<CheckDraft>('draft', { required: true })
const busy = defineModel<boolean>('busy', { default: false })
const props = defineProps<{ boxTitle: string; occupied: number; requireWeight?: boolean; hideDate?: boolean }>()

const showMore = ref(props.occupied > 0)
watch(
  () => props.occupied,
  (n) => {
    if (n > 0) showMore.value = true
  },
)

const type = computed({
  get: () => pick.value.type,
  set: (t: CrabType) => {
    if (!t) return
    // เพศเดาตามชนิด ถ้าผู้ใช้ยังไม่ได้เลือกเพศเองให้ต่างจากค่าเดา
    const sexWasDefault = pick.value.sex == null || pick.value.sex === defaultSexFor(pick.value.type)
    pick.value = { ...pick.value, type: t, sex: sexWasDefault ? defaultSexFor(t) : pick.value.sex }
  },
})
const sex = computed({
  get: () => pick.value.sex,
  set: (s: CrabSex | null) => (pick.value = { ...pick.value, sex: s }),
})
const grade = computed({
  get: () => pick.value.grade,
  set: (g: CrabGrade | null) => (pick.value = { ...pick.value, grade: g }),
})
</script>

<template>
  <div class="flex flex-col gap-4">
    <div class="flex items-center gap-2">
      <span class="text-xl font-semibold">{{ boxTitle }}</span>
      <Tag v-if="occupied" :value="`มีปูอยู่แล้ว ${occupied} ตัว`" severity="warn" />
    </div>

    <div class="flex flex-col gap-1">
      <span class="font-medium">ชนิดปู</span>
      <SelectButton v-model="type" :options="CRAB_TYPES" option-label="label" option-value="value" :allow-empty="false" class="fd-type-pick" />
    </div>

    <CheckFields
      v-model="draft"
      v-model:busy="busy"
      :crab-type="pick.type"
      date-mode="today"
      :require-weight="requireWeight"
      :hide-date="hideDate"
      :viewer-title="boxTitle"
    />

    <button v-if="!showMore" type="button" class="fd-more" @click="showMore = true">
      <i class="pi pi-plus text-xs" /> เพศ · เกรด · สีเคเบิ้ลไทล์
    </button>
    <div v-else class="flex flex-col gap-3">
      <div class="flex flex-col gap-1">
        <span class="font-medium">เพศ</span>
        <SelectButton v-model="sex" :options="CRAB_SEXES" option-label="label" option-value="value" />
      </div>
      <div class="flex flex-col gap-1">
        <span class="font-medium">เกรด</span>
        <SelectButton v-model="grade" :options="CRAB_GRADES" option-label="label" option-value="value" />
      </div>
      <div class="flex flex-col gap-1">
        <span class="font-medium">สีเคเบิ้ลไทล์ <span class="text-sm text-muted-color">(แยกปูหลายตัวในกล่องเดียว)</span></span>
        <div class="flex flex-wrap gap-2">
          <button
            v-for="c in TIE_COLORS"
            :key="c.value"
            type="button"
            class="fd-tie"
            :class="{ 'is-active': tie === c.value }"
            :style="{ background: c.value }"
            :aria-label="c.label"
            v-tooltip.top="c.label"
            @click="tie = tie === c.value ? null : c.value"
          >
            <i v-if="tie === c.value" class="pi pi-check" />
          </button>
        </div>
      </div>
    </div>
  </div>
</template>

<style scoped lang="scss">
.fd-type-pick :deep(.p-togglebutton) {
  flex: 1;
  min-height: 2.9rem;
  font-size: 1.05rem;
}

.fd-more {
  align-self: flex-start;
  border: 0;
  background: none;
  padding: 0;
  color: var(--p-primary-color);
  font: inherit;
  text-decoration: underline;
  cursor: pointer;
}

.fd-tie {
  width: 2.6rem;
  height: 2.6rem;
  border-radius: 999px;
  border: 2px solid rgba(0, 0, 0, 0.2);
  color: #fff;
  cursor: pointer;
  text-shadow: 0 0 2px #000;

  &.is-active {
    outline: 3px solid var(--p-primary-color);
    outline-offset: 2px;
  }
}
</style>
