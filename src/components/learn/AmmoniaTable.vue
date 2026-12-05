<script setup lang="ts">
import { ammoniaFactor } from '@/lib/water'

// ตาราง "pH สูงขึ้น แอมโมเนียเป็นพิษขึ้นกี่เท่า" (บทความแอมโมเนียกับ pH) · คิดจากสูตรเดียวกับที่แอปใช้

const PHS = [7.4, 7.7, 8.0, 8.3, 8.6, 8.9]
const TEMPS = [28, 32]
const fmt = (x: number) => (x < 1 ? x.toFixed(2) : x.toFixed(1)).replace(/\.0$/, '')
const rows = PHS.map((ph) => ({ ph, cells: TEMPS.map((t) => ammoniaFactor(ph, t)) }))
const example = ammoniaFactor(8.6)
</script>

<template>
  <div class="fd-amm">
    <table>
      <thead>
        <tr>
          <th>pH</th>
          <th v-for="t in TEMPS" :key="t">น้ำ {{ t }} °C</th>
        </tr>
      </thead>
      <tbody>
        <tr v-for="r in rows" :key="r.ph" :class="{ 'is-base': r.ph === 8 }">
          <td class="font-semibold">{{ r.ph.toFixed(1) }}</td>
          <td v-for="(c, i) in r.cells" :key="i" :class="{ 'is-hot': c >= 2 }">×{{ fmt(c) }}</td>
        </tr>
      </tbody>
    </table>
    <p class="fd-amm-ex">ตัวอย่าง: อ่านได้ 0.5 ที่ pH 8.6 เป็นพิษเท่ากับอ่านได้ {{ fmt(0.5 * example) }} ที่ pH 8.0</p>
  </div>
</template>

<style scoped lang="scss">
.fd-amm {
  overflow-x: auto;
}
table {
  width: 100%;
  max-width: 28rem;
  border-collapse: collapse;
  font-size: 1.05rem;

  th,
  td {
    padding: 0.5rem 0.75rem;
    text-align: center;
    border-bottom: 1px solid var(--surface-border);
  }
  th {
    font-weight: 600;
    color: var(--text-color-secondary);
  }
}
.is-base td {
  background: color-mix(in srgb, var(--p-primary-color) 12%, transparent);
}
.is-hot {
  color: var(--p-red-500);
  font-weight: 700;
}
.fd-amm-ex {
  margin: 0.6rem 0 0;
  color: var(--text-color-secondary);
}
</style>
