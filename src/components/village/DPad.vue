<script setup lang="ts">
// ════════════════════════════════════════════════════════════════════
//  ปุ่มเดินบนมือถือ (ย้ายจาก v1) — ปุ่มกลาง = ตีไปข้างหน้า (เหมือนกดเว้นวรรค)
//  ⚠️ touch-action: none เฉพาะแป้นนี้ ห้ามใส่ที่โลก (มือถือจะเลื่อนหน้าไม่ได้)
//  ⚠️ ต้องจับ pointercancel/pointerleave ด้วย ไม่งั้นนิ้วไถลออกจากปุ่ม = ตัวละครเดินไม่หยุด
// ════════════════════════════════════════════════════════════════════
type Dir = 'up' | 'down' | 'left' | 'right'

const pad = defineModel<{ up: boolean; down: boolean; left: boolean; right: boolean }>({ required: true })
defineProps<{ actionActive?: boolean }>()
const emit = defineEmits<{ action: [] }>()

function press(d: Dir, on: boolean) {
  pad.value = { ...pad.value, [d]: on }
}
function releaseAll() {
  pad.value = { up: false, down: false, left: false, right: false }
}
const BTNS: { d: Dir; icon: string; label: string }[] = [
  { d: 'up', icon: 'pi-chevron-up', label: 'เดินขึ้น' },
  { d: 'left', icon: 'pi-chevron-left', label: 'เดินซ้าย' },
  { d: 'right', icon: 'pi-chevron-right', label: 'เดินขวา' },
  { d: 'down', icon: 'pi-chevron-down', label: 'เดินลง' },
]
</script>

<template>
  <div class="dpad" @pointercancel="releaseAll" @pointerleave="releaseAll">
    <button
      v-for="b in BTNS"
      :key="b.d"
      class="dbtn"
      :class="[`dbtn-${b.d}`, { on: pad[b.d] }]"
      type="button"
      :aria-label="b.label"
      @pointerdown.prevent="press(b.d, true)"
      @pointerup="press(b.d, false)"
      @pointerleave="press(b.d, false)"
    >
      <i class="pi" :class="b.icon" />
    </button>
    <button class="dbtn dpad-center" :class="{ on: actionActive }" type="button" aria-label="ตีไปข้างหน้า" title="ตีไปข้างหน้า (เว้นวรรค)" @pointerdown.prevent="emit('action')">
      <span aria-hidden="true">✋</span>
    </button>
  </div>
</template>

<style scoped>
.dpad {
  display: grid;
  grid-template-columns: repeat(3, 48px);
  grid-template-rows: repeat(3, 48px);
  gap: 4px;
  touch-action: none;
  user-select: none;
  -webkit-user-select: none;
}
.dbtn {
  display: flex;
  align-items: center;
  justify-content: center;
  border: none;
  border-radius: 12px;
  background: rgba(38, 50, 56, 0.75);
  color: #fff;
  font-size: 1.1rem;
  cursor: pointer;
  transition: background 0.1s ease, transform 0.1s ease;
}
.dbtn.on {
  background: var(--p-primary-color);
  transform: scale(0.94);
}
.dbtn-up {
  grid-area: 1 / 2;
}
.dbtn-left {
  grid-area: 2 / 1;
}
.dbtn-right {
  grid-area: 2 / 3;
}
.dbtn-down {
  grid-area: 3 / 2;
}
.dpad-center {
  grid-area: 2 / 2;
  background: rgba(216, 67, 21, 0.82);
}
.dpad-center.on {
  background: #ff7043;
  transform: scale(0.9);
}
@media (prefers-reduced-motion: reduce) {
  .dbtn {
    transition: none;
  }
  .dbtn.on {
    transform: none;
  }
}
</style>
