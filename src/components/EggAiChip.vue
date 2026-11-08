<script setup lang="ts">
import { computed } from 'vue'
import { numOrNull } from '@/lib/format'
import type { EggAiState } from '@/lib/eggAi'

// ป้ายผล AI ประเมิน % ไข่ ใต้รูปส่องไข่ (ฟีดแบ็ค 2026-10-17 ข้อ 1.2)
// โชว์สถานะ กำลังดู / ได้ผล / อ่านรูปไม่ได้ / พัง — ช่อง % จริงอยู่ที่ฟอร์มแม่ (AI เติมให้เองถ้ายังไม่ถูกแตะ)
const props = defineProps<{
  state: EggAiState
  pct: unknown // ค่าในช่อง % ตอนนี้ — ถ้าไม่ตรงกับที่ AI เสนอ โชว์ปุ่ม "ใช้ X%"
}>()
const emit = defineEmits<{ apply: [pct: number]; retry: [] }>()

const CONFIDENCE_WORD = { high: 'มั่นใจสูง', medium: 'มั่นใจปานกลาง', low: 'ไม่ค่อยมั่นใจ' } as const

const r = computed(() => props.state.result)
const usable = computed(() => props.state.status === 'done' && !!r.value?.usable && r.value.eggPct != null)

const tone = computed(() => {
  if (props.state.status === 'loading') return 'primary'
  if (props.state.status === 'error') return 'grey'
  if (!usable.value) return 'warning'
  return r.value!.confidence === 'high' ? 'success' : r.value!.confidence === 'low' ? 'warning' : 'primary'
})

const title = computed(() => {
  if (props.state.status === 'loading') return 'AI กำลังดูไข่จากรูป…'
  if (props.state.status === 'error') return 'AI ประเมินไม่สำเร็จ'
  if (!usable.value) return 'AI อ่านรูปนี้ไม่ได้ — กรอก % เอง'
  return `AI ประเมิน: ไข่ ~${r.value!.eggPct}% · ${CONFIDENCE_WORD[r.value!.confidence]}`
})

const sub = computed(() => {
  if (props.state.status === 'loading') return 'ราว 10–30 วินาที · ไม่อยากรอก็พิมพ์ % เองได้เลย'
  if (props.state.status === 'error') return props.state.error
  const parts = [r.value?.reason]
  if (usable.value && r.value!.confidence === 'low') parts.push('ควรดูรูปเองอีกที')
  if (r.value?.previousPct != null) parts.push(`รอบก่อน ${r.value.previousPct}%`)
  return parts.filter(Boolean).join(' · ')
})

const canApply = computed(() => usable.value && numOrNull(props.pct) !== r.value!.eggPct)
</script>

<template>
  <div v-if="state.status !== 'idle'" class="egg-ai" :class="`egg-ai--${tone}`">
    <div class="d-flex align-center ga-2 flex-wrap">
      <v-progress-circular v-if="state.status === 'loading'" indeterminate size="16" width="2" color="primary" />
      <v-icon v-else icon="mdi-robot-outline" size="18" :color="tone" />
      <span class="egg-ai__title">{{ title }}</span>
      <v-btn v-if="canApply" size="x-small" color="primary" variant="flat" @click="emit('apply', r!.eggPct!)">
        ใช้ {{ r!.eggPct }}%
      </v-btn>
      <v-btn v-if="state.status === 'error'" size="x-small" variant="tonal" prepend-icon="mdi-refresh" @click="emit('retry')">
        ลองอีกครั้ง
      </v-btn>
    </div>
    <div v-if="sub" class="egg-ai__sub">{{ sub }}</div>
  </div>
</template>

<style scoped>
.egg-ai {
  --egg-ai-c: var(--v-theme-primary);
  border-left: 3px solid rgb(var(--egg-ai-c));
  background: rgba(var(--egg-ai-c), 0.08);
  border-radius: 8px;
  padding: 8px 10px;
  margin: 6px 0 10px;
}
.egg-ai--success {
  --egg-ai-c: var(--v-theme-success);
}
.egg-ai--warning {
  --egg-ai-c: var(--v-theme-warning);
}
.egg-ai--grey {
  --egg-ai-c: var(--v-theme-on-surface);
}
.egg-ai__title {
  font-weight: 600;
  font-size: 0.9rem;
}
.egg-ai__sub {
  font-size: 0.8rem;
  opacity: 0.75;
  margin-top: 2px;
  margin-left: 26px;
}
</style>
