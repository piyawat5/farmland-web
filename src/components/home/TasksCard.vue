<script setup lang="ts">
import { computed } from 'vue'
import { useRouter } from 'vue-router'
import { useToast } from 'primevue/usetoast'
import { errorMessage } from '@/api'
import type { ReminderTask } from '@/api/types'
import TaskCard from '@/components/reminders/TaskCard.vue'
import { useFarmStore } from '@/stores/farm'
import { useRemindersStore } from '@/stores/reminders'
import HomeCard from './HomeCard.vue'

// งานตอนนี้ (P3) — 3 งานแรกที่ถึงเวลา (ด่วนก่อน) ทุกระบบ
const reminders = useRemindersStore()
const farm = useFarmStore()
const router = useRouter()
const toast = useToast()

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
</script>

<template>
  <HomeCard
    v-if="farm.systems.length"
    icon="🔔"
    title="งานตอนนี้"
    to="/reminders"
    :more="reminders.dueCount > topTasks.length ? `ดูทั้งหมด (${reminders.dueCount})` : 'แจ้งเตือน'"
    :loading="!reminders.loaded"
  >
    <div v-if="topTasks.length" class="flex flex-col gap-3">
      <TaskCard v-for="t in topTasks" :key="t.id" :task="t" compact :show-system="farm.systems.length > 1" @done="onDone" @action="onAction" />
    </div>
    <div v-else class="fd-all-clear"><span class="text-2xl">✅</span> ไม่มีงานค้าง</div>
  </HomeCard>
</template>

<style scoped lang="scss">
.fd-all-clear {
  display: flex;
  align-items: center;
  gap: 0.6rem;
  font-size: 1.1rem;
  color: var(--text-color-secondary);
}
</style>
