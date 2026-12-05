<script setup lang="ts">
import { TEST_KITS, kitSearchUrl } from '@/lib/water'

// รายการชุดตรวจที่แนะนำ (lib/water.ts TEST_KITS) · ใช้ทั้งหน้าต่างชุดตรวจในหน้าน้ำ และบทความในศูนย์การเรียนรู้
</script>

<template>
  <ul class="fd-kits">
    <li v-for="k in TEST_KITS" :key="k.what">
      <div class="min-w-0 flex-1">
        <div class="font-semibold">{{ k.what }}</div>
        <div class="text-sm text-muted-color">{{ k.kit }}</div>
      </div>
      <a :href="kitSearchUrl(k.q)" target="_blank" rel="noopener" class="fd-kit-link">
        ค้นหา <i class="pi pi-external-link" />
      </a>
    </li>
  </ul>
</template>

<style scoped lang="scss">
.fd-kits {
  list-style: none;
  margin: 0;
  padding: 0;
  display: flex;
  flex-direction: column;
  gap: 0.5rem;

  li {
    display: flex;
    align-items: center;
    gap: 0.75rem;
    padding: 0.65rem 0.85rem;
    border-radius: 0.9rem;
    border: 1px solid var(--surface-border);
  }
}
.fd-kit-link {
  flex: none;
  display: inline-flex;
  align-items: center;
  gap: 0.35rem;
  min-height: 2.5rem;
  padding: 0 0.85rem;
  border-radius: 0.7rem;
  background: #ee4d2d;
  color: #fff;
  font-weight: 600;
  font-size: 0.95rem;

  .pi {
    font-size: 0.8rem;
  }
}
</style>
