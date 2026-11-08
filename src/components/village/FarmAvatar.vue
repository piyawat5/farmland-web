<script setup lang="ts">
import { computed } from 'vue'
import { buildAvatarSvg } from '@/lib/village/avatarParts'
import type { Facing, FarmAvatarConfig } from '@/types/api'

// ════════════════════════════════════════════════════════════════════
//  ตัวละคร 1 ตัว (Phase 23) — SVG ซ้อนเลเยอร์ วาดเองทั้งหมด ไม่มี library
//  ใช้ 3 ที่: เดินในฟาร์ม / พรีวิวในหน้าแต่งตัว / รูปเล็กในสมุดรายชื่อ
// ════════════════════════════════════════════════════════════════════
const props = withDefaults(
  defineProps<{
    config?: FarmAvatarConfig | null
    facing?: Facing
    /** กำลังเดิน → เด้งขึ้นลงเล็กน้อย (ปิดอัตโนมัติเมื่อ prefers-reduced-motion) */
    walking?: boolean
    /** ความสูงเป็น px (ตัวละครอัตราส่วน 32:40) */
    size?: number
    /** ป้ายชื่อลอยเหนือหัว */
    name?: string | null
    /** ตัวเราเอง → มีวงแหวนเรืองรอบเท้า ให้หาตัวเองเจอง่ายบนจอเล็ก */
    me?: boolean
    /** กำลังตีไปข้างหน้า (ข้อ 2) — พุ่งตัวไปทางที่หันสั้น ๆ */
    punching?: boolean
  }>(),
  { facing: 'd', walking: false, size: 56, me: false, punching: false },
)

const svg = computed(() => buildAvatarSvg(props.config, props.facing))
const width = computed(() => (props.size * 32) / 40)
</script>

<template>
  <div class="fa-wrap" :style="{ width: `${width}px`, height: `${size}px` }">
    <div v-if="name" class="fa-name">{{ name }}</div>
    <svg
      class="fa-svg"
      :class="{ 'fa-walking': walking && !punching, 'fa-flip': facing === 'l', 'fa-punch': punching }"
      viewBox="0 0 32 40"
      :width="width"
      :height="size"
      aria-hidden="true"
      v-html="svg"
    />
    <div v-if="me" class="fa-ring" />
  </div>
</template>

<style scoped>
.fa-wrap {
  position: relative;
  display: inline-block;
  line-height: 0;
}
.fa-svg {
  position: relative;
  z-index: 1;
  overflow: visible;
  transform-origin: 50% 100%;
}
/* หันซ้าย = กลับด้านตัวที่วาดหันขวา (ประหยัดการวาด path ซ้ำ) */
.fa-flip {
  transform: scaleX(-1);
}
.fa-walking {
  animation: fa-bob 0.42s ease-in-out infinite;
}
.fa-flip.fa-walking {
  animation: fa-bob-flip 0.42s ease-in-out infinite;
}
@keyframes fa-bob {
  0%,
  100% {
    transform: translateY(0) rotate(0deg);
  }
  25% {
    transform: translateY(-1.5px) rotate(-2deg);
  }
  75% {
    transform: translateY(-1.5px) rotate(2deg);
  }
}
/* ต้องเขียนแยกเพราะ transform ทับกันไม่ได้ (scaleX ของ .fa-flip จะถูก animation ลบทิ้ง) */
@keyframes fa-bob-flip {
  0%,
  100% {
    transform: scaleX(-1) translateY(0) rotate(0deg);
  }
  25% {
    transform: scaleX(-1) translateY(-1.5px) rotate(-2deg);
  }
  75% {
    transform: scaleX(-1) translateY(-1.5px) rotate(2deg);
  }
}

/* ท่าตี (ข้อ 2) — เอียงตัวพุ่งไปข้างหน้าแล้วเด้งกลับ
   ⚠️ ต้องเขียนแยกเวอร์ชัน flip เหมือน fa-bob เพราะ transform ทับกันไม่ได้ */
.fa-punch {
  animation: fa-punch 0.34s ease-out;
}
.fa-flip.fa-punch {
  animation: fa-punch-flip 0.34s ease-out;
}
@keyframes fa-punch {
  0% {
    transform: translateX(0) rotate(0deg);
  }
  35% {
    transform: translateX(3px) rotate(9deg);
  }
  100% {
    transform: translateX(0) rotate(0deg);
  }
}
@keyframes fa-punch-flip {
  0% {
    transform: scaleX(-1) translateX(0) rotate(0deg);
  }
  35% {
    transform: scaleX(-1) translateX(3px) rotate(9deg);
  }
  100% {
    transform: scaleX(-1) translateX(0) rotate(0deg);
  }
}

/* ป้ายชื่อ — ลอยเหนือหัว อ่านออกทั้งพื้นสว่างและมืด */
.fa-name {
  position: absolute;
  bottom: 100%;
  left: 50%;
  transform: translateX(-50%);
  margin-bottom: 2px;
  padding: 1px 6px;
  border-radius: 8px;
  background: rgba(20, 24, 32, 0.82);
  color: #fff;
  font-size: 10px;
  line-height: 1.5;
  white-space: nowrap;
  max-width: 120px;
  overflow: hidden;
  text-overflow: ellipsis;
  pointer-events: none;
}

/* วงแหวนใต้เท้าตัวเราเอง */
.fa-ring {
  position: absolute;
  bottom: 1px;
  left: 50%;
  width: 78%;
  aspect-ratio: 3 / 1;
  transform: translateX(-50%);
  border: 2px solid rgb(var(--v-theme-primary));
  border-radius: 50%;
  opacity: 0.75;
  animation: fa-ring-pulse 1.8s ease-in-out infinite;
}
@keyframes fa-ring-pulse {
  0%,
  100% {
    opacity: 0.35;
    transform: translateX(-50%) scale(0.9);
  }
  50% {
    opacity: 0.8;
    transform: translateX(-50%) scale(1.08);
  }
}

/* ⚠️ ปิดเฉพาะแอนิเมชันตกแต่ง — "การเดิน" ยังต้องใช้งานได้ปกติ */
@media (prefers-reduced-motion: reduce) {
  .fa-walking,
  .fa-flip.fa-walking,
  .fa-ring {
    animation: none;
  }
}
</style>
