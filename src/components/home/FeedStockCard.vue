<script setup lang="ts">
import { computed, onMounted, ref } from 'vue'
import { api } from '@/api'
import type { FeedItem } from '@/api/types'
import { fmtDayShort } from '@/lib/date'
import HomeCard from './HomeCard.vue'

// อาหารพออีกกี่รอบ (ข้อ 5.5) — "พออีก 5 รอบ" แทนตัวเลขเกณฑ์ · ใกล้หมด (< 2 รอบ) = สีส้ม + ปุ่มซื้อเพิ่ม
const items = ref<FeedItem[]>([])
const loading = ref(true)

onMounted(async () => {
  items.value = await api.feed.items().catch(() => [])
  loading.value = false
})

const active = computed(() => items.value.filter((i) => i.active))
const fmtQty = (n: number) => n.toLocaleString('th-TH', { maximumFractionDigits: 1 })

function status(it: FeedItem): { tone: 'ok' | 'warn' | 'muted'; text: string } {
  if (!it.stockSet) return { tone: 'muted', text: 'ยังไม่ได้ใส่จำนวน' }
  const f = it.forecast
  if (!f || !f.used) return { tone: 'muted', text: 'ไม่ได้ใช้ในแผน 30 วันนี้' }
  if (f.low) return { tone: 'warn', text: f.rounds <= 0 ? 'ไม่พอรอบหน้า' : `พออีก ${f.rounds} รอบ — ใกล้หมด` }
  return { tone: 'ok', text: f.runsOutOn ? `พออีก ${f.rounds} รอบ (ถึง ${fmtDayShort(f.runsOutOn)})` : 'พอเกิน 30 วัน' }
}
</script>

<template>
  <HomeCard icon="🍤" title="อาหารพออีกกี่รอบ" to="/feed" more="อาหารปู" :loading="loading">
    <div v-if="active.length" class="flex flex-col gap-2">
      <div v-for="it in active" :key="it.id" class="fd-frow" :class="`is-${status(it).tone}`">
        <span class="fd-frow-emoji" aria-hidden="true">{{ it.emoji ?? '🍽️' }}</span>
        <span class="fd-frow-main">
          <span class="font-semibold">{{ it.name }}</span>
          <span v-if="it.stockSet" class="text-muted-color"> · เหลือ {{ fmtQty(it.qty) }} {{ it.unit }}</span>
          <span class="fd-frow-status">{{ status(it).tone === 'warn' ? '⚠ ' : '' }}{{ status(it).text }}</span>
        </span>
        <Button
          :label="it.stockSet ? 'ซื้อ' : 'ใส่จำนวน'"
          size="small"
          :severity="status(it).tone === 'warn' ? 'warn' : 'secondary'"
          :outlined="status(it).tone !== 'warn'"
          @click="$router.push(it.stockSet ? `/feed?action=buy&item=${it.id}` : '/feed')"
        />
      </div>
    </div>
    <p v-else class="m-0 text-muted-color">ยังไม่มีอาหารในสต็อก</p>
  </HomeCard>
</template>

<style scoped lang="scss">
.fd-frow {
  display: flex;
  align-items: center;
  gap: 0.6rem;
  padding: 0.5rem 0.2rem;
  border-bottom: 1px solid var(--surface-border);
  &:last-child {
    border-bottom: 0;
  }
}
.fd-frow-emoji {
  font-size: 1.5rem;
}
.fd-frow-main {
  flex: 1;
  min-width: 0;
}
.fd-frow-status {
  display: block;
  font-size: 0.95rem;
  color: var(--text-color-secondary);
  .is-warn & {
    color: #d97706;
    font-weight: 600;
  }
}
</style>
