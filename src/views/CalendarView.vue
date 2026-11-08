<script setup lang="ts">
import { onMounted, ref, computed } from 'vue'
import { useRouter } from 'vue-router'
import { storeToRefs } from 'pinia'
import FullCalendar from '@fullcalendar/vue3'
import dayGridPlugin from '@fullcalendar/daygrid'
import listPlugin from '@fullcalendar/list'
import interactionPlugin from '@fullcalendar/interaction'
import thLocale from '@fullcalendar/core/locales/th'
import type { CalendarOptions, EventClickArg, EventInput } from '@fullcalendar/core'
import type { DateClickArg } from '@fullcalendar/interaction'
import { taskApi, reminderApi } from '@/services'
import { shortDate } from '@/lib/format'
import { useSystemStore } from '@/stores/system'
import { useUiStore } from '@/stores/ui'
import type { Task, ReminderRule, ReminderType, TaskStatus, TaskHistoryEntry } from '@/types/api'

// ข้อ 5: ปฏิทินงาน — สัมพันธ์กับการแจ้งเตือนตามรอบเวลา
// แสดง (1) Task จริง ตาม dueAt/วันที่ปิด และ (2) "กำหนดถัดไป" ของ ReminderRule (nextRunAt)
const router = useRouter()
const systemStore = useSystemStore()
const { activeId } = storeToRefs(systemStore)
const ui = useUiStore()

const tasks = ref<Task[]>([])
const rules = ref<ReminderRule[]>([])
const loading = ref(true)
const currentView = ref('dayGridMonth') // ข้อ 5.7: รู้ว่าอยู่แท็บ month หรือ list

const statusColor: Record<TaskStatus, string> = {
  PENDING: '#ef6c00',
  DONE: '#2e7d32',
  SKIPPED: '#9e9e9e',
  CANCELLED: '#9e9e9e',
}
const typeLabel: Record<ReminderType, string> = {
  WATER_TEST: 'วัดน้ำ',
  DOSING: 'ปรุงน้ำ',
  FRESHWATER_TOPUP: 'เติมน้ำจืด',
  FEEDING: 'ให้อาหาร',
  SCRAP_COLLECT: 'เก็บเศษอาหาร',
  FILTER_CLEAN: 'ล้างกรอง',
  SUBSTANCE_PREP: 'เตรียมจุลินทรีย์',
  RESTOCK: 'เติมของ',
  CRAB_CHECK: 'เช็คไข่/เนื้อ',
  CUSTOM: 'อื่นๆ',
}

async function load() {
  loading.value = true
  try {
    const [t, r] = await Promise.all([taskApi.list(), reminderApi.list()])
    tasks.value = t
    rules.value = r
  } catch (e) {
    ui.error(e)
  } finally {
    loading.value = false
  }
}
onMounted(() => systemStore.load().then(load))

const statusText: Record<TaskStatus, string> = {
  PENDING: 'ค้างอยู่',
  DONE: 'ทำแล้ว',
  SKIPPED: 'ข้าม',
  CANCELLED: 'ยกเลิก',
}

// ── ข้อ 1.1: ปิด/ข้ามงานจากปฏิทิน & กำหนดการได้เลย (mirror TasksView) ──
const RECORD_CLOSED_TYPES: ReminderType[] = ['WATER_TEST', 'DOSING', 'RESTOCK']
function canComplete(t: Task): boolean {
  if (t.status !== 'PENDING') return false
  // DOSING จากกฎเตือนตามรอบ (ruleId) = งานเตือนเฉยๆ กดทำเสร็จได้
  if (t.type === 'DOSING' && t.ruleId != null) return true
  return !RECORD_CLOSED_TYPES.includes(t.type)
}

const MS_DAY = 86400000
// ข้อ 2.4 (ใช้ในปฏิทินด้วย): จำนวนวันที่เลยกำหนดของงานค้าง
function daysLate(t: Task): number {
  if (t.status !== 'PENDING') return 0
  const diff = Date.now() - new Date(t.dueAt).getTime()
  return diff > 0 ? Math.floor(diff / MS_DAY) : 0
}
// ข้อ 7: เลยกำหนดเกิน 5 วัน = โชว์แบบเด่น (แดงเข้ม) ให้รู้ว่าต้องรีบทำ
const VERY_LATE_DAYS = 5
function isVeryLate(t: Task): boolean {
  return daysLate(t) > VERY_LATE_DAYS
}

// ข้อ 1.4: วันล่าสุดที่ปิดงานของกฎเดียวกัน (คำนวณจากงานที่โหลดมาแล้ว — ไม่ยิง API เพิ่ม)
function lastCompletedFor(ruleId: number | null, excludeId?: number): string | null {
  if (ruleId == null) return null
  let best: string | null = null
  for (const t of tasks.value) {
    if (t.ruleId !== ruleId || t.id === excludeId) continue
    if (t.status !== 'DONE' || !t.completedAt) continue
    if (!best || new Date(t.completedAt) > new Date(best)) best = t.completedAt
  }
  return best
}

const acting = ref(false)
async function completeTask(t: Task) {
  acting.value = true
  try {
    await taskApi.complete(t.id)
    ui.success('ปิดงานเรียบร้อย ✓')
    detailDialog.value = false
    await load()
  } catch (e) {
    ui.error(e)
  } finally {
    acting.value = false
  }
}
async function skipTask(t: Task) {
  acting.value = true
  try {
    await taskApi.setStatus(t.id, 'SKIPPED')
    ui.success('ข้ามงานแล้ว')
    detailDialog.value = false
    await load()
  } catch (e) {
    ui.error(e)
  } finally {
    acting.value = false
  }
}

function startOfToday(): Date {
  const d = new Date()
  d.setHours(0, 0, 0, 0)
  return d
}

// ── ข้อ 1: กรอง event ตามสถานะ (ใช้ทั้งปฏิทินเดือน & แท็บกำหนดการ) ──
type EventFilter = 'pending' | 'done' | 'skipped' | 'other'
const filterDefs: { key: EventFilter; label: string; color: string }[] = [
  { key: 'pending', label: 'ยังไม่ทำ', color: statusColor.PENDING },
  { key: 'done', label: 'เสร็จแล้ว', color: statusColor.DONE },
  { key: 'skipped', label: 'ข้าม', color: statusColor.SKIPPED },
  { key: 'other', label: 'อื่นๆ', color: '#0277bd' }, // งานยกเลิก + กำหนดเตือนถัดไป
]
// ข้อ 2: เริ่มต้นโชว์เฉพาะ "งานที่ยังไม่ได้ทำ" (กด chip อื่นเพื่อดูเพิ่มได้)
const activeFilters = ref<Set<EventFilter>>(new Set(['pending']))
function taskFilterKey(t: Task): EventFilter {
  if (t.status === 'PENDING') return 'pending'
  if (t.status === 'DONE') return 'done'
  if (t.status === 'SKIPPED') return 'skipped'
  return 'other' // CANCELLED
}
function toggleFilter(f: EventFilter) {
  const s = new Set(activeFilters.value)
  if (s.has(f)) s.delete(f)
  else s.add(f)
  activeFilters.value = s
}
const filterCounts = computed<Record<EventFilter, number>>(() => {
  const c: Record<EventFilter, number> = { pending: 0, done: 0, skipped: 0, other: 0 }
  for (const t of tasks.value) c[taskFilterKey(t)]++
  for (const r of rules.value) if (r.active && r.nextRunAt) c.other++ // กำหนดเตือนถัดไป
  return c
})

const events = computed<EventInput[]>(() => {
  const evs: EventInput[] = []
  const todayStart = startOfToday()
  const listOnly = currentView.value.startsWith('list') // ข้อ 5.7: แท็บกำหนดการ = ซ่อนวันที่ผ่านแล้ว
  for (const t of tasks.value) {
    if (!activeFilters.value.has(taskFilterKey(t))) continue // ข้อ 1: กรองตาม chip
    // ข้อ 6.5.1: งานที่ปิดแล้วให้ขึ้นตามวันที่ปิดจริง (completedAt) ไม่ใช่วันครบกำหนด
    const start = t.status === 'DONE' && t.completedAt ? t.completedAt : t.dueAt
    if (listOnly && new Date(start) < todayStart) continue
    evs.push({
      id: 'task-' + t.id,
      title: t.title, // ข้อ 5.2: ชื่อการแจ้งเตือนอย่างเดียว (ไม่โชว์ประเภท)
      start,
      color: statusColor[t.status] ?? '#1565c0',
      extendedProps: { kind: 'task', task: t },
    })
  }
  for (const r of rules.value) {
    if (!r.active || !r.nextRunAt) continue
    if (!activeFilters.value.has('other')) continue // ข้อ 1: กำหนดเตือนถัดไป = หมวด "อื่นๆ"
    if (listOnly && new Date(r.nextRunAt) < todayStart) continue
    evs.push({
      id: 'rule-' + r.id,
      title: r.title, // ข้อ 5.2: ชื่ออย่างเดียว
      start: r.nextRunAt,
      color: '#0277bd',
      extendedProps: { kind: 'rule', rule: r },
    })
  }
  return evs
})

// ── ข้อ 5.3/5.4: สร้างการแจ้งเตือน ──
function goCreateRule() {
  router.push({ path: '/reminders', query: { create: '1' } })
}

const oneoffDialog = ref(false)
const oneoffSaving = ref(false)
const oneoff = ref<{ title: string; date: string }>({ title: '', date: new Date().toISOString().slice(0, 10) })
function openOneoff(date?: string) {
  oneoff.value = { title: '', date: date ?? new Date().toISOString().slice(0, 10) }
  oneoffDialog.value = true
}
async function saveOneoff() {
  if (!oneoff.value.title.trim()) {
    ui.notify('ใส่ข้อความก่อน', 'warning')
    return
  }
  oneoffSaving.value = true
  try {
    await taskApi.createManual({
      title: oneoff.value.title.trim(),
      dueAt: new Date(`${oneoff.value.date}T08:00:00`).toISOString(),
      systemId: activeId.value ?? null,
    })
    ui.success('สร้างการเตือนครั้งเดียวแล้ว')
    oneoffDialog.value = false
    await load()
  } catch (e) {
    ui.error(e)
  } finally {
    oneoffSaving.value = false
  }
}
function onDateClick(arg: DateClickArg) {
  openOneoff(arg.dateStr) // ข้อ 5.4: คลิกวันว่าง → เตือนครั้งเดียว วันที่นั้น
}

// ── popup รายละเอียดเมื่อคลิก event (ข้อ 5) ──
const detailDialog = ref(false)
const detail = ref<{ kind: 'task'; task: Task } | { kind: 'rule'; rule: ReminderRule } | null>(null)
const historyOpen = ref(false)

// ข้อ 5: ประวัติงานรอบที่ผ่านมา (งานพี่น้อง ruleId เดียวกันที่ปิด/ข้ามแล้ว)
// คำนวณจาก tasks.value ที่โหลดมาแล้ว (ปฏิทินโหลดงานทุกสถานะ) — ไม่ยิง API เพิ่ม
function historyFor(ruleId: number | null, excludeId?: number): TaskHistoryEntry[] {
  if (ruleId == null) return []
  return tasks.value
    .filter(
      (t) =>
        t.ruleId === ruleId &&
        t.id !== excludeId &&
        (t.status === 'DONE' || t.status === 'SKIPPED'),
    )
    .sort((a, b) => {
      const at = new Date(a.completedAt ?? a.dueAt).getTime()
      const bt = new Date(b.completedAt ?? b.dueAt).getTime()
      return bt - at
    })
    .slice(0, 20)
    .map((t) => ({
      id: t.id,
      status: t.status,
      completedAt: t.completedAt,
      dueAt: t.dueAt,
      title: t.title,
      type: t.type,
    }))
}
// ประวัติของ popup ที่กำลังเปิด
const detailHistory = computed<TaskHistoryEntry[]>(() => {
  if (!detail.value) return []
  return detail.value.kind === 'task'
    ? historyFor(detail.value.task.ruleId, detail.value.task.id)
    : historyFor(detail.value.rule.id)
})

function onEventClick(arg: EventClickArg) {
  const props = arg.event.extendedProps
  historyOpen.value = false
  if (props.kind === 'rule') detail.value = { kind: 'rule', rule: props.rule as ReminderRule }
  else detail.value = { kind: 'task', task: props.task as Task }
  detailDialog.value = true
}

const calendarOptions = computed<CalendarOptions>(() => ({
  plugins: [dayGridPlugin, listPlugin, interactionPlugin],
  initialView: 'dayGridMonth',
  locale: thLocale,
  firstDay: 0,
  height: 'auto',
  // ข้อ 5.6: เอาปุ่ม "วันนี้" ออก (บนมือถือเบียด)
  headerToolbar: { left: 'prev,next', center: 'title', right: 'dayGridMonth,listMonth' },
  displayEventTime: false, // ข้อ 5.1: ไม่แสดงเวลา (มือถืออ่านยาก)
  events: events.value,
  eventClick: onEventClick,
  dateClick: onDateClick, // ข้อ 5.4: คลิกวันว่าง → เตือนครั้งเดียว
  datesSet: (arg) => {
    currentView.value = arg.view.type
  },
}))
</script>

<template>
  <div>
    <div class="d-flex align-center mb-4 flex-wrap ga-2">
      <h1 class="text-h5 font-weight-bold">ปฏิทินงาน & แจ้งเตือน</h1>
      <v-spacer />
      <!-- ข้อ 5.3: สร้างการแจ้งเตือนตามรอบ -->
      <v-btn color="primary" variant="tonal" prepend-icon="mdi-bell-plus" @click="goCreateRule">
        แจ้งเตือนตามรอบ
      </v-btn>
      <!-- ข้อ 5.4: สร้างการเตือนครั้งเดียว -->
      <v-btn color="primary" variant="flat" prepend-icon="mdi-calendar-plus" @click="openOneoff()">
        เตือนครั้งเดียว
      </v-btn>
      <v-btn variant="text" prepend-icon="mdi-refresh" :loading="loading" @click="load">รีเฟรช</v-btn>
    </div>

    <!-- ข้อ 1: chip กรองสถานะงาน (มีผลทั้งปฏิทินเดือน & แท็บกำหนดการ) -->
    <div class="d-flex ga-2 flex-wrap mb-3">
      <v-chip
        v-for="fd in filterDefs"
        :key="fd.key"
        :color="fd.color"
        :variant="activeFilters.has(fd.key) ? 'flat' : 'outlined'"
        size="small"
        @click="toggleFilter(fd.key)"
      >
        <v-icon
          :icon="activeFilters.has(fd.key) ? 'mdi-check' : 'mdi-circle-outline'"
          size="x-small"
          start
        />
        {{ fd.label }} ({{ filterCounts[fd.key] }})
      </v-chip>
    </div>

    <v-card class="pa-2 pa-sm-4 calendar-card">
      <FullCalendar :options="calendarOptions" />
    </v-card>

    <div class="d-flex ga-4 mt-3 text-caption flex-wrap">
      <span><span class="legend-dot" style="background: #ef6c00" /> งานค้าง</span>
      <span><span class="legend-dot" style="background: #2e7d32" /> ทำแล้ว</span>
      <span><span class="legend-dot" style="background: #0277bd" /> กำหนดเตือนถัดไป</span>
      <span class="text-medium-emphasis">คลิกที่งานเพื่อดูรายละเอียด · คลิกวันว่างเพื่อเพิ่มเตือนครั้งเดียว</span>
    </div>

    <!-- ข้อ 1: popup รายละเอียด event (ปิด/ข้ามงานได้เลย) -->
    <v-dialog v-model="detailDialog" max-width="440">
      <v-card v-if="detail">
        <!-- งานจริง (Task) -->
        <template v-if="detail.kind === 'task'">
          <v-card-title class="d-flex align-center ga-2">
            <v-icon icon="mdi-bell-ring" />
            <span class="text-truncate">{{ detail.task.title }}</span>
          </v-card-title>
          <v-divider />
          <v-card-text>
            <div class="d-flex justify-space-between py-1"><span class="text-medium-emphasis">ประเภท</span><span>{{ typeLabel[detail.task.type] }}</span></div>
            <div class="d-flex justify-space-between py-1">
              <span class="text-medium-emphasis">สถานะ</span>
              <v-chip :color="statusColor[detail.task.status]" size="small" label>{{ statusText[detail.task.status] }}</v-chip>
            </div>
            <div class="d-flex justify-space-between py-1"><span class="text-medium-emphasis">ครบกำหนด</span><span>{{ shortDate(detail.task.dueAt) }}</span></div>
            <!-- จำนวนวันที่เลยกำหนด (ข้อ 7: เกิน 5 วัน = โชว์แถบแดงเด่น) -->
            <v-alert
              v-if="isVeryLate(detail.task)"
              type="error"
              variant="flat"
              density="compact"
              icon="mdi-alert-octagon"
              class="my-2"
            >
              <span class="font-weight-bold">เลยกำหนดมาแล้ว {{ daysLate(detail.task) }} วัน</span> — ควรรีบทำ!
            </v-alert>
            <div v-else-if="daysLate(detail.task) > 0" class="d-flex justify-space-between py-1">
              <span class="text-medium-emphasis">เลยกำหนดมา</span><span class="text-error font-weight-bold">{{ daysLate(detail.task) }} วัน</span>
            </div>
            <!-- ข้อ 1.4: วันล่าสุดที่ปิดงาน -->
            <div v-if="detail.task.completedAt" class="d-flex justify-space-between py-1">
              <span class="text-medium-emphasis">ปิดงานเมื่อ</span><span>{{ shortDate(detail.task.completedAt) }}</span>
            </div>
            <div v-else-if="lastCompletedFor(detail.task.ruleId, detail.task.id)" class="d-flex justify-space-between py-1">
              <span class="text-medium-emphasis">ปิดงานล่าสุด</span><span>{{ shortDate(lastCompletedFor(detail.task.ruleId, detail.task.id)!) }}</span>
            </div>
            <v-alert v-if="detail.task.detail" type="info" variant="tonal" density="compact" class="mt-2">{{ detail.task.detail }}</v-alert>
          </v-card-text>
        </template>
        <!-- กฎเตือนตามรอบ (ReminderRule) -->
        <template v-else>
          <v-card-title class="d-flex align-center ga-2">
            <v-icon icon="mdi-bell-outline" color="light-blue-darken-2" />
            <span class="text-truncate">{{ detail.rule.title }}</span>
          </v-card-title>
          <v-divider />
          <v-card-text>
            <div class="d-flex justify-space-between py-1"><span class="text-medium-emphasis">ประเภท</span><span>{{ typeLabel[detail.rule.type] }}</span></div>
            <div class="d-flex justify-space-between py-1"><span class="text-medium-emphasis">กำหนดถัดไป</span><span>{{ detail.rule.nextRunAt ? shortDate(detail.rule.nextRunAt) : '—' }}</span></div>
            <!-- ข้อ 1.4: วันล่าสุดที่ปิดงานของกฎนี้ -->
            <div v-if="lastCompletedFor(detail.rule.id)" class="d-flex justify-space-between py-1">
              <span class="text-medium-emphasis">ปิดงานล่าสุด</span><span>{{ shortDate(lastCompletedFor(detail.rule.id)!) }}</span>
            </div>
          </v-card-text>
        </template>

        <!-- ข้อ 5: ประวัติงานรอบที่ผ่านมา (เฉพาะงานตามรอบ) — กดดูได้ในปฏิทิน -->
        <v-card-text v-if="detailHistory.length" class="pt-0">
          <v-divider class="mb-2" />
          <div
            class="d-flex align-center ga-1 history-toggle"
            role="button"
            @click="historyOpen = !historyOpen"
          >
            <v-icon :icon="historyOpen ? 'mdi-chevron-down' : 'mdi-chevron-right'" size="small" />
            <v-icon icon="mdi-history" size="small" />
            <span class="text-body-2 font-weight-medium">ประวัติรอบที่ผ่านมา</span>
            <v-chip size="x-small" label class="ms-1">{{ detailHistory.length }}</v-chip>
          </div>
          <v-expand-transition>
            <div v-if="historyOpen" class="mt-2">
              <div
                v-for="h in detailHistory"
                :key="h.id"
                class="d-flex align-center justify-space-between py-1"
              >
                <v-chip :color="statusColor[h.status]" size="x-small" label>{{ statusText[h.status] }}</v-chip>
                <span class="text-body-2">{{ shortDate(h.completedAt ?? h.dueAt) }}</span>
              </div>
            </div>
          </v-expand-transition>
        </v-card-text>

        <v-divider />
        <!-- ข้อ 1.1/1.2: ปิด/ข้ามงานได้เลย (เอาปุ่มไปหน้างาน/แจ้งเตือนออก) -->
        <v-card-actions class="flex-wrap ga-1 justify-end px-4 pb-3">
          <template v-if="detail.kind === 'task'">
            <v-btn
              v-if="canComplete(detail.task)"
              color="success"
              variant="flat"
              prepend-icon="mdi-check-circle-outline"
              :loading="acting"
              @click="completeTask(detail.task)"
            >
              ทำเสร็จแล้ว
            </v-btn>
            <v-btn
              v-if="detail.task.status === 'PENDING'"
              color="grey"
              variant="text"
              :disabled="acting"
              @click="skipTask(detail.task)"
            >
              ข้ามงาน
            </v-btn>
          </template>
          <v-btn variant="tonal" @click="detailDialog = false">ปิด</v-btn>
        </v-card-actions>
      </v-card>
    </v-dialog>

    <!-- ข้อ 5.4: สร้างการเตือนครั้งเดียว (ข้อความ + วันที่) -->
    <v-dialog v-model="oneoffDialog" max-width="440">
      <v-card>
        <v-card-title class="d-flex align-center ga-2">
          <v-icon icon="mdi-calendar-plus" />
          เตือนครั้งเดียว
        </v-card-title>
        <v-divider />
        <v-card-text>
          <div class="text-caption text-medium-emphasis mb-2">
            เตือนแค่ครั้งเดียวแล้วจบ — ปิดงาน/ข้ามงานได้เหมือนงานทั่วไป (ไม่มีรอบถัดไป)
          </div>
          <v-text-field
            v-model="oneoff.title"
            label="เรื่องที่จะเตือน"
            placeholder="เช่น โทรหาคนส่งอาหารปู"
            variant="outlined"
            density="comfortable"
            prepend-inner-icon="mdi-bell-plus-outline"
            autofocus
          />
          <v-text-field
            v-model="oneoff.date"
            type="date"
            label="วันที่เตือน"
            variant="outlined"
            density="comfortable"
            prepend-inner-icon="mdi-calendar"
            hide-details
          />
        </v-card-text>
        <v-card-actions>
          <v-spacer />
          <v-btn @click="oneoffDialog = false">ยกเลิก</v-btn>
          <v-btn color="primary" :loading="oneoffSaving" @click="saveOneoff">บันทึก</v-btn>
        </v-card-actions>
      </v-card>
    </v-dialog>
  </div>
</template>

<style scoped>
.history-toggle {
  cursor: pointer;
  user-select: none;
}
.legend-dot {
  display: inline-block;
  width: 11px;
  height: 11px;
  border-radius: 3px;
  margin-right: 4px;
  vertical-align: middle;
}
/* ปรับ FullCalendar ให้เข้ากับธีม (รองรับ dark) */
.calendar-card :deep(.fc) {
  --fc-border-color: rgba(128, 128, 128, 0.2);
  --fc-today-bg-color: rgba(var(--v-theme-primary), 0.08);
  --fc-neutral-bg-color: transparent;
  --fc-page-bg-color: transparent;
  /* ข้อ 4.1: default hover ของ list view = #f5f5f5 (ขาว) → ใน dark ตัวอักษรขาวทับพื้นขาว มองไม่เห็น
     ใช้สีตามธีมแทน ให้อ่านออกทั้ง light/dark */
  --fc-list-event-hover-bg-color: rgba(var(--v-theme-primary), 0.12);
}
/* กันตัวอักษรกลายเป็นสีอื่นตอน hover — คงสีตามธีม */
.calendar-card :deep(.fc .fc-list-event:hover td) {
  color: inherit;
}
.calendar-card :deep(.fc .fc-toolbar-title) {
  font-size: 1.1rem;
}
/* ข้อ 5.5: ไฮไลต์ "วันนี้" ในแท็บกำหนดการ (list) ให้ชัด */
.calendar-card :deep(.fc .fc-list-day.fc-day-today .fc-list-day-cushion) {
  background: rgba(var(--v-theme-primary), 0.2);
  border-left: 4px solid rgb(var(--v-theme-primary));
  font-weight: 700;
}
.calendar-card :deep(.fc a) {
  color: inherit;
}
.calendar-card :deep(.fc .fc-event) {
  cursor: pointer;
}
</style>
