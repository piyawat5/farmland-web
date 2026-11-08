<script setup lang="ts">
import { computed, watch } from 'vue'
import { FOOD_META } from '@/lib/feedingFood'
import type { FeedingRound } from '@/types/api'

// ════════════════════════════════════════════════════════════════════
//  FeedingCelebration (ข้อ 2.5) — พลุ + สถิติ ตอนบันทึกครบทุกตัว
//  เด้งจาก event feeding.completed → ทั้ง 2 เครื่องที่ช่วยกันบันทึกเห็นพร้อมกัน (ข้อ 2.6)
//  พลุใช้แพตเทิร์น CSS เดียวกับ ThemeDecor (ไม่เพิ่ม lib)
// ════════════════════════════════════════════════════════════════════
const props = defineProps<{ modelValue: boolean; round: FeedingRound | null }>()
const emit = defineEmits<{ 'update:modelValue': [boolean] }>()

const SPARKS = Array.from({ length: 14 }, (_, i) => i * (360 / 14))
// ตำแหน่งพลุคงที่ (ไม่สุ่มใหม่ทุกเฟรม)
const BURSTS = [
  { left: 18, top: 24, delay: 0, hue: '#ffd54f' },
  { left: 78, top: 20, delay: 0.35, hue: '#ff8a65' },
  { left: 32, top: 62, delay: 0.7, hue: '#4fc3f7' },
  { left: 66, top: 68, delay: 1.05, hue: '#a5d6a7' },
  { left: 50, top: 12, delay: 1.4, hue: '#f06292' },
]

const stats = computed(() => props.round?.stats ?? null)
// ตัดการจับเวลาออกแล้ว (ฟีดแบ็ค 2026-09-13) — โชว์อาหารของรอบแทน
const food = computed(() => (props.round?.foodType ? FOOD_META[props.round.foodType] : null))

const dateText = computed(() => {
  if (!props.round) return ''
  return new Date(props.round.dueAt).toLocaleDateString('th-TH', { day: 'numeric', month: 'short', year: '2-digit' })
})

function close() {
  emit('update:modelValue', false)
}

// กันพลุ+เอฟเฟกต์ animate ค้างไม่จำกัดเวลาถ้าผู้ใช้วางมือถือไว้เฉยๆ ไม่กดปิดเอง
let autoCloseTimer: number | null = null
watch(
  () => props.modelValue,
  (open) => {
    if (autoCloseTimer) {
      window.clearTimeout(autoCloseTimer)
      autoCloseTimer = null
    }
    if (open) {
      autoCloseTimer = window.setTimeout(close, 15000)
    }
  },
)
</script>

<template>
  <Transition name="celebrate">
    <div v-if="modelValue && round" class="celebrate-overlay" @click="close">
      <!-- พลุ -->
      <div class="celebrate-fx" aria-hidden="true">
        <div
          v-for="(b, i) in BURSTS"
          :key="i"
          class="cb-burst"
          :style="{ left: b.left + '%', top: b.top + '%', '--d': b.delay + 's', '--hue': b.hue }"
        >
          <span v-for="a in SPARKS" :key="a" class="cb-spark" :style="{ '--a': a + 'deg' }" />
        </div>
      </div>

      <v-card class="celebrate-card pa-6 text-center" max-width="420" @click.stop>
        <div class="celebrate-emoji">🎉</div>
        <div class="text-h5 font-weight-bold mb-1">ให้อาหารครบแล้ว!</div>
        <div class="text-body-2 text-medium-emphasis mb-4">
          รอบวันที่ {{ dateText }} · บันทึกครบ {{ stats?.recordedCount }} ตัว
        </div>

        <v-card v-if="food" variant="tonal" :color="food.color" class="pa-3 mb-3">
          <div class="text-caption">อาหารรอบนี้</div>
          <div class="text-h6 font-weight-bold">
            {{ food.emoji }} {{ food.label }}<span v-if="round.foodGrams != null"> · {{ round.foodGrams.toLocaleString('th-TH') }} กรัม</span>
          </div>
        </v-card>

        <div class="d-flex ga-2 mb-3">
          <div class="cb-stat cb-ok">
            <div class="cb-stat-num">{{ stats?.normalCount ?? 0 }}</div>
            <div class="cb-stat-label">กินปกติ</div>
          </div>
          <div class="cb-stat cb-low">
            <div class="cb-stat-num">{{ stats?.lowCount ?? 0 }}</div>
            <div class="cb-stat-label">กินบางส่วน</div>
          </div>
          <div class="cb-stat cb-none">
            <div class="cb-stat-num">{{ stats?.noneCount ?? 0 }}</div>
            <div class="cb-stat-label">ไม่กินเลย</div>
          </div>
        </div>

        <div v-if="stats?.avgScore != null" class="mb-4">
          <div class="text-caption text-medium-emphasis mb-1">คะแนนการกินเฉลี่ยของรอบนี้</div>
          <v-progress-linear
            :model-value="stats.avgScore"
            height="14"
            rounded
            :color="stats.avgScore >= 80 ? 'success' : stats.avgScore >= 50 ? 'warning' : 'error'"
          >
            <strong class="text-caption">{{ stats.avgScore }}%</strong>
          </v-progress-linear>
        </div>

        <v-btn color="primary" variant="flat" block @click="close">เยี่ยมมาก 👍</v-btn>
      </v-card>
    </div>
  </Transition>
</template>

<style scoped>
.celebrate-overlay {
  position: fixed;
  inset: 0;
  z-index: 2500; /* เหนือ dialog ปู (บันทึกตัวสุดท้ายมักกดจากใน popup) */
  display: flex;
  align-items: center;
  justify-content: center;
  padding: 16px;
  background: rgba(0, 0, 0, 0.6);
}
.celebrate-card {
  position: relative;
  z-index: 2;
  border-radius: 18px !important;
  animation: cb-in 0.45s cubic-bezier(0.2, 1.5, 0.4, 1);
}
.celebrate-emoji {
  font-size: 3rem;
  line-height: 1;
  animation: cb-bounce 1.6s ease-in-out infinite;
}
@keyframes cb-in {
  0% {
    transform: scale(0.7);
    opacity: 0;
  }
  100% {
    transform: scale(1);
    opacity: 1;
  }
}
@keyframes cb-bounce {
  0%,
  100% {
    transform: translateY(0) rotate(-6deg);
  }
  50% {
    transform: translateY(-9px) rotate(6deg);
  }
}

/* ── สถิติ 3 ช่อง ── */
.cb-stat {
  flex: 1;
  border-radius: 12px;
  padding: 8px 4px;
  border: 1px solid rgba(128, 128, 128, 0.25);
}
.cb-stat-num {
  font-size: 1.5rem;
  font-weight: 800;
  line-height: 1.1;
}
.cb-stat-label {
  font-size: 0.7rem;
  opacity: 0.75;
}
.cb-ok {
  color: rgb(var(--v-theme-success));
  background: rgba(var(--v-theme-success), 0.1);
}
.cb-low {
  color: rgb(var(--v-theme-warning));
  background: rgba(var(--v-theme-warning), 0.1);
}
.cb-none {
  color: rgb(var(--v-theme-error));
  background: rgba(var(--v-theme-error), 0.1);
}

/* ── พลุ (แพตเทิร์นเดียวกับ ThemeDecor) ── */
.celebrate-fx {
  position: absolute;
  inset: 0;
  z-index: 1;
  pointer-events: none;
  overflow: hidden;
}
.cb-burst {
  position: absolute;
  width: 0;
  height: 0;
}
.cb-spark {
  position: absolute;
  width: 7px;
  height: 7px;
  border-radius: 50%;
  background: var(--hue);
  box-shadow: 0 0 12px 3px var(--hue);
  opacity: 0;
  transform: rotate(var(--a)) translateY(0);
  animation: cb-firework 2.2s ease-out infinite;
  animation-delay: var(--d);
}
@keyframes cb-firework {
  0% {
    transform: rotate(var(--a)) translateY(0) scale(1);
    opacity: 0;
  }
  10% {
    opacity: 1;
  }
  60% {
    transform: rotate(var(--a)) translateY(-90px) scale(0.75);
    opacity: 0.9;
  }
  100% {
    transform: rotate(var(--a)) translateY(-130px) scale(0.1);
    opacity: 0;
  }
}

.celebrate-enter-active,
.celebrate-leave-active {
  transition: opacity 0.3s ease;
}
.celebrate-enter-from,
.celebrate-leave-to {
  opacity: 0;
}

@media (prefers-reduced-motion: reduce) {
  .cb-spark,
  .celebrate-emoji,
  .celebrate-card {
    animation: none;
  }
}
</style>
