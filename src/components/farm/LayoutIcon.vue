<script setup lang="ts">
import type { SystemLayout } from '@/api/types'

// รูปประกอบแบบระบบปู (วาดเอง ไม่มีตัวหนังสือ — ดูแล้วเข้าใจทันที)
defineProps<{ layout: SystemLayout }>()
</script>

<template>
  <svg viewBox="0 0 120 80" class="fd-layout-icon" aria-hidden="true">
    <!-- คอนโดด้านเดียว: ชั้นวางกล่อง 3 ชั้น หันหน้าทางเดียว -->
    <g v-if="layout === 'CONDO_SINGLE'">
      <rect x="18" y="8" width="84" height="66" rx="4" class="frame" />
      <template v-for="r in 3" :key="r">
        <rect v-for="c in 4" :key="c" :x="22 + (c - 1) * 20" :y="12 + (r - 1) * 21" width="16" height="17" rx="2" class="box" />
      </template>
    </g>
    <!-- คอนโดหน้า-หลัง: 2 ชั้นวางหันหลังชนกัน -->
    <g v-else-if="layout === 'CONDO_DOUBLE'">
      <rect x="6" y="8" width="52" height="66" rx="4" class="frame" />
      <rect x="62" y="8" width="52" height="66" rx="4" class="frame back" />
      <template v-for="r in 3" :key="r">
        <rect v-for="c in 2" :key="`f${c}`" :x="10 + (c - 1) * 23" :y="12 + (r - 1) * 21" width="19" height="17" rx="2" class="box" />
        <rect v-for="c in 2" :key="`b${c}`" :x="66 + (c - 1) * 23" :y="12 + (r - 1) * 21" width="19" height="17" rx="2" class="box back" />
      </template>
      <line x1="60" y1="4" x2="60" y2="78" class="spine" />
    </g>
    <!-- ตะกร้าดำ: ตะกร้ากลมเรียงเป็นแถวในบ่อ -->
    <g v-else>
      <rect x="6" y="6" width="108" height="68" rx="10" class="water" />
      <template v-for="r in 3" :key="r">
        <circle v-for="c in 5" :key="c" :cx="20 + (c - 1) * 20" :cy="18 + (r - 1) * 22" r="8" class="basket" />
      </template>
    </g>
  </svg>
</template>

<style scoped>
.fd-layout-icon {
  width: 100%;
  max-width: 9rem;
  height: auto;
}
.frame {
  fill: none;
  stroke: var(--text-color-secondary);
  stroke-width: 2;
}
.box {
  fill: color-mix(in srgb, var(--p-primary-500) 35%, transparent);
  stroke: var(--p-primary-color);
  stroke-width: 1.2;
}
.back {
  opacity: 0.6;
}
.spine {
  stroke: var(--text-color-secondary);
  stroke-width: 2;
  stroke-dasharray: 3 3;
}
.water {
  fill: color-mix(in srgb, #0ea5e9 18%, transparent);
}
.basket {
  fill: #1f2937;
  stroke: #94a3b8;
  stroke-width: 1.5;
}
</style>
