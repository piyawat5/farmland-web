<script setup lang="ts">
import { nextTick, onBeforeUnmount, onMounted, ref } from 'vue'

// ════════════════════════════════════════════════════════════════════
//  ลูกศร "เลื่อนลงดูต่อ" (ผู้ใช้ 2026-11-22: คนที่เข้ามาครั้งแรกไม่รู้ว่าเลื่อนลงได้)
//  - ค่าเริ่มต้น = ในกล่องที่เลื่อนได้ (เช่น เนื้อหา Dialog): วางเป็นลูกตัวสุดท้ายของกล่องนั้น → ติดขอบล่างด้วย sticky
//    ขึ้นเมื่อยังมีของข้างล่าง · เลื่อนจนสุดแล้วหายเอง
//  - page = ทั้งหน้า (window): ลอยกลางล่างจอ · ขึ้นตอนอยู่บนๆ ของหน้า (เลื่อนลงเกิน 1/3 จอ = หาย)
//    `avoid` = selector แถบที่ติดขอบล่างจอ (หน้ากล่องปูบนมือถือ) → วัดความสูงจริงแล้วลอยเหนือแถบ
//    (แถบสูงไม่เท่ากัน: มีกล่องข้อความ ⚠ ใต้ปุ่มได้ · เจอในเทส: ตั้งระยะตายตัวแล้วลูกศรจมใต้ปุ่ม "ขายปู")
//  แตะ = เลื่อนลง ~70% ของจอ หรือไปที่ `to` (selector)
// ════════════════════════════════════════════════════════════════════

const props = withDefaults(defineProps<{ page?: boolean; to?: string; label?: string; avoid?: string; mobileOnly?: boolean }>(), {
  label: 'เลื่อนลงดูต่อ',
})

const anchor = ref<HTMLElement | null>(null)
const show = ref(false)
/** page: ระยะจากขอบล่างจอ (px) — เหนือแถบ `avoid` ถ้าแถบนั้นติดขอบล่างอยู่ */
const lift = ref(16)
let scroller: HTMLElement | null = null
let ro: ResizeObserver | null = null
let mo: MutationObserver | null = null
let raf = 0

/** กล่องที่เลื่อนได้ตัวใกล้สุด (เนื้อหา Dialog) */
function findScroller(el: HTMLElement | null): HTMLElement | null {
  let p = el?.parentElement ?? null
  while (p && p !== document.body) {
    const oy = getComputedStyle(p).overflowY
    if (oy === 'auto' || oy === 'scroll') return p
    p = p.parentElement
  }
  return null
}

function measure() {
  raf = 0
  if (props.page) {
    const doc = document.documentElement
    const vh = window.innerHeight
    const left = doc.scrollHeight - window.scrollY - vh
    show.value = left > 48 && window.scrollY < vh / 3
    const bar = props.avoid ? document.querySelector(props.avoid)?.getBoundingClientRect() : null
    lift.value = bar && bar.height && bar.top < vh && bar.bottom > vh - 96 ? Math.round(vh - bar.top + 10) : 16
    return
  }
  const el = scroller
  if (!el) return void (show.value = false)
  show.value = el.scrollHeight - el.scrollTop - el.clientHeight > 48
}
function schedule() {
  if (!raf) raf = requestAnimationFrame(measure)
}

function observeChildren() {
  if (!ro) return
  ro.disconnect()
  const root = props.page ? document.body : scroller
  if (!root) return
  ro.observe(root)
  for (const c of Array.from(root.children)) ro.observe(c)
}

function go() {
  const target = props.to ? document.querySelector<HTMLElement>(props.to) : null
  if (props.page) {
    const topbar = document.querySelector('.layout-topbar')?.getBoundingClientRect().bottom ?? 0
    const top = target ? target.getBoundingClientRect().top - topbar - 8 : 0
    // เป้าหมายอยู่บนจอแล้ว (หรือไม่มีเป้าหมาย) = เลื่อนลงทีละ ~70% ของจอ
    window.scrollBy({ top: top > 24 ? top : window.innerHeight * 0.7, behavior: 'smooth' })
    return
  }
  if (!scroller) return
  if (target) {
    const top = target.getBoundingClientRect().top - scroller.getBoundingClientRect().top - 8
    if (top > 24) return void scroller.scrollBy({ top, behavior: 'smooth' })
  }
  scroller.scrollBy({ top: scroller.clientHeight * 0.7, behavior: 'smooth' })
}

onMounted(async () => {
  await nextTick()
  if (!props.page) scroller = findScroller(anchor.value)
  const src: HTMLElement | Window | null = props.page ? window : scroller
  src?.addEventListener('scroll', schedule, { passive: true })
  window.addEventListener('resize', schedule, { passive: true })
  if (typeof ResizeObserver !== 'undefined') {
    ro = new ResizeObserver(schedule)
    observeChildren()
  }
  // ลูกของกล่องเปลี่ยน (v-if / ขั้นถัดไป) → ตามดูขนาดตัวใหม่
  const root = props.page ? document.body : scroller
  if (root && typeof MutationObserver !== 'undefined') {
    mo = new MutationObserver(() => {
      observeChildren()
      schedule()
    })
    mo.observe(root, { childList: true })
  }
  measure()
})

onBeforeUnmount(() => {
  const src: HTMLElement | Window | null = props.page ? window : scroller
  src?.removeEventListener('scroll', schedule)
  window.removeEventListener('resize', schedule)
  ro?.disconnect()
  mo?.disconnect()
  if (raf) cancelAnimationFrame(raf)
})
</script>

<template>
  <div ref="anchor" class="fd-sh-anchor" :class="{ 'is-page': page }">
    <button
      v-if="show"
      type="button"
      class="fd-sh"
      :class="{ 'is-page': page, 'mobile-only': mobileOnly }"
      :style="page ? { bottom: `calc(${lift}px + env(safe-area-inset-bottom, 0px))` } : undefined"
      @click="go"
    >
      <i class="pi pi-arrow-down" />
      <span>{{ label }}</span>
    </button>
  </div>
</template>

<style scoped lang="scss">
// ความสูง 0 ติดขอบล่างของกล่องที่เลื่อน → ปุ่มลอยขึ้นมาจากขอบล่าง ไม่กินที่ในหน้าต่าง
.fd-sh-anchor {
  position: sticky;
  bottom: 0;
  height: 0;
  z-index: 4;
  display: flex;
  justify-content: center;
  pointer-events: none;

  &.is-page {
    position: static;
  }
}

.fd-sh {
  position: absolute;
  left: 50%;
  bottom: 0.6rem;
  transform: translateX(-50%);
  display: inline-flex;
  align-items: center;
  gap: 0.4rem;
  min-height: 2.75rem;
  padding: 0 1rem;
  border: 0;
  border-radius: 999px;
  background: var(--p-primary-color);
  color: var(--p-primary-contrast-color);
  font: inherit;
  font-size: 0.95rem;
  font-weight: 600;
  white-space: nowrap;
  box-shadow: 0 3px 12px rgba(0, 0, 0, 0.35);
  cursor: pointer;
  pointer-events: auto;

  .pi {
    animation: fd-sh-bob 1.1s ease-in-out 4;
  }

  &.is-page {
    position: fixed;
    z-index: 6; // เหนือแถบปุ่มที่ติดขอบล่าง (z 5) เผื่อวัดพลาด · ต่ำกว่าหน้าต่าง/เมนู
  }
}
@media (min-width: 992px) {
  .fd-sh.mobile-only {
    display: none;
  }
}

@keyframes fd-sh-bob {
  0%,
  100% {
    transform: translateY(0);
  }
  50% {
    transform: translateY(3px);
  }
}
@media (prefers-reduced-motion: reduce) {
  .fd-sh .pi {
    animation: none;
  }
}
</style>
