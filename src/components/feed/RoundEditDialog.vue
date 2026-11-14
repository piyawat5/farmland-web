<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { useToast } from 'primevue/usetoast'
import { api, errorMessage } from '@/api'
import type { EatResult, FeedItem, FeedRoundDetail } from '@/api/types'
import { fmtDayLong } from '@/lib/date'
import { RESULTS, itemName } from '@/lib/feed'

// ════════════════════════════════════════════════════════════════════
//  แก้ผลการกินย้อนหลัง (ข้อ 4.6.8.2.2) — รอบที่ระบบปิดให้ / รอบที่ปิดไปแล้ว (≤ 30 วัน)
//  เปลี่ยนแล้วบันทึกทันทีทีละตัว · สต็อกคำนวณใหม่ให้เองฝั่ง server
// ════════════════════════════════════════════════════════════════════

const roundId = defineModel<number | null>('roundId', { required: true })
const props = defineProps<{ items: FeedItem[] }>()
const emit = defineEmits<{ saved: [] }>()

const toast = useToast()
const round = ref<FeedRoundDetail | null>(null)
const loading = ref(false)
const busy = ref<number | null>(null)
const changed = ref(false)

watch(roundId, async (id) => {
  round.value = null
  changed.value = false
  if (id == null) return
  loading.value = true
  try {
    round.value = await api.feed.round(id)
  } catch (e) {
    toast.add({ severity: 'error', summary: errorMessage(e), life: 4000 })
    roundId.value = null
  } finally {
    loading.value = false
  }
})

const counts = computed(() => {
  const es = round.value?.entries ?? []
  return { none: es.filter((e) => e.result === 'NONE').length, little: es.filter((e) => e.result === 'LITTLE').length }
})

async function setResult(crabId: number, result: EatResult) {
  const r = round.value
  const e = r?.entries.find((x) => x.crabId === crabId)
  if (!r || !e || e.result === result) return
  const prev = e.result
  e.result = result
  busy.value = crabId
  try {
    await api.feed.updateEntries(r.id, { crabIds: [crabId], result })
    changed.value = true
  } catch (err) {
    e.result = prev
    toast.add({ severity: 'error', summary: errorMessage(err), life: 4000 })
  } finally {
    busy.value = null
  }
}

async function finish() {
  const r = round.value
  if (r?.reviewPending && !changed.value) {
    try {
      await api.feed.review(r.id, 'ok')
    } catch (e) {
      toast.add({ severity: 'error', summary: errorMessage(e), life: 4000 })
      return
    }
  }
  if (changed.value || r?.reviewPending) toast.add({ severity: 'success', summary: 'บันทึกผลการกินแล้ว', life: 2500 })
  roundId.value = null
  emit('saved')
}

const food = (id: number | null) => {
  const it = itemName(props.items, id)
  return it ? `${it.emoji ?? ''}${it.name}` : ''
}
</script>

<template>
  <Dialog
    :visible="roundId != null"
    modal
    :header="round ? `ผลการกิน รอบ${fmtDayLong(round.feedDate)}` : 'ผลการกิน'"
    :style="{ width: '36rem' }"
    :breakpoints="{ '640px': '100vw' }"
    :dismissable-mask="true"
    @update:visible="(v: boolean) => !v && finish()"
  >
    <div v-if="loading" class="flex justify-center py-6"><ProgressSpinner style="width: 2.5rem; height: 2.5rem" /></div>
    <div v-else-if="round" class="flex flex-col gap-3">
      <p class="m-0 text-muted-color">เปลี่ยนเฉพาะตัวที่ไม่กินหรือกินน้อย · ตัวอื่นนับว่ากินหมด · สต็อกอาหารคำนวณใหม่ให้เอง</p>
      <div class="flex gap-2 flex-wrap">
        <Tag :value="`ไม่กิน ${counts.none}`" severity="danger" />
        <Tag :value="`กินน้อย ${counts.little}`" severity="warn" />
        <Tag :value="`ทั้งหมด ${round.entries.length} ตัว`" severity="secondary" />
      </div>
      <div v-if="!round.entries.length" class="text-muted-color">รอบนี้ไม่มีผลการกิน</div>
      <ul class="fd-rows">
        <li v-for="e in round.entries" :key="e.crabId">
          <div class="min-w-0 flex-1">
            <div class="font-semibold">{{ e.boxCode ? `${e.side === 'BACK' ? 'หลัง ' : ''}${e.boxCode}` : e.crabName }}</div>
            <div class="text-sm text-muted-color truncate">{{ food(e.itemId) }} {{ e.pieces }} ชิ้น</div>
          </div>
          <div class="fd-results" role="radiogroup" :aria-label="`ผลการกินกล่อง ${e.boxCode ?? e.crabName}`">
            <button
              v-for="r in RESULTS"
              :key="r.value"
              type="button"
              class="fd-res"
              :class="{ 'is-on': e.result === r.value }"
              :style="{ '--c': r.color }"
              :disabled="busy === e.crabId"
              role="radio"
              :aria-checked="e.result === r.value"
              @click="setResult(e.crabId, r.value)"
            >
              {{ r.short }}
            </button>
          </div>
        </li>
      </ul>
    </div>
    <template #footer>
      <Button label="เสร็จ" icon="pi pi-check" @click="finish" />
    </template>
  </Dialog>
</template>

<style scoped lang="scss">
.fd-rows {
  list-style: none;
  margin: 0;
  padding: 0;
  display: flex;
  flex-direction: column;
  gap: 0.5rem;

  li {
    display: flex;
    align-items: center;
    gap: 0.75rem;
    padding: 0.5rem 0.75rem;
    border-radius: 0.75rem;
    background: var(--surface-ground, rgba(127, 127, 127, 0.06));
  }
}
.fd-results {
  display: flex;
  gap: 0.3rem;
}
.fd-res {
  min-width: 3.4rem;
  min-height: 2.75rem;
  padding: 0 0.5rem;
  border-radius: 0.6rem;
  border: 2px solid var(--surface-border);
  background: transparent;
  color: inherit;
  font: inherit;
  font-size: 0.9rem;
  cursor: pointer;

  &.is-on {
    border-color: var(--c);
    background: color-mix(in srgb, var(--c) 18%, transparent);
    font-weight: 600;
  }
}
</style>
