<script setup lang="ts">
import { computed } from 'vue'
import { useDisplay } from 'vuetify'
import { FOOD_META, RESULT_META, RESULT_OPTIONS } from '@/lib/feedingFood'
import type { EatResult, FoodType } from '@/types/api'

// ════════════════════════════════════════════════════════════════════
//  FeedingQuickSheet (Phase 24) — แผ่นล่างบันทึกการกินของ 1 กล่อง
//  เปิดเมื่อกล่องมีปูหลายตัว หรือแตะกล่องที่บันทึกไปแล้ว (แก้ผล) — ปุ่มใหญ่ แตะแล้วบันทึกทันที ไม่มีปุ่มตกลง
// ════════════════════════════════════════════════════════════════════
type QuickSheetCrab = {
  id: number
  color: string
  sizeText: string
  pctText: string
  result: EatResult | null
}

const props = defineProps<{
  modelValue: boolean
  boxLabel: string
  food: FoodType | null
  crabs: QuickSheetCrab[]
}>()
const emit = defineEmits<{
  'update:modelValue': [boolean]
  set: [crabId: number, result: EatResult]
  setAll: [result: EatResult]
  clear: [crabId: number]
  detail: []
}>()

const { mobile } = useDisplay()
const multi = computed(() => props.crabs.length > 1)
</script>

<template>
  <!-- มือถือ: ไม่ล็อก scroll + ไม่มี transition (แพตเทิร์นเดียวกับ dialog ปู — กัน Safari จุดสัมผัสเพี้ยน) -->
  <v-bottom-sheet
    :model-value="modelValue"
    inset
    max-width="560"
    :scroll-strategy="mobile ? 'none' : 'block'"
    :transition="mobile ? false : undefined"
    @update:model-value="emit('update:modelValue', $event)"
  >
    <v-card class="pa-3 quick-sheet">
      <div class="d-flex align-center ga-2 mb-2">
        <strong class="text-subtitle-1">กล่อง {{ boxLabel }}</strong>
        <v-chip v-if="food" size="small" variant="tonal" :color="FOOD_META[food].color">
          {{ FOOD_META[food].emoji }} {{ FOOD_META[food].label }}
        </v-chip>
        <v-spacer />
        <v-btn size="small" variant="text" prepend-icon="mdi-card-account-details-outline" @click="emit('detail')">
          รายละเอียดปู
        </v-btn>
        <v-btn icon="mdi-close" size="small" variant="text" @click="emit('update:modelValue', false)" />
      </div>

      <v-btn
        v-if="multi"
        block
        size="large"
        color="success"
        variant="flat"
        prepend-icon="mdi-check-all"
        class="mb-3"
        @click="emit('setAll', 'ATE')"
      >
        กินหมดทั้งกล่อง ({{ crabs.length }} ตัว)
      </v-btn>

      <div v-for="c in crabs" :key="c.id" class="quick-row">
        <div class="quick-crab">
          <span class="quick-dot" :style="{ background: c.color }" />
          <span class="quick-size">{{ c.sizeText ? c.sizeText + ' ขีด' : '—' }}</span>
          <span v-if="c.pctText" class="quick-pct">{{ c.pctText }}</span>
          <v-btn
            v-if="c.result"
            size="x-small"
            variant="text"
            class="quick-clear"
            title="ล้างการบันทึก (ยังไม่ได้ดูตัวนี้)"
            @click="emit('clear', c.id)"
          >
            ล้าง
          </v-btn>
        </div>
        <div class="quick-btns">
          <v-btn
            v-for="r in RESULT_OPTIONS"
            :key="r"
            :color="RESULT_META[r].color"
            :variant="c.result === r ? 'flat' : 'tonal'"
            :prepend-icon="RESULT_META[r].icon"
            class="quick-btn"
            @click="emit('set', c.id, r)"
          >
            {{ RESULT_META[r].label }}
          </v-btn>
        </div>
      </div>
    </v-card>
  </v-bottom-sheet>
</template>

<style scoped>
.quick-sheet {
  touch-action: manipulation; /* ตัด delay double-tap บนมือถือ */
}
.quick-row {
  padding: 8px 0;
  border-top: 1px solid rgba(128, 128, 128, 0.2);
}
.quick-crab {
  display: flex;
  align-items: center;
  gap: 8px;
  margin-bottom: 6px;
  font-size: 0.9rem;
}
.quick-dot {
  width: 14px;
  height: 14px;
  border-radius: 50%;
  border: 1px solid rgba(0, 0, 0, 0.25);
  flex: 0 0 auto;
}
.quick-size {
  font-weight: 700;
}
.quick-pct {
  opacity: 0.75;
}
.quick-clear {
  margin-left: auto;
}
.quick-btns {
  display: grid;
  grid-template-columns: repeat(3, 1fr);
  gap: 6px;
}
.quick-btn {
  min-height: 48px; /* นิ้วโป้งกดโดนง่ายตอนเดินเก็บเศษ */
  padding: 0 4px;
}
</style>
