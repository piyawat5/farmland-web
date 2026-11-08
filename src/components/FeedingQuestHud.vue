<script setup lang="ts">
import { ref, watch } from 'vue'

// ════════════════════════════════════════════════════════════════════
//  FeedingQuestHud (ข้อ 2.4) — เลข "เควส" ลอยกลางจอบน
//  โชว์ทุกครั้งที่มีการบันทึกการกิน (ของเราเองหรือของอีกคนผ่าน WebSocket)
//  เพื่อกันเคส "ลืมว่าบันทึกกล่องไหนไปแล้ว" ตอนแบ่งกันเดินเก็บเศษ 2 คน
// ════════════════════════════════════════════════════════════════════
const props = defineProps<{
  recorded: number
  total: number
  /** ชื่อคนที่เพิ่งบันทึก (ถ้าไม่ใช่ตัวเอง) — ให้รู้ว่าอีกฝั่งทำถึงไหนแล้ว */
  byName?: string | null
}>()

const show = ref(false)
const bump = ref(0)
let hideTimer: number | null = null

watch(
  () => props.recorded,
  (n, old) => {
    if (n === old || props.total === 0) return
    show.value = true
    bump.value++ // เปลี่ยน key → เล่นอนิเมชันเด้งใหม่
    if (hideTimer) window.clearTimeout(hideTimer)
    hideTimer = window.setTimeout(() => (show.value = false), 2500)
  },
)
</script>

<template>
  <Transition name="quest">
    <div v-if="show" class="quest-hud" aria-live="polite">
      <div class="quest-label">บันทึกการให้อาหาร</div>
      <div :key="bump" class="quest-num">
        <span class="quest-cur">{{ recorded }}</span>
        <span class="quest-sep">/</span>
        <span class="quest-total">{{ total }}</span>
      </div>
      <div v-if="byName" class="quest-by">โดย {{ byName }}</div>
      <div v-else-if="total - recorded > 0" class="quest-by">เหลืออีก {{ total - recorded }} ตัว</div>
    </div>
  </Transition>
</template>

<style scoped>
.quest-hud {
  position: fixed;
  top: calc(var(--v-layout-top, 64px) + 16px);
  left: 50%;
  transform: translateX(-50%);
  z-index: 2400; /* เหนือ dialog ปู (Vuetify overlay ~2000) เพราะบันทึกจากใน popup */
  pointer-events: none;
  padding: 10px 22px;
  border-radius: 16px;
  text-align: center;
  color: #fff;
  background: rgba(20, 24, 32, 0.86);
  border: 2px solid rgba(255, 213, 79, 0.85);
  box-shadow: 0 8px 30px rgba(0, 0, 0, 0.45);
}
.quest-label {
  font-size: 0.7rem;
  letter-spacing: 0.5px;
  opacity: 0.8;
}
.quest-num {
  font-weight: 800;
  line-height: 1.1;
  animation: quest-pop 0.45s cubic-bezier(0.2, 1.6, 0.4, 1);
}
.quest-cur {
  font-size: 2rem;
  color: #ffd54f;
  text-shadow: 0 0 12px rgba(255, 213, 79, 0.65);
}
.quest-sep {
  font-size: 1.2rem;
  opacity: 0.6;
  margin: 0 3px;
}
.quest-total {
  font-size: 1.3rem;
  opacity: 0.9;
}
.quest-by {
  font-size: 0.72rem;
  opacity: 0.85;
}
@keyframes quest-pop {
  0% {
    transform: scale(0.55);
  }
  60% {
    transform: scale(1.18);
  }
  100% {
    transform: scale(1);
  }
}
.quest-enter-active,
.quest-leave-active {
  transition: opacity 0.25s ease, transform 0.25s ease;
}
.quest-enter-from,
.quest-leave-to {
  opacity: 0;
  transform: translateX(-50%) translateY(-12px);
}
@media (prefers-reduced-motion: reduce) {
  .quest-num {
    animation: none;
  }
}
</style>
