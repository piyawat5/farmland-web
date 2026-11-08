<script setup lang="ts">
import { useRoute } from 'vue-router'

// หน้าที่ยังไม่ได้สร้าง (ระหว่างพัฒนา v2) — บอกตรงๆ ว่าจะมาเมื่อไร
const route = useRoute()

const PHASE_TEXT: Record<string, string> = {
  P2: 'กำลังสร้างเป็นลำดับถัดไป',
  P3: 'มาหลังหน้ากล่องปู',
  P4: 'มาพร้อมรอบให้อาหารและโหมดเสียง',
  P5: 'มาหลังระบบอาหาร',
  P6: 'มาพร้อมระบบขายปู',
  P7: 'มาพร้อมหน้าแรกแบบเลือกได้',
  P8: 'มาพร้อมระบบชุมชน',
  P9: 'ย้ายจากระบบเดิมมาทีหลัง',
}
</script>

<template>
  <div class="card fd-soon">
    <span class="fd-soon-icon"><i class="pi" :class="route.meta.icon ?? 'pi-hourglass'" /></span>
    <h1 class="page-title">{{ route.meta.title }}</h1>
    <p class="text-lg text-muted-color m-0">หน้านี้กำลังสร้างอยู่ครับ</p>
    <Tag :value="PHASE_TEXT[route.meta.phase ?? ''] ?? 'เร็วๆ นี้'" severity="info" class="mt-2" />
    <Button label="กลับหน้าแรก" icon="pi pi-home" severity="secondary" class="mt-4" @click="$router.push('/')" />
  </div>
</template>

<style scoped lang="scss">
.fd-soon {
  display: flex;
  flex-direction: column;
  align-items: center;
  text-align: center;
  gap: 0.5rem;
  padding-block: 3rem;
}

.fd-soon-icon {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 5rem;
  height: 5rem;
  border-radius: 1.5rem;
  background: color-mix(in srgb, var(--p-primary-500) 16%, transparent);
  color: var(--p-primary-color);
  margin-bottom: 0.5rem;

  i {
    font-size: 2.25rem;
  }
}
</style>
