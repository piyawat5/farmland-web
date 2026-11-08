<script setup lang="ts">
import { ref, watch } from 'vue'
import { useDisplay } from 'vuetify'
import { FOOD_META, FOOD_OPTIONS } from '@/lib/feedingFood'
import type { FoodType } from '@/types/api'

// ════════════════════════════════════════════════════════════════════
//  FeedingFoodDialog (Phase 24) — "รอบนี้ให้อาหารอะไร?"
//  เด้งครั้งเดียวต่อรอบ ตอนแตะกล่องแรกแต่ยังไม่ได้เลือกอาหาร → กดชนิดอาหารแล้วบันทึกกล่องนั้นต่อให้เลย
// ════════════════════════════════════════════════════════════════════
const props = defineProps<{ modelValue: boolean; saving?: boolean; grams?: number | null }>()
const emit = defineEmits<{
  'update:modelValue': [boolean]
  pick: [{ foodType: FoodType; foodGrams: number | null }]
}>()

const { mobile } = useDisplay()
const gramsInput = ref<number | null>(null)

watch(
  () => props.modelValue,
  (open) => {
    if (open) gramsInput.value = props.grams ?? null
  },
)

function pick(foodType: FoodType) {
  const g = gramsInput.value
  emit('pick', { foodType, foodGrams: g != null && Number.isFinite(g) && g >= 0 ? Math.round(g) : null })
}
</script>

<template>
  <v-dialog
    :model-value="modelValue"
    max-width="420"
    :scroll-strategy="mobile ? 'none' : 'block'"
    @update:model-value="emit('update:modelValue', $event)"
  >
    <v-card class="pa-4">
      <div class="text-h6 mb-1">รอบนี้ให้อาหารอะไร?</div>
      <div class="text-caption text-medium-emphasis mb-3">
        เลือกครั้งเดียวต่อรอบ — หลังจากนี้แตะกล่องเพื่อบันทึกการกินได้เลย (ใช้วิเคราะห์ว่าปลาหรือหอยทำให้ไข่ขึ้นดีกว่า)
      </div>

      <v-text-field
        v-model.number="gramsInput"
        type="number"
        min="0"
        inputmode="numeric"
        label="ปริมาณที่ให้ทั้งระบบ (กรัม) — ไม่ใส่ก็ได้"
        suffix="กรัม"
        variant="outlined"
        density="comfortable"
        prepend-inner-icon="mdi-scale"
        hide-details
        class="mb-3"
      />

      <div class="d-flex flex-column ga-2">
        <v-btn
          v-for="f in FOOD_OPTIONS"
          :key="f"
          size="x-large"
          variant="tonal"
          :color="FOOD_META[f].color"
          :loading="saving"
          block
          @click="pick(f)"
        >
          <span class="food-emoji me-2">{{ FOOD_META[f].emoji }}</span>{{ FOOD_META[f].label }}
        </v-btn>
      </div>
      <v-btn variant="text" block class="mt-2" @click="emit('update:modelValue', false)">ยกเลิก</v-btn>
    </v-card>
  </v-dialog>
</template>

<style scoped>
.food-emoji {
  font-size: 1.4rem;
}
</style>
