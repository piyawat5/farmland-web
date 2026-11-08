<script setup lang="ts">
import { onMounted, ref, computed, watch } from 'vue'
import { useRoute } from 'vue-router'
import { storeToRefs } from 'pinia'
import { useDisplay } from 'vuetify'
import { reminderApi } from '@/services'
import { shortDate } from '@/lib/format'
import { useUiStore } from '@/stores/ui'
import { useSystemStore } from '@/stores/system'
import type { ReminderRule, ReminderType, ScheduleKind, TriggerEvent } from '@/types/api'

const ui = useUiStore()
const route = useRoute()
const systemStore = useSystemStore()
const { activeId } = storeToRefs(systemStore)
const { mobile } = useDisplay() // dialog เต็มจอบนมือถือ (ข้อ 7)

const loading = ref(true)
const rules = ref<ReminderRule[]>([])

const typeOptions: { title: string; value: ReminderType }[] = [
  { title: 'วัดค่าน้ำ', value: 'WATER_TEST' },
  { title: 'ปรุงน้ำ/เติมสาร', value: 'DOSING' },
  { title: 'เติมน้ำจืด', value: 'FRESHWATER_TOPUP' },
  { title: 'ให้อาหาร', value: 'FEEDING' },
  { title: 'เก็บเศษอาหาร', value: 'SCRAP_COLLECT' },
  { title: 'ล้างกรอง', value: 'FILTER_CLEAN' },
  { title: 'เตรียมจุลินทรีย์', value: 'SUBSTANCE_PREP' },
  { title: 'ของใกล้หมด (ไปซื้อ)', value: 'RESTOCK' },
  { title: 'อื่น ๆ', value: 'CUSTOM' },
]
const typeLabel = Object.fromEntries(typeOptions.map((t) => [t.value, t.title]))

// UiKind = ScheduleKind + 'WEEKLY' (pseudo: เลือกวันในสัปดาห์ → แปลงเป็น CRON ตอนบันทึก ข้อ 1)
type UiKind = ScheduleKind | 'WEEKLY'
const scheduleOptions: { title: string; value: UiKind }[] = [
  { title: 'ทุก N วัน', value: 'INTERVAL_DAYS' },
  { title: 'ทุกสัปดาห์ (เลือกวัน)', value: 'WEEKLY' },
  { title: 'ทุก N เดือน', value: 'INTERVAL_MONTHS' },
  { title: 'กำหนดเอง (cron)', value: 'CRON' },
  { title: 'เมื่อเกิดเหตุการณ์', value: 'EVENT' },
]
// วันในสัปดาห์ (cron dow: 0=อาทิตย์)
const WEEKDAYS = [
  { v: 0, label: 'อา' },
  { v: 1, label: 'จ' },
  { v: 2, label: 'อ' },
  { v: 3, label: 'พ' },
  { v: 4, label: 'พฤ' },
  { v: 5, label: 'ศ' },
  { v: 6, label: 'ส' },
]
const dowLabel = (n: number) => WEEKDAYS.find((d) => d.v === n)?.label ?? String(n)
const eventOptions: { title: string; value: TriggerEvent }[] = [
  { title: 'หลังเติมน้ำจืด', value: 'AFTER_FRESHWATER' },
  { title: 'หลังวัดน้ำ', value: 'AFTER_WATER_TEST' },
  { title: 'หลังให้อาหาร', value: 'AFTER_FEEDING' },
]

// ถ้า cron เป็นรูปแบบ "นาที ชม * * วัน" → แปลกลับเป็น "ทุกสัปดาห์" (ข้อ 1)
function parseWeeklyCron(expr: string | null): { days: number[]; time: string } | null {
  if (!expr) return null
  const m = /^(\d+)\s+(\d+)\s+\*\s+\*\s+([\d,]+)$/.exec(expr.trim())
  if (!m) return null
  return {
    days: m[3].split(',').map(Number).filter((n) => n >= 0 && n <= 6),
    time: `${m[2].padStart(2, '0')}:${m[1].padStart(2, '0')}`,
  }
}

function scheduleText(r: ReminderRule): string {
  if (r.scheduleKind === 'INTERVAL_DAYS') return `ทุก ${r.intervalValue ?? '?'} วัน${r.timeOfDay ? ` เวลา ${r.timeOfDay}` : ''}`
  if (r.scheduleKind === 'INTERVAL_MONTHS') return `ทุก ${r.intervalValue ?? '?'} เดือน`
  if (r.scheduleKind === 'CRON') {
    const w = parseWeeklyCron(r.cronExpr)
    if (w) return `ทุกวัน ${w.days.map(dowLabel).join(', ')} เวลา ${w.time}`
    return `cron: ${r.cronExpr}`
  }
  if (r.scheduleKind === 'EVENT') return eventOptions.find((e) => e.value === r.triggerEvent)?.title ?? 'เหตุการณ์'
  return '-'
}

async function load() {
  loading.value = true
  try {
    rules.value = await reminderApi.list()
  } catch (e) {
    ui.error(e)
  } finally {
    loading.value = false
  }
}

// ── แบ่งหน้า (ข้อ 6.4) ──
const page = ref(1)
const pageSize = ref(10)
const pageSizeOptions = [10, 20, 50]
const pageCount = computed(() => Math.max(1, Math.ceil(rules.value.length / pageSize.value)))
const pagedRules = computed(() => {
  const start = (page.value - 1) * pageSize.value
  return rules.value.slice(start, start + pageSize.value)
})
watch([pageSize, () => rules.value.length], () => {
  if (page.value > pageCount.value) page.value = pageCount.value
})
onMounted(() => {
  systemStore.load()
  load()
  // ข้อ 5.3: มาจากปฏิทินพร้อม ?create=1 → เปิดฟอร์มสร้างทันที
  if (route.query.create) openCreate()
})

// ── ฟอร์ม ──
type Form = {
  id: number | null
  allSystems: boolean
  type: ReminderType
  title: string
  scheduleKind: UiKind
  intervalValue: number | null
  cronExpr: string
  weekDays: number[]
  triggerEvent: TriggerEvent
  timeOfDay: string
  active: boolean
}
const empty = (): Form => ({
  id: null, allSystems: false, type: 'DOSING', title: '', scheduleKind: 'INTERVAL_DAYS',
  intervalValue: 7, cronExpr: '', weekDays: [], triggerEvent: 'AFTER_FRESHWATER', timeOfDay: '', active: true,
})
const dialog = ref(false)
const saving = ref(false)
const form = ref<Form>(empty())
const isEdit = computed(() => form.value.id != null)

function openCreate() {
  form.value = empty()
  dialog.value = true
}
function openEdit(r: ReminderRule) {
  // ถ้าเป็น cron แบบรายสัปดาห์ → เปิดในโหมด "ทุกสัปดาห์" (ข้อ 1)
  const weekly = r.scheduleKind === 'CRON' ? parseWeeklyCron(r.cronExpr) : null
  form.value = {
    id: r.id,
    allSystems: r.systemId == null,
    type: r.type,
    title: r.title,
    scheduleKind: weekly ? 'WEEKLY' : r.scheduleKind,
    intervalValue: r.intervalValue,
    cronExpr: r.cronExpr ?? '',
    weekDays: weekly ? weekly.days : [],
    triggerEvent: r.triggerEvent ?? 'AFTER_FRESHWATER',
    timeOfDay: weekly ? weekly.time : r.timeOfDay ?? '',
    active: r.active,
  }
  dialog.value = true
}

async function save() {
  if (!form.value.title) {
    ui.notify('ใส่ชื่อการแจ้งเตือนก่อน', 'warning')
    return
  }
  const k = form.value.scheduleKind
  // โหมด "ทุกสัปดาห์" → แปลงเป็น CRON (ข้อ 1) เช่น อังคาร+เสาร์ 08:00 → "0 8 * * 2,6"
  let scheduleKind: ScheduleKind = k === 'WEEKLY' ? 'CRON' : k
  let cronExpr: string | null = k === 'CRON' ? form.value.cronExpr : null
  if (k === 'WEEKLY') {
    if (!form.value.weekDays.length) {
      ui.notify('เลือกวันอย่างน้อย 1 วัน', 'warning')
      return
    }
    const [hh, mm] = (form.value.timeOfDay || '08:00').split(':')
    cronExpr = `${Number(mm)} ${Number(hh)} * * ${[...form.value.weekDays].sort((a, b) => a - b).join(',')}`
    scheduleKind = 'CRON'
  }
  const body: Partial<ReminderRule> = {
    systemId: form.value.allSystems ? null : activeId.value,
    type: form.value.type,
    title: form.value.title,
    scheduleKind,
    intervalValue: k === 'INTERVAL_DAYS' || k === 'INTERVAL_MONTHS' ? form.value.intervalValue : null,
    cronExpr,
    triggerEvent: k === 'EVENT' ? form.value.triggerEvent : null,
    timeOfDay: k === 'INTERVAL_DAYS' || k === 'WEEKLY' ? form.value.timeOfDay || null : null,
    active: form.value.active,
  }
  saving.value = true
  try {
    if (isEdit.value) await reminderApi.update(form.value.id!, body)
    else await reminderApi.create(body)
    ui.success(isEdit.value ? 'บันทึกแล้ว' : 'เพิ่มการแจ้งเตือนแล้ว')
    dialog.value = false
    await load()
  } catch (e) {
    ui.error(e)
  } finally {
    saving.value = false
  }
}

async function toggleActive(r: ReminderRule) {
  try {
    await reminderApi.update(r.id, { active: !r.active })
    await load()
  } catch (e) {
    ui.error(e)
  }
}
async function remove(r: ReminderRule) {
  if (!confirm(`ลบการแจ้งเตือน "${r.title}"?`)) return
  try {
    await reminderApi.remove(r.id)
    ui.success('ลบแล้ว')
    await load()
  } catch (e) {
    ui.error(e)
  }
}
</script>

<template>
  <div>
    <div class="d-flex align-center mb-4">
      <h1 class="text-h5 font-weight-bold">การแจ้งเตือนตามรอบ</h1>
      <v-spacer />
      <v-btn color="primary" prepend-icon="mdi-plus" @click="openCreate">เพิ่มการแจ้งเตือน</v-btn>
    </div>

    <!-- ข้อ 6.3 -->
    <v-alert type="info" variant="tonal" density="compact" class="mb-4">
      ระบบจะแจ้งเตือนอีเมล ทุกๆ 12.30 น ของทุกวัน
    </v-alert>

    <v-card>
      <!-- ข้อ 6.1 freeze คอลัมน์แรก · 6.2 เรียง: ชื่อ / จัดการ / เปิดใช้ / รอบถัดไป / รอบ / ประเภท -->
      <v-table v-if="!loading" class="freeze-first">
        <thead>
          <tr>
            <th>ชื่อ</th>
            <th class="text-center">จัดการ</th>
            <th class="text-center">เปิดใช้</th>
            <th>รอบถัดไป</th>
            <th>รอบ</th>
            <th>ประเภท</th>
          </tr>
        </thead>
        <tbody>
          <tr v-for="r in pagedRules" :key="r.id">
            <td class="font-weight-medium">{{ r.title }}</td>
            <td class="text-center text-no-wrap">
              <v-btn icon="mdi-pencil" size="x-small" variant="text" @click="openEdit(r)" />
              <v-btn icon="mdi-delete" size="x-small" variant="text" color="error" @click="remove(r)" />
            </td>
            <td class="text-center">
              <v-switch :model-value="r.active" color="primary" density="compact" hide-details inset @update:model-value="toggleActive(r)" />
            </td>
            <td>{{ r.nextRunAt ? shortDate(r.nextRunAt) : '—' }}</td>
            <td>{{ scheduleText(r) }}</td>
            <td>{{ typeLabel[r.type] }}</td>
          </tr>
          <tr v-if="!rules.length">
            <td colspan="6" class="text-center text-medium-emphasis py-6">ยังไม่มีการแจ้งเตือน</td>
          </tr>
        </tbody>
      </v-table>
      <v-card-text v-else><v-skeleton-loader type="table-row@4" /></v-card-text>

      <!-- ข้อ 6.4 แบ่งหน้า -->
      <div v-if="!loading && rules.length" class="d-flex align-center flex-wrap ga-2 pa-3">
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
        <span class="text-caption text-medium-emphasis">ทั้งหมด {{ rules.length }} รายการ</span>
        <v-spacer />
        <v-pagination v-model="page" :length="pageCount" :total-visible="5" density="comfortable" />
      </div>
    </v-card>

    <!-- dialog -->
    <v-dialog v-model="dialog" :fullscreen="mobile" :max-width="mobile ? undefined : 520">
      <v-card>
        <v-card-title>{{ isEdit ? 'แก้ไขการแจ้งเตือน' : 'เพิ่มการแจ้งเตือน' }}</v-card-title>
        <v-card-text>
          <v-text-field v-model="form.title" label="ชื่อ (เช่น เติมจุลินทรีย์สังเคราะห์แสง)" variant="outlined" density="comfortable" prepend-inner-icon="mdi-bell-outline" />
          <v-select v-model="form.type" :items="typeOptions" label="ประเภท" variant="outlined" density="comfortable" prepend-inner-icon="mdi-tag-outline" />
          <v-select v-model="form.scheduleKind" :items="scheduleOptions" label="รอบการเตือน" variant="outlined" density="comfortable" prepend-inner-icon="mdi-repeat" />

          <v-text-field
            v-if="form.scheduleKind === 'INTERVAL_DAYS' || form.scheduleKind === 'INTERVAL_MONTHS'"
            v-model.number="form.intervalValue"
            type="number"
            :label="form.scheduleKind === 'INTERVAL_DAYS' ? 'ทุกกี่วัน' : 'ทุกกี่เดือน'"
            variant="outlined"
            density="comfortable"
            prepend-inner-icon="mdi-calendar-sync"
          />
          <v-text-field
            v-if="form.scheduleKind === 'INTERVAL_DAYS'"
            v-model="form.timeOfDay"
            label="เวลา (HH:mm เช่น 20:00) — เว้นว่างได้"
            variant="outlined"
            density="comfortable"
            prepend-inner-icon="mdi-clock-outline"
          />
          <!-- ข้อ 1: เลือกวันในสัปดาห์ (เช่น อังคาร + เสาร์) -->
          <div v-if="form.scheduleKind === 'WEEKLY'" class="mb-2">
            <div class="text-caption text-medium-emphasis mb-1">เลือกวัน (เลือกได้หลายวัน เช่น อังคาร + เสาร์)</div>
            <v-chip-group v-model="form.weekDays" multiple column class="mb-1">
              <v-chip v-for="d in WEEKDAYS" :key="d.v" :value="d.v" filter variant="outlined">{{ d.label }}</v-chip>
            </v-chip-group>
            <v-text-field
              v-model="form.timeOfDay"
              label="เวลา (HH:mm เช่น 08:00)"
              placeholder="08:00"
              variant="outlined"
              density="comfortable"
              prepend-inner-icon="mdi-clock-outline"
              hide-details
            />
          </div>
          <v-text-field
            v-if="form.scheduleKind === 'CRON'"
            v-model="form.cronExpr"
            label="cron 5 ช่อง (เช่น 0 20 */2 * * = วันเว้นวัน 2 ทุ่ม)"
            variant="outlined"
            density="comfortable"
            prepend-inner-icon="mdi-code-braces"
          />
          <v-select
            v-if="form.scheduleKind === 'EVENT'"
            v-model="form.triggerEvent"
            :items="eventOptions"
            label="เหตุการณ์ที่จุดให้สร้างงาน"
            variant="outlined"
            density="comfortable"
            prepend-inner-icon="mdi-flash-outline"
          />

          <v-switch v-model="form.allSystems" label="ใช้กับทุกระบบ (ปิด = เฉพาะระบบที่เลือกอยู่)" color="primary" density="compact" hide-details />
          <v-switch v-model="form.active" label="เปิดใช้งาน" color="primary" density="compact" hide-details />
        </v-card-text>
        <v-card-actions>
          <v-spacer />
          <v-btn @click="dialog = false">ยกเลิก</v-btn>
          <v-btn color="primary" :loading="saving" @click="save">บันทึก</v-btn>
        </v-card-actions>
      </v-card>
    </v-dialog>
  </div>
</template>
