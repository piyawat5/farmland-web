<script setup lang="ts">
import { computed } from 'vue'
import type { GridCrab } from '@/api/types'
import { pctLabel } from '@/lib/farm'
import { READY_PCT_DEFAULT, type HomePrefs } from '@/lib/home'
import { PCT_CHIPS, fmtKg } from '@/lib/sale'
import { useAuthStore } from '@/stores/auth'
import HomeCard from './HomeCard.vue'
import { useHomeGrid } from './useHomeGrid'

// ปูพร้อมขาย — ปูไข่/ปูเนื้อที่ % ถึงเกณฑ์ (ชิป 70/80/90 จำไว้) และยังไม่ถูกจอง · "ขายเลย" = โหมดขายที่กรอง % ไว้แล้ว
const auth = useAuthStore()
const { grid, loading, placeOf, systemSub } = useHomeGrid()

const prefs = computed(() => ((auth.me?.uiPrefs ?? {}) as { home?: HomePrefs }).home ?? {})
const pct = computed(() => prefs.value.readyPct ?? READY_PCT_DEFAULT)
function setPct(v: number) {
  if (v !== pct.value) auth.savePrefs({ home: { ...prefs.value, readyPct: v } })
}

const lotAt = (c: GridCrab) => c.lot.receivedAt
const candidates = computed(() => (grid.value?.crabs ?? []).filter((c) => (c.type === 'EGG' || c.type === 'MEAT') && !c.sale))
const ready = computed(() =>
  candidates.value.filter((c) => (c.lastPct ?? -1) >= pct.value).sort((a, b) => (b.lastPct ?? 0) - (a.lastPct ?? 0) || lotAt(a).localeCompare(lotAt(b))),
)
const weight = computed(() => ready.value.reduce((s, c) => s + (c.lastWeightG ?? 0), 0))
const byType = computed(() => {
  const egg = ready.value.filter((c) => c.type === 'EGG').length
  const meat = ready.value.length - egg
  return [egg ? `ปูไข่ ${egg}` : '', meat ? `ปูเนื้อ ${meat}` : ''].filter(Boolean).join(' · ')
})
/** ยังไม่มีตัวไหนถึง → บอกตัวที่ใกล้ที่สุด */
const closest = computed(() => (ready.value.length ? null : [...candidates.value].filter((c) => c.lastPct != null).sort((a, b) => b.lastPct! - a.lastPct!)[0] ?? null))
const reserved = computed(() => (grid.value?.crabs ?? []).filter((c) => c.sale).length)
const shown = computed(() => ready.value.slice(0, 6))
</script>

<template>
  <HomeCard icon="💰" title="ปูพร้อมขาย" :sub="systemSub" :loading="loading && !grid">
    <template #action>
      <div class="fd-pct-chips" role="group" aria-label="% ขั้นต่ำ">
        <button v-for="p in PCT_CHIPS" :key="p" type="button" class="fd-chip" :class="{ 'is-on': p === pct }" @click="setPct(p)">≥{{ p }}%</button>
      </div>
    </template>

    <p v-if="!grid?.crabs.length" class="m-0 text-muted-color">ยังไม่มีปูในระบบนี้</p>
    <template v-else>
      <div class="fd-ready-head">
        <span class="fd-ready-num">{{ ready.length }}</span>
        <span>
          <b>ตัว</b>
          <span v-if="ready.length" class="text-muted-color"> · {{ fmtKg(weight) }}</span>
          <span v-if="byType" class="block text-muted-color">{{ byType }}</span>
        </span>
      </div>

      <div v-if="shown.length" class="fd-ready-thumbs">
        <router-link v-for="c in shown" :key="c.id" :to="`/crabs?crab=${c.id}`" class="fd-thumb" :aria-label="`${placeOf(c)} ${pctLabel(c.type)} ${c.lastPct}%`">
          <img v-if="c.lastPhotoUrl" :src="c.lastPhotoUrl" alt="" loading="lazy" />
          <span v-else class="fd-thumb-blank">🦀</span>
          <span class="fd-thumb-cap">{{ placeOf(c) }} · {{ c.lastPct }}%</span>
        </router-link>
        <span v-if="ready.length > shown.length" class="fd-thumb-more">+{{ ready.length - shown.length }}</span>
      </div>
      <p v-else-if="closest" class="m-0 mb-3 text-muted-color">
        ยังไม่มีตัวไหนถึง {{ pct }}% · ใกล้สุด {{ placeOf(closest) }} {{ pctLabel(closest.type) }} {{ closest.lastPct }}%
      </p>
      <p v-else class="m-0 mb-3 text-muted-color">ยังไม่ได้ใส่ % ไข่/เนื้อ</p>

      <div class="fd-ready-actions">
        <Button
          v-if="ready.length"
          :label="`ขายเลย (${ready.length} ตัว)`"
          icon="pi pi-shopping-cart"
          @click="$router.push(`/crabs?action=sell&pct=${pct}`)"
        />
        <router-link v-if="reserved" to="/ledger?tab=sales" class="fd-reserved">🔖 จองไว้ {{ reserved }} ตัว <i class="pi pi-angle-right" /></router-link>
      </div>
    </template>
  </HomeCard>
</template>

<style scoped lang="scss">
.fd-pct-chips {
  display: flex;
  gap: 0.25rem;
}
.fd-chip {
  min-height: 2.25rem;
  padding: 0 0.55rem;
  border-radius: 999px;
  border: 1px solid var(--surface-border);
  background: transparent;
  color: inherit;
  font: inherit;
  font-size: 0.9rem;
  cursor: pointer;
  &.is-on {
    background: var(--p-primary-color);
    border-color: var(--p-primary-color);
    color: var(--p-primary-contrast-color);
    font-weight: 600;
  }
}
.fd-ready-head {
  display: flex;
  align-items: center;
  gap: 0.6rem;
  margin-bottom: 0.8rem;
}
.fd-ready-num {
  font-size: 2.6rem;
  font-weight: 600;
  line-height: 1;
}
.fd-ready-thumbs {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(5.2rem, 1fr));
  gap: 0.5rem;
  margin-bottom: 0.9rem;
}
.fd-thumb {
  position: relative;
  display: block;
  aspect-ratio: 4 / 3;
  border-radius: 0.6rem;
  overflow: hidden;
  background: var(--surface-ground);
  color: inherit;
  img {
    width: 100%;
    height: 100%;
    object-fit: cover;
    display: block;
  }
}
.fd-thumb-blank {
  display: flex;
  height: 100%;
  align-items: center;
  justify-content: center;
  font-size: 1.6rem;
}
.fd-thumb-cap {
  position: absolute;
  left: 0;
  right: 0;
  bottom: 0;
  padding: 0.1rem 0.3rem;
  font-size: 0.78rem;
  font-weight: 600;
  color: #fff;
  background: rgba(0, 0, 0, 0.6);
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}
.fd-thumb-more {
  display: flex;
  align-items: center;
  justify-content: center;
  border-radius: 0.6rem;
  background: var(--surface-ground);
  font-weight: 600;
  color: var(--text-color-secondary);
}
.fd-ready-actions {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 0.75rem;
}
.fd-reserved {
  display: inline-flex;
  align-items: center;
  gap: 0.25rem;
  min-height: 2.75rem;
  color: var(--text-color);
}
</style>
