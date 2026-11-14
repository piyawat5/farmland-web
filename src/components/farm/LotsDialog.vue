<script setup lang="ts">
import { ref, watch } from 'vue'
import { useToast } from 'primevue/usetoast'
import { api, errorMessage } from '@/api'
import type { LotDetail, LotSummary } from '@/api/types'
import { useAuthStore } from '@/stores/auth'
import { useFarmStore } from '@/stores/farm'
import { boxLabel, crabTypeOf } from '@/lib/farm'
import { fmtDayLong, relDay } from '@/lib/date'
import { fmtBaht, fmtWeight } from '@/lib/format'

// ════════════════════════════════════════════════════════════════════
//  ล็อตปู — ดูทุกล็อตของระบบนี้ + ใส่ราคาที่ค้างไว้ (ล็อตไม่มีราคาอยู่บนสุด มีพื้นสีเตือน)
//  ใส่ราคาแล้วระบบแบ่งต้นทุนให้ปูทุกตัวตามน้ำหนักเอง
// ════════════════════════════════════════════════════════════════════

const visible = defineModel<boolean>('visible', { required: true })
const props = defineProps<{ focusLotId?: number | null }>()

const farm = useFarmStore()
const auth = useAuthStore()
const toast = useToast()

const lots = ref<LotSummary[]>([])
const loading = ref(false)
const costInput = ref<Record<number, number | null>>({})
const savingId = ref<number | null>(null)
const openId = ref<number | null>(null)
const detail = ref<LotDetail | null>(null)
const editingId = ref<number | null>(null)

async function load() {
  loading.value = true
  try {
    const list = await api.lots.list({ systemId: farm.current?.id })
    // ยังไม่ใส่ราคาขึ้นก่อน แล้วค่อยเรียงล่าสุดก่อน
    lots.value = [...list.filter((l) => l.totalCost == null && l.crabCount > 0), ...list.filter((l) => !(l.totalCost == null && l.crabCount > 0))]
  } catch (e) {
    toast.add({ severity: 'error', summary: errorMessage(e), life: 4000 })
  } finally {
    loading.value = false
  }
}

watch(visible, async (open) => {
  if (!open) return
  openId.value = null
  detail.value = null
  editingId.value = null
  costInput.value = {}
  await load()
  if (props.focusLotId) void toggle(props.focusLotId)
})

async function toggle(id: number) {
  if (openId.value === id) {
    openId.value = null
    return
  }
  openId.value = id
  detail.value = null
  detail.value = await api.lots.get(id).catch(() => null)
}

async function saveCost(lot: LotSummary) {
  const v = costInput.value[lot.id]
  if (v == null) return
  savingId.value = lot.id
  try {
    await api.lots.update(lot.id, { totalCost: v })
    toast.add({ severity: 'success', summary: 'ใส่ราคาแล้ว แบ่งต้นทุนให้ทุกตัวตามน้ำหนัก', life: 3500 })
    editingId.value = null
    await load()
    if (openId.value === lot.id) detail.value = await api.lots.get(lot.id)
    void farm.refresh()
  } catch (e) {
    toast.add({ severity: 'error', summary: errorMessage(e), life: 4000 })
  } finally {
    savingId.value = null
  }
}

function startEdit(lot: LotSummary) {
  editingId.value = lot.id
  costInput.value[lot.id] = lot.totalCost
}

const avg = (l: LotSummary) => (l.totalCost != null && l.crabCount ? l.totalCost / l.crabCount : null)
</script>

<template>
  <Dialog v-model:visible="visible" modal header="ล็อตปู" :style="{ width: '42rem' }" :breakpoints="{ '640px': '100vw' }" :dismissable-mask="true">
    <div v-if="loading && !lots.length" class="flex justify-center py-6"><ProgressSpinner style="width: 2.5rem; height: 2.5rem" /></div>
    <p v-else-if="!lots.length" class="text-muted-color">ยังไม่มีล็อต — กด "รับปูเข้า" เพื่อเริ่ม</p>

    <div v-else class="flex flex-col gap-3">
      <div v-for="l in lots" :key="l.id" class="fd-lot" :class="{ 'is-missing': l.totalCost == null && l.crabCount > 0 }">
        <button type="button" class="fd-lot-head" @click="toggle(l.id)">
          <div class="flex-1 min-w-0 text-left">
            <div class="font-semibold">ล็อต {{ fmtDayLong(l.receivedAt) }} <span class="text-sm text-muted-color">({{ relDay(l.receivedAt) }})</span></div>
            <div class="text-sm text-muted-color">
              {{ l.seller?.name ?? 'ไม่ระบุคนขาย' }} · {{ l.crabCount }} ตัว
              <template v-if="l.soldCount"> · ขายแล้ว {{ l.soldCount }}</template>
              <template v-if="l.deadCount"> · ตาย {{ l.deadCount }}</template>
            </div>
          </div>
          <div v-if="l.totalCost != null" class="text-right">
            <div class="font-semibold">{{ fmtBaht(l.totalCost) }}</div>
            <div v-if="avg(l) != null" class="text-xs text-muted-color">เฉลี่ยตัวละ {{ fmtBaht(Math.round(avg(l)!)) }}</div>
          </div>
          <i class="pi" :class="openId === l.id ? 'pi-chevron-up' : 'pi-chevron-down'" />
        </button>

        <!-- ใส่ / แก้ราคา -->
        <div v-if="(l.totalCost == null && l.crabCount > 0) || editingId === l.id" class="fd-cost">
          <span v-if="l.totalCost == null" class="font-medium text-amber-600"><i class="pi pi-exclamation-triangle" /> ยังไม่ใส่ราคา</span>
          <div class="flex gap-2">
            <InputNumber v-model="costInput[l.id]" :min="0" placeholder="ราคาทั้งล็อต (บาท)" class="flex-1" input-class="w-full" />
            <Button label="บันทึก" icon="pi pi-save" :loading="savingId === l.id" :disabled="costInput[l.id] == null" @click="saveCost(l)" />
          </div>
        </div>

        <div v-if="openId === l.id" class="fd-detail">
          <div v-if="!detail" class="py-3 text-center"><ProgressSpinner style="width: 1.6rem; height: 1.6rem" /></div>
          <template v-else>
            <div v-for="c in detail.crabs" :key="c.id" class="fd-crab">
              <span class="fd-dot" :style="{ background: crabTypeOf(c.type).color }" />
              <span class="flex-1 min-w-0 truncate">
                {{ c.name }}
                <span v-if="c.box && farm.grid && boxLabel(farm.grid.system.layout, c.box.side, c.box.code) !== c.name" class="text-xs text-muted-color">
                  · กล่อง {{ boxLabel(farm.grid.system.layout, c.box.side, c.box.code) }}
                </span>
              </span>
              <Tag v-if="c.status !== 'ALIVE'" :value="c.status === 'DEAD' ? 'ตาย' : 'ขายแล้ว'" :severity="c.status === 'DEAD' ? 'danger' : 'success'" />
              <span class="text-sm text-muted-color">{{ c.lastWeightG != null ? fmtWeight(c.lastWeightG, auth.weightUnit) : '–' }}</span>
              <span class="fd-cost-cell">{{ c.allocatedCost != null ? fmtBaht(c.allocatedCost) : '–' }}</span>
            </div>
            <Button v-if="l.totalCost != null && editingId !== l.id" label="แก้ราคาล็อต" icon="pi pi-pencil" size="small" text class="mt-2" @click="startEdit(l)" />
          </template>
        </div>
      </div>
    </div>
  </Dialog>
</template>

<style scoped lang="scss">
.fd-lot {
  border-radius: 1rem;
  border: 1px solid var(--surface-border);
  overflow: hidden;

  &.is-missing {
    border: 2px solid #f59e0b;
    background: rgba(245, 158, 11, 0.08);
  }
}

.fd-lot-head {
  display: flex;
  align-items: center;
  gap: 0.75rem;
  width: 100%;
  min-height: 3.5rem;
  padding: 0.75rem 1rem;
  border: 0;
  background: transparent;
  color: inherit;
  font: inherit;
  cursor: pointer;
}

.fd-cost {
  display: flex;
  flex-direction: column;
  gap: 0.5rem;
  padding: 0 1rem 0.9rem;
}

.fd-detail {
  padding: 0.25rem 1rem 0.75rem;
  border-top: 1px solid var(--surface-border);
}

.fd-crab {
  display: flex;
  align-items: center;
  gap: 0.6rem;
  min-height: 2.4rem;
  border-bottom: 1px dashed var(--surface-border);
}

.fd-dot {
  width: 0.6rem;
  height: 0.6rem;
  border-radius: 999px;
  flex: 0 0 auto;
}

.fd-cost-cell {
  min-width: 4.5rem;
  text-align: right;
  font-weight: 600;
}
</style>
