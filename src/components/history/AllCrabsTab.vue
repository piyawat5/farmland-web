<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { useToast } from 'primevue/usetoast'
import { api, errorMessage } from '@/api'
import type { CrabHistoryPage, CrabHistoryRow, CrabType, HistoryStatus, SystemLayout } from '@/api/types'
import { dayOffset, fmtDayShort } from '@/lib/date'
import { CRAB_TYPES, boxLabel, crabTypeOf, pctLabel } from '@/lib/farm'
import { fmtBaht, fmtWeight } from '@/lib/format'
import { openPhotos } from '@/lib/photoViewer'
import { useAuthStore } from '@/stores/auth'

// ════════════════════════════════════════════════════════════════════
//  ประวัติปู แท็บ "ปูทั้งหมด" (ข้อ 4.9) — แบ่งหน้า ค่าเริ่มต้น 15 แถว (เลือก 15/30/50 จำในเครื่อง)
//  รวมปูที่ขาย / ตาย / ลบ (บันทึกผิด) · กรองสถานะ + ชนิด + ค้นชื่อ/กล่อง · แตะแถว = ป๊อปอัปปู (ปูที่ลบแล้วดูได้แค่รูป)
// ════════════════════════════════════════════════════════════════════

const props = defineProps<{ systemId: number; layout: SystemLayout }>()
const emit = defineEmits<{ openCrab: [id: number] }>()
const auth = useAuthStore()
const toast = useToast()

const SIZE_KEY = 'farmland.v2.historyPageSize'
const readSize = () => {
  try {
    const n = Number(localStorage.getItem(SIZE_KEY))
    return [15, 30, 50].includes(n) ? n : 15
  } catch {
    return 15
  }
}

const page = ref<CrabHistoryPage | null>(null)
const loading = ref(false)
const status = ref<HistoryStatus | null>(null)
const type = ref<CrabType | null>(null)
const q = ref('')
const first = ref(0)
const size = ref(readSize())

let req = 0
async function load() {
  const mine = ++req
  loading.value = true
  try {
    const res = await api.crabs.history({
      systemId: props.systemId,
      status: status.value ?? undefined,
      type: type.value ?? undefined,
      q: q.value.trim() || undefined,
      skip: first.value,
      take: size.value,
    })
    // พิมพ์ค้นเร็วๆ → คำตอบเก่าที่มาช้าต้องไม่ทับของใหม่
    if (mine === req) page.value = res
  } catch (e) {
    if (mine === req) toast.add({ severity: 'error', summary: errorMessage(e), life: 4000 })
  } finally {
    if (mine === req) loading.value = false
  }
}
defineExpose({ reload: load })

watch(
  () => props.systemId,
  () => {
    first.value = 0
    void load()
  },
  { immediate: true },
)
watch([status, type], () => {
  first.value = 0
  void load()
})
let timer: ReturnType<typeof setTimeout> | undefined
watch(q, () => {
  clearTimeout(timer)
  timer = setTimeout(() => {
    first.value = 0
    void load()
  }, 350)
})
function onPage(e: { first: number; rows: number }) {
  if (e.rows !== size.value) {
    size.value = e.rows
    try {
      localStorage.setItem(SIZE_KEY, String(e.rows))
    } catch {
      /* ignore */
    }
    first.value = 0
  } else first.value = e.first
  void load()
  document.querySelector('.fd-hist-list')?.scrollIntoView({ block: 'start', behavior: 'smooth' })
}

const STATUS: { value: HistoryStatus; label: string; severity: 'success' | 'info' | 'danger' | 'secondary' }[] = [
  { value: 'ALIVE', label: 'เลี้ยงอยู่', severity: 'success' },
  { value: 'SOLD', label: 'ขายแล้ว', severity: 'info' },
  { value: 'DEAD', label: 'ตาย', severity: 'danger' },
  { value: 'DELETED', label: 'ลบแล้ว', severity: 'secondary' },
]
const statusOf = (s: HistoryStatus) => STATUS.find((x) => x.value === s)!
const allCount = computed(() => (page.value ? Object.values(page.value.counts).reduce((a, b) => a + b, 0) : 0))

const place = (r: CrabHistoryRow) => (r.box ? boxLabel(props.layout, r.box.side, r.box.code) : '-')
const endAt = (r: CrabHistoryRow) => (r.status === 'SOLD' ? r.soldAt : r.status === 'DEAD' ? r.diedAt : r.status === 'DELETED' ? r.deletedAt : null)
/** อยู่ในฟาร์มกี่วัน (ถึงวันขาย/ตาย/ลบ หรือวันนี้) */
function daysIn(r: CrabHistoryRow) {
  const from = dayOffset(r.lot.receivedAt) ?? 0
  const to = endAt(r) ? (dayOffset(endAt(r)) ?? 0) : 0
  return Math.max(0, to - from)
}
function facts(r: CrabHistoryRow) {
  const parts: string[] = []
  if (r.lastWeightG != null) parts.push(fmtWeight(r.lastWeightG, auth.weightUnit))
  const l = pctLabel(r.type)
  if (r.lastPct != null && l) parts.push(`${l} ${r.lastPct}%`)
  parts.push(`เช็ค ${r.checks} ครั้ง`)
  return parts.join(' · ')
}
function ending(r: CrabHistoryRow): string | null {
  if (r.status === 'SOLD') return `ขาย${r.salePrice != null ? ` ${fmtBaht(r.salePrice)}` : ''} · ${fmtDayShort(r.soldAt)}${r.sale?.customer ? ` · ${r.sale.customer}` : ''}`
  if (r.status === 'DEAD') return `ตาย ${fmtDayShort(r.diedAt)}`
  if (r.status === 'DELETED') return `ลบ (บันทึกผิด) ${fmtDayShort(r.deletedAt)}`
  if (r.sale?.status === 'RESERVED') return `🔖 จองไว้ให้ ${r.sale.customer ?? '-'} (ใบที่ ${r.sale.no})`
  return null
}

function open(r: CrabHistoryRow) {
  if (r.status !== 'DELETED') return emit('openCrab', r.id)
  if (r.lastPhotoUrl) openPhotos([{ url: r.lastPhotoUrl, title: `กล่อง ${place(r)} · ${r.name} (ลบแล้ว)`, subtitle: facts(r) }])
  else toast.add({ severity: 'info', summary: 'ปูที่ลบแล้ว (บันทึกผิด) ดูได้แค่ในรายการนี้', life: 3000 })
}
</script>

<template>
  <div class="flex flex-col gap-3">
    <div class="fd-hist-tools">
      <div class="fd-chips" role="group" aria-label="สถานะ">
        <button type="button" class="fd-chip" :class="{ 'is-on': !status }" @click="status = null">ทั้งหมด {{ allCount }}</button>
        <button v-for="s in STATUS" :key="s.value" type="button" class="fd-chip" :class="{ 'is-on': status === s.value }" @click="status = s.value">
          {{ s.label }} {{ page?.counts[s.value] ?? 0 }}
        </button>
      </div>
      <div class="fd-hist-row2">
        <div class="fd-chips" role="group" aria-label="ชนิดปู">
          <button type="button" class="fd-chip" :class="{ 'is-on': !type }" @click="type = null">ทุกชนิด</button>
          <button v-for="t in CRAB_TYPES" :key="t.value" type="button" class="fd-chip" :class="{ 'is-on': type === t.value }" @click="type = t.value">{{ t.label }}</button>
        </div>
        <IconField class="fd-hist-search">
          <InputIcon class="pi pi-search" />
          <InputText v-model="q" placeholder="ค้นชื่อปู / กล่อง" aria-label="ค้นชื่อปูหรือกล่อง" class="w-full" />
        </IconField>
      </div>
    </div>

    <div class="card fd-hist-list">
      <div v-if="loading && !page" class="flex justify-center py-8"><ProgressSpinner style="width: 2.5rem; height: 2.5rem" /></div>
      <p v-else-if="!page?.items.length" class="m-0 text-center text-muted-color py-4">ไม่พบปู</p>
      <ul v-else class="fd-hist-ul" :class="{ 'is-loading': loading }">
        <li v-for="r in page.items" :key="r.id">
          <button type="button" class="fd-hrow" :class="`is-${r.status.toLowerCase()}`" @click="open(r)">
            <span class="fd-hrow-thumb">
              <img v-if="r.lastPhotoUrl" :src="r.lastPhotoUrl" alt="" loading="lazy" />
              <span v-else aria-hidden="true">🦀</span>
            </span>
            <span class="fd-hrow-main">
              <span class="fd-hrow-title">
                <b>{{ place(r) }}</b>
                <span v-if="r.name !== place(r)" class="text-muted-color">· {{ r.name }}</span>
                <Tag :value="crabTypeOf(r.type).label" severity="secondary" />
                <Tag :value="statusOf(r.status).label" :severity="statusOf(r.status).severity" />
              </span>
              <span class="fd-hrow-sub">ล็อต {{ fmtDayShort(r.lot.receivedAt) }} · อยู่ในฟาร์ม {{ daysIn(r) }} วัน</span>
              <span class="fd-hrow-sub">{{ facts(r) }}</span>
              <span v-if="ending(r)" class="fd-hrow-end">{{ ending(r) }}</span>
            </span>
            <i class="pi pi-angle-right text-muted-color" />
          </button>
        </li>
      </ul>
      <Paginator
        v-if="page && page.total > 15"
        :first="first"
        :rows="size"
        :total-records="page.total"
        :rows-per-page-options="[15, 30, 50]"
        template="PrevPageLink CurrentPageReport NextPageLink RowsPerPageDropdown"
        current-page-report-template="{first}–{last} จาก {totalRecords}"
        class="fd-hist-pager"
        @page="onPage"
      />
    </div>
  </div>
</template>

<style scoped lang="scss">
.fd-hist-tools {
  display: flex;
  flex-direction: column;
  gap: 0.5rem;
}
.fd-hist-row2 {
  display: flex;
  flex-wrap: wrap;
  gap: 0.5rem 1rem;
  align-items: center;
}
.fd-hist-search {
  flex: 1 1 14rem;
  max-width: 22rem;
}
.fd-chips {
  display: flex;
  flex-wrap: wrap;
  gap: 0.35rem;
}
.fd-chip {
  min-height: 2.5rem;
  padding: 0 0.85rem;
  border-radius: 999px;
  border: 1px solid var(--surface-border);
  background: var(--surface-card);
  color: inherit;
  font: inherit;
  cursor: pointer;
  white-space: nowrap;
  &.is-on {
    background: var(--p-primary-color);
    border-color: var(--p-primary-color);
    color: var(--p-primary-contrast-color);
    font-weight: 600;
  }
}
.fd-hist-list {
  margin: 0;
  padding: 0.5rem 1rem;
  scroll-margin-top: 6rem;
}
.fd-hist-ul {
  list-style: none;
  margin: 0;
  padding: 0;
  &.is-loading {
    opacity: 0.6;
  }
  li + li {
    border-top: 1px solid var(--surface-border);
  }
}
.fd-hrow {
  display: flex;
  align-items: center;
  gap: 0.8rem;
  width: 100%;
  padding: 0.7rem 0;
  border: 0;
  background: transparent;
  color: inherit;
  font: inherit;
  text-align: left;
  cursor: pointer;
  &.is-deleted .fd-hrow-main {
    opacity: 0.7;
  }
}
.fd-hrow-thumb {
  flex: 0 0 auto;
  width: 4rem;
  height: 3rem;
  border-radius: 0.5rem;
  overflow: hidden;
  background: var(--surface-ground);
  display: flex;
  align-items: center;
  justify-content: center;
  font-size: 1.3rem;
  img {
    width: 100%;
    height: 100%;
    object-fit: cover;
  }
}
.fd-hrow-main {
  flex: 1;
  min-width: 0;
  display: flex;
  flex-direction: column;
  gap: 0.1rem;
}
.fd-hrow-title {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 0.35rem;
  font-size: 1.05rem;
}
.fd-hrow-sub {
  font-size: 0.9rem;
  color: var(--text-color-secondary);
}
.fd-hrow-end {
  font-size: 0.95rem;
  font-weight: 500;
}
.fd-hist-pager {
  border-top: 1px solid var(--surface-border);
  border-radius: 0;
  padding: 0.5rem 0 0;
  :deep(.p-paginator-content) {
    flex-wrap: wrap;
  }
}
</style>
