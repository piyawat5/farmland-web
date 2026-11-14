<script setup lang="ts">
import { computed, onBeforeUnmount, ref, watch } from 'vue'
import { closePhotos, photoViewer } from '@/lib/photoViewer'

// ════════════════════════════════════════════════════════════════════
//  ตัวดูรูปกลาง (mount ครั้งเดียวใน App.vue)
//  - ลูกศรซ้าย-ขวา / ปัดนิ้ว / ปุ่มคีย์บอร์ด ←→
//  - ซูมเฉพาะในรูป: แว่นขยาย +/− · ถ่างนิ้ว · แตะสองครั้ง · ล้อเมาส์ — หน้าเว็บไม่ขยายตาม (touch-action: none)
//  - มุมซ้ายบนบอกว่าเป็นปูกล่องไหน ชื่ออะไร เช็ควันไหน (ข้อ 4.7.3)
// ════════════════════════════════════════════════════════════════════

const MAX_SCALE = 5
const scale = ref(1)
const tx = ref(0)
const ty = ref(0)

const current = computed(() => photoViewer.items[photoViewer.index] ?? null)
const many = computed(() => photoViewer.items.length > 1)

function reset() {
  scale.value = 1
  tx.value = 0
  ty.value = 0
}

function setScale(s: number) {
  const next = Math.min(MAX_SCALE, Math.max(1, s))
  if (next === 1) return reset()
  // ซูมรอบกึ่งกลาง: ตำแหน่งที่เลื่อนไว้ขยายตามสัดส่วน
  tx.value *= next / scale.value
  ty.value *= next / scale.value
  scale.value = next
}

function go(delta: number) {
  const n = photoViewer.items.length
  if (n < 2) return
  photoViewer.index = (photoViewer.index + delta + n) % n
}

watch(() => photoViewer.index, reset)

// ── นิ้ว/เมาส์ ──
const pointers = new Map<number, { x: number; y: number }>()
let pinchStart = 0
let pinchScale = 1
let swipe: { x: number; y: number; t: number } | null = null
let lastTap = 0

const dist = () => {
  const [a, b] = [...pointers.values()]
  return Math.hypot(a.x - b.x, a.y - b.y)
}

function onDown(e: PointerEvent) {
  ;(e.currentTarget as HTMLElement).setPointerCapture(e.pointerId)
  pointers.set(e.pointerId, { x: e.clientX, y: e.clientY })
  if (pointers.size === 2) {
    pinchStart = dist()
    pinchScale = scale.value
    swipe = null
  } else if (pointers.size === 1) {
    swipe = { x: e.clientX, y: e.clientY, t: Date.now() }
  }
}

function onMove(e: PointerEvent) {
  const prev = pointers.get(e.pointerId)
  if (!prev) return
  pointers.set(e.pointerId, { x: e.clientX, y: e.clientY })
  if (pointers.size === 2 && pinchStart > 0) {
    setScale(pinchScale * (dist() / pinchStart))
  } else if (pointers.size === 1 && scale.value > 1) {
    tx.value += e.clientX - prev.x
    ty.value += e.clientY - prev.y
  }
}

function onUp(e: PointerEvent) {
  pointers.delete(e.pointerId)
  if (pointers.size > 0) return
  if (!swipe) return
  const dx = e.clientX - swipe.x
  const dy = e.clientY - swipe.y
  const quick = Date.now() - swipe.t < 600
  if (scale.value === 1 && quick && Math.abs(dx) > 60 && Math.abs(dy) < 90) {
    go(dx < 0 ? 1 : -1)
  } else if (Math.abs(dx) < 8 && Math.abs(dy) < 8) {
    // แตะสองครั้ง = ซูม/คืน (มือถือไม่ยิง dblclick ให้เสมอ จึงจับเอง)
    const now = Date.now()
    if (now - lastTap < 300) {
      if (scale.value > 1) reset()
      else setScale(2.5)
      lastTap = 0
    } else lastTap = now
  }
  swipe = null
}

function onWheel(e: WheelEvent) {
  setScale(scale.value * (e.deltaY < 0 ? 1.15 : 1 / 1.15))
}

// ⚠️ Dialog ของ PrimeVue ดัก Esc ที่ document → ต้องดักก่อนที่ capture phase ของ window แล้วหยุดไม่ให้ส่งต่อ
//    ไม่งั้นกด Esc ปิดรูป แล้วป๊อปอัปปูข้างหลังปิดตามไปด้วย (เจอจริงตอนทดสอบ)
function onKey(e: KeyboardEvent) {
  if (!photoViewer.open) return
  const handled = ['Escape', 'ArrowRight', 'ArrowLeft', '+', '=', '-'].includes(e.key)
  if (!handled) return
  e.stopPropagation()
  e.preventDefault()
  if (e.key === 'Escape') closePhotos()
  else if (e.key === 'ArrowRight') go(1)
  else if (e.key === 'ArrowLeft') go(-1)
  else if (e.key === '+' || e.key === '=') setScale(scale.value * 1.5)
  else setScale(scale.value / 1.5)
}

watch(
  () => photoViewer.open,
  (open) => {
    reset()
    if (open) {
      window.addEventListener('keydown', onKey, true)
      document.body.style.overflow = 'hidden'
    } else {
      window.removeEventListener('keydown', onKey, true)
      document.body.style.overflow = ''
    }
  },
)
onBeforeUnmount(() => {
  window.removeEventListener('keydown', onKey, true)
  document.body.style.overflow = ''
})
</script>

<template>
  <Teleport to="body">
    <div v-if="photoViewer.open && current" class="fd-viewer" role="dialog" aria-modal="true" aria-label="ดูรูป">
      <div
        class="fd-viewer-stage"
        @pointerdown="onDown"
        @pointermove="onMove"
        @pointerup="onUp"
        @pointercancel="onUp"
        @wheel.prevent="onWheel"
      >
        <img
          :src="current.url"
          :alt="current.title"
          draggable="false"
          :style="{ transform: `translate(${tx}px, ${ty}px) scale(${scale})` }"
        />
      </div>

      <div class="fd-viewer-info">
        <div class="font-semibold">{{ current.title }}</div>
        <div v-if="current.subtitle" class="text-sm opacity-85">{{ current.subtitle }}</div>
        <div v-if="many" class="text-xs opacity-70 mt-1">รูปที่ {{ photoViewer.index + 1 }} / {{ photoViewer.items.length }}</div>
      </div>

      <div class="fd-viewer-tools">
        <button type="button" aria-label="ย่อ" :disabled="scale <= 1" @click="setScale(scale / 1.5)"><i class="pi pi-search-minus" /></button>
        <button type="button" aria-label="ขยาย" :disabled="scale >= 5" @click="setScale(scale * 1.5)"><i class="pi pi-search-plus" /></button>
        <button type="button" aria-label="ปิด" @click="closePhotos"><i class="pi pi-times" /></button>
      </div>

      <template v-if="many">
        <button type="button" class="fd-viewer-nav is-prev" aria-label="รูปก่อนหน้า" @click="go(-1)"><i class="pi pi-chevron-left" /></button>
        <button type="button" class="fd-viewer-nav is-next" aria-label="รูปถัดไป" @click="go(1)"><i class="pi pi-chevron-right" /></button>
      </template>
    </div>
  </Teleport>
</template>

<style scoped lang="scss">
.fd-viewer {
  position: fixed;
  inset: 0;
  z-index: 2000;
  background: #050507;
  color: #fff;
}

.fd-viewer-stage {
  position: absolute;
  inset: 0;
  display: flex;
  align-items: center;
  justify-content: center;
  overflow: hidden;
  touch-action: none; // นิ้วในรูป = ซูมรูป ไม่ซูมทั้งหน้าเว็บ
  user-select: none;

  img {
    max-width: 100%;
    max-height: 100%;
    object-fit: contain;
    transform-origin: center center;
    will-change: transform;
  }
}

.fd-viewer-info {
  position: absolute;
  top: calc(0.75rem + env(safe-area-inset-top, 0px));
  left: 0.75rem;
  max-width: calc(100% - 11rem);
  padding: 0.6rem 0.85rem;
  border-radius: 0.75rem;
  background: rgba(0, 0, 0, 0.62);
  line-height: 1.4;
  pointer-events: none;
}

.fd-viewer-tools {
  position: absolute;
  top: calc(0.75rem + env(safe-area-inset-top, 0px));
  right: 0.75rem;
  display: flex;
  gap: 0.4rem;

  button {
    width: 2.9rem;
    height: 2.9rem;
    border-radius: 999px;
    border: 0;
    background: rgba(255, 255, 255, 0.16);
    color: #fff;
    font-size: 1.15rem;
    cursor: pointer;

    &:disabled {
      opacity: 0.35;
      cursor: default;
    }
  }
}

.fd-viewer-nav {
  position: absolute;
  top: 50%;
  transform: translateY(-50%);
  width: 3.25rem;
  height: 3.25rem;
  border-radius: 999px;
  border: 0;
  background: rgba(255, 255, 255, 0.18);
  color: #fff;
  font-size: 1.35rem;
  cursor: pointer;

  &.is-prev {
    left: 0.6rem;
  }
  &.is-next {
    right: 0.6rem;
  }
}
</style>
