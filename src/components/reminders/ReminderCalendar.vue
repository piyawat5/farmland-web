<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, ref, watch } from 'vue'
import { api } from '@/api'
import type { CalendarData } from '@/api/types'
import { fmtDayWithRel, fmtTime } from '@/lib/date'
import { addDays, dayDiff, startOfDay, ymd } from '@/lib/schedule'

// ════════════════════════════════════════════════════════════════════
//  ปฏิทิน (ข้อ 4.5 — ย้ายมาเป็นแท็บในหน้าแจ้งเตือน) — เขียนเองแทน FullCalendar (เบา + เข้าธีม)
//  งานที่ทำแล้วลงวันที่ "ทำจริง" (บทเรียน v1) · อนาคตโชว์ "ตามแผน" (สมมติว่าทำตรงเวลา)
//  แตะวัน (มือถือ) / ชี้วัน (คอม) → กล่องรายการลอยชี้ออกมาจากวันนั้น ด้านบน (ไม่พอที่ = ด้านล่าง)
//  (เดิมรายการอยู่ใต้ปฏิทิน ต้องเลื่อนลงไปดู · ผู้ใช้ขอเปลี่ยน 2026-11-17)
// ════════════════════════════════════════════════════════════════════

const props = defineProps<{ systemId: number | null }>()

const MONTHS = ['มกราคม', 'กุมภาพันธ์', 'มีนาคม', 'เมษายน', 'พฤษภาคม', 'มิถุนายน', 'กรกฎาคม', 'สิงหาคม', 'กันยายน', 'ตุลาคม', 'พฤศจิกายน', 'ธันวาคม']
const DOW = ['อา', 'จ', 'อ', 'พ', 'พฤ', 'ศ', 'ส']

const today = startOfDay(new Date())
const month = ref(new Date(today.getFullYear(), today.getMonth(), 1))
const selected = ref<Date>(today)
const data = ref<CalendarData | null>(null)
const loading = ref(false)

const firstCell = computed(() => addDays(month.value, -month.value.getDay()))
const cells = computed(() => Array.from({ length: 42 }, (_, i) => addDays(firstCell.value, i)))

type Tone = 'ok' | 'late' | 'skip' | 'open' | 'today' | 'plan'
type DayItem = { key: string; icon: string; title: string; tone: Tone; text: string; at: number }

const byDay = computed(() => {
  const map = new Map<string, DayItem[]>()
  const push = (d: Date, item: DayItem) => {
    const k = ymd(d)
    const list = map.get(k) ?? []
    list.push(item)
    map.set(k, list)
  }
  for (const t of data.value?.tasks ?? []) {
    if (t.status === 'OPEN') {
      const late = t.overdueDays > 0
      push(new Date(t.dueAt), { key: `t${t.id}`, icon: t.icon, title: t.title, tone: late ? 'open' : 'today', text: late ? `ยังไม่ได้ทำ (เลยมา ${t.overdueDays} วัน)` : `ยังไม่ได้ทำ · ${fmtTime(t.dueAt)}`, at: +new Date(t.dueAt) })
    } else if (t.doneAt) {
      const lateDays = Math.max(0, dayDiff(new Date(t.dueAt), new Date(t.doneAt)))
      const tone: Tone = t.status === 'SKIPPED' ? 'skip' : lateDays > 0 ? 'late' : 'ok'
      const text =
        t.status === 'SKIPPED' ? 'ข้ามรอบนี้' : t.closedBy === 'AUTO' ? 'ระบบปิดให้ (บันทึกแล้ว)' : lateDays > 0 ? `ทำแล้ว ${fmtTime(t.doneAt)} (ช้า ${lateDays} วัน)` : `ทำแล้ว ${fmtTime(t.doneAt)}`
      push(new Date(t.doneAt), { key: `t${t.id}`, icon: t.icon, title: t.title, tone, text, at: +new Date(t.doneAt) })
    }
  }
  for (const p of data.value?.planned ?? []) {
    push(new Date(p.dueAt), { key: `p${p.ruleId}-${p.dueAt}`, icon: p.icon, title: p.title, tone: 'plan', text: `ตามแผน · ${fmtTime(p.dueAt)}`, at: +new Date(p.dueAt) })
  }
  for (const list of map.values()) list.sort((a, b) => a.at - b.at)
  return map
})

// ── กล่องรายการลอย ──
const calEl = ref<HTMLElement | null>(null)
const popEl = ref<HTMLElement | null>(null)
type Pop = { day: Date; x: number; top: number; h: number; left: number; arrow: number; below: boolean; pinned: boolean }
const pop = ref<Pop | null>(null)
const popItems = computed(() => (pop.value ? (byDay.value.get(ymd(pop.value.day)) ?? []) : []))
let closeTimer: ReturnType<typeof setTimeout> | null = null
const stopClose = () => {
  if (closeTimer) clearTimeout(closeTimer)
  closeTimer = null
}

async function openPop(d: Date, el: HTMLElement, pinned: boolean) {
  stopClose()
  const x = el.offsetLeft + el.offsetWidth / 2
  pop.value = { day: d, x, top: el.offsetTop, h: el.offsetHeight, left: x, arrow: 0, below: false, pinned }
  await nextTick()
  const box = popEl.value
  const cal = calEl.value
  if (!box || !cal || !pop.value) return
  // ไม่ล้นขอบปฏิทินซ้าย/ขวา · หางยังชี้ที่วันเดิม
  const w = box.offsetWidth
  const left = Math.max(0, Math.min(cal.clientWidth - w, x - w / 2))
  pop.value = { ...pop.value, left, arrow: x - left }
  await nextTick()
  // ด้านบนติดแถบบนของจอ → ย้ายไปด้านล่างวันนั้น
  if (popEl.value && popEl.value.getBoundingClientRect().top < 72) pop.value = { ...pop.value, below: true }
}
function closePop() {
  stopClose()
  pop.value = null
}
function onCellClick(d: Date, e: MouseEvent) {
  const same = pop.value?.pinned && +pop.value.day === +d
  pick(d)
  if (same) return closePop()
  void openPop(d, e.currentTarget as HTMLElement, true)
}
function onCellEnter(d: Date, e: PointerEvent) {
  if (e.pointerType !== 'mouse' || pop.value?.pinned) return
  void openPop(d, e.currentTarget as HTMLElement, false)
}
function onCellLeave(e: PointerEvent) {
  if (e.pointerType !== 'mouse' || pop.value?.pinned) return
  stopClose()
  closeTimer = setTimeout(() => (pop.value = null), 180)
}
// แตะนอกกล่อง/นอกวัน = ปิด · Esc = ปิด
function onDocDown(e: PointerEvent) {
  if (!pop.value?.pinned) return
  const t = e.target as Node
  if (popEl.value?.contains(t) || (t instanceof Element && t.closest('.fd-cal-cell'))) return
  closePop()
}
function onKey(e: KeyboardEvent) {
  if (e.key === 'Escape' && pop.value) closePop()
}
document.addEventListener('pointerdown', onDocDown, true)
window.addEventListener('keydown', onKey)
onBeforeUnmount(() => {
  stopClose()
  document.removeEventListener('pointerdown', onDocDown, true)
  window.removeEventListener('keydown', onKey)
})

async function load() {
  loading.value = true
  try {
    data.value = await api.reminders.calendar({ from: ymd(firstCell.value), to: ymd(addDays(firstCell.value, 41)), systemId: props.systemId ?? undefined })
  } catch {
    data.value = null
  } finally {
    loading.value = false
  }
}

watch([month, () => props.systemId], load, { immediate: true })

function shift(n: number) {
  closePop()
  month.value = new Date(month.value.getFullYear(), month.value.getMonth() + n, 1)
}
function goToday() {
  closePop()
  month.value = new Date(today.getFullYear(), today.getMonth(), 1)
  selected.value = today
}
function pick(d: Date) {
  selected.value = d
}

defineExpose({ reload: load })
</script>

<template>
  <div class="flex flex-col gap-4">
    <div class="fd-cal-head">
      <Button icon="pi pi-chevron-left" text rounded aria-label="เดือนก่อน" @click="shift(-1)" />
      <div class="fd-cal-title">{{ MONTHS[month.getMonth()] }} {{ month.getFullYear() + 543 }}</div>
      <Button icon="pi pi-chevron-right" text rounded aria-label="เดือนถัดไป" @click="shift(1)" />
      <Button label="วันนี้" size="small" severity="secondary" outlined class="ml-auto" @click="goToday" />
    </div>

    <div ref="calEl" class="fd-cal" :class="{ 'is-loading': loading }">
      <div v-for="d in DOW" :key="d" class="fd-cal-dow">{{ d }}</div>
      <button
        v-for="d in cells"
        :key="ymd(d)"
        type="button"
        class="fd-cal-cell"
        :class="{
          'is-out': d.getMonth() !== month.getMonth(),
          'is-today': +d === +today,
          'is-selected': +d === +selected,
        }"
        :aria-label="`${fmtDayWithRel(d)} งาน ${(byDay.get(ymd(d)) ?? []).length} อย่าง`"
        @click="(e: MouseEvent) => onCellClick(d, e)"
        @pointerenter="(e: PointerEvent) => onCellEnter(d, e)"
        @pointerleave="onCellLeave"
      >
        <span class="fd-cal-num">{{ d.getDate() }}</span>
        <span class="fd-cal-dots">
          <span v-for="it in (byDay.get(ymd(d)) ?? []).slice(0, 4)" :key="it.key" class="fd-cal-dot" :class="`is-${it.tone}`" />
        </span>
      </button>

      <!-- กล่องรายการลอย ชี้ออกมาจากวันที่แตะ/ชี้ -->
      <div
        v-if="pop"
        ref="popEl"
        class="fd-cal-pop"
        :class="{ 'is-below': pop.below }"
        role="dialog"
        :aria-label="fmtDayWithRel(pop.day)"
        :style="{ left: `${pop.left}px`, top: pop.below ? `${pop.top + pop.h + 10}px` : `${pop.top - 10}px`, '--arrow': `${pop.arrow}px` }"
        @pointerenter="stopClose"
        @pointerleave="onCellLeave"
      >
        <div class="fd-cal-pop-head">
          <span class="font-semibold">{{ fmtDayWithRel(pop.day) }}</span>
          <button v-if="pop.pinned" type="button" class="fd-cal-pop-x" aria-label="ปิด" @click="closePop"><i class="pi pi-times" /></button>
        </div>
        <div class="fd-cal-pop-body">
          <div v-if="!popItems.length" class="text-muted-color">ไม่มีงานวันนี้</div>
          <ul v-else class="fd-cal-list">
            <li v-for="it in popItems" :key="it.key">
              <span class="text-2xl" aria-hidden="true">{{ it.icon }}</span>
              <div class="flex-1 min-w-0">
                <div class="font-semibold">{{ it.title }}</div>
                <div class="text-sm" :class="`fd-tone-${it.tone}`">{{ it.text }}</div>
              </div>
            </li>
          </ul>
        </div>
      </div>
    </div>

    <div class="fd-cal-legend">
      <span><i class="fd-cal-dot is-ok" /> ทำแล้ว</span>
      <span><i class="fd-cal-dot is-late" /> ทำช้า</span>
      <span><i class="fd-cal-dot is-open" /> ยังไม่ได้ทำ</span>
      <span><i class="fd-cal-dot is-plan" /> ตามแผน</span>
      <span><i class="fd-cal-dot is-skip" /> ข้าม</span>
    </div>

    <p class="m-0 text-sm text-muted-color">แตะวันที่เพื่อดูงานของวันนั้น</p>
  </div>
</template>

<style scoped lang="scss">
.fd-cal-head {
  display: flex;
  align-items: center;
  gap: 0.25rem;
}
.fd-cal-title {
  font-size: 1.25rem;
  font-weight: 600;
  min-width: 9rem;
  text-align: center;
}

.fd-cal {
  position: relative;
  display: grid;
  grid-template-columns: repeat(7, 1fr);
  gap: 0.3rem;

  &.is-loading {
    opacity: 0.6;
  }
}

.fd-cal-dow {
  text-align: center;
  font-size: 0.9rem;
  color: var(--text-color-secondary);
  padding-bottom: 0.2rem;
}

.fd-cal-cell {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 0.2rem;
  min-height: 3.4rem;
  padding: 0.35rem 0.1rem;
  border-radius: 0.7rem;
  border: 2px solid transparent;
  background: var(--surface-card);
  color: inherit;
  font: inherit;
  cursor: pointer;

  &.is-out {
    opacity: 0.4;
  }
  &.is-today .fd-cal-num {
    background: var(--p-primary-color);
    color: var(--p-primary-contrast-color);
  }
  &.is-selected {
    border-color: var(--p-primary-color);
  }
}

.fd-cal-num {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 1.8rem;
  height: 1.8rem;
  border-radius: 999px;
  font-size: 0.95rem;
}

.fd-cal-dots {
  display: flex;
  flex-wrap: wrap;
  justify-content: center;
  gap: 0.15rem;
}

.fd-cal-dot {
  display: inline-block;
  width: 0.55rem;
  height: 0.55rem;
  border-radius: 999px;

  &.is-ok {
    background: #22c55e;
  }
  &.is-late {
    background: #f59e0b;
  }
  &.is-skip {
    background: #94a3b8;
  }
  &.is-open {
    background: #ef4444;
  }
  &.is-today {
    background: var(--p-primary-color);
  }
  &.is-plan {
    border: 2px solid var(--p-primary-color);
  }
}

.fd-cal-legend {
  display: flex;
  flex-wrap: wrap;
  gap: 0.4rem 1rem;
  font-size: 0.9rem;
  color: var(--text-color-secondary);

  span {
    display: inline-flex;
    align-items: center;
    gap: 0.35rem;
  }
}

.fd-cal-pop {
  position: absolute;
  z-index: 20;
  width: min(21rem, 92vw);
  padding: 0.8rem 0.9rem;
  border-radius: 0.9rem;
  border: 1px solid var(--surface-border);
  background: var(--p-content-background, var(--surface-card));
  box-shadow: 0 10px 28px rgba(0, 0, 0, 0.35);
  transform: translateY(-100%);

  &.is-below {
    transform: none;
  }
  // หางชี้ลงหาวันที่ (ด้านล่างวัน = ชี้ขึ้น)
  &::after {
    content: '';
    position: absolute;
    left: var(--arrow);
    bottom: -0.45rem;
    width: 0.9rem;
    height: 0.9rem;
    margin-left: -0.45rem;
    transform: rotate(45deg);
    background: inherit;
    border-right: 1px solid var(--surface-border);
    border-bottom: 1px solid var(--surface-border);
  }
  &.is-below::after {
    bottom: auto;
    top: -0.45rem;
    border: 0;
    border-left: 1px solid var(--surface-border);
    border-top: 1px solid var(--surface-border);
  }
}
.fd-cal-pop-body {
  max-height: 18rem;
  overflow-y: auto;
}
.fd-cal-pop-head {
  display: flex;
  align-items: center;
  gap: 0.5rem;
  margin-bottom: 0.6rem;

  span {
    flex: 1;
  }
}
.fd-cal-pop-x {
  width: 2rem;
  height: 2rem;
  border: 0;
  border-radius: 999px;
  background: var(--surface-hover);
  color: inherit;
  cursor: pointer;
}

.fd-cal-list {
  list-style: none;
  margin: 0;
  padding: 0;
  display: flex;
  flex-direction: column;
  gap: 0.75rem;

  li {
    display: flex;
    align-items: center;
    gap: 0.75rem;
  }
}

.fd-tone-ok {
  color: #16a34a;
}
.fd-tone-late {
  color: #d97706;
}
.fd-tone-open {
  color: #ef4444;
}
.fd-tone-plan,
.fd-tone-skip,
.fd-tone-today {
  color: var(--text-color-secondary);
}
</style>
