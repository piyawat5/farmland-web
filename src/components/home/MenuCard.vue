<script setup lang="ts">
// ปุ่มใหญ่ไปแต่ละเมนู (จากหน้าแรกเดิม P1)
const tiles = [
  { label: 'กล่องปู', icon: 'pi-th-large', to: '/crabs', color: '#7E5433' },
  { label: 'น้ำ', icon: 'pi-wave-pulse', to: '/water', color: '#0284c7' },
  { label: 'อาหารปู', icon: 'pi-shopping-bag', to: '/feed', color: '#ea580c' },
  { label: 'แจ้งเตือน', icon: 'pi-bell', to: '/reminders', color: '#dc2626' },
  { label: 'บัญชี', icon: 'pi-wallet', to: '/ledger', color: '#16a34a' },
  { label: 'ประวัติปู', icon: 'pi-history', to: '/history', color: '#7c3aed' },
  { label: 'หมู่บ้านฟาร์ม', icon: 'pi-map', to: '/village', color: '#65a30d' },
  { label: 'ศูนย์การเรียนรู้', icon: 'pi-graduation-cap', to: '/learn', color: '#0891b2' },
  { label: 'ไอเดีย & แจ้งปัญหา', icon: 'pi-lightbulb', to: '/community', color: '#ca8a04' },
]
</script>

<template>
  <nav class="fd-tiles" aria-label="เมนูลัด">
    <router-link v-for="t in tiles" :key="t.to" :to="t.to" class="fd-tile" :style="{ '--tile': t.color }">
      <span class="fd-tile-icon"><i class="pi" :class="t.icon" /></span>
      <span class="text-lg font-medium text-center leading-tight">{{ t.label }}</span>
    </router-link>
  </nav>
</template>

<style scoped lang="scss">
.fd-tiles {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(8rem, 1fr));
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
