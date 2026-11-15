<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { api } from '@/api'
import type { WaterSummary } from '@/api/types'
import { relDay } from '@/lib/date'
import { STATUS_TEXT, shortName } from '@/lib/water'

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

const view = computed(() => {
  const s = sum.value
  if (!s || !s.params) return null
  const rel = s.testedAt ? relDay(s.testedAt) : ''
  const when = !rel ? '' : rel === 'วันนี้' || rel === 'เมื่อวาน' ? `วัด${rel}` : `วัด ${rel}`
  if (s.missingTargets === s.params) return { tone: 'muted', icon: '💧', text: 'ตั้งเกณฑ์ค่าน้ำก่อน', sub: '', to: '/water?action=targets' }
  if (!s.testedAt) return { tone: 'muted', icon: '💧', text: 'ยังไม่เคยวัดค่าน้ำ', sub: 'บันทึกเลย', to: '/water?action=record' }
  if (s.off.length) return { tone: 'warn', icon: '⚠', text: s.off.map((o) => `${shortName(o)} ${STATUS_TEXT[o.status]}`).join(' · '), sub: when, to: '/water' }
  return { tone: 'ok', icon: '✓', text: 'น้ำปกติ', sub: when, to: '/water' }
})
</script>

<template>
  <RouterLink v-if="view" :to="view.to" class="fd-water" :class="`is-${view.tone}`" aria-label="สถานะน้ำ">
    <span class="fd-water-icon" aria-hidden="true">{{ view.icon }}</span>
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
