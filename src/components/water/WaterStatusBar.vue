<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { api } from '@/api'
import type { WaterSummary } from '@/api/types'
import { waterView } from '@/lib/water'

// แถบสถานะน้ำบนหน้ากล่องปู (ข้อ 4.6.10): "✓ น้ำปกติ" หรือ "⚠ Mg ต่ำ · pH สูง" — โชว์เฉพาะตัวที่หลุด · แตะ = ไปหน้าน้ำ
const props = defineProps<{ systemId: number }>()
const sum = ref<WaterSummary | null>(null)

watch(
  () => props.systemId,
  async (id) => {
    sum.value = null
    sum.value = await api.water.summary(id).catch(() => null)
  },
  { immediate: true },
)

const view = computed(() => waterView(sum.value))
</script>

<template>
  <RouterLink v-if="view" :to="view.to" class="fd-water" :class="`is-${view.tone}`" aria-label="สถานะน้ำ">
    <i v-if="view.icon === '⚠'" class="pi pi-exclamation-triangle fd-water-icon" aria-hidden="true" />
    <span v-else class="fd-water-icon" aria-hidden="true">{{ view.icon }}</span>
    <span class="fd-water-text">{{ view.text }}</span>
    <span v-if="view.sub" class="fd-water-sub">{{ view.sub }}</span>
    <i class="pi pi-angle-right" />
  </RouterLink>
</template>

<style scoped lang="scss">
.fd-water {
  display: flex;
  align-items: center;
  gap: 0.5rem;
  padding: 0.55rem 0.8rem;
  border-radius: 0.8rem;
  color: inherit;
  text-decoration: none;
  font-weight: 600;
  background: color-mix(in srgb, #22c55e 12%, var(--surface-card));
  &.is-warn {
    background: color-mix(in srgb, #f59e0b 16%, var(--surface-card));
    .fd-water-icon {
      color: #d97706;
    }
  }
  &.is-muted {
    background: color-mix(in srgb, #0ea5e9 10%, var(--surface-card));
    font-weight: 500;
  }
  // ยังตั้งค่าไม่ครบ: ⚠ เหลืองเหมือนป้ายนำทางทั้งแอป
  &.is-setup {
    background: color-mix(in srgb, #f59e0b 14%, var(--surface-card));
    box-shadow: inset 0 0 0 1px color-mix(in srgb, #f59e0b 45%, transparent);
    .fd-water-icon {
      color: #f59e0b;
    }
  }
  &.is-warn .pi {
    color: #f59e0b;
  }
  &.is-ok .fd-water-icon {
    color: #16a34a;
  }
}
.fd-water-text {
  flex: 1;
  min-width: 0;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.fd-water-sub {
  font-size: 0.85rem;
  font-weight: 400;
  color: var(--text-color-secondary);
  white-space: nowrap;
}
.fd-water-icon {
  font-size: 1.1rem;
}
</style>
