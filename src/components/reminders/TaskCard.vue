<script setup lang="ts">
import { computed, ref } from 'vue'
import type { ReminderTask } from '@/api/types'
import { dueLabel, kindAction, kindNote, priorityOf } from '@/lib/reminders'

// ════════════════════════════════════════════════════════════════════
//  การ์ดงาน 1 ใบ (แท็บ "วันนี้" + หน้าแรก) — ปุ่มใหญ่ปุ่มเดียวเป็นหลัก (ข้อ 4.4.1)
//  มีหน้าให้ไปบันทึก = "ทำเลย" · ไม่มี = "เสร็จแล้ว ✓" · เฟือง ⚙ = ตั้งค่าเรื่องนี้ (เปิดจากด้านล่างจอ)
// ════════════════════════════════════════════════════════════════════

const props = defineProps<{ task: ReminderTask; showSystem?: boolean; compact?: boolean }>()
const emit = defineEmits<{ done: [ReminderTask]; action: [ReminderTask, string]; settings: [ReminderTask] }>()

const p = computed(() => priorityOf(props.task.priority))
const due = computed(() => dueLabel(props.task))
const action = computed(() => kindAction(props.task.kind))
const note = computed(() => kindNote(props.task.kind))
const busy = ref(false)

function onDone() {
  busy.value = true
  emit('done', props.task)
  // ร้านค้าจะเอาการ์ดออกเองเมื่อสำเร็จ — ถ้าพลาด ปลดล็อกปุ่มหลังสักพัก
  setTimeout(() => (busy.value = false), 4000)
}
</script>

<template>
  <div class="fd-task" :class="[`is-${task.priority.toLowerCase()}`, { 'is-compact': compact, 'is-later': !task.isDue }]" :style="{ '--prio': p.color }">
    <div class="fd-task-head">
      <span class="fd-task-icon" aria-hidden="true">{{ task.icon }}</span>
      <div class="fd-task-text">
        <div class="fd-task-title">{{ task.title }}</div>
        <div class="fd-task-sub">
          <span :class="`fd-due-${due.tone}`">{{ due.text }}</span>
          <span v-if="task.count">· {{ task.count }} ตัวถึงรอบ</span>
          <span v-if="showSystem && task.systemName">· {{ task.systemName }}</span>
        </div>
      </div>
      <Button
        v-if="task.ruleId && !compact"
        icon="pi pi-cog"
        text
        rounded
        severity="secondary"
        aria-label="ตั้งค่าเรื่องนี้"
        @click="emit('settings', task)"
      />
    </div>
    <p v-if="note && !compact" class="fd-task-note">{{ note }}</p>
    <div class="fd-task-actions">
      <Button
        v-if="action"
        :label="action.label"
        icon="pi pi-arrow-right"
        icon-pos="right"
        class="flex-1"
        @click="emit('action', task, action.to)"
      />
      <Button
        v-if="task.canComplete"
        label="เสร็จแล้ว"
        icon="pi pi-check"
        class="flex-1"
        :severity="action ? 'secondary' : undefined"
        :outlined="!!action"
        :loading="busy"
        @click="onDone"
      />
    </div>
  </div>
</template>

<style scoped lang="scss">
.fd-task {
  display: flex;
  flex-direction: column;
  gap: 0.75rem;
  padding: 1rem;
  border-radius: 1rem;
  background: var(--surface-card);
  border: 1px solid var(--surface-border);
  border-left: 6px solid var(--prio);

  &.is-later {
    opacity: 0.85;
  }
  &.is-compact {
    padding: 0.75rem 0.9rem;
    gap: 0.6rem;
  }
}

.fd-task-head {
  display: flex;
  align-items: center;
  gap: 0.75rem;
}

.fd-task-icon {
  flex: 0 0 auto;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 3rem;
  height: 3rem;
  border-radius: 0.9rem;
  font-size: 1.7rem;
  background: color-mix(in srgb, var(--prio) 14%, transparent);
}

.fd-task-text {
  flex: 1;
  min-width: 0;
}

.fd-task-title {
  font-size: 1.15rem;
  font-weight: 600;
  line-height: 1.3;
}

.fd-task-sub {
  display: flex;
  flex-wrap: wrap;
  gap: 0.35rem;
  color: var(--text-color-secondary);
  font-size: 0.95rem;
}

.fd-due-late {
  color: #ef4444;
  font-weight: 600;
}
.fd-due-now {
  color: var(--p-primary-color);
  font-weight: 600;
}

.fd-task-note {
  margin: 0;
  font-size: 0.9rem;
  color: var(--text-color-secondary);
}

.fd-task-actions {
  display: flex;
  gap: 0.5rem;

  :deep(.p-button) {
    min-height: 3rem;
    font-size: 1.05rem;
  }
}
</style>
