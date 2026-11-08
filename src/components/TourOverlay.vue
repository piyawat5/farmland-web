<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, ref, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { useDisplay } from 'vuetify'
import {
  finishTour,
  nextStep,
  prevStep,
  tourActive,
  tourIndex,
  tourStep,
  tourTotal,
} from '@/lib/tour'

// ════════════════════════════════════════════════════════════════════
//  TourOverlay (ข้อ 3) — โหมดสอนแบบ spotlight ไฮไลต์ปุ่มจริง
//
//  เจาะรูด้วย box-shadow วงใหญ่ (0 0 0 9999px) แทน SVG mask → เบา ไม่ต้องคำนวณ path
//  ขั้นไหนหา element ไม่เจอ (ปุ่มอยู่ใน dialog / ซ่อนบนมือถือ / ยังไม่มีรอบให้อาหาร)
//  → ถอยไปแสดงการ์ดกลางจอโดยไม่ไฮไลต์ ทัวร์จะไม่มีวันค้าง
// ════════════════════════════════════════════════════════════════════
const router = useRouter()
const route = useRoute()
const { mobile } = useDisplay()

type Rect = { top: number; left: number; width: number; height: number }
const rect = ref<Rect | null>(null)
const ready = ref(false)
let raf = 0
let findTimer: number | null = null

const step = tourStep
const isLast = computed(() => tourIndex.value >= tourTotal - 1)
const progress = computed(() => ((tourIndex.value + 1) / tourTotal) * 100)

const PAD = 6

/** ตำแหน่งการ์ดคำอธิบาย — วางใต้เป้าถ้ามีที่ ไม่งั้นวางบน; ไม่มีเป้า = กลางจอ */
const cardStyle = computed(() => {
  const r = rect.value
  if (!r || mobile.value) return {} // มือถือ: ยึดล่างจอเสมอ (อ่านง่าย นิ้วถึง)
  const below = window.innerHeight - (r.top + r.height)
  const top = below > 260 ? r.top + r.height + 14 : Math.max(12, r.top - 250)
  const left = Math.min(Math.max(12, r.left + r.width / 2 - 190), window.innerWidth - 392)
  return { top: `${top}px`, left: `${left}px` }
})

const spotStyle = computed(() => {
  const r = rect.value
  if (!r) return { display: 'none' }
  return {
    top: `${r.top - PAD}px`,
    left: `${r.left - PAD}px`,
    width: `${r.width + PAD * 2}px`,
    height: `${r.height + PAD * 2}px`,
  }
})

function measure() {
  const sel = step.value?.target
  if (!sel) {
    rect.value = null
    return
  }
  const el = document.querySelector(sel)
  if (!el) {
    rect.value = null
    return
  }
  const b = el.getBoundingClientRect()
  if (b.width === 0 && b.height === 0) {
    rect.value = null // ถูกซ่อนอยู่ (d-none บนมือถือ) → ไม่ไฮไลต์
    return
  }
  rect.value = { top: b.top, left: b.left, width: b.width, height: b.height }
}

/** รอ element โผล่ (เพิ่งเปลี่ยนหน้า/เพิ่งโหลดข้อมูล) ไม่เกิน ~2 วิ แล้วยอมแพ้ */
function findTarget(triesLeft = 20) {
  measure()
  if (rect.value) {
    const el = document.querySelector(step.value!.target!)
    el?.scrollIntoView({ block: 'center', behavior: 'smooth' })
    // scrollIntoView ทำให้พิกัดเลื่อน → วัดซ้ำหลังเลื่อนเสร็จ
    window.setTimeout(measure, 320)
    ready.value = true
    return
  }
  if (triesLeft <= 0 || !step.value?.target) {
    ready.value = true
    return
  }
  findTimer = window.setTimeout(() => findTarget(triesLeft - 1), 100)
}

async function applyStep() {
  const s = step.value
  if (!s) return
  ready.value = false
  rect.value = null
  if (findTimer) window.clearTimeout(findTimer)

  if (s.route && route.path !== s.route) {
    await router.push(s.route).catch(() => {})
  }
  await nextTick()
  findTarget()
}

// immediate: กันเคส overlay ถูก mount ทีหลังตอน tourActive เป็น true อยู่แล้ว
// (เช่นทัวร์เริ่มตอนยังอยู่หน้า /oauth/callback ซึ่ง shell ยังไม่ mount overlay)
// ไม่งั้น applyStep จะไม่เคยทำงาน → ไม่ push route + ไม่ไฮไลต์ ค้างเป็นการ์ดเปล่า
watch([tourActive, tourIndex], ([active]) => {
  if (active) void applyStep()
}, { immediate: true })

function onScrollOrResize() {
  if (!tourActive.value) return
  cancelAnimationFrame(raf)
  raf = requestAnimationFrame(measure)
}
window.addEventListener('scroll', onScrollOrResize, true)
window.addEventListener('resize', onScrollOrResize)
onBeforeUnmount(() => {
  window.removeEventListener('scroll', onScrollOrResize, true)
  window.removeEventListener('resize', onScrollOrResize)
  if (findTimer) window.clearTimeout(findTimer)
  cancelAnimationFrame(raf)
})
</script>

<template>
  <Transition name="tour">
    <div v-if="tourActive && step" class="tour-root">
      <!-- ฉากมืด: ถ้ามีเป้า = เจาะรูด้วย box-shadow วงใหญ่, ไม่มีเป้า = มืดทั้งจอ -->
      <div v-if="rect" class="tour-spot" :style="spotStyle" />
      <div v-else class="tour-dim" />

      <v-card class="tour-card" :class="{ 'tour-card-mobile': mobile || !rect, 'tour-card-center': !rect && !mobile }" :style="cardStyle">
        <v-progress-linear :model-value="progress" height="3" color="primary" />
        <div class="pa-4">
          <div class="d-flex align-center ga-2 mb-2">
            <v-icon :icon="step.icon ?? 'mdi-school'" color="primary" />
            <span class="text-subtitle-1 font-weight-bold">{{ step.title }}</span>
            <v-spacer />
            <v-chip size="x-small" variant="tonal">{{ tourIndex + 1 }}/{{ tourTotal }}</v-chip>
          </div>

          <div class="text-body-2 mb-2">{{ step.body }}</div>
          <v-alert v-if="step.tip" type="info" variant="tonal" density="compact" class="text-caption mb-2">
            <v-icon icon="mdi-lightbulb-on-outline" size="14" class="me-1" />{{ step.tip }}
          </v-alert>
          <div v-if="step.target && !rect && ready" class="text-caption text-medium-emphasis mb-2">
            <v-icon icon="mdi-information-outline" size="14" /> ปุ่มนี้ยังไม่แสดงบนหน้าจอตอนนี้ (อาจต้องเลือกระบบปูก่อน หรือย่ออยู่บนมือถือ)
          </div>

          <div class="text-caption text-medium-emphasis mb-2">
            <v-icon icon="mdi-account-circle-outline" size="14" /> เปิดดูใหม่ได้ตลอดจากเมนูโปรไฟล์มุมขวาบน
          </div>

          <div class="d-flex align-center ga-2">
            <v-btn size="small" variant="text" @click="finishTour(false)">ข้ามทั้งหมด</v-btn>
            <v-spacer />
            <v-btn v-if="tourIndex > 0" size="small" variant="tonal" prepend-icon="mdi-chevron-left" @click="prevStep">
              ย้อนกลับ
            </v-btn>
            <v-btn
              size="small"
              color="primary"
              variant="flat"
              :append-icon="isLast ? 'mdi-check' : 'mdi-chevron-right'"
              @click="isLast ? finishTour(true) : nextStep()"
            >
              {{ isLast ? 'เริ่มใช้งาน' : 'ถัดไป' }}
            </v-btn>
          </div>
        </div>
      </v-card>
    </div>
  </Transition>
</template>

<style scoped>
.tour-root {
  position: fixed;
  inset: 0;
  z-index: 2600; /* เหนือ dialog/overlay ทุกตัวของ Vuetify */
  pointer-events: none;
}
.tour-dim,
.tour-spot {
  position: fixed;
  pointer-events: auto; /* กันคลิกทะลุไปโดนของข้างหลังระหว่างสอน */
}
.tour-dim {
  inset: 0;
  background: rgba(0, 0, 0, 0.62);
}
/* เจาะรูรอบเป้าหมาย: กล่องใสตรงกลาง + เงาทึบวงใหญ่รอบนอก */
.tour-spot {
  border-radius: 12px;
  box-shadow: 0 0 0 9999px rgba(0, 0, 0, 0.62), 0 0 0 3px rgb(var(--v-theme-primary));
  transition: top 0.25s ease, left 0.25s ease, width 0.25s ease, height 0.25s ease;
  animation: tour-glow 1.8s ease-in-out infinite;
}
@keyframes tour-glow {
  0%,
  100% {
    box-shadow: 0 0 0 9999px rgba(0, 0, 0, 0.62), 0 0 0 3px rgb(var(--v-theme-primary));
  }
  50% {
    box-shadow: 0 0 0 9999px rgba(0, 0, 0, 0.62), 0 0 0 7px rgba(var(--v-theme-primary), 0.45);
  }
}

.tour-card {
  position: fixed;
  width: 380px;
  max-width: calc(100vw - 24px);
  border-radius: 14px !important;
  overflow: hidden;
  pointer-events: auto;
  box-shadow: 0 12px 40px rgba(0, 0, 0, 0.45) !important;
}
/* มือถือ (หรือขั้นที่ไม่มีเป้า): ยึดล่างจอ — นิ้วถึงง่าย ไม่บังเป้า */
.tour-card-mobile {
  left: 12px !important;
  right: 12px !important;
  bottom: 16px;
  top: auto !important;
  width: auto;
}
/* ขั้นที่ไม่มีเป้าบนจอใหญ่ → กลางจอ */
.tour-card-center {
  left: 50% !important;
  top: 50% !important;
  bottom: auto;
  transform: translate(-50%, -50%);
  width: 420px;
}

.tour-enter-active,
.tour-leave-active {
  transition: opacity 0.25s ease;
}
.tour-enter-from,
.tour-leave-to {
  opacity: 0;
}

@media (prefers-reduced-motion: reduce) {
  .tour-spot {
    animation: none;
    transition: none;
  }
}
</style>
