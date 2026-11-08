<script setup lang="ts">
import { onBeforeUnmount, onMounted, ref, shallowRef } from 'vue'

// ════════════════════════════════════════════════════════════════════
//  ScrollHint (ข้อ 4) — ห่อบล็อกที่เลื่อนแนวนอนได้ แล้วบอกผู้ใช้ว่า "เลื่อนขวาได้นะ"
//  ปัญหาเดิม: ตาราง/ฟอร์มกว้างบนมือถือ overflow-x:auto เงียบ ๆ
//  ผู้ใช้นึกว่ามีแค่คอลัมน์ที่เห็น (เคสจริง: dialog ตั้งค่าไซส์/ราคา มี 6 ช่อง เห็น 4)
//
//  ทำงานกับ scroller ที่อยู่ "ข้างใน" ได้ด้วย (เช่น .v-table__wrapper ของ Vuetify)
//  → ระบุผ่าน prop `target` เป็น CSS selector
// ════════════════════════════════════════════════════════════════════
const props = withDefaults(
  defineProps<{
    /** selector ของตัวที่เลื่อนจริง (ถ้าไม่ระบุ = ตัว wrapper เอง) เช่น '.v-table__wrapper' */
    target?: string
    /** สัดส่วนความกว้างที่เลื่อนต่อการกดลูกศร 1 ครั้ง */
    step?: number
  }>(),
  { target: '', step: 0.6 },
)

const root = ref<HTMLElement | null>(null)
const scroller = shallowRef<HTMLElement | null>(null)
const canLeft = ref(false)
const canRight = ref(false)

function resolveScroller(): HTMLElement | null {
  if (!root.value) return null
  if (!props.target) return root.value
  return root.value.querySelector<HTMLElement>(props.target) ?? root.value
}

function update() {
  const el = scroller.value
  if (!el) return
  // เผื่อ sub-pixel (บางเบราว์เซอร์ scrollLeft เป็นทศนิยม) → กันลูกศรค้างตอนสุดทาง
  const max = el.scrollWidth - el.clientWidth
  canLeft.value = el.scrollLeft > 2
  canRight.value = max > 2 && el.scrollLeft < max - 2
}

function nudge(dir: 1 | -1) {
  const el = scroller.value
  if (!el) return
  el.scrollBy({ left: dir * el.clientWidth * props.step, behavior: 'smooth' })
}

let ro: ResizeObserver | null = null
let mo: MutationObserver | null = null

function attach() {
  const el = resolveScroller()
  if (el === scroller.value) {
    update()
    return
  }
  scroller.value?.removeEventListener('scroll', update)
  scroller.value = el
  el?.addEventListener('scroll', update, { passive: true })
  if (ro && el) {
    ro.disconnect()
    ro.observe(el)
    if (el.firstElementChild) ro.observe(el.firstElementChild)
  }
  update()
}

onMounted(() => {
  ro = new ResizeObserver(update)
  attach()
  // เนื้อหาข้างในอาจถูก render ทีหลัง (v-table ใน dialog / เพิ่มแถวใหม่) → เฝ้าโครงสร้าง
  if (root.value) {
    mo = new MutationObserver(() => attach())
    mo.observe(root.value, { childList: true, subtree: true })
  }
  window.addEventListener('resize', update)
})

onBeforeUnmount(() => {
  scroller.value?.removeEventListener('scroll', update)
  window.removeEventListener('resize', update)
  ro?.disconnect()
  mo?.disconnect()
})

defineExpose({ update })
</script>

<template>
  <div ref="root" class="scroll-hint">
    <slot />

    <!-- เงาขอบ บอกว่ายังมีเนื้อหาต่อไปอีก -->
    <div v-show="canLeft" class="sh-fade sh-fade-left" aria-hidden="true" />
    <div v-show="canRight" class="sh-fade sh-fade-right" aria-hidden="true" />

    <!-- ลูกศรลอย กดแล้วเลื่อนได้จริง -->
    <button v-show="canLeft" type="button" class="sh-arrow sh-arrow-left" title="เลื่อนไปทางซ้าย" @click="nudge(-1)">
      <v-icon icon="mdi-chevron-left" size="20" />
    </button>
    <button v-show="canRight" type="button" class="sh-arrow sh-arrow-right" title="เลื่อนไปทางขวา" @click="nudge(1)">
      <v-icon icon="mdi-chevron-right" size="20" />
    </button>
  </div>
</template>

<style scoped>
.scroll-hint {
  position: relative;
}
.sh-fade {
  position: absolute;
  top: 0;
  bottom: 0;
  width: 34px;
  pointer-events: none;
  z-index: 3;
}
.sh-fade-left {
  left: 0;
  background: linear-gradient(90deg, rgba(var(--v-theme-surface), 0.92), rgba(var(--v-theme-surface), 0));
}
.sh-fade-right {
  right: 0;
  background: linear-gradient(270deg, rgba(var(--v-theme-surface), 0.92), rgba(var(--v-theme-surface), 0));
}
.sh-arrow {
  position: absolute;
  top: 50%;
  transform: translateY(-50%);
  z-index: 4;
  width: 34px;
  height: 34px;
  border-radius: 50%;
  display: flex;
  align-items: center;
  justify-content: center;
  background: rgb(var(--v-theme-primary));
  color: #fff;
  border: 2px solid rgba(255, 255, 255, 0.75);
  box-shadow: 0 2px 10px rgba(0, 0, 0, 0.3);
  cursor: pointer;
  animation: sh-nudge 1.8s ease-in-out infinite;
}
.sh-arrow:active {
  transform: translateY(-50%) scale(0.92);
}
.sh-arrow-left {
  left: 2px;
  animation-direction: reverse;
}
.sh-arrow-right {
  right: 2px;
}
/* ขยับเบา ๆ ให้สะดุดตาว่า "กดได้ / เลื่อนได้" */
@keyframes sh-nudge {
  0%,
  100% {
    transform: translateY(-50%) translateX(0);
  }
  50% {
    transform: translateY(-50%) translateX(3px);
  }
}
@media (prefers-reduced-motion: reduce) {
  .sh-arrow {
    animation: none;
  }
}
</style>
