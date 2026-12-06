<script setup lang="ts">
import { computed, ref } from 'vue'
import { useNewsStore } from '@/stores/news'
import { useRemindersStore } from '@/stores/reminders'
import { useTipsStore } from '@/stores/tips'
import { fmtDayLong } from '@/lib/date'

// ════════════════════════════════════════════════════════════════════
//  ประกาศ "ต้องรู้" (P8) — mount ครั้งเดียวใน AppLayout
//  ไม่มีกากบาท/Esc/แตะนอกกรอบ: ทางออกเดียวคือ "รับทราบ" (คนละครั้ง) · หลายเรื่อง = ทีละเรื่อง เก่าสุดก่อน
//  ระหว่างเปิดอยู่ ป๊อปอัปงานด่วนรอ (stores/reminders checkPopup) และกลับกัน — ไม่ซ้อน 2 หน้าต่าง
// ════════════════════════════════════════════════════════════════════

const news = useNewsStore()
const reminders = useRemindersStore()
const a = computed(() => news.current)
// ป๊อปอัปงานด่วนเปิดอยู่ก่อน (ประกาศมาทีหลังระหว่างใช้งาน) → รอให้ปิดก่อน ไม่ซ้อน 2 หน้าต่าง
const tips = useTipsStore()
// ป๊อปอัปปูตาย (L3) เปิดอยู่ก็รอเหมือนกัน
const open = computed(() => !!a.value && !reminders.popupOpen && !tips.popupOpen)
const left = computed(() => news.mustRead.length)
const busy = ref(false)

async function ack() {
  if (!a.value || busy.value) return
  busy.value = true
  try {
    await news.ack(a.value.id)
  } finally {
    busy.value = false
  }
}
</script>

<template>
  <Dialog
    :visible="open"
    modal
    :closable="false"
    :close-on-escape="false"
    :dismissable-mask="false"
    :draggable="false"
    :style="{ width: '30rem' }"
    :breakpoints="{ '575px': '94vw' }"
    class="fd-mustread"
  >
    <template #header>
      <div class="flex items-center gap-3">
        <span class="fd-mustread-icon" aria-hidden="true">📢</span>
        <div class="min-w-0">
          <div class="text-sm text-muted-color">ประกาศจากทีมงาน<template v-if="left > 1"> · อีก {{ left - 1 }} เรื่อง</template></div>
          <div class="text-xl font-semibold fd-mustread-title">{{ a?.title }}</div>
        </div>
      </div>
    </template>
    <template v-if="a">
      <p class="fd-mustread-body">{{ a.body }}</p>
      <a v-if="a.linkUrl" :href="a.linkUrl" target="_blank" rel="noopener noreferrer" class="fd-mustread-link"><i class="pi pi-external-link" /> เปิดลิงก์</a>
      <p class="text-sm text-muted-color mt-3 mb-0">{{ fmtDayLong(a.startsAt) }}</p>
    </template>
    <template #footer>
      <Button label="รับทราบ" icon="pi pi-check" class="w-full fd-mustread-ok" :loading="busy" @click="ack" />
    </template>
  </Dialog>
</template>

<style scoped lang="scss">
.fd-mustread-icon {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  flex: 0 0 auto;
  width: 3.25rem;
  height: 3.25rem;
  border-radius: 999px;
  background: color-mix(in srgb, var(--p-primary-color) 18%, transparent);
  font-size: 1.7rem;
}
.fd-mustread-title {
  overflow-wrap: anywhere;
}
.fd-mustread-body {
  margin: 0;
  white-space: pre-line;
  overflow-wrap: anywhere;
  font-size: 1.05rem;
  line-height: 1.7;
}
.fd-mustread-link {
  display: inline-flex;
  align-items: center;
  gap: 0.4rem;
  margin-top: 0.75rem;
  color: var(--p-primary-color);
}
</style>
