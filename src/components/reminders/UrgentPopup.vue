<script setup lang="ts">
import { computed } from 'vue'
import { useRouter } from 'vue-router'
import { useRemindersStore } from '@/stores/reminders'
import { dueLabel } from '@/lib/reminders'

// ════════════════════════════════════════════════════════════════════
//  ป๊อปอัปงานด่วน (ข้อ 4.4.2) — mount ครั้งเดียวใน AppLayout
//  ไม่มีปุ่มปิดถาวร/กากบาท/Esc: ทางออกมีแค่ "ไปทำเลย" กับ "เตือนอีกครั้งใน 1 ชม."
//  (ถ้าปิดได้ถาวร ก็จะกลับไปไม่ทำเหมือน v1) — อยากให้เงียบ = ลดความสำคัญของเรื่องนั้นเอง
// ════════════════════════════════════════════════════════════════════

const reminders = useRemindersStore()
const router = useRouter()

const open = computed({
  get: () => reminders.popupOpen,
  set: (v: boolean) => {
    if (!v) reminders.snooze()
  },
})
const shown = computed(() => reminders.urgent.slice(0, 4))
const more = computed(() => reminders.urgent.length - shown.value.length)

function go() {
  reminders.snooze()
  router.push({ name: 'reminders' })
}
</script>

<template>
  <Dialog
    v-model:visible="open"
    modal
    :closable="false"
    :close-on-escape="false"
    :dismissable-mask="false"
    :draggable="false"
    :style="{ width: '28rem' }"
    :breakpoints="{ '575px': '94vw' }"
    class="fd-urgent"
  >
    <template #header>
      <div class="flex items-center gap-3">
        <span class="fd-urgent-bell" aria-hidden="true">⏰</span>
        <div>
          <div class="text-xl font-semibold">งานด่วนยังไม่ได้ทำ</div>
          <div class="text-muted-color">{{ reminders.urgent.length }} เรื่อง</div>
        </div>
      </div>
    </template>

    <ul class="fd-urgent-list">
      <li v-for="t in shown" :key="t.id">
        <span class="text-3xl" aria-hidden="true">{{ t.icon }}</span>
        <div class="flex-1 min-w-0">
          <div class="text-lg font-semibold">{{ t.title }}</div>
          <div class="text-sm">
            <span :class="dueLabel(t).tone === 'late' ? 'text-red-500 font-semibold' : 'text-muted-color'">{{ dueLabel(t).text }}</span>
            <span v-if="reminders.multiSystem && t.systemName" class="text-muted-color"> · {{ t.systemName }}</span>
          </div>
        </div>
      </li>
    </ul>
    <p v-if="more > 0" class="text-muted-color mt-2 mb-0">และอีก {{ more }} เรื่อง</p>

    <template #footer>
      <div class="flex flex-col-reverse sm:flex-row gap-2 w-full">
        <Button label="เตือนอีกครั้งใน 1 ชม." severity="secondary" text class="sm:flex-1" @click="reminders.snooze()" />
        <Button label="ไปทำเลย" icon="pi pi-arrow-right" icon-pos="right" class="sm:flex-1 fd-urgent-go" @click="go" />
      </div>
    </template>
  </Dialog>
</template>

<style scoped lang="scss">
.fd-urgent-bell {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 3.25rem;
  height: 3.25rem;
  border-radius: 999px;
  background: rgba(239, 68, 68, 0.15);
  font-size: 1.8rem;
}

.fd-urgent-list {
  list-style: none;
  margin: 0;
  padding: 0;
  display: flex;
  flex-direction: column;
  gap: 0.9rem;

  li {
    display: flex;
    align-items: center;
    gap: 0.8rem;
    padding: 0.6rem 0.75rem;
    border-radius: 0.8rem;
    border-left: 5px solid #ef4444;
    background: rgba(239, 68, 68, 0.07);
  }
}

.fd-urgent-go {
  min-height: 3.25rem;
  font-size: 1.1rem;
}
</style>
