<script setup lang="ts">
import { computed } from 'vue'
import { bottleShades } from '@/lib/water'

// ขวดน้ำยาทดสอบน้ำ (SVG วาดเอง ย้ายมาจาก v1 plugins/waterBottleIcons.ts) — ฝาเข้ม + คอคอด + ฉลากคาดกลาง
// สีตัวขวด = สีที่ผู้ใช้เลือกของค่านั้น · ฉลาก/เส้นคาดคำนวณจากสีตัวขวดเอง
const props = withDefaults(defineProps<{ color: string; size?: string }>(), { size: '1.75rem' })
const t = computed(() => bottleShades(props.color))
</script>

<template>
  <svg class="fd-bottle" :style="{ width: size, height: size }" viewBox="0 0 24 24" role="img" aria-hidden="true">
    <rect x="8.6" y="1" width="6.8" height="3.2" rx="1.1" fill="#232323" />
    <rect x="8.2" y="3.7" width="7.6" height="1" rx="0.35" fill="#232323" />
    <path
      d="M9.6,4.7 H14.4 V5.7 L17.8,8.6 V19.3 A1.9,1.9 0 0 1 15.9,21.2 H8.1 A1.9,1.9 0 0 1 6.2,19.3 V8.6 L9.6,5.7 Z"
      :fill="t.body"
      :stroke="t.stroke ?? 'none'"
      :stroke-width="t.stroke ? 0.5 : 0"
    />
    <rect x="6.2" y="13.2" width="11.6" height="5.9" :fill="t.label" />
    <rect x="6.2" y="13.2" width="11.6" height="1.15" :fill="t.accent" />
    <rect x="7.1" y="9.3" width="1.15" height="9.4" rx="0.55" fill="#ffffff" opacity="0.22" />
  </svg>
</template>

<style scoped>
.fd-bottle {
  flex: none;
  display: inline-block;
}
</style>
