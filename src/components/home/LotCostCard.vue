<script setup lang="ts">
import { computed, onMounted, ref } from 'vue'
import { useRouter } from 'vue-router'
import { api } from '@/api'
import type { LotSummary } from '@/api/types'
import { fmtDayLong, relDay } from '@/lib/date'
import { useFarmStore } from '@/stores/farm'
import HomeCard from './HomeCard.vue'

// ล็อตยังไม่ใส่ราคา (ข้อ 4.6.4) — ทุกระบบ · "ใส่ราคา" = เปิดล็อตนั้นในหน้ากล่องปู
const farm = useFarmStore()
const router = useRouter()
const lots = ref<LotSummary[] | null>(null)

onMounted(async () => {
  await farm.ensureLoaded()
  const list = await api.lots.list({ costMissing: true }).catch(() => [] as LotSummary[])
  lots.value = list.filter((l) => l.crabCount > 0)
})

const sysName = (id: number) => farm.systems.find((s) => s.id === id)?.name ?? ''
const shown = computed(() => (lots.value ?? []).slice(0, 4))

function open(l: LotSummary) {
  if (farm.current?.id !== l.systemId) farm.select(l.systemId)
  router.push(`/crabs?action=lots&lot=${l.id}`)
}
</script>

<template>
  <HomeCard v-if="farm.systems.length" icon="🏷️" title="ล็อตยังไม่ใส่ราคา" :loading="!lots">
    <div v-if="lots?.length" class="flex flex-col gap-2">
      <p class="m-0 text-muted-color">ใส่ราคาแล้วกำไรรายล็อตถึงจะถูก</p>
      <div v-for="l in shown" :key="l.id" class="fd-lrow">
        <span class="fd-lrow-main">
          <b>ล็อต{{ fmtDayLong(l.receivedAt) }}</b>
          <span class="block text-muted-color">
            {{ l.crabCount }} ตัว<template v-if="l.seller"> · {{ l.seller.name }}</template><template v-if="farm.systems.length > 1"> · {{ sysName(l.systemId) }}</template> · {{ relDay(l.receivedAt) }}
          </span>
        </span>
        <Button label="ใส่ราคา" size="small" severity="warn" @click="open(l)" />
      </div>
      <p v-if="lots.length > shown.length" class="m-0 text-muted-color">และอีก {{ lots.length - shown.length }} ล็อต</p>
    </div>
    <div v-else class="fd-lot-ok"><span class="text-2xl">✅</span> ทุกล็อตใส่ราคาแล้ว</div>
  </HomeCard>
</template>

<style scoped lang="scss">
.fd-lrow {
  display: flex;
  align-items: center;
  gap: 0.75rem;
  padding: 0.5rem 0;
  border-bottom: 1px solid var(--surface-border);
  &:last-of-type {
    border-bottom: 0;
  }
}
.fd-lrow-main {
  flex: 1;
  min-width: 0;
}
.fd-lot-ok {
  display: flex;
  align-items: center;
  gap: 0.6rem;
  font-size: 1.05rem;
  color: var(--text-color-secondary);
}
</style>
