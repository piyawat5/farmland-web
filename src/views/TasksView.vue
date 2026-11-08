<script setup lang="ts">
import { onMounted, ref, computed, nextTick, watch } from 'vue'
import { useDisplay } from 'vuetify'
import { taskApi } from '@/services'
import { apiErrorMessage } from '@/lib/api'
import { shortDate } from '@/lib/format'
import { useUiStore } from '@/stores/ui'
import { useTaskStore } from '@/stores/tasks'
import type { Task, TaskStatus, ReminderType, TaskHistoryEntry } from '@/types/api'

const ui = useUiStore()
const taskStore = useTaskStore()
const { mobile } = useDisplay() // ข้อ 4.1: มือถือย้ายปุ่มเข้า popup กันหัวข้อถูกบีบ

const loading = ref(true)
const error = ref<string | null>(null)
const tasks = ref<Task[]>([])
// ข้อ 9.5: ใช้ sentinel 'ALL' แทน undefined (ส่ง status ว่างไป backend → zod 400 "ข้อมูลไม่ถูกต้อง")
const statusFilter = ref<TaskStatus | 'ALL'>('PENDING')

const statusOptions = [
  { title: 'ค้างอยู่', value: 'PENDING' },
  { title: 'เสร็จแล้ว', value: 'DONE' },
  { title: 'ข้าม', value: 'SKIPPED' },
  { title: 'ทั้งหมด', value: 'ALL' },
]

const statusColor: Record<string, string> = {
  PENDING: 'warning',
  DONE: 'success',
  SKIPPED: 'grey',
  CANCELLED: 'error',
}
const statusText: Record<string, string> = {
  PENDING: 'ค้างอยู่',
  DONE: 'ทำแล้ว',
  SKIPPED: 'ข้าม',
  CANCELLED: 'ยกเลิก',
}
const typeLabel: Record<ReminderType, string> = {
  WATER_TEST: 'วัดค่าน้ำ',
  DOSING: 'ปรุงน้ำ',
  FRESHWATER_TOPUP: 'เติมน้ำจืด',
  FEEDING: 'ให้อาหาร',
  SCRAP_COLLECT: 'เก็บเศษอาหาร',
  FILTER_CLEAN: 'ล้างกรอง',
  SUBSTANCE_PREP: 'เตรียมจุลินทรีย์',
  RESTOCK: 'ของใกล้หมด',
  CRAB_CHECK: 'เช็คไข่/เนื้อ',
  CUSTOM: 'อื่น ๆ',
}
// ข้อ 8: ไอคอน + ลำดับกลุ่มประเภทงาน (จัดกลุ่มให้ดูง่าย)
const typeIcon: Record<ReminderType, string> = {
  WATER_TEST: 'mdi-test-tube',
  DOSING: 'mdi-flask-outline',
  FRESHWATER_TOPUP: 'mdi-water-plus',
  FEEDING: 'mdi-fish',
  SCRAP_COLLECT: 'mdi-broom',
  FILTER_CLEAN: 'mdi-air-filter',
  SUBSTANCE_PREP: 'mdi-beaker-outline',
  RESTOCK: 'mdi-package-variant',
  CRAB_CHECK: 'mdi-magnify',
  CUSTOM: 'mdi-bell-outline',
}
const TYPE_ORDER: ReminderType[] = [
  'WATER_TEST',
  'DOSING',
  'FEEDING',
  'FRESHWATER_TOPUP',
  'SCRAP_COLLECT',
  'FILTER_CLEAN',
  'SUBSTANCE_PREP',
  'RESTOCK',
  'CUSTOM',
  'CRAB_CHECK',
]

// งานที่ปิดได้จากการบันทึกข้อมูลจริงเท่านั้น (วัดน้ำ/ปรุงน้ำ/ของใกล้หมด) → ไม่โชว์ปุ่ม "ทำเสร็จแล้ว"
// งานตามรอบที่เหลือ (ให้อาหาร/เติมน้ำจืด/ล้างกรอง ฯลฯ) = เตือนเฉยๆ → กดทำเสร็จเองได้
const RECORD_CLOSED_TYPES: ReminderType[] = ['WATER_TEST', 'DOSING', 'RESTOCK']
function canComplete(t: Task): boolean {
  if (t.status !== 'PENDING') return false
  // DOSING ที่มาจากกฎเตือนตามรอบ (ruleId) = งานเตือนเฉยๆ ไม่มี record มาปิด → กดทำเสร็จเองได้
  if (t.type === 'DOSING' && t.ruleId != null) return true
  return !RECORD_CLOSED_TYPES.includes(t.type)
}

// ข้อ 2.4: จำนวนวันที่เลยกำหนด (late) — เฉพาะงานค้างที่เลย dueAt มาแล้ว
const MS_DAY = 86400000
function daysLate(t: Task): number {
  if (t.status !== 'PENDING') return 0
  const diff = Date.now() - new Date(t.dueAt).getTime()
  return diff > 0 ? Math.floor(diff / MS_DAY) : 0
}
// ข้อ 7: เลยกำหนดเกิน 5 วัน = เด่นเป็นพิเศษ (แดงเข้ม) เตือนให้รีบทำ
const VERY_LATE_DAYS = 5
function isVeryLate(t: Task): boolean {
  return daysLate(t) > VERY_LATE_DAYS
}

const apiStatus = () => (statusFilter.value === 'ALL' ? undefined : statusFilter.value)

async function fetchTasks() {
  tasks.value = await taskApi.list({ status: apiStatus() })
  taskStore.refresh()
}

async function load() {
  loading.value = true
  error.value = null
  try {
    await fetchTasks()
    page.value = 1
  } catch (e) {
    error.value = apiErrorMessage(e)
  } finally {
    loading.value = false
  }
}

// ข้อ 9.3: โหลดใหม่โดยไม่สลับ loading (grid ไม่ถูกถอด) + คืนตำแหน่ง scroll ไม่ให้เด้งบนสุด
// ข้อ 2.2: บนมือถือ action มาจาก dialog (scroll ถูกล็อก) → อ่าน window.scrollY ตอนนั้นได้ 0
//          ต้องคืนไปยังตำแหน่งที่จำไว้ "ก่อนเปิด dialog" (savedScrollY) แทน
async function reloadPreservingScroll(y: number) {
  try {
    await fetchTasks()
  } catch (e) {
    ui.error(e)
  }
  await nextTick()
  requestAnimationFrame(() => {
    window.scrollTo({ top: y })
    setTimeout(() => window.scrollTo({ top: y }), 60)
  })
}
// เลือกตำแหน่ง scroll ที่จะคืน: มาจาก dialog → ใช้ค่าที่จำก่อนเปิด, จากปุ่มในแถว (desktop) → ค่าปัจจุบัน
const scrollTarget = () => (detailDialog.value ? savedScrollY.value : window.scrollY)

async function skip(t: Task) {
  const y = scrollTarget()
  try {
    await taskApi.setStatus(t.id, 'SKIPPED')
    ui.success('ข้ามงานแล้ว')
    detailDialog.value = false
    await reloadPreservingScroll(y)
  } catch (e) {
    ui.error(e)
  }
}

// ข้อ 6.5.1: ปิดงานได้ตามวันที่เลือก (default วันนี้) → ขึ้นในปฏิทินตามวันที่ปิดจริง
const todayStr = () => new Date().toISOString().slice(0, 10)
const completeDate = ref(todayStr())
async function complete(t: Task, doneAt?: string) {
  const y = scrollTarget()
  try {
    await taskApi.complete(t.id, doneAt)
    ui.success('ปิดงานเรียบร้อย ✓')
    detailDialog.value = false
    await reloadPreservingScroll(y)
  } catch (e) {
    ui.error(e)
  }
}
// ปิดงานจาก popup โดยใช้วันที่ที่เลือก (แปลงเป็น ISO เที่ยงวันกันวันเพี้ยนข้าม timezone)
function completeFromDialog(t: Task) {
  const iso = new Date(`${completeDate.value}T12:00:00`).toISOString()
  complete(t, iso)
}

async function notify(t: Task) {
  try {
    const res = await taskApi.notify(t.id)
    ui.success(res.sent ? 'ส่งเตือนแล้ว' : 'ไม่ได้ส่ง (ไม่มีปลายทาง?)')
  } catch (e) {
    ui.error(e)
  }
}

// ── รายละเอียดงาน ──
const detailDialog = ref(false)
const selected = ref<Task | null>(null)
const savedScrollY = ref(0) // ข้อ 2.2: จำตำแหน่ง scroll ก่อนเปิด dialog

// ข้อ 2.3: ประวัติรอบที่ผ่านมา (เฉพาะงานตามรอบ) — กดดูได้จาก popup
const history = ref<TaskHistoryEntry[]>([])
const historyLoading = ref(false)
const historyOpen = ref(false)
async function loadHistory(t: Task) {
  history.value = []
  historyOpen.value = false
  if (t.ruleId == null) return // งานครั้งเดียว ไม่มีประวัติรอบ
  historyLoading.value = true
  try {
    history.value = await taskApi.history(t.id)
  } catch {
    // ประวัติไม่ใช่เรื่องคอขาดบาดตาย — เงียบไว้
  } finally {
    historyLoading.value = false
  }
}

function openDetail(t: Task) {
  savedScrollY.value = window.scrollY // ข้อ 2.2: จับก่อนเปิด (มือถือ scroll lock ทำ scrollY=0 ตอนปิด)
  selected.value = t
  completeDate.value = todayStr() // reset วันปิดงานเป็นวันนี้ทุกครั้งที่เปิด
  loadHistory(t)
  detailDialog.value = true
}

// ข้อ 2.1: งานใหม่สุดอยู่ก่อน (เรียงตามวันครบกำหนดใหม่→เก่า, ตัดสินเสมอด้วย id ใหม่→เก่า)
const sortedTasks = computed(() =>
  [...tasks.value].sort((a, b) => {
    const d = new Date(b.dueAt).getTime() - new Date(a.dueAt).getTime()
    return d !== 0 ? d : b.id - a.id
  }),
)

// ── แบ่งหน้า (ข้อ 9.4) — โดยเฉพาะเวลาดู "เสร็จแล้ว/ทั้งหมด" ที่รายการเยอะ ──
const page = ref(1)
const pageSize = ref(20)
const pageSizeOptions = [10, 20, 50, 100]
const pageCount = computed(() => Math.max(1, Math.ceil(sortedTasks.value.length / pageSize.value)))
const pagedTasks = computed(() => {
  const start = (page.value - 1) * pageSize.value
  return sortedTasks.value.slice(start, start + pageSize.value)
})

// ข้อ 8: จัดกลุ่มงานในหน้านี้ตามประเภท (ดูง่าย) — ในกลุ่มยังเรียงใหม่→เก่าตามเดิม
const groupedTasks = computed(() => {
  const byType = new Map<ReminderType, Task[]>()
  for (const t of pagedTasks.value) {
    const arr = byType.get(t.type) ?? []
    arr.push(t)
    byType.set(t.type, arr)
  }
  return TYPE_ORDER.filter((ty) => byType.has(ty)).map((ty) => ({
    type: ty,
    label: typeLabel[ty],
    icon: typeIcon[ty],
    tasks: byType.get(ty)!,
  }))
})
watch([pageSize, () => tasks.value.length], () => {
  if (page.value > pageCount.value) page.value = pageCount.value
})

onMounted(load)
</script>

<template>
  <div>
    <div class="d-flex align-center mb-4 flex-wrap ga-2">
      <h1 class="text-h5 font-weight-bold">งานที่ต้องทำ</h1>
      <v-spacer />
      <v-select
        v-model="statusFilter"
        :items="statusOptions"
        density="compact"
        variant="outlined"
        hide-details
        prepend-inner-icon="mdi-filter-variant"
        style="max-width: 200px"
        @update:model-value="load"
      />
    </div>

    <v-alert v-if="error" type="error" variant="tonal" class="mb-4">{{ error }}</v-alert>

    <v-card>
      <!-- ข้อ 8: จัดกลุ่มตามประเภทงาน (หัวข้อ + ไอคอน) ให้ดูง่าย -->
      <v-list v-if="!loading && tasks.length" lines="two">
        <template v-for="g in groupedTasks" :key="g.type">
          <v-list-subheader class="task-group-head">
            <v-icon :icon="g.icon" size="small" class="me-2" color="primary" />
            <span class="font-weight-bold text-primary">{{ g.label }}</span>
            <v-chip size="x-small" label class="ms-2">{{ g.tasks.length }}</v-chip>
          </v-list-subheader>
          <template v-for="t in g.tasks" :key="t.id">
            <v-list-item
              :ripple="true"
              :class="{ 'task-very-late': isVeryLate(t) }"
              @click="openDetail(t)"
            >
              <template #prepend>
                <v-icon :icon="g.icon" :color="isVeryLate(t) ? 'error' : undefined" />
              </template>
              <v-list-item-title :class="{ 'text-body-2': mobile }">{{ t.title }}</v-list-item-title>
              <v-list-item-subtitle :class="{ 'text-caption': mobile }">
                {{ shortDate(t.dueAt) }}<template v-if="!mobile"> · เตือนแล้ว {{ t.notifyCount }} ครั้ง</template><template v-if="daysLate(t) > 0 && !isVeryLate(t)"> · <span class="text-error">เลยกำหนด {{ daysLate(t) }} วัน</span></template>
              </v-list-item-subtitle>
              <!-- ข้อ 9.1: เอาลูกศรออก + แตะแถว (รวมฝั่งขวา) เปิด popup ได้ทุกที่ · ปุ่ม desktop เท่านั้นที่ stop -->
              <template #append>
                <div class="d-flex align-center ga-1">
                  <!-- ข้อ 7: เลยกำหนดเกิน 5 วัน = ป้ายแดงเด่น -->
                  <v-chip
                    v-if="isVeryLate(t)"
                    color="error"
                    size="small"
                    variant="flat"
                    prepend-icon="mdi-alert"
                    class="font-weight-bold"
                  >
                    เลย {{ daysLate(t) }} วัน
                  </v-chip>
                  <v-chip :color="statusColor[t.status]" size="small" label>{{ t.status }}</v-chip>
                  <div v-if="!mobile" class="d-flex align-center ga-1" @click.stop>
                    <v-btn
                      v-if="canComplete(t)"
                      icon="mdi-check-circle-outline"
                      size="small"
                      variant="text"
                      color="success"
                      title="ทำเสร็จแล้ว"
                      @click="complete(t)"
                    />
                    <v-btn
                      v-if="t.status === 'PENDING'"
                      icon="mdi-email-fast-outline"
                      size="small"
                      variant="text"
                      title="ส่งเตือนทันที"
                      @click="notify(t)"
                    />
                    <v-btn
                      v-if="t.status === 'PENDING'"
                      icon="mdi-debug-step-over"
                      size="small"
                      variant="text"
                      title="ข้ามงานนี้"
                      @click="skip(t)"
                    />
                  </div>
                </div>
              </template>
            </v-list-item>
            <v-divider />
          </template>
        </template>
      </v-list>

      <v-card-text v-else-if="loading">
        <v-skeleton-loader type="list-item-two-line@4" />
      </v-card-text>
      <v-card-text v-else class="text-medium-emphasis text-center py-8">
        ไม่มีงานในสถานะนี้ 🎉
      </v-card-text>

      <!-- ข้อ 9.4 แบ่งหน้า -->
      <div v-if="!loading && tasks.length" class="d-flex align-center flex-wrap ga-2 pa-3">
        <v-select
          v-model="pageSize"
          :items="pageSizeOptions"
          density="compact"
          variant="outlined"
          hide-details
          prepend-inner-icon="mdi-format-list-numbered"
          style="max-width: 130px"
          label="ต่อหน้า"
        />
        <span class="text-caption text-medium-emphasis">ทั้งหมด {{ tasks.length }} งาน</span>
        <v-spacer />
        <v-pagination v-model="page" :length="pageCount" :total-visible="mobile ? 3 : 5" density="comfortable" />
      </div>
    </v-card>

    <v-alert type="info" variant="tonal" density="compact" class="mt-3">
      งานวัดน้ำ/ปรุงน้ำ/ของใกล้หมด จะปิดอัตโนมัติเมื่อบันทึกข้อมูลจริง (วัดน้ำ/เติมของในคลัง) ·
      งานตามรอบอื่น (ให้อาหาร/เติมน้ำจืด/ล้างกรอง ฯลฯ) กดปุ่ม <v-icon icon="mdi-check-circle-outline" size="small" color="success" /> "ทำเสร็จแล้ว" เพื่อปิดได้เลย
    </v-alert>

    <!-- รายละเอียดงาน -->
    <v-dialog v-model="detailDialog" max-width="480">
      <v-card v-if="selected">
        <v-card-title class="d-flex align-center ga-2">
          <v-icon icon="mdi-bell-ring" />
          {{ selected.title }}
        </v-card-title>
        <v-divider />
        <v-card-text>
          <div class="d-flex justify-space-between py-1"><span class="text-medium-emphasis">ประเภท</span><span>{{ typeLabel[selected.type] }}</span></div>
          <div class="d-flex justify-space-between py-1">
            <span class="text-medium-emphasis">สถานะ</span>
            <v-chip :color="statusColor[selected.status]" size="small" label>{{ selected.status }}</v-chip>
          </div>
          <div class="d-flex justify-space-between py-1"><span class="text-medium-emphasis">ครบกำหนด</span><span>{{ shortDate(selected.dueAt) }}</span></div>
          <!-- ข้อ 2.4 / 7: จำนวนวันที่เลยกำหนด (เกิน 5 วัน = แถบแดงเด่น) -->
          <v-alert
            v-if="isVeryLate(selected)"
            type="error"
            variant="flat"
            density="compact"
            icon="mdi-alert-octagon"
            class="my-2"
          >
            <span class="font-weight-bold">เลยกำหนดมาแล้ว {{ daysLate(selected) }} วัน</span> — ควรรีบทำ!
          </v-alert>
          <div v-else-if="daysLate(selected) > 0" class="d-flex justify-space-between py-1">
            <span class="text-medium-emphasis">เลยกำหนดมา</span>
            <span class="text-error font-weight-bold">{{ daysLate(selected) }} วัน</span>
          </div>
          <div class="d-flex justify-space-between py-1"><span class="text-medium-emphasis">เตือนแล้ว</span><span>{{ selected.notifyCount }} ครั้ง</span></div>
          <div v-if="selected.lastNotifiedAt" class="d-flex justify-space-between py-1"><span class="text-medium-emphasis">เตือนล่าสุด</span><span>{{ shortDate(selected.lastNotifiedAt) }}</span></div>
          <div v-if="selected.linkType" class="d-flex justify-space-between py-1"><span class="text-medium-emphasis">ปิดด้วย</span><span>{{ selected.linkType }} #{{ selected.linkId }}</span></div>
          <div v-if="selected.completedAt" class="d-flex justify-space-between py-1"><span class="text-medium-emphasis">ปิดงานเมื่อ</span><span>{{ shortDate(selected.completedAt) }}</span></div>
          <v-alert v-if="selected.detail" type="info" variant="tonal" density="compact" class="mt-2">{{ selected.detail }}</v-alert>

          <!-- ข้อ 2.3: ประวัติรอบที่ผ่านมา (เฉพาะงานตามรอบ) — กดดู -->
          <template v-if="selected.ruleId">
            <v-divider class="my-3" />
            <div
              class="d-flex align-center ga-1 history-toggle"
              role="button"
              @click="historyOpen = !historyOpen"
            >
              <v-icon :icon="historyOpen ? 'mdi-chevron-down' : 'mdi-chevron-right'" size="small" />
              <span class="text-body-2 font-weight-medium">ประวัติรอบที่ผ่านมา</span>
              <v-chip v-if="history.length" size="x-small" label class="ms-1">{{ history.length }}</v-chip>
              <v-progress-circular v-if="historyLoading" indeterminate size="14" width="2" class="ms-1" />
            </div>
            <v-expand-transition>
              <div v-if="historyOpen" class="mt-2">
                <div v-if="!historyLoading && !history.length" class="text-caption text-medium-emphasis">
                  ยังไม่มีประวัติการปิด/ข้ามงานรอบก่อน
                </div>
                <div
                  v-for="h in history"
                  :key="h.id"
                  class="d-flex align-center justify-space-between py-1"
                >
                  <v-chip :color="statusColor[h.status]" size="x-small" label>{{ statusText[h.status] }}</v-chip>
                  <span class="text-body-2">{{ shortDate(h.completedAt ?? h.dueAt) }}</span>
                </div>
              </div>
            </v-expand-transition>
          </template>
          <!-- ข้อ 6.5.1: เลือกวันที่ปิดงาน (เผื่อทำเลทหลายวัน) -->
          <v-text-field
            v-if="canComplete(selected)"
            v-model="completeDate"
            type="date"
            label="ปิดงานเมื่อวันที่ (รอบถัดไปนับต่อจากวันนี้)"
            variant="outlined"
            density="compact"
            prepend-inner-icon="mdi-calendar-check"
            hide-details
            class="mt-3"
          />
        </v-card-text>
        <!-- ข้อ 9.2: ปุ่มหลายปุ่มไม่เบียด/หลุดขอบบนมือถือ — ห่อบรรทัดและชิดขวา -->
        <v-card-actions class="flex-wrap ga-1 justify-end px-4 pb-4">
          <v-btn v-if="selected.status === 'PENDING'" variant="text" prepend-icon="mdi-email-fast-outline" @click="notify(selected)">ส่งเตือน</v-btn>
          <v-btn v-if="canComplete(selected)" color="success" variant="text" prepend-icon="mdi-check-circle-outline" @click="completeFromDialog(selected)">ทำเสร็จแล้ว</v-btn>
          <v-btn v-if="selected.status === 'PENDING'" color="grey" variant="text" @click="skip(selected)">ข้ามงาน</v-btn>
          <v-btn variant="tonal" @click="detailDialog = false">ปิด</v-btn>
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
/* ข้อ 8: หัวข้อกลุ่มประเภทงาน */
.task-group-head {
  min-height: 34px;
  background: rgba(var(--v-theme-primary), 0.06);
}
/* ข้อ 7: งานที่เลยกำหนดเกิน 5 วัน — แถบแดงซ้าย + พื้นแดงจาง ให้สะดุดตา */
.task-very-late {
  border-left: 4px solid rgb(var(--v-theme-error));
  background: rgba(var(--v-theme-error), 0.06);
}
</style>
