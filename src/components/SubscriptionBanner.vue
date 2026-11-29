<script setup lang="ts">
import { computed } from 'vue'
import { useAuthStore } from '@/stores/auth'
import { fmtDayLong } from '@/lib/date'

// แถบเตือนบนสุดของทุกหน้า: แพ็กเกจ/ช่วงทดลองเหลือ ≤ 7 วัน หรือหมดอายุแล้ว (ช่วงผ่อนผัน)
const auth = useAuthStore()

const banner = computed(() => {
  const a = auth.access
  if (!a || a.reason === 'ADMIN' || a.lifetime) return null
  if (a.reason === 'GRACE') {
    return a.trial
      ? { tone: 'danger', text: `หมดช่วงทดลองใช้แล้ว เลือกแพ็กเกจก่อน${fmtDayLong(a.graceUntil)} ข้อมูลฟาร์มยังอยู่ครบ`, cta: 'เลือกแพ็กเกจ' }
      : { tone: 'danger', text: `แพ็กเกจหมดอายุแล้ว ต่ออายุก่อน${fmtDayLong(a.graceUntil)} ไม่งั้นจะเข้าใช้งานไม่ได้`, cta: 'ต่ออายุ' }
  }
  if (a.daysLeft != null && a.daysLeft <= 7) {
    return a.trial
      ? { tone: 'warn', text: `ทดลองใช้ฟรีเหลืออีก ${a.daysLeft} วัน (หมด${fmtDayLong(a.expiresAt)}) ซื้อตอนนี้วันนับต่อจากวันหมดทดลอง`, cta: 'เลือกแพ็กเกจ' }
      : { tone: 'warn', text: `แพ็กเกจเหลืออีก ${a.daysLeft} วัน (หมด${fmtDayLong(a.expiresAt)})`, cta: 'ต่ออายุ' }
  }
  return null
})
</script>

<template>
  <div v-if="banner" class="fd-sub-banner" :class="`is-${banner.tone}`">
    <i class="pi pi-exclamation-triangle" />
    <span class="flex-1">{{ banner.text }}</span>
    <Button :label="banner.cta" size="small" :severity="banner.tone === 'danger' ? 'danger' : 'warn'" @click="$router.push('/subscription')" />
  </div>
</template>

<style scoped lang="scss">
.fd-sub-banner {
  display: flex;
  align-items: center;
  gap: 0.75rem;
  padding: 0.75rem 1rem;
  margin-bottom: 1rem;
  border-radius: var(--content-border-radius);
  font-size: 1rem;

  &.is-warn {
    background: #fef3c7;
    color: #78350f;
  }
  &.is-danger {
    background: #fee2e2;
    color: #7f1d1d;
  }
}
</style>
