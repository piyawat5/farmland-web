<script setup lang="ts">
import { computed } from 'vue'
import type { Access } from '@/api/types'

// ป้ายสถานะสิทธิ์ใช้งานของลูกค้า (ใช้ทั้งตารางผู้ใช้และหน้ารายละเอียด)
const props = defineProps<{ access: Access }>()

const tag = computed(() => {
  const a = props.access
  switch (a.reason) {
    case 'ADMIN':
      return { value: 'แอดมิน', severity: 'contrast' }
    case 'SUSPENDED':
      return { value: 'ถูกระงับ', severity: 'danger' }
    case 'ACTIVE':
      if (a.lifetime) return { value: 'ซื้อขาด', severity: 'success' }
      if (a.trial) return { value: `ทดลอง · เหลือ ${a.daysLeft} วัน`, severity: a.daysLeft != null && a.daysLeft <= 7 ? 'warn' : 'info' }
      return { value: a.daysLeft != null && a.daysLeft <= 7 ? `เหลือ ${a.daysLeft} วัน` : 'ใช้งานอยู่', severity: a.daysLeft != null && a.daysLeft <= 7 ? 'warn' : 'success' }
    case 'GRACE':
      return { value: a.trial ? 'หมดทดลอง · ผ่อนผัน' : 'ผ่อนผัน', severity: 'warn' }
    case 'EXPIRED':
      return { value: a.trial ? 'หมดทดลอง' : 'หมดอายุ', severity: 'danger' }
    default:
      return { value: 'ยังไม่จ่าย', severity: 'secondary' }
  }
})
</script>

<template>
  <span class="inline-flex items-center gap-1">
    <Tag :value="tag.value" :severity="tag.severity" />
    <Tag v-if="access.pendingSlips" :value="`สลิป ${access.pendingSlips}`" severity="warn" icon="pi pi-receipt" />
  </span>
</template>
