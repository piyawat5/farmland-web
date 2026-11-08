<script setup lang="ts">
// ════════════════════════════════════════════════════════════════════
//  ปุ่มทิศทางบนมือถือ (ข้อ 1.5.1)
//
//  ⚠️ touch-action: none ใส่เฉพาะปุ่มพวกนี้เท่านั้น ห้ามใส่ที่คอนเทนเนอร์โลก
//     (โค้ดเบสนี้เคยเจอปัญหา touch-action ทำมือถือเลื่อนหน้าไม่ได้มาแล้ว)
//  ⚠️ ต้องจับ pointercancel/pointerleave ด้วย ไม่งั้นนิ้วไถลออกจากปุ่ม
//     = ไม่มี pointerup → ตัวละครเดินไม่หยุด
// ════════════════════════════════════════════════════════════════════
type Dir = 'up' | 'down' | 'left' | 'right'

const pad = defineModel<{ up: boolean; down: boolean; left: boolean; right: boolean }>({ required: true })
defineProps<{ hint?: string; actionActive?: boolean }>()

// ปุ่มกลาง = แอคชัน "ตีไปข้างหน้า" (ข้อ 2 ฟีดแบ็ค 2026-08-13)
const emit = defineEmits<{ action: [] }>()

function press(d: Dir, on: boolean) {
  pad.value = { ...pad.value, [d]: on }
}
/** ปล่อยทุกปุ่ม — เรียกตอน pointercancel หรือหลุดออกนอกแป้น */
function releaseAll() {
  pad.value = { up: false, down: false, left: false, right: false }
}
</script>

<template>
  <div class="dpad" @pointercancel="releaseAll" @pointerleave="releaseAll">
    <button
      class="dbtn dbtn-up"
      :class="{ on: pad.up }"
      type="button"
      aria-label="เดินขึ้น"
      @pointerdown.prevent="press('up', true)"
      @pointerup="press('up', false)"
      @pointerleave="press('up', false)"
    >
      <v-icon icon="mdi-chevron-up" />
    </button>
    <button
      class="dbtn dbtn-left"
      :class="{ on: pad.left }"
      type="button"
      aria-label="เดินซ้าย"
      @pointerdown.prevent="press('left', true)"
      @pointerup="press('left', false)"
      @pointerleave="press('left', false)"
    >
      <v-icon icon="mdi-chevron-left" />
    </button>
    <!-- ปุ่มกลาง: ตีไปทางที่หันอยู่ (ข้อ 2) -->
    <button
      class="dbtn dpad-center"
      :class="{ on: actionActive }"
      type="button"
      aria-label="ตีไปข้างหน้า"
      title="ตีไปข้างหน้า (เว้นวรรค)"
      @pointerdown.prevent="emit('action')"
    >
      <v-icon icon="mdi-hand-back-right" size="20" />
    </button>
    <button
      class="dbtn dbtn-right"
      :class="{ on: pad.right }"
      type="button"
      aria-label="เดินขวา"
      @pointerdown.prevent="press('right', true)"
      @pointerup="press('right', false)"
      @pointerleave="press('right', false)"
    >
      <v-icon icon="mdi-chevron-right" />
    </button>
    <button
      class="dbtn dbtn-down"
      :class="{ on: pad.down }"
      type="button"
      aria-label="เดินลง"
      @pointerdown.prevent="press('down', true)"
      @pointerup="press('down', false)"
      @pointerleave="press('down', false)"
    >
      <v-icon icon="mdi-chevron-down" />
    </button>
  </div>
</template>

<style scoped>
.dpad {
  display: grid;
  grid-template-columns: repeat(3, 46px);
  grid-template-rows: repeat(3, 46px);
  gap: 4px;
  /* ⚠️ เฉพาะแป้นนี้ — กันเบราว์เซอร์แย่งไปทำ scroll/zoom ตอนกดค้าง */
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
  background: rgba(38, 50, 56, 0.72);
  color: #fff;
  cursor: pointer;
  backdrop-filter: none; /* ⚠️ ห้ามใช้ blur — ทำมือถือร้อน (บทเรียนจากรอบ 2026-08-02) */
  transition: background 0.1s ease, transform 0.1s ease;
}
.dbtn.on {
  background: rgb(var(--v-theme-primary));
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
  color: #fff;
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
