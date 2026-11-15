<script setup lang="ts">
import { onMounted, ref } from 'vue'
import { useToast } from 'primevue/usetoast'
import { api, errorMessage } from '@/api'
import type { AdminOverview } from '@/api/types'

const toast = useToast()
const data = ref<AdminOverview | null>(null)

onMounted(async () => {
  try {
    data.value = await api.admin.overview()
  } catch (e) {
    toast.add({ severity: 'error', summary: errorMessage(e), life: 4000 })
  }
})

const cards = [
  { key: 'pendingSlips', label: 'สลิปรอตรวจ', icon: 'pi-receipt', to: '/admin/slips', color: '#f59e0b', urgent: true },
  { key: 'unreadBugs', label: 'แจ้งปัญหา ยังไม่ได้อ่าน', icon: 'pi-exclamation-circle', to: '/admin/bugs', color: '#dc2626', urgent: true },
  { key: 'openBugs', label: 'แจ้งปัญหา ยังไม่ปิด', icon: 'pi-wrench', to: '/admin/bugs', color: '#b45309' },
  { key: 'pendingIdeas', label: 'ไอเดียรอพิจารณา', icon: 'pi-lightbulb', to: '/admin/ideas', color: '#ca8a04' },
  { key: 'activeCustomers', label: 'ลูกค้าที่ใช้งานอยู่', icon: 'pi-verified', to: '/admin/users?access=active', color: '#0d9488' },
  { key: 'expiringSoon', label: 'ใกล้หมดอายุ (≤ 7 วัน)', icon: 'pi-clock', to: '/admin/users?access=active', color: '#ea580c' },
  { key: 'waiting', label: 'สมัครแล้ว ยังไม่จ่าย', icon: 'pi-user-plus', to: '/admin/users?access=none', color: '#6366f1' },
  { key: 'newUsers', label: 'สมัครใหม่ 7 วันล่าสุด', icon: 'pi-sparkles', to: '/admin/users', color: '#0284c7' },
  { key: 'totalUsers', label: 'ผู้ใช้ทั้งหมด', icon: 'pi-users', to: '/admin/users', color: '#64748b' },
] as const
</script>

<template>
  <div class="flex flex-col gap-4">
    <div class="card mb-0">
      <h1 class="page-title">หลังบ้าน</h1>
      <p class="page-sub">ภาพรวมลูกค้า การชำระเงิน และเสียงจากผู้ใช้</p>
    </div>

    <div class="fd-stats">
      <router-link
        v-for="c in cards"
        :key="c.key"
        :to="c.to"
        class="fd-stat"
        :class="{ 'is-urgent': 'urgent' in c && data && data[c.key] > 0 }"
        :style="{ '--stat': c.color }"
      >
        <span class="fd-stat-icon"><i class="pi" :class="c.icon" /></span>
        <span class="fd-stat-num">{{ data ? data[c.key] : '…' }}</span>
        <span class="text-muted-color">{{ c.label }}</span>
      </router-link>
    </div>
  </div>
</template>

<style scoped lang="scss">
.fd-stats {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(13rem, 1fr));
  gap: 0.75rem;
}

.fd-stat {
  display: flex;
  flex-direction: column;
  gap: 0.25rem;
  padding: 1.25rem;
  border-radius: var(--content-border-radius);
  background: var(--surface-card);
  color: var(--text-color);
  border: 2px solid transparent;

  &.is-urgent {
    border-color: var(--stat);
  }
  &:hover {
    background: var(--surface-hover);
  }
}

.fd-stat-icon {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 2.75rem;
  height: 2.75rem;
  border-radius: 0.8rem;
  background: var(--stat);
  color: #fff;
  margin-bottom: 0.5rem;
}

.fd-stat-num {
  font-size: 2.2rem;
  font-weight: 700;
  line-height: 1.1;
}
</style>
