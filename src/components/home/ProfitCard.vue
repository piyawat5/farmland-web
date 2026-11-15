<script setup lang="ts">
import { computed, onMounted, ref } from 'vue'
import { api } from '@/api'
import type { LedgerRow } from '@/api/types'
import { fmtBaht } from '@/lib/format'
import { monthLabel, monthRange, summarize } from '@/lib/ledger'
import { monthKey } from '@/lib/profit'
import HomeCard from './HomeCard.vue'

// กำไรเดือนนี้ (ข้อ 5.8) — ตัวเลขเดียวกับหน้าบัญชี (รายรับ − ต้นทุนปู − ค่าใช้จ่ายฟาร์ม)
const month = monthKey(new Date())
const rows = ref<LedgerRow[] | null>(null)
const failed = ref(false)

onMounted(async () => {
  try {
    rows.value = await api.ledger.list(monthRange(month))
  } catch {
    failed.value = true
    rows.value = []
  }
})

const sum = computed(() => (rows.value ? summarize(rows.value) : null))
const sales = computed(() => (rows.value ?? []).filter((r) => r.source === 'SALE').length)
const parts = computed(() =>
  sum.value
    ? [
        { label: 'รายรับ', amount: sum.value.income, sign: '+' },
        { label: 'ต้นทุนปู', amount: sum.value.direct, sign: '−' },
        { label: 'ค่าใช้จ่ายฟาร์ม', amount: sum.value.indirect, sign: '−' },
      ]
    : [],
)
</script>

<template>
  <HomeCard icon="📈" title="กำไรเดือนนี้" :sub="monthLabel(month)" to="/ledger" more="บัญชี" :loading="!rows">
    <p v-if="failed" class="m-0 text-muted-color">โหลดบัญชีไม่สำเร็จ</p>
    <template v-else-if="sum">
      <div class="fd-profit" :class="sum.profit > 0 ? 'is-up' : sum.profit < 0 ? 'is-down' : ''">
        <span class="fd-profit-label">{{ sum.profit >= 0 ? 'กำไร' : 'ขาดทุน' }}</span>
        <span class="fd-profit-num">{{ fmtBaht(Math.abs(sum.profit)) }}</span>
        <span v-if="sum.profit !== 0" class="fd-profit-tag">{{ sum.profit > 0 ? '▲' : '▼' }}</span>
      </div>
      <dl class="fd-parts">
        <div v-for="p in parts" :key="p.label" class="fd-part">
          <dt>{{ p.label }}</dt>
          <dd>{{ p.sign }} {{ fmtBaht(p.amount) }}</dd>
        </div>
      </dl>
      <p class="m-0 mt-2 text-muted-color text-sm">{{ sales ? `ขายปูไป ${sales} ใบ` : 'เดือนนี้ยังไม่ได้ขายปู' }} · ต้นทุนปู = ซื้อปู + อาหาร + สาร</p>
    </template>
  </HomeCard>
</template>

<style scoped lang="scss">
.fd-profit {
  display: flex;
  align-items: baseline;
  gap: 0.5rem;
  margin-bottom: 0.8rem;
}
.fd-profit-label {
  font-size: 1.05rem;
  color: var(--text-color-secondary);
}
.fd-profit-num {
  font-size: 2.2rem;
  font-weight: 600;
  line-height: 1.1;
}
.fd-profit-tag {
  font-size: 1rem;
  .is-up & {
    color: #16a34a;
  }
  .is-down & {
    color: #dc2626;
  }
}
.fd-parts {
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  gap: 0.5rem;
  margin: 0;
}
.fd-part {
  padding: 0.55rem 0.65rem;
  border-radius: 0.6rem;
  background: var(--surface-ground);
  min-width: 0;
  dt {
    font-size: 0.85rem;
    color: var(--text-color-secondary);
  }
  dd {
    margin: 0;
    font-weight: 600;
    font-variant-numeric: tabular-nums;
    white-space: nowrap;
  }
}
</style>
