<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { useToast } from 'primevue/usetoast'
import { api, errorMessage } from '@/api'
import type { Priority, ReminderRule, ReminderTask, RuleHistoryItem, RuleInput } from '@/api/types'
import { fmtDayLong, fmtDayWithRel, fmtTime } from '@/lib/date'
import { DAY_CHIPS, ICONS, PRIORITIES, TEMPLATES, TIME_CHIPS, WEEKDAY_CHIPS, dueLabel } from '@/lib/reminders'
import { addDays, firstDueFrom, firstDueOn, nextDueAfter, startOfDay, ymd } from '@/lib/schedule'
import { useRemindersStore } from '@/stores/reminders'
import { useFarmStore } from '@/stores/farm'

// ════════════════════════════════════════════════════════════════════
//  ตั้งค่าเตือน 1 เรื่อง (สร้างใหม่ / แก้) — ใช้ปุ่มชิปทั้งหมด ไม่ต้องพิมพ์ (ข้อ 4.4.1)
//  เปิดจากการ์ดงาน (เฟือง ⚙) ได้ด้วย → มีปุ่ม "ทำไปแล้วเมื่อวาน" / "ข้ามรอบนี้" ของรอบนั้น
//  เรื่องเริ่มต้น 🔒: แก้ชื่อ/ลบไม่ได้ · ให้อาหาร = ตามแผน (P4) · เช็คปู = ปรับแค่จำนวนวัน
// ════════════════════════════════════════════════════════════════════

const visible = defineModel<boolean>('visible', { required: true })
const props = defineProps<{ rule: ReminderRule | null; systemId: number | null; task?: ReminderTask | null }>()
const emit = defineEmits<{ saved: [] }>()

const toast = useToast()
const reminders = useRemindersStore()
const farm = useFarmStore()

type Repeat = NonNullable<RuleInput['repeat']>
const step = ref<'template' | 'form'>('form')
const title = ref('')
const icon = ref('🔔')
const priority = ref<Priority>('MEDIUM')
const repeat = ref<Repeat>('EVERY_DAYS')
const everyDays = ref(3)
const weekdays = ref<number[]>([])
const timeOfDay = ref('08:00')
const active = ref(true)
const startDate = ref<Date | null>(null)
const pickStart = ref(false)
const saving = ref(false)
const history = ref<RuleHistoryItem[]>([])

const isEdit = computed(() => !!props.rule)
const locked = computed(() => !!props.rule?.locked)
const kind = computed(() => props.rule?.kind ?? 'CUSTOM')
const isFeeding = computed(() => kind.value === 'FEEDING')
const isCrab = computed(() => kind.value === 'CRAB_CHECK')
const today = startOfDay(new Date())

watch(visible, (v) => {
  if (!v) return
  const r = props.rule
  history.value = []
  pickStart.value = false
  startDate.value = null
  if (r) {
    step.value = 'form'
    title.value = r.title
    icon.value = r.icon
    priority.value = r.priority
    repeat.value = r.repeat === 'FEEDING_PLAN' ? 'EVERY_DAYS' : r.repeat
    everyDays.value = r.everyDays ?? 3
    weekdays.value = [...r.weekdays]
    timeOfDay.value = r.timeOfDay
    active.value = r.active
    if (r.repeat === 'ONCE' && r.nextDueAt) startDate.value = startOfDay(new Date(r.nextDueAt))
    api.reminders
      .history(r.id)
      .then((h) => (history.value = h))
      .catch(() => undefined)
  } else {
    step.value = 'template'
    title.value = ''
    icon.value = '🔔'
    priority.value = 'MEDIUM'
    repeat.value = 'EVERY_DAYS'
    everyDays.value = 3
    weekdays.value = []
    timeOfDay.value = '08:00'
    active.value = true
  }
})

function useTemplate(t: (typeof TEMPLATES)[number]) {
  title.value = t.title
  icon.value = t.icon
  priority.value = t.priority
  repeat.value = t.repeat
  everyDays.value = t.everyDays ?? 3
  if (t.repeat === 'ONCE') {
    pickStart.value = true
    startDate.value = addDays(today, 1)
  }
  step.value = 'form'
}

function startPick() {
  pickStart.value = true
  startDate.value = startDate.value ?? today
}

function toggleDay(d: number) {
  weekdays.value = weekdays.value.includes(d) ? weekdays.value.filter((x) => x !== d) : [...weekdays.value, d]
}
const stepDays = (n: number) => (everyDays.value = Math.min(365, Math.max(1, everyDays.value + n)))

const repeatOptions = computed(() => [
  { label: 'ทุกกี่วัน', value: 'EVERY_DAYS' },
  { label: 'เลือกวัน', value: 'WEEKDAYS' },
  ...(locked.value ? [] : [{ label: 'ครั้งเดียว', value: 'ONCE' }]),
])

const sched = computed(() => ({ repeat: repeat.value, everyDays: everyDays.value, weekdays: weekdays.value, timeOfDay: timeOfDay.value }))
const schedChanged = computed(() => {
  const r = props.rule
  if (!r) return true
  return (
    r.repeat !== repeat.value ||
    (repeat.value === 'EVERY_DAYS' && r.everyDays !== everyDays.value) ||
    (repeat.value === 'WEEKDAYS' && [...r.weekdays].sort().join() !== [...weekdays.value].sort().join()) ||
    r.timeOfDay !== timeOfDay.value ||
    (repeat.value === 'ONCE' && !!startDate.value && ymd(startDate.value) !== (r.nextDueAt ? ymd(new Date(r.nextDueAt)) : '')) ||
    (pickStart.value && !!startDate.value)
  )
})

/** พรีวิว "เตือนครั้งแรก/รอบถัดไป" — คิดแบบเดียวกับ backend */
const preview = computed<Date | null>(() => {
  if (isFeeding.value || isCrab.value || !active.value) return null
  const r = props.rule
  const now = new Date()
  if (repeat.value === 'ONCE' || (pickStart.value && startDate.value)) return startDate.value ? firstDueOn(sched.value, startDate.value) : null
  if (r && !schedChanged.value && r.active) return r.nextDueAt ? new Date(r.nextDueAt) : null
  if (r?.lastDoneAt && r.active) return nextDueAfter(sched.value, new Date(r.lastDoneAt))
  return firstDueFrom(sched.value, now)
})

const problem = computed(() => {
  if (!locked.value && !title.value.trim()) return 'ตั้งชื่อเรื่องด้วย'
  if (!isFeeding.value && !isCrab.value) {
    if (repeat.value === 'WEEKDAYS' && !weekdays.value.length) return 'เลือกวันอย่างน้อย 1 วัน'
    if (repeat.value === 'ONCE' && !startDate.value) return 'เลือกวันที่จะให้เตือน'
  }
  return null
})

async function save() {
  if (problem.value) return
  saving.value = true
  try {
    const startYmd = startDate.value && (repeat.value === 'ONCE' || pickStart.value) ? ymd(startDate.value) : undefined
    if (!props.rule) {
      await api.reminders.createRule({
        systemId: props.systemId!,
        title: title.value.trim(),
        icon: icon.value,
        priority: priority.value,
        repeat: repeat.value,
        everyDays: repeat.value === 'EVERY_DAYS' ? everyDays.value : null,
        weekdays: repeat.value === 'WEEKDAYS' ? weekdays.value : [],
        timeOfDay: timeOfDay.value,
        startDate: startYmd ?? null,
      })
      toast.add({ severity: 'success', summary: `เพิ่ม "${title.value.trim()}" แล้ว`, life: 2500 })
    } else {
      const r = props.rule
      const patch: RuleInput = { priority: priority.value, active: active.value }
      if (!locked.value) {
        patch.title = title.value.trim()
        patch.icon = icon.value
      }
      if (isCrab.value) {
        if (r.everyDays !== everyDays.value) patch.everyDays = everyDays.value
      } else if (!isFeeding.value && schedChanged.value) {
        patch.repeat = repeat.value
        patch.everyDays = repeat.value === 'EVERY_DAYS' ? everyDays.value : null
        patch.weekdays = repeat.value === 'WEEKDAYS' ? weekdays.value : []
        patch.timeOfDay = timeOfDay.value
        if (startYmd) patch.startDate = startYmd
      }
      await api.reminders.updateRule(r.id, patch)
      // รอบเช็คปูเปลี่ยน → ⚠ ถึงรอบบนผังกล่องต้องวาดใหม่
      if (isCrab.value && farm.current?.id === r.systemId) void farm.loadGrid()
      toast.add({ severity: 'success', summary: 'บันทึกแล้ว', life: 2000 })
    }
    visible.value = false
    emit('saved')
    await reminders.afterChange()
  } catch (e) {
    toast.add({ severity: 'error', summary: errorMessage(e), life: 4000 })
  } finally {
    saving.value = false
  }
}

async function remove() {
  if (!props.rule) return
  saving.value = true
  try {
    await api.reminders.removeRule(props.rule.id)
    toast.add({ severity: 'success', summary: `ลบ "${props.rule.title}" แล้ว`, life: 2500 })
    visible.value = false
    emit('saved')
    await reminders.afterChange()
  } catch (e) {
    toast.add({ severity: 'error', summary: errorMessage(e), life: 4000 })
  } finally {
    saving.value = false
  }
}

// ── รอบนี้ (เปิดจากการ์ดงาน) ──
const taskDue = computed(() => (props.task ? dueLabel(props.task) : null))
async function taskAction(kind: 'yesterday' | 'skip') {
  if (!props.task) return
  saving.value = true
  try {
    if (kind === 'skip') await reminders.skip(props.task)
    else {
      const y = addDays(new Date(), -1)
      y.setHours(18, 0, 0, 0)
      await reminders.done(props.task, y.toISOString())
    }
    toast.add({ severity: 'success', summary: kind === 'skip' ? 'ข้ามรอบนี้แล้ว' : 'บันทึกว่าทำไปเมื่อวานแล้ว', life: 2500 })
    visible.value = false
    emit('saved')
  } catch (e) {
    toast.add({ severity: 'error', summary: errorMessage(e), life: 4000 })
  } finally {
    saving.value = false
  }
}

// ── ประวัติ ──
const dots = computed(() => [...history.value].slice(0, 12).reverse())
const dotClass = (h: RuleHistoryItem) => (h.status === 'SKIPPED' ? 'is-skip' : h.lateDays > 0 ? 'is-late' : 'is-ok')
const histText = (h: RuleHistoryItem) => {
  if (h.status === 'SKIPPED') return `ข้าม (รอบ${fmtDayLong(h.dueAt)})`
  const when = `ทำเมื่อ ${fmtDayLong(h.doneAt)}`
  if (h.closedBy === 'AUTO') return `${when} (ระบบปิดให้)`
  return h.lateDays > 0 ? `${when} (ช้า ${h.lateDays} วัน)` : `${when} (ตรงเวลา)`
}

const header = computed(() => (isEdit.value ? 'ตั้งค่าเตือน' : step.value === 'template' ? 'เตือนเรื่องอะไร?' : 'เตือนเรื่องใหม่'))
</script>

<template>
  <Dialog
    v-model:visible="visible"
    modal
    :header="header"
    :style="{ width: '36rem' }"
    :breakpoints="{ '640px': '100vw' }"
    position="bottom"
    :dismissable-mask="!saving"
    class="fd-rule-sheet"
  >
    <!-- สร้างใหม่: เลือกแบบสำเร็จรูปก่อน -->
    <div v-if="step === 'template'" class="fd-templates">
      <button v-for="t in TEMPLATES" :key="t.label ?? t.title" type="button" class="fd-template" @click="useTemplate(t)">
        <span class="text-3xl" aria-hidden="true">{{ t.icon }}</span>
        <span>{{ t.label ?? t.title }}</span>
      </button>
    </div>

    <div v-else class="flex flex-col gap-5">
      <!-- รอบนี้ (เปิดจากการ์ดงาน) -->
      <div v-if="task && taskDue" class="fd-this-round">
        <div class="font-semibold">รอบนี้ · <span :class="`fd-due-${taskDue.tone}`">{{ taskDue.text }}</span></div>
        <div class="flex flex-wrap gap-2">
          <Button v-if="task.canComplete" label="ทำไปแล้วเมื่อวาน" icon="pi pi-history" severity="secondary" outlined :disabled="saving" @click="taskAction('yesterday')" />
          <Button label="ข้ามรอบนี้" icon="pi pi-forward" severity="secondary" outlined :disabled="saving" @click="taskAction('skip')" />
        </div>
      </div>

      <!-- ชื่อเรื่อง -->
      <div v-if="locked" class="flex items-center gap-3">
        <span class="text-4xl" aria-hidden="true">{{ icon }}</span>
        <div class="flex-1">
          <div class="text-xl font-semibold">{{ title }}</div>
          <div class="text-sm text-muted-color"><i class="pi pi-lock text-xs" /> เรื่องเริ่มต้น — ปิดได้ แต่ลบไม่ได้</div>
        </div>
      </div>
      <div v-else class="flex flex-col gap-2">
        <label class="fd-label" for="rule-title">ชื่อเรื่อง</label>
        <InputText id="rule-title" v-model="title" maxlength="60" placeholder="เช่น ล้างกรองหยาบ" class="w-full text-lg" />
        <div class="fd-icons">
          <button v-for="i in ICONS" :key="i" type="button" class="fd-icon-chip" :class="{ 'is-on': icon === i }" @click="icon = i">{{ i }}</button>
        </div>
      </div>

      <label class="fd-switch-row">
        <ToggleSwitch v-model="active" />
        <span class="text-lg">{{ active ? 'เปิดเตือนเรื่องนี้' : 'ปิดอยู่ (ไม่เตือน)' }}</span>
      </label>

      <template v-if="active">
        <!-- บ่อยแค่ไหน -->
        <div v-if="isFeeding" class="fd-info">
          <i class="pi pi-info-circle" />
          <span>เตือนตอนถึงเวลาให้อาหารตามแผน · ปิดเองเมื่อกด "ให้อาหารแล้ว" — ตั้งวัน/เวลา/อาหารได้ที่เมนู <router-link to="/feed">อาหารปู</router-link></span>
        </div>

        <div v-else-if="isCrab" class="flex flex-col gap-2">
          <div class="fd-label">เช็คเนื้อ/ไข่ปูแต่ละตัวทุก</div>
          <div class="fd-stepper">
            <Button icon="pi pi-minus" severity="secondary" aria-label="ลด" @click="stepDays(-1)" />
            <span class="fd-stepper-value">{{ everyDays }} <small>วัน</small></span>
            <Button icon="pi pi-plus" severity="secondary" aria-label="เพิ่ม" @click="stepDays(1)" />
          </div>
          <div class="fd-chips">
            <button v-for="d in [7, 14, 21, 30]" :key="d" type="button" class="fd-chip" :class="{ 'is-on': everyDays === d }" @click="everyDays = d">{{ d }} วัน</button>
          </div>
          <p class="text-sm text-muted-color m-0">ปูที่ไม่ได้เช็คครบรอบจะขึ้น ⚠ ที่กล่อง และขึ้นงานในหน้าวันนี้</p>
        </div>

        <div v-else class="flex flex-col gap-3">
          <div class="fd-label">บ่อยแค่ไหน</div>
          <SelectButton v-model="repeat" :options="repeatOptions" option-label="label" option-value="value" :allow-empty="false" class="fd-select-full" />

          <template v-if="repeat === 'EVERY_DAYS'">
            <div class="fd-stepper">
              <Button icon="pi pi-minus" severity="secondary" aria-label="ลด" @click="stepDays(-1)" />
              <span class="fd-stepper-value">{{ everyDays === 1 ? 'ทุกวัน' : `ทุก ${everyDays} วัน` }}</span>
              <Button icon="pi pi-plus" severity="secondary" aria-label="เพิ่ม" @click="stepDays(1)" />
            </div>
            <div class="fd-chips">
              <button v-for="d in DAY_CHIPS" :key="d" type="button" class="fd-chip" :class="{ 'is-on': everyDays === d }" @click="everyDays = d">
                {{ d === 1 ? 'ทุกวัน' : `${d} วัน` }}
              </button>
            </div>
          </template>

          <div v-else-if="repeat === 'WEEKDAYS'" class="fd-chips fd-chips-days">
            <button v-for="d in WEEKDAY_CHIPS" :key="d.value" type="button" class="fd-chip" :class="{ 'is-on': weekdays.includes(d.value) }" @click="toggleDay(d.value)">
              {{ d.label }}
            </button>
          </div>

          <div v-else class="flex flex-col gap-2">
            <DatePicker v-model="startDate" :min-date="today" date-format="d/m/yy" show-icon class="w-full" placeholder="เลือกวัน" />
          </div>

          <div class="fd-label">เวลา</div>
          <div class="fd-chips">
            <button v-for="t in TIME_CHIPS" :key="t" type="button" class="fd-chip" :class="{ 'is-on': timeOfDay === t }" @click="timeOfDay = t">{{ t }}</button>
            <input v-model="timeOfDay" type="time" class="p-inputtext fd-time-input" aria-label="เวลาอื่น" />
          </div>

          <div v-if="preview" class="fd-preview">
            <i class="pi pi-calendar" />
            <span>{{ isEdit ? 'รอบถัดไป' : 'เตือนครั้งแรก' }}: <b>{{ fmtDayWithRel(preview) }}</b> · {{ fmtTime(preview) }}</span>
          </div>
          <div v-if="repeat !== 'ONCE'">
            <button v-if="!pickStart" type="button" class="fd-link" @click="startPick">เปลี่ยนวันเริ่ม</button>
            <DatePicker v-else v-model="startDate" :min-date="today" date-format="d/m/yy" show-icon class="w-full" placeholder="เริ่มวัน" />
          </div>
        </div>

        <!-- ความสำคัญ -->
        <div class="flex flex-col gap-2">
          <div class="fd-label">สำคัญแค่ไหน</div>
          <div class="fd-prio">
            <button
              v-for="p in PRIORITIES"
              :key="p.value"
              type="button"
              class="fd-prio-btn"
              :class="{ 'is-on': priority === p.value }"
              :style="{ '--prio': p.color }"
              @click="priority = p.value"
            >
              <span class="text-xl">{{ p.emoji }} {{ p.label }}</span>
              <small>{{ p.hint }}</small>
            </button>
          </div>
        </div>
      </template>

      <!-- ประวัติ -->
      <div v-if="history.length" class="flex flex-col gap-2">
        <div class="fd-label">ที่ผ่านมา</div>
        <div class="fd-dots" aria-hidden="true">
          <span v-for="h in dots" :key="h.id" class="fd-dot" :class="dotClass(h)" />
        </div>
        <div class="text-xs text-muted-color">● เขียว = ตรงเวลา · ● ส้ม = ช้า · ● เทา = ข้าม</div>
        <ul class="fd-history">
          <li v-for="h in history.slice(0, 5)" :key="h.id">{{ histText(h) }}</li>
        </ul>
      </div>
    </div>

    <template v-if="step === 'form'" #footer>
      <div class="flex w-full items-center gap-2">
        <Button v-if="isEdit && !locked" label="ลบ" icon="pi pi-trash" severity="danger" text :disabled="saving" @click="remove" />
        <span class="flex-1" />
        <Button label="ยกเลิก" severity="secondary" text :disabled="saving" @click="visible = false" />
        <Button :label="problem ?? 'บันทึก'" icon="pi pi-check" :disabled="!!problem" :loading="saving" @click="save" />
      </div>
    </template>
  </Dialog>
</template>

<style scoped lang="scss">
.fd-templates {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(9rem, 1fr));
  gap: 0.6rem;
}

.fd-template {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 0.4rem;
  padding: 1rem 0.5rem;
  border-radius: 1rem;
  border: 2px solid var(--surface-border);
  background: transparent;
  color: inherit;
  font: inherit;
  font-size: 1.05rem;
  cursor: pointer;

  &:hover {
    border-color: var(--p-primary-color);
  }
}

.fd-label {
  font-weight: 600;
  font-size: 1.05rem;
}

.fd-this-round {
  display: flex;
  flex-direction: column;
  gap: 0.6rem;
  padding: 0.85rem 1rem;
  border-radius: 0.9rem;
  background: color-mix(in srgb, var(--p-primary-500) 10%, transparent);
}

.fd-switch-row {
  display: flex;
  align-items: center;
  gap: 0.75rem;
  cursor: pointer;
}

.fd-info,
.fd-preview {
  display: flex;
  gap: 0.6rem;
  align-items: flex-start;
  padding: 0.75rem 0.9rem;
  border-radius: 0.75rem;
  background: var(--surface-ground, rgba(127, 127, 127, 0.08));
  .pi {
    margin-top: 0.2rem;
    color: var(--p-primary-color);
  }
}

.fd-stepper {
  display: flex;
  align-items: center;
  gap: 0.75rem;

  :deep(.p-button) {
    width: 3.25rem;
    height: 3.25rem;
  }
}
.fd-stepper-value {
  flex: 1;
  text-align: center;
  font-size: 1.5rem;
  font-weight: 600;

  small {
    font-size: 1rem;
    font-weight: 400;
  }
}

.fd-chips {
  display: flex;
  flex-wrap: wrap;
  gap: 0.45rem;
}
.fd-chips-days .fd-chip {
  min-width: 3.1rem;
}

.fd-chip {
  min-height: 2.75rem;
  padding: 0 0.9rem;
  border-radius: 999px;
  border: 2px solid var(--surface-border);
  background: transparent;
  color: inherit;
  font: inherit;
  cursor: pointer;

  &.is-on {
    border-color: var(--p-primary-color);
    background: color-mix(in srgb, var(--p-primary-500) 16%, transparent);
    font-weight: 600;
  }
}

.fd-time-input {
  width: 8rem;
  min-height: 2.75rem;
}

.fd-icons {
  display: flex;
  flex-wrap: wrap;
  gap: 0.35rem;
}
.fd-icon-chip {
  width: 2.75rem;
  height: 2.75rem;
  border-radius: 0.75rem;
  border: 2px solid transparent;
  background: var(--surface-ground, rgba(127, 127, 127, 0.08));
  font-size: 1.35rem;
  cursor: pointer;

  &.is-on {
    border-color: var(--p-primary-color);
  }
}

.fd-select-full {
  display: flex;
  :deep(.p-togglebutton) {
    flex: 1;
    min-height: 2.75rem;
  }
}

.fd-prio {
  display: grid;
  grid-template-columns: repeat(3, 1fr);
  gap: 0.5rem;

  @media (max-width: 420px) {
    grid-template-columns: 1fr;
  }
}
.fd-prio-btn {
  display: flex;
  flex-direction: column;
  align-items: flex-start;
  gap: 0.2rem;
  padding: 0.7rem 0.8rem;
  border-radius: 0.9rem;
  border: 2px solid var(--surface-border);
  background: transparent;
  color: inherit;
  font: inherit;
  text-align: left;
  cursor: pointer;

  small {
    color: var(--text-color-secondary);
    line-height: 1.3;
  }

  &.is-on {
    border-color: var(--prio);
    background: color-mix(in srgb, var(--prio) 14%, transparent);
  }
}

.fd-dots {
  display: flex;
  flex-wrap: wrap;
  gap: 0.4rem;
}
.fd-dot {
  width: 1.1rem;
  height: 1.1rem;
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
}

.fd-history {
  margin: 0;
  padding-left: 1.2rem;
  color: var(--text-color-secondary);
  li {
    margin: 0.15rem 0;
  }
}

.fd-link {
  border: 0;
  background: none;
  padding: 0.25rem 0;
  color: var(--p-primary-color);
  font: inherit;
  text-decoration: underline;
  cursor: pointer;
}

.fd-due-late {
  color: #ef4444;
}
.fd-due-now {
  color: var(--p-primary-color);
}
</style>
