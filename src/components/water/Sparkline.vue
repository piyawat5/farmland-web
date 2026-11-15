<script setup lang="ts">
import { computed } from 'vue'
import { statusOf } from '@/lib/water'

// กราฟเส้นเล็กของค่าน้ำ 1 ค่า (เขียนเอง ไม่ใช้ไลบรารีกราฟ) — แถบสีจาง = ช่วงเกณฑ์ · จุดแดง = หลุดเกณฑ์
// points: เก่า → ใหม่
const props = withDefaults(defineProps<{ points: { t: string; v: number }[]; min: number | null; max: number | null; height?: number; dots?: boolean }>(), {
  height: 36,
  dots: false,
})

const W = 100
const PAD = 4
const geo = computed(() => {
  const vs = props.points.map((p) => p.v)
  const all = [...vs, ...(props.min != null ? [props.min] : []), ...(props.max != null ? [props.max] : [])]
  let lo = Math.min(...all)
  let hi = Math.max(...all)
  if (hi === lo) {
    hi += 1
    lo -= 1
  }
  const H = props.height
  const y = (v: number) => PAD + (H - PAD * 2) * (1 - (v - lo) / (hi - lo))
  const n = props.points.length
  const x = (i: number) => (n === 1 ? W / 2 : PAD + ((W - PAD * 2) * i) / (n - 1))
  const pts = props.points.map((p, i) => ({ x: x(i), y: y(p.v), off: statusOf(p.v, props.min, props.max) === 'LOW' || statusOf(p.v, props.min, props.max) === 'HIGH' }))
  const bandTop = props.max != null ? y(props.max) : PAD
  const bandBottom = props.min != null ? y(props.min) : H - PAD
  return { H, pts, line: pts.map((p) => `${p.x.toFixed(1)},${p.y.toFixed(1)}`).join(' '), band: props.min != null || props.max != null ? { y: bandTop, h: Math.max(1, bandBottom - bandTop) } : null }
})
</script>

<template>
  <svg v-if="points.length" class="fd-spark" :viewBox="`0 0 ${W} ${geo.H}`" preserveAspectRatio="none" :style="{ height: `${height}px` }" aria-hidden="true">
    <rect v-if="geo.band" x="0" :y="geo.band.y" :width="W" :height="geo.band.h" class="fd-spark-band" />
    <polyline v-if="geo.pts.length > 1" :points="geo.line" class="fd-spark-line" vector-effect="non-scaling-stroke" />
    <template v-for="(p, i) in geo.pts" :key="i">
      <!-- จุด = เส้นยาว ~0 หัวมน (วงกลมจริงจะเบี้ยวเพราะ preserveAspectRatio="none") -->
      <path v-if="dots || p.off || i === geo.pts.length - 1" :d="`M${p.x} ${p.y} l0.01 0`" class="fd-spark-dot" :class="p.off ? 'is-off' : 'is-ok'" vector-effect="non-scaling-stroke" />
    </template>
  </svg>
</template>

<style scoped lang="scss">
.fd-spark {
  display: block;
  width: 100%;
  overflow: visible;
}
.fd-spark-band {
  fill: color-mix(in srgb, #22c55e 14%, transparent);
}
.fd-spark-line {
  fill: none;
  stroke: var(--p-primary-color);
  stroke-width: 2;
  stroke-linejoin: round;
  stroke-linecap: round;
}
.fd-spark-dot {
  fill: none;
  stroke-width: 7;
  stroke-linecap: round;
  &.is-ok {
    stroke: var(--p-primary-color);
  }
  &.is-off {
    stroke: #ef4444;
  }
}
</style>
