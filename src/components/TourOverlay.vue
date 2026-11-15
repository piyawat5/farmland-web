<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { finishTour, nextStep, prevStep, tour, tourStep, tourTotal } from '@/lib/tour'

// ════════════════════════════════════════════════════════════════════
//  สอนทีละขั้น (P8) — mount ครั้งเดียวใน AppLayout · ทำใหม่จาก TourOverlay ของ v1 (ไม่มี Vuetify)
//  เจาะรูด้วย box-shadow วงใหญ่ (ไม่ใช้ SVG mask / backdrop-filter → มือถือไม่ร้อน)
//  หาปุ่มไม่เจอ (ยังไม่มีระบบปู / ซ่อนบนมือถือ / ยังไม่ถึงรอบ) → การ์ดกลางจอ + ข้อความ missing — ไม่มีวันค้าง
//  กันกดทะลุ: ฉากมืด + กรอบไฮไลต์รับคลิกเอง (ระหว่างสอนกดปุ่มจริงไม่ได้ — เดี๋ยวหลุดหน้า)
// ════════════════════════════════════════════════════════════════════

const router = useRouter()
const route = useRoute()

type Rect = { top: number; left: number; width: number; height: number }
const rect = ref<Rect | null>(null)
const ready = ref(false)
const vw = ref(window.innerWidth)
const vh = ref(window.innerHeight)
let findTimer: number | null = null
let raf = 0
let found: Element | null = null

const step = tourStep
const active = computed(() => !!tour.topic && !!step.value)
const isLast = computed(() => tour.index >= tourTotal.value - 1)
const narrow = computed(() => vw.value <= 640)
const PAD = 6
const CARD_W = 380

const selectors = computed(() => {
  const el = step.value?.el
  return el ? (Array.isArray(el) ? el : [el]) : []
})

/** element ที่เห็นบนจอจริง (มีขนาด + ไม่อยู่นอกจอด้านข้าง — เมนูมือถือที่เลื่อนออกนอกจอ = ไม่นับ) */
function visibleEl(): Element | null {
  for (const sel of selectors.value) {
    for (const el of document.querySelectorAll(sel)) {
      const b = el.getBoundingClientRect()
      if (b.width > 0 && b.height > 0 && b.right > 0 && b.left < window.innerWidth) return el
    }
  }
  return null
}

function measure() {
  vw.value = window.innerWidth
  vh.value = window.innerHeight
  if (!found || !found.isConnected) {
    rect.value = null
    return
  }
  const b = found.getBoundingClientRect()
  rect.value = { top: b.top, left: b.left, width: b.width, height: b.height }
}

/** รอ element โผล่ (เพิ่งเปลี่ยนหน้า / เพิ่งโหลดข้อมูล) ไม่เกิน ~3 วิ แล้วยอมแพ้ */
function findTarget(tries = 30) {
  found = visibleEl()
  if (found) {
    const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches
    found.scrollIntoView({ block: 'center', behavior: reduce ? 'auto' : 'smooth' })
    measure()
    ready.value = true
    window.setTimeout(measure, 380) // หลังเลื่อนเสร็จพิกัดเปลี่ยน
    return
  }
  if (tries <= 0 || !selectors.value.length) {
    rect.value = null
    ready.value = true
    return
  }
  findTimer = window.setTimeout(() => findTarget(tries - 1), 100)
}

async function applyStep() {
  const s = step.value
  if (!s) return
  ready.value = false
  rect.value = null
  found = null
  if (findTimer) window.clearTimeout(findTimer)
  if (s.to && route.fullPath !== s.to) await router.push(s.to).catch(() => undefined)
  await nextTick()
  findTarget()
}

// immediate: เผื่อ overlay mount ทีหลังตอนทัวร์เริ่มแล้ว
watch(
  () => [tour.topic, tour.index] as const,
  () => {
    if (active.value) void applyStep()
  },
  { immediate: true },
)

const spotStyle = computed(() => {
  const r = rect.value
  if (!r) return {}
  return { top: `${r.top - PAD}px`, left: `${r.left - PAD}px`, width: `${r.width + PAD * 2}px`, height: `${r.height + PAD * 2}px` }
})

/** การ์ดคำอธิบาย: คอม = ใต้เป้า (ไม่มีที่ = เหนือเป้า) · มือถือ = ชิดล่าง (เป้าอยู่ครึ่งล่าง = ชิดบน) · ไม่มีเป้า = กลางจอ */
const cardPos = computed(() => {
  const r = rect.value
  if (!r) return { cls: 'is-center', style: {} }
  if (narrow.value) return { cls: r.top + r.height / 2 > vh.value / 2 ? 'is-top' : 'is-bottom', style: {} }
  const below = vh.value - (r.top + r.height)
  const top = below > 250 ? r.top + r.height + 14 : Math.max(12, r.top - 240)
  const left = Math.min(Math.max(12, r.left + r.width / 2 - CARD_W / 2), vw.value - CARD_W - 12)
  return { cls: 'is-float', style: { top: `${top}px`, left: `${left}px` } }
})

const showMissing = computed(() => ready.value && !rect.value && selectors.value.length > 0)

function onScrollOrResize() {
  if (!active.value) return
  cancelAnimationFrame(raf)
  raf = requestAnimationFrame(measure)
}
// Esc = ข้าม · ดักที่ capture ของ window (Dialog ของ PrimeVue ดัก Esc ที่ document ก่อน — บทเรียน P2)
function onKey(e: KeyboardEvent) {
  if (!active.value) return
  if (e.key === 'Escape') {
    e.stopPropagation()
    finishTour(false)
  } else if (e.key === 'ArrowRight' && !isLast.value) nextStep()
  else if (e.key === 'ArrowLeft') prevStep()
}
onMounted(() => {
  window.addEventListener('scroll', onScrollOrResize, true)
  window.addEventListener('resize', onScrollOrResize)
  window.addEventListener('keydown', onKey, true)
})
onBeforeUnmount(() => {
  window.removeEventListener('scroll', onScrollOrResize, true)
  window.removeEventListener('resize', onScrollOrResize)
  window.removeEventListener('keydown', onKey, true)
  if (findTimer) window.clearTimeout(findTimer)
  cancelAnimationFrame(raf)
})
</script>

<template>
  <div v-if="active && step" class="fd-tour" role="dialog" aria-modal="true" :aria-label="`สอนใช้งาน: ${tour.topic?.title}`">
    <div v-if="rect" class="fd-tour-spot" :style="spotStyle" />
    <div v-else class="fd-tour-dim" />

    <div class="fd-tour-card" :class="cardPos.cls" :style="cardPos.style">
      <div class="fd-tour-bar"><i :style="{ width: `${((tour.index + 1) / tourTotal) * 100}%` }" /></div>
      <div class="fd-tour-body">
        <div class="flex items-center gap-2 mb-2">
          <span aria-hidden="true" class="text-xl">{{ tour.topic?.icon }}</span>
          <span class="font-semibold text-lg flex-1 min-w-0 fd-tour-title">{{ step.title }}</span>
          <span class="fd-tour-count">{{ tour.index + 1 }}/{{ tourTotal }}</span>
        </div>
        <p class="fd-tour-text">{{ step.text }}</p>
        <p v-if="showMissing" class="fd-tour-missing"><i class="pi pi-info-circle" /> {{ step.missing ?? 'ปุ่มนี้ยังไม่แสดงบนจอตอนนี้' }}</p>
        <div v-else-if="!ready && selectors.length" class="fd-tour-missing"><i class="pi pi-spin pi-spinner" /> กำลังหาปุ่ม…</div>
        <div class="fd-tour-actions">
          <Button label="ข้าม" severity="secondary" text class="fd-tour-skip" @click="finishTour(false)" />
          <span class="flex-1" />
          <Button v-if="tour.index > 0" icon="pi pi-chevron-left" severity="secondary" outlined aria-label="ย้อนกลับ" class="fd-tour-prev" @click="prevStep" />
          <Button
            :label="isLast ? 'เข้าใจแล้ว' : 'ถัดไป'"
            :icon="isLast ? 'pi pi-check' : 'pi pi-chevron-right'"
            icon-pos="right"
            class="fd-tour-next"
            @click="isLast ? finishTour(true) : nextStep()"
          />
        </div>
      </div>
    </div>
  </div>
</template>

<style scoped lang="scss">
.fd-tour {
  position: fixed;
  inset: 0;
  z-index: 3000; /* เหนือ Dialog/Popover ของ PrimeVue */
  pointer-events: none;
}
.fd-tour-dim,
.fd-tour-spot {
  position: fixed;
  pointer-events: auto;
}
.fd-tour-dim {
  inset: 0;
  background: rgba(0, 0, 0, 0.62);
}
.fd-tour-spot {
  border-radius: 0.9rem;
  box-shadow:
    0 0 0 3px var(--p-primary-color),
    0 0 0 9999px rgba(0, 0, 0, 0.62);
}
.fd-tour-card {
  position: fixed;
  pointer-events: auto;
  width: 380px;
  max-width: calc(100vw - 24px);
  border-radius: 1rem;
  overflow: hidden;
  background: var(--surface-overlay, var(--surface-card));
  color: var(--text-color);
  border: 1px solid var(--surface-border);
  box-shadow: 0 12px 32px rgba(0, 0, 0, 0.35);
  &.is-center {
    top: 50%;
    left: 50%;
    transform: translate(-50%, -50%);
  }
  &.is-bottom,
  &.is-top {
    left: 12px;
    right: 12px;
    width: auto;
    max-width: none;
  }
  &.is-bottom {
    bottom: 12px;
  }
  &.is-top {
    top: 12px;
  }
}
.fd-tour-bar {
  height: 4px;
  background: var(--surface-border);
  i {
    display: block;
    height: 100%;
    background: var(--p-primary-color);
  }
}
.fd-tour-body {
  padding: 1rem 1.1rem 0.9rem;
}
.fd-tour-title {
  overflow-wrap: anywhere;
}
.fd-tour-count {
  font-size: 0.85rem;
  color: var(--text-color-secondary);
  flex: 0 0 auto;
}
.fd-tour-text {
  margin: 0 0 0.5rem;
  font-size: 1.05rem;
  line-height: 1.65;
}
.fd-tour-missing {
  display: flex;
  gap: 0.4rem;
  align-items: flex-start;
  margin: 0 0 0.5rem;
  padding: 0.5rem 0.65rem;
  border-radius: 0.6rem;
  background: var(--surface-ground);
  font-size: 0.9rem;
  color: var(--text-color-secondary);
  i {
    margin-top: 0.2rem;
  }
}
.fd-tour-actions {
  display: flex;
  align-items: center;
  gap: 0.5rem;
  margin-top: 0.4rem;
  :deep(.p-button) {
    min-height: 2.75rem;
  }
}
</style>
