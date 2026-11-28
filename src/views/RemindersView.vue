<script setup lang="ts">
import { computed, onMounted, ref, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { useToast } from 'primevue/usetoast'
import { api, errorMessage } from '@/api'
import type { ReminderRule, ReminderTask, UpcomingItem } from '@/api/types'
import TaskCard from '@/components/reminders/TaskCard.vue'
import RuleSheet from '@/components/reminders/RuleSheet.vue'
import ReminderCalendar from '@/components/reminders/ReminderCalendar.vue'
import { dayOffset, fmtDayLong, fmtTime } from '@/lib/date'
import { PRIORITIES, priorityOf, scheduleLine } from '@/lib/reminders'
import { useAuthStore } from '@/stores/auth'
import { useFarmStore } from '@/stores/farm'
import { useRemindersStore } from '@/stores/reminders'

// ════════════════════════════════════════════════════════════════════
//  แจ้งเตือน (P3 · ข้อ 4.4, 4.5) — หน้าเดียว 3 แท็บ: วันนี้ · ปฏิทิน · ตั้งค่าเตือน
//  "วันนี้" รวมทุกระบบปู · "ปฏิทิน"/"ตั้งค่าเตือน" ใช้ระบบที่เลือกบนแถบบน
// ════════════════════════════════════════════════════════════════════

type TabKey = 'today' | 'calendar' | 'settings'
const route = useRoute()
const router = useRouter()
const toast = useToast()
const auth = useAuthStore()
const farm = useFarmStore()
const reminders = useRemindersStore()

const tab = ref<TabKey>((['today', 'calendar', 'settings'] as const).find((t) => t === route.query.tab) ?? 'today')
watch(tab, (t) => router.replace({ query: t === 'today' ? {} : { tab: t } }))

onMounted(async () => {
  void reminders.load(true)
  await farm.ensureLoaded()
})

// ── วันนี้ ──
const groups = computed(() =>
  PRIORITIES.map((p) => ({ ...p, tasks: reminders.tasks.filter((t) => t.priority === p.value) })).filter((g) => g.tasks.length),
)
const urgentCount = computed(() => reminders.urgent.length)
const showSystem = computed(() => farm.systems.length > 1)

async function onDone(t: ReminderTask) {
  try {
    await reminders.done(t)
    toast.add({ severity: 'success', summary: `✓ ${t.title}`, detail: 'บันทึกว่าทำแล้ว', life: 2500 })
  } catch (e) {
    toast.add({ severity: 'error', summary: errorMessage(e), life: 4000 })
  }
}

function onAction(t: ReminderTask, to: string) {
  if (t.systemId && farm.current?.id !== t.systemId) farm.select(t.systemId)
  const url = t.kind === 'LOT_COST' && t.refId ? `${to}&lot=${t.refId}` : to
  router.push(url)
}

const upcomingBusy = ref<number | null>(null)
async function doEarly(u: UpcomingItem) {
  upcomingBusy.value = u.ruleId
  try {
    await reminders.doNow(u.ruleId)
    toast.add({ severity: 'success', summary: `✓ ${u.title}`, detail: 'บันทึกว่าทำแล้ว รอบถัดไปนับจากวันนี้', life: 3000 })
  } catch (e) {
    toast.add({ severity: 'error', summary: errorMessage(e), life: 4000 })
  } finally {
    upcomingBusy.value = null
  }
}

// ── ตั้งค่าเตือน (ระบบที่เลือกบนแถบบน) ──
const rules = ref<ReminderRule[]>([])
const rulesLoading = ref(false)
async function loadRules() {
  const id = farm.current?.id
  if (!id) {
    rules.value = []
    return
  }
  rulesLoading.value = true
  try {
    rules.value = await api.reminders.rules(id)
  } catch (e) {
    toast.add({ severity: 'error', summary: errorMessage(e), life: 4000 })
  } finally {
    rulesLoading.value = false
  }
}
watch(
  [tab, () => farm.current?.id],
  ([t]) => {
    if (t === 'settings') void loadRules()
  },
  { immediate: true },
)

async function toggle(r: ReminderRule, active: boolean) {
  // เตือนครั้งเดียวที่ทำไปแล้ว → ต้องเลือกวันใหม่ก่อนเปิด
  if (active && r.repeat === 'ONCE') return openRule(r)
  const prev = r.active
  r.active = active
  try {
    Object.assign(r, await api.reminders.updateRule(r.id, { active }))
    if (r.kind === 'CRAB_CHECK' && farm.current?.id === r.systemId) void farm.loadGrid()
    void reminders.afterChange()
  } catch (e) {
    r.active = prev
    toast.add({ severity: 'error', summary: errorMessage(e), life: 4000 })
  }
}

// ── หน้าต่างตั้งค่า 1 เรื่อง ──
const sheetOpen = ref(false)
const sheetRule = ref<ReminderRule | null>(null)
const sheetTask = ref<ReminderTask | null>(null)
const sheetSystemId = ref<number | null>(null)

function openRule(r: ReminderRule | null, task: ReminderTask | null = null) {
  sheetRule.value = r
  sheetTask.value = task
  sheetSystemId.value = r?.systemId ?? farm.current?.id ?? null
  sheetOpen.value = true
}

/** เฟือง ⚙ บนการ์ดงาน → เปิดตั้งค่าเรื่องนั้นได้เลยโดยไม่ต้องสลับแท็บ */
async function onSettings(t: ReminderTask) {
  if (!t.ruleId || !t.systemId) return
  try {
    const list = await api.reminders.rules(t.systemId)
    const r = list.find((x) => x.id === t.ruleId)
    if (r) openRule(r, t)
  } catch (e) {
    toast.add({ severity: 'error', summary: errorMessage(e), life: 4000 })
  }
}

function onSaved() {
  if (tab.value === 'settings') void loadRules()
}

const emailLine = computed(() => {
  const m = auth.me
  if (!m?.notifyEmail) return null
  if (!m.emailHours?.length) return 'ไม่ส่งอีเมลตามเวลา'
  return `${m.emailHours.map((h) => String(h).padStart(2, '0')).join(' · ')} น.`
})
</script>

<template>
  <div class="flex flex-col gap-4">
    <div class="card fd-section">
      <h1 class="page-title">แจ้งเตือน</h1>
      <p class="page-sub">งานที่ต้องทำในฟาร์ม · ทำเสร็จแล้วกดบอก ระบบจะนับรอบถัดไปให้เอง</p>
    </div>

    <Tabs v-model:value="tab" class="fd-tabs" data-tour="reminders-tabs">
      <TabList>
        <Tab value="today">
          <span class="fd-tab">วันนี้<Badge v-if="reminders.dueCount" :value="reminders.dueCount" :severity="urgentCount ? 'danger' : 'warn'" /></span>
        </Tab>
        <Tab value="calendar"><span class="fd-tab">ปฏิทิน</span></Tab>
        <Tab value="settings"><span class="fd-tab">ตั้งค่าเตือน</span></Tab>
      </TabList>

      <TabPanels>
        <!-- ── วันนี้ ── -->
        <TabPanel value="today">
          <div v-if="!reminders.loaded" class="flex flex-col gap-3">
            <Skeleton v-for="i in 3" :key="i" height="7rem" border-radius="1rem" />
          </div>

          <div v-else-if="farm.loaded && !farm.systems.length" class="fd-empty">
            <span class="text-5xl" aria-hidden="true">🦀</span>
            <p class="text-lg m-0">ยังไม่มีระบบปู สร้างระบบปูก่อน แล้วระบบจะตั้งแจ้งเตือนพื้นฐานให้ 6 เรื่อง</p>
            <Button label="สร้างระบบปู" icon="pi pi-plus" @click="farm.openSystemDialog()" />
          </div>

          <div v-else class="flex flex-col gap-5">
            <div v-if="!reminders.tasks.length" class="fd-empty">
              <span class="text-5xl" aria-hidden="true">✅</span>
              <p class="text-xl font-semibold m-0">วันนี้ไม่มีงานค้าง</p>
            </div>

            <section v-for="g in groups" :key="g.value" class="flex flex-col gap-3">
              <h2 class="fd-group" :style="{ color: g.color }">{{ g.emoji }} {{ g.label }} <span class="text-muted-color">({{ g.tasks.length }})</span></h2>
              <TaskCard v-for="t in g.tasks" :key="t.id" :task="t" :show-system="showSystem" @done="onDone" @action="onAction" @settings="onSettings" />
            </section>

            <section v-if="reminders.upcoming.length" class="flex flex-col gap-2">
              <h2 class="fd-group text-muted-color">เร็วๆ นี้</h2>
              <div v-for="u in reminders.upcoming" :key="u.ruleId" class="fd-upcoming">
                <!-- "อีกกี่วัน" เป็นป้ายใหญ่ด้านซ้าย กวาดตาแล้วเห็นทันที (เดิมเป็นวงเล็บตัวเล็กท้ายวันที่) -->
                <span class="fd-when" :class="{ 'is-soon': dayOffset(u.dueAt) === 1 }">
                  <b v-if="dayOffset(u.dueAt) === 1" class="is-word">พรุ่งนี้</b>
                  <template v-else>
                    <small>อีก</small>
                    <b>{{ dayOffset(u.dueAt) }}</b>
                    <small>วัน</small>
                  </template>
                </span>
                <span class="text-2xl" aria-hidden="true">{{ u.icon }}</span>
                <div class="flex-1 min-w-0">
                  <div class="font-semibold">{{ u.title }}</div>
                  <div class="text-sm text-muted-color">
                    {{ fmtDayLong(u.dueAt) }} · {{ fmtTime(u.dueAt) }}<template v-if="showSystem"> · {{ u.systemName }}</template>
                  </div>
                </div>
                <Button label="ทำแล้ว" icon="pi pi-check" size="small" severity="secondary" outlined :loading="upcomingBusy === u.ruleId" @click="doEarly(u)" />
              </div>
            </section>
          </div>
        </TabPanel>

        <!-- ── ปฏิทิน ── -->
        <TabPanel value="calendar">
          <p v-if="farm.current && showSystem" class="text-muted-color mt-0">ระบบ: {{ farm.current.name }} (เปลี่ยนได้ที่แถบบน)</p>
          <ReminderCalendar v-if="tab === 'calendar'" :system-id="farm.current?.id ?? null" />
        </TabPanel>

        <!-- ── ตั้งค่าเตือน ── -->
        <TabPanel value="settings">
          <div v-if="!farm.current" class="fd-empty">
            <p class="text-lg m-0">ยังไม่มีระบบปู</p>
            <Button label="สร้างระบบปู" icon="pi pi-plus" @click="farm.openSystemDialog()" />
          </div>
          <div v-else class="flex flex-col gap-3">
            <p v-if="showSystem" class="text-muted-color m-0">ระบบ: <b>{{ farm.current.name }}</b> (เปลี่ยนได้ที่แถบบน)</p>

            <div v-if="rulesLoading && !rules.length" class="flex flex-col gap-2">
              <Skeleton v-for="i in 6" :key="i" height="4.5rem" border-radius="1rem" />
            </div>
            <div
              v-for="r in rules"
              :key="r.id"
              class="fd-rule"
              :class="{ 'is-off': !r.active }"
              role="button"
              tabindex="0"
              @click="openRule(r)"
              @keydown.enter="openRule(r)"
            >
              <span class="fd-rule-icon" aria-hidden="true">{{ r.icon }}</span>
              <div class="flex-1 min-w-0">
                <div class="fd-rule-title">
                  {{ r.title }}
                  <i v-if="r.locked" class="pi pi-lock text-xs text-muted-color" title="เรื่องเริ่มต้น" />
                </div>
                <div class="text-sm text-muted-color">
                  <span class="fd-prio-dot" :style="{ background: priorityOf(r.priority).color }" />
                  {{ priorityOf(r.priority).label }} · {{ r.active ? scheduleLine(r) : 'ปิดอยู่' }}
                </div>
              </div>
              <span @click.stop>
                <ToggleSwitch :model-value="r.active" :aria-label="`เปิด/ปิด ${r.title}`" @update:model-value="(v: boolean) => toggle(r, v)" />
              </span>
            </div>

            <Button label="เตือนเรื่องใหม่" icon="pi pi-plus" class="fd-add" @click="openRule(null)" />

            <div class="fd-email-line">
              <i class="pi pi-envelope" />
              <span v-if="emailLine">อีเมลสรุปงานค้าง: <b>{{ emailLine }}</b></span>
              <span v-else>ยังไม่ได้ใส่อีเมลรับแจ้งเตือน</span>
              <router-link to="/profile" class="ml-auto">{{ emailLine ? 'เปลี่ยน' : 'ใส่อีเมล' }}</router-link>
            </div>
          </div>
        </TabPanel>
      </TabPanels>
    </Tabs>

    <RuleSheet v-model:visible="sheetOpen" :rule="sheetRule" :system-id="sheetSystemId" :task="sheetTask" @saved="onSaved" />
  </div>
</template>

<style scoped lang="scss">
.fd-section {
  margin-bottom: 0;
}

.fd-tabs {
  :deep(.p-tablist-tab-list) {
    background: transparent;
  }
  :deep(.p-tab) {
    flex: 1;
    justify-content: center;
    padding: 0.9rem 0.5rem;
    font-size: 1.1rem;
  }
  :deep(.p-tabpanels) {
    background: transparent;
    padding: 1rem 0 0;
  }
}

.fd-tab {
  display: inline-flex;
  align-items: center;
  gap: 0.45rem;
  white-space: nowrap;
}

.fd-group {
  margin: 0;
  font-size: 1.15rem;
  font-weight: 600;
}

.fd-empty {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 0.75rem;
  padding: 2rem 1rem;
  text-align: center;
  border-radius: 1rem;
  background: var(--surface-card);
}

.fd-when {
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  min-width: 3.6rem;
  padding: 0.3rem 0.4rem;
  border-radius: 0.7rem;
  line-height: 1.1;
  background: color-mix(in srgb, var(--p-primary-500) 16%, transparent);
  color: var(--p-primary-color);

  b {
    font-size: 1.45rem;
    &.is-word {
      font-size: 1rem;
    }
  }
  small {
    font-size: 0.72rem;
    font-weight: 600;
  }
  &.is-soon {
    background: rgba(245, 158, 11, 0.2);
    color: #b45309;
  }
}
:global(.app-dark .fd-when.is-soon) {
  color: #fcd34d;
}

.fd-upcoming {
  display: flex;
  align-items: center;
  gap: 0.75rem;
  padding: 0.7rem 0.9rem;
  border-radius: 0.9rem;
  background: var(--surface-card);
  border: 1px solid var(--surface-border);
}

.fd-rule {
  display: flex;
  align-items: center;
  gap: 0.8rem;
  padding: 0.85rem 1rem;
  border-radius: 1rem;
  background: var(--surface-card);
  border: 1px solid var(--surface-border);
  cursor: pointer;

  &.is-off {
    opacity: 0.6;
  }
}
.fd-rule-icon {
  font-size: 1.8rem;
  width: 2.5rem;
  text-align: center;
}
.fd-rule-title {
  font-size: 1.1rem;
  font-weight: 600;
  display: flex;
  align-items: center;
  gap: 0.4rem;
}
.fd-prio-dot {
  display: inline-block;
  width: 0.65rem;
  height: 0.65rem;
  border-radius: 999px;
  margin-right: 0.15rem;
}

.fd-add {
  min-height: 3.25rem;
  font-size: 1.1rem;
}

.fd-email-line {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 0.5rem;
  padding: 0.8rem 1rem;
  border-radius: 0.9rem;
  background: var(--surface-card);
  color: var(--text-color-secondary);

  a {
    color: var(--p-primary-color);
  }
}
</style>
