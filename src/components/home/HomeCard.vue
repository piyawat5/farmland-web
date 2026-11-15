<script setup lang="ts">
// โครงการ์ดบนหน้าแรก (P7): ไอคอน + หัวข้อ + บรรทัดรอง + ลิงก์ "ดูทั้งหมด" ด้านขวา · เนื้อหาใส่ใน slot
defineProps<{ icon: string; title: string; sub?: string | null; to?: string; more?: string; loading?: boolean }>()
</script>

<template>
  <section class="card fd-hcard">
    <header class="fd-hcard-head">
      <span class="fd-hcard-icon" aria-hidden="true">{{ icon }}</span>
      <div class="fd-hcard-titles">
        <h2 class="fd-hcard-title">{{ title }}</h2>
        <p v-if="sub" class="fd-hcard-sub">{{ sub }}</p>
      </div>
      <slot name="action" />
      <router-link v-if="to" :to="to" class="fd-hcard-more">
        {{ more ?? 'ดูทั้งหมด' }}
        <i class="pi pi-angle-right" />
      </router-link>
    </header>
    <div v-if="loading" class="fd-hcard-loading">
      <Skeleton height="1.4rem" class="mb-2" />
      <Skeleton height="1.4rem" width="70%" />
    </div>
    <slot v-else />
  </section>
</template>

<style scoped lang="scss">
.fd-hcard {
  margin-bottom: 0;
  min-width: 0;
}
.fd-hcard-head {
  display: flex;
  align-items: center;
  gap: 0.65rem;
  margin-bottom: 0.9rem;
}
.fd-hcard-icon {
  font-size: 1.5rem;
  line-height: 1;
  flex: 0 0 auto;
}
.fd-hcard-titles {
  flex: 1;
  min-width: 0;
}
.fd-hcard-title {
  font-size: 1.2rem;
  font-weight: 600;
  margin: 0;
  line-height: 1.3;
}
.fd-hcard-sub {
  margin: 0.1rem 0 0;
  font-size: 0.9rem;
  color: var(--text-color-secondary);
}
.fd-hcard-more {
  display: inline-flex;
  align-items: center;
  gap: 0.2rem;
  color: var(--p-primary-color);
  white-space: nowrap;
  min-height: 2.75rem;
  flex: 0 0 auto;
}
</style>
