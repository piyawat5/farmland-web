<script setup lang="ts">
import { onMounted, ref, computed, watch } from 'vue'
import { storeToRefs } from 'pinia'
import { useDisplay } from 'vuetify'
import { crabApi } from '@/services'
import { baht, shortDate, gramLabel } from '@/lib/format'
import { useSystemStore } from '@/stores/system'
import { useUiStore } from '@/stores/ui'
import type { CrabLogEntry, CrabHistory, CrabType, CrabStatus } from '@/types/api'

// ข้อ 4.3: ประวัติปูทุกตัว (รวมขายแล้ว/ตาย/ถูกลบ) — เคยอยู่กล่องไหน ขายไปเท่าไร ลบเมื่อไร + log แยกโซน
const systemStore = useSystemStore()
const { activeId } = storeToRefs(systemStore)
const ui = useUiStore()
const { mobile } = useDisplay()

const loading = ref(true)
const items = ref<CrabLogEntry[]>([])

const typeLabel: Record<CrabType, string> = { MEAT: 'ปูเนื้อ', EGG: 'ปูไข่', UNKNOWN: 'ไม่ระบุ' }
const statusText: Record<CrabStatus, string> = {
  FATTENING: 'กำลังขุน',
  READY: 'พร้อมขาย',
  SOLD: 'ขายแล้ว',
  DEAD: 'ตาย',
}
const statusColor: Record<CrabStatus, string> = {
  FATTENING: 'orange',
  READY: 'green',
  SOLD: 'blue',
  DEAD: 'grey',
}
const zoneLabel: Record<string, string> = {
  MEASURE: 'วัดค่า',
  CLASSIFY: 'จัดชนิด',
  FEEDING: 'การกิน',
  SOURCE: 'ที่มา/ต้นทุน',
}

// ── กรอง ──
const showDeleted = ref(true)
const filtered = computed(() =>
  showDeleted.value ? items.value : items.value.filter((c) => !c.deletedAt),
)

async function load() {
  loading.value = true
  try {
    items.value = await crabApi.log(activeId.value ?? undefined)
  } catch (e) {
    ui.error(e)
  } finally {
    loading.value = false
  }
}
onMounted(() => systemStore.load().then(load))
watch(activeId, load)

function crabName(c: CrabLogEntry): string {
  return c.code || (c.box?.code ?? '') || `#${c.id}`
}

// ── log แยกโซนของปู 1 ตัว (dialog) ──
const logDialog = ref(false)
const logCrab = ref<CrabLogEntry | null>(null)
function openLog(c: CrabLogEntry) {
  logCrab.value = c
  logDialog.value = true
}

// แปลง snapshot เป็นบรรทัดอ่านง่าย
const SNAP_LABEL: Record<string, string> = {
  weightG: 'น้ำหนัก (ก.)',
  currentFirmnessPct: '%ไข่/แน่น',
  lastCheckedAt: 'วันเช็ค',
  feedingNote: 'การกิน',
  type: 'ชนิด',
  sex: 'เพศ',
  grade: 'เกรด',
  status: 'สถานะ',
  purchasePrice: 'ราคาซื้อ',
  purchaseDate: 'วันที่ซื้อ',
}
function snapLines(h: CrabHistory): { label: string; value: string }[] {
  const out: { label: string; value: string }[] = []
  for (const [k, v] of Object.entries(h.snapshot)) {
    if (k === 'imageUrl' || k === 'imagePublicId') continue
    if (v == null || v === '') continue
    out.push({ label: SNAP_LABEL[k] ?? k, value: String(v) })
  }
  return out
}
function snapImage(h: CrabHistory): string | null {
  const url = (h.snapshot as { imageUrl?: string }).imageUrl
  return typeof url === 'string' && url ? url : null
}
</script>

<template>
  <div>
    <div class="d-flex align-center mb-4 flex-wrap ga-2">
      <h1 class="text-h5 font-weight-bold">ประวัติปูทั้งหมด</h1>
      <v-spacer />
      <v-switch v-model="showDeleted" label="แสดงปูที่ถูกลบ" color="primary" density="compact" hide-details />
      <v-btn variant="text" prepend-icon="mdi-refresh" :loading="loading" @click="load">รีเฟรช</v-btn>
    </div>

    <v-alert type="info" variant="tonal" density="compact" class="mb-4">
      ปูทุกตัวที่เคยเลี้ยง — รวมที่ขายไปแล้วและที่ถูกลบ (soft delete) · กด "ดู log" เพื่อดูประวัติการบันทึกทั้งหมด
    </v-alert>

    <v-card>
      <v-table v-if="!loading" class="freeze-first crablog-table">
        <thead>
          <tr>
            <th>รหัส / กล่อง</th>
            <th>จัดการ</th>
            <th>สถานะ</th>
            <th>ชนิด</th>
            <th class="text-right">น้ำหนัก</th>
            <th class="text-right">ราคาซื้อ</th>
            <th class="text-right">ราคาขาย</th>
            <th>วันที่</th>
          </tr>
        </thead>
        <tbody>
          <tr v-for="c in filtered" :key="c.id" :class="{ 'crablog-deleted': c.deletedAt }">
            <td class="font-weight-medium text-no-wrap">
              {{ crabName(c) }}
              <span v-if="c.box?.code" class="text-caption text-medium-emphasis">({{ c.box.code }})</span>
            </td>
            <td class="text-no-wrap">
              <v-btn size="x-small" variant="tonal" prepend-icon="mdi-history" @click="openLog(c)">
                ดู log ({{ c.history.length }})
              </v-btn>
            </td>
            <td class="text-no-wrap">
              <v-chip :color="statusColor[c.status]" size="x-small" label>{{ statusText[c.status] }}</v-chip>
              <v-chip v-if="c.deletedAt" color="error" size="x-small" label class="ms-1">ถูกลบ</v-chip>
            </td>
            <td>{{ typeLabel[c.type] }}</td>
            <td class="text-right">{{ gramLabel(c.weightG) }}</td>
            <td class="text-right">{{ baht(c.purchasePrice) }}</td>
            <td class="text-right">{{ c.sellPrice != null ? baht(c.sellPrice) : '—' }}</td>
            <td class="text-no-wrap text-caption">
              <div>ซื้อ: {{ shortDate(c.purchaseDate) }}</div>
              <div v-if="c.sellDate">ขาย: {{ shortDate(c.sellDate) }}</div>
              <div v-if="c.deletedAt" class="text-error">ลบ: {{ shortDate(c.deletedAt) }}</div>
            </td>
          </tr>
          <tr v-if="!filtered.length">
            <td colspan="8" class="text-center text-medium-emphasis py-6">ยังไม่มีประวัติปู</td>
          </tr>
        </tbody>
      </v-table>
      <v-card-text v-else><v-skeleton-loader type="table-row@6" /></v-card-text>
    </v-card>

    <!-- log แยกโซนของปู 1 ตัว -->
    <v-dialog v-model="logDialog" :fullscreen="mobile" :max-width="mobile ? undefined : 560" scrollable>
      <v-card v-if="logCrab">
        <v-card-title class="d-flex align-center ga-2">
          <v-icon icon="mdi-history" />
          ประวัติปู {{ crabName(logCrab) }}
        </v-card-title>
        <v-divider />
        <v-card-text>
          <div v-if="!logCrab.history.length" class="text-medium-emphasis text-center py-6">
            ยังไม่มีประวัติการบันทึก
          </div>
          <div v-for="h in logCrab.history" :key="h.id" class="log-row">
            <div class="d-flex align-center ga-2 mb-1">
              <v-chip size="x-small" label variant="tonal">{{ zoneLabel[h.zone] ?? h.zone }}</v-chip>
              <span class="text-caption text-medium-emphasis">{{ shortDate(h.recordedAt) }}</span>
            </div>
            <div class="d-flex flex-wrap ga-3">
              <div v-for="ln in snapLines(h)" :key="ln.label" class="text-body-2">
                <span class="text-medium-emphasis">{{ ln.label }}:</span> <strong>{{ ln.value }}</strong>
              </div>
            </div>
            <v-img v-if="snapImage(h)" :src="snapImage(h)!" max-width="120" class="mt-1 rounded" cover />
          </div>
        </v-card-text>
        <v-divider />
        <v-card-actions>
          <v-spacer />
          <v-btn @click="logDialog = false">ปิด</v-btn>
        </v-card-actions>
      </v-card>
    </v-dialog>
  </div>
</template>

<style scoped>
.crablog-table :deep(table) {
  min-width: 720px;
}
.crablog-deleted {
  opacity: 0.6;
}
.log-row {
  padding: 8px 0;
  border-bottom: 1px solid rgba(128, 128, 128, 0.18);
}
.log-row:last-child {
  border-bottom: none;
}
</style>
