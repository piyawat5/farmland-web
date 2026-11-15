<script setup lang="ts">
import { computed } from 'vue'
import { useRouter } from 'vue-router'
import { useToast } from 'primevue/usetoast'
import { errorMessage } from '@/api'
import type { ReminderTask } from '@/api/types'
import AttentionMark from '@/components/AttentionMark.vue'
import TaskCard from '@/components/reminders/TaskCard.vue'
import { useAuthStore } from '@/stores/auth'
import { useAttentionStore } from '@/stores/attention'
import { useFarmStore } from '@/stores/farm'
import { useRemindersStore } from '@/stores/reminders'
import { fmtDayLong } from '@/lib/date'

// ════════════════════════════════════════════════════════════════════
//  หน้าแรก (P1) — รายการ "เริ่มต้นใช้งาน" + ปุ่มใหญ่ไปแต่ละเมนู
//  P7 จะเปลี่ยนเป็นหน้าแรกแบบเลือกการ์ดได้ (งานวันนี้ / น้ำ / ปูพร้อมขาย / กำไร ...)
// ════════════════════════════════════════════════════════════════════

const auth = useAuthStore()
const attention = useAttentionStore()
const reminders = useRemindersStore()
const farm = useFarmStore()
const router = useRouter()
const toast = useToast()

// ── งานวันนี้ (P3) — โชว์ 3 งานแรก (ด่วนก่อน) ──
const topTasks = computed(() => reminders.tasks.filter((t) => t.isDue).slice(0, 3))
async function onDone(t: ReminderTask) {
  try {
    await reminders.done(t)
    toast.add({ severity: 'success', summary: `✓ ${t.title}`, life: 2500 })
  } catch (e) {
    toast.add({ severity: 'error', summary: errorMessage(e), life: 4000 })
  }
}
function onAction(t: ReminderTask, to: string) {
  if (t.systemId && farm.current?.id !== t.systemId) farm.select(t.systemId)
  router.push(t.kind === 'LOT_COST' && t.refId ? `${to}&lot=${t.refId}` : to)
}

const hour = new Date().getHours()
const greet = hour < 12 ? 'อรุณสวัสดิ์' : hour < 17 ? 'สวัสดีตอนบ่าย' : 'สวัสดีตอนเย็น'

type Step = { key: string; label: string; done: boolean; to?: string; target?: string; soon?: boolean }

const has = (target: string) => attention.byTarget.has(target)
// ลำดับตามแผน v2 (ข้อ 4): ระบบปู → ค่าน้ำ → แผนให้อาหาร → สต็อกอาหาร → ล็อตแรก → อีเมล
const steps = computed<Step[]>(() => [
  { key: 'account', label: 'สมัครและเปิดใช้งาน', done: true },
  { key: 'system', label: 'สร้างระบบปู', done: !has('crabs-add-system'), to: '/crabs?action=system', target: 'crabs-add-system' },
  { key: 'water', label: 'ตั้งเกณฑ์ค่าน้ำ', done: !has('crabs-add-system') && !has('water-targets'), to: '/water?action=targets', target: 'water-targets' },
  { key: 'feed', label: 'ตั้งแผนให้อาหาร', done: !has('crabs-add-system') && !has('feed-plan'), to: '/feed?action=plan', target: 'feed-plan' },
  { key: 'stock', label: 'ใส่จำนวนอาหารที่มี', done: !has('crabs-add-system') && !has('feed-stock'), to: '/feed', target: 'feed-stock' },
  {
    key: 'lot',
    label: 'รับปูล็อตแรก',
    done: !has('crabs-add-system') && !has('crabs-intake'),
    to: '/crabs?action=intake',
    target: 'crabs-intake',
  },
  { key: 'email', label: 'ใส่อีเมลรับแจ้งเตือน', done: !has('profile-notify-email'), to: '/profile', target: 'profile-notify-email' },
])
/** ขั้นถัดไปที่ทำได้ (ปุ่ม "ทำเลย" โชว์เฉพาะขั้นนี้ ไม่ให้ตาลาย) */
const nextStep = computed(() => steps.value.find((s) => !s.done && !s.soon && (s.key === 'system' || s.key === 'email' || !has('crabs-add-system'))))
const doneCount = computed(() => steps.value.filter((s) => s.done).length)
const progress = computed(() => Math.round((doneCount.value / steps.value.length) * 100))

const tiles = [
  { label: 'กล่องปู', icon: 'pi-th-large', to: '/crabs', color: '#0d9488' },
  { label: 'น้ำ', icon: 'pi-wave-pulse', to: '/water', color: '#0284c7' },
  { label: 'อาหารปู', icon: 'pi-shopping-bag', to: '/feed', color: '#ea580c' },
  { label: 'แจ้งเตือน', icon: 'pi-bell', to: '/reminders', color: '#dc2626' },
  { label: 'บัญชี', icon: 'pi-wallet', to: '/ledger', color: '#16a34a' },
  { label: 'สอนใช้งาน', icon: 'pi-graduation-cap', to: '/learn', color: '#7c3aed' },
]
</script>

<template>
  <div class="flex flex-col gap-4">
    <div class="card fd-hello">
      <div>
        <h1 class="page-title">{{ greet }} {{ auth.displayName }} 👋</h1>
        <p class="page-sub">{{ fmtDayLong(new Date()) }}</p>
      </div>
    </div>

    <!-- งานวันนี้ -->
    <div v-if="reminders.loaded && farm.systems.length" class="card">
      <div class="flex items-center justify-between gap-3 mb-3">
        <h2 class="text-xl font-semibold m-0">งานตอนนี้</h2>
        <router-link to="/reminders" class="fd-more">
          {{ reminders.dueCount > topTasks.length ? `ดูทั้งหมด (${reminders.dueCount})` : 'ดูแจ้งเตือน' }}
          <i class="pi pi-angle-right" />
        </router-link>
      </div>
      <div v-if="topTasks.length" class="flex flex-col gap-3">
        <TaskCard v-for="t in topTasks" :key="t.id" :task="t" compact :show-system="farm.systems.length > 1" @done="onDone" @action="onAction" />
      </div>
      <div v-else class="fd-all-clear"><span class="text-2xl">✅</span> ไม่มีงานค้าง</div>
    </div>

    <div v-if="attention.loaded && doneCount < steps.length" class="card">
      <div class="flex items-center justify-between gap-3 mb-3">
        <h2 class="text-xl font-semibold m-0">เริ่มต้นใช้งาน</h2>
        <span class="text-muted-color">{{ doneCount }}/{{ steps.length }}</span>
      </div>
      <ProgressBar :value="progress" :show-value="false" style="height: 0.75rem" class="mb-4" />
      <ol class="fd-steps">
        <li v-for="(s, i) in steps" :key="s.key" :class="{ 'is-done': s.done, 'is-soon': s.soon }">
          <span class="fd-steps-num">
            <i v-if="s.done" class="pi pi-check" />
            <template v-else>{{ i + 1 }}</template>
          </span>
          <span class="flex-1 text-lg">{{ s.label }}</span>
          <Tag v-if="s.soon" value="เร็วๆ นี้" severity="secondary" />
          <AttentionMark v-else-if="nextStep?.key === s.key && s.target" :k="s.target">
            <Button label="ทำเลย" icon="pi pi-arrow-right" icon-pos="right" @click="$router.push(s.to!)" />
          </AttentionMark>
        </li>
      </ol>
    </div>

    <div class="fd-tiles">
      <router-link v-for="t in tiles" :key="t.to" :to="t.to" class="fd-tile" :style="{ '--tile': t.color }">
        <span class="fd-tile-icon"><i class="pi" :class="t.icon" /></span>
        <span class="text-lg font-medium">{{ t.label }}</span>
      </router-link>
    </div>
  </div>
</template>

<style scoped lang="scss">
.card {
  margin-bottom: 0;
}

.fd-steps {
  list-style: none;
  margin: 0;
  padding: 0;
  display: flex;
  flex-direction: column;
  gap: 0.6rem;

  li {
    display: flex;
    align-items: center;
    gap: 0.9rem;
    min-height: 3rem;
  }
  li.is-done .flex-1 {
    color: var(--text-color-secondary);
    text-decoration: line-through;
  }
  li.is-soon {
    opacity: 0.6;
  }
}

.fd-steps-num {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 2.2rem;
  height: 2.2rem;
  border-radius: 999px;
  border: 2px solid var(--surface-border);
  font-weight: 600;
  flex: 0 0 auto;

  .is-done & {
    border-color: var(--p-primary-color);
    background: var(--p-primary-color);
    color: var(--p-primary-contrast-color);
  }
}

.fd-more {
  display: inline-flex;
  align-items: center;
  gap: 0.25rem;
  color: var(--p-primary-color);
  font-size: 1.05rem;
}
.fd-all-clear {
  display: flex;
  align-items: center;
  gap: 0.6rem;
  font-size: 1.1rem;
  color: var(--text-color-secondary);
}

.fd-tiles {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(9.5rem, 1fr));
  gap: 0.75rem;
}

.fd-tile {
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: 0.6rem;
  min-height: 8rem;
  border-radius: var(--content-border-radius);
  background: var(--surface-card);
  color: var(--text-color);

  &:hover {
    background: var(--surface-hover);
  }
}

.fd-tile-icon {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 3.5rem;
  height: 3.5rem;
  border-radius: 1rem;
  background: var(--tile);
  color: #fff;

  i {
    font-size: 1.6rem;
  }
}
</style>
