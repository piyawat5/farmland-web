<script setup lang="ts">
import { computed } from 'vue'
import type { GridCrab } from '@/api/types'
import { dayOffset, fmtDayWithRel } from '@/lib/date'
import { isCheckDue } from '@/lib/farm'
import HomeCard from './HomeCard.vue'
import { useHomeGrid } from './useHomeGrid'

// ปูถึงรอบเช็ค (รอบจากแจ้งเตือน "เช็คเนื้อ/ไข่ปู") — ชิปกล่อง เลยมานานสุดก่อน · แตะ = เปิดป๊อปอัปปูตัวนั้น
const { grid, loading, placeOf, systemSub } = useHomeGrid()
const DAY = 86_400_000

const every = computed(() => grid.value?.checkEveryDays ?? null)
const baseOf = (c: GridCrab) => new Date(c.lastCheckedAt ?? c.lot.receivedAt)
const due = computed(() => (grid.value?.crabs ?? []).filter((c) => isCheckDue(c, every.value)).sort((a, b) => +baseOf(a) - +baseOf(b)))
/** เลยรอบมากี่วัน */
const late = (c: GridCrab) => Math.max(0, -(dayOffset(baseOf(c)) ?? 0) - (every.value ?? 0))
const shown = computed(() => due.value.slice(0, 12))
/** ไม่มีตัวไหนถึงรอบ → ตัวถัดไปคือใคร วันไหน */
const nextUp = computed(() => {
  if (due.value.length || every.value == null) return null
  const crabs = grid.value?.crabs ?? []
  const first = [...crabs].sort((a, b) => +baseOf(a) - +baseOf(b))[0]
  return first ? { crab: first, at: new Date(+baseOf(first) + every.value * DAY) } : null
})
</script>

<template>
  <HomeCard icon="📷" title="ปูถึงรอบเช็ค" :sub="systemSub" :loading="loading && !grid">
    <p v-if="!grid?.crabs.length" class="m-0 text-muted-color">ยังไม่มีปูในระบบนี้</p>
    <p v-else-if="every == null" class="m-0 text-muted-color">ปิดการเตือนเช็คปูไว้ (เปิดได้ที่เมนูแจ้งเตือน)</p>
    <template v-else-if="due.length">
      <p class="m-0 mb-3">
        <b class="text-2xl">{{ due.length }}</b> ตัว ถึงรอบส่องไข่/ชั่ง <span class="text-muted-color">(ทุก {{ every }} วัน)</span>
      </p>
      <div class="fd-due-chips">
        <router-link v-for="c in shown" :key="c.id" :to="`/crabs?crab=${c.id}`" class="fd-due-chip">
          <b>{{ placeOf(c) }}</b>
          <span v-if="late(c)" class="text-muted-color">เลย {{ late(c) }} วัน</span>
        </router-link>
        <span v-if="due.length > shown.length" class="fd-due-more">+ อีก {{ due.length - shown.length }} ตัว</span>
      </div>
      <Button label="ไปเช็คปู" icon="pi pi-camera" class="mt-3" @click="$router.push('/crabs')" />
    </template>
    <div v-else class="fd-due-ok">
      <span class="text-2xl">✅</span>
      <span>
        เช็คครบทุกตัวแล้ว
        <span v-if="nextUp" class="block text-muted-color">ตัวถัดไป {{ placeOf(nextUp.crab) }} · {{ fmtDayWithRel(nextUp.at) }}</span>
      </span>
    </div>
  </HomeCard>
</template>

<style scoped lang="scss">
.fd-due-chips {
  display: flex;
  flex-wrap: wrap;
  gap: 0.45rem;
}
.fd-due-chip {
  display: inline-flex;
  align-items: center;
  min-height: 2.5rem;
  padding: 0 0.8rem;
  gap: 0.3rem;
  border-radius: 999px;
  background: color-mix(in srgb, #f59e0b 14%, var(--surface-card));
  color: var(--text-color);
  white-space: nowrap;
}
.fd-due-more {
  display: inline-flex;
  align-items: center;
  min-height: 2.5rem;
  color: var(--text-color-secondary);
}
.fd-due-ok {
  display: flex;
  align-items: center;
  gap: 0.6rem;
  font-size: 1.05rem;
}
</style>
