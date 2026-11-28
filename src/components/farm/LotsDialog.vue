<script setup lang="ts">
import { ref, watch } from 'vue'
import { useToast } from 'primevue/usetoast'
import { api, errorMessage } from '@/api'
import type { LotDetail, LotSummary, NewLotInput } from '@/api/types'
import SelectOrCreate from '@/components/SelectOrCreate.vue'
import { useAuthStore } from '@/stores/auth'
import { useFarmStore } from '@/stores/farm'
import { boxLabel, crabTypeOf } from '@/lib/farm'
import { dayOffset, fmtDayLong, relDay } from '@/lib/date'
import { fmtBaht, fmtWeight } from '@/lib/format'

// ════════════════════════════════════════════════════════════════════
//  ล็อตปู — ดูทุกล็อตของระบบนี้ + ใส่ราคาที่ค้างไว้ (ล็อตไม่มีราคาอยู่บนสุด มีพื้นสีเตือน)
//  ใส่ราคาแล้วระบบแบ่งต้นทุนให้ปูทุกตัวตามน้ำหนักเอง
//  ✏️ แก้ไขล็อต: วันที่รับ · คนขาย · ราคา (ผู้ใช้ 2026-11-22: หาที่แก้วันรับปูไม่เจอ ไปแก้วันเช็คทีละตัวแทน)
//    เปลี่ยนวันที่รับ = "เลี้ยงมากี่วัน" นับใหม่ทั้งล็อต + รอบเช็คตอนรับเข้าเลื่อนตาม (backend lot.service)
// ════════════════════════════════════════════════════════════════════

const visible = defineModel<boolean>('visible', { required: true })
/** focusEdit = เปิดฟอร์มแก้ล็อต focusLotId เลย (จากป๊อปอัปปู "แก้ไขล็อต") */
const props = defineProps<{ focusLotId?: number | null; focusEdit?: boolean }>()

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
const form = ref<{ date: Date; sellerId: number | null; cost: number | null }>({ date: new Date(), sellerId: null, cost: null })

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
  if (props.focusLotId) {
    const lot = lots.value.find((l) => l.id === props.focusLotId)
    if (props.focusEdit && lot) startEdit(lot)
    void toggle(props.focusLotId)
  }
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

async function afterSave(lotId: number) {
  editingId.value = null
  await load()
  if (openId.value === lotId) detail.value = await api.lots.get(lotId).catch(() => null)
  void farm.refresh()
}

async function saveCost(lot: LotSummary) {
  const v = costInput.value[lot.id]
  if (v == null || savingId.value) return
  savingId.value = lot.id
  try {
    await api.lots.update(lot.id, { totalCost: v })
    toast.add({ severity: 'success', summary: 'ใส่ราคาแล้ว แบ่งต้นทุนให้ทุกตัวตามน้ำหนัก', life: 3500 })
    await afterSave(lot.id)
  } catch (e) {
    toast.add({ severity: 'error', summary: errorMessage(e), life: 4000 })
  } finally {
    savingId.value = null
  }
}

// ── แก้ไขล็อต ──
function startEdit(lot: LotSummary) {
  editingId.value = lot.id
  form.value = { date: new Date(lot.receivedAt), sellerId: lot.seller?.id ?? null, cost: lot.totalCost }
}

/** วันที่เลือกใหม่ + เวลาเดิมของล็อต (ไม่เลยตอนนี้) · วันเดิม = ไม่ส่ง */
function newReceivedAt(lot: LotSummary): string | undefined {
  const old = new Date(lot.receivedAt)
  const d = form.value.date
  if (dayOffset(d) === dayOffset(old)) return undefined
  const at = new Date(d.getFullYear(), d.getMonth(), d.getDate(), old.getHours(), old.getMinutes(), old.getSeconds())
  return (at.getTime() > Date.now() ? new Date() : at).toISOString()
}

async function saveEdit(lot: LotSummary) {
  if (savingId.value) return
  const input: NewLotInput = {}
  const at = newReceivedAt(lot)
  if (at) input.receivedAt = at
  if (form.value.sellerId !== (lot.seller?.id ?? null)) input.sellerId = form.value.sellerId
  // ราคาว่าง = ไม่เปลี่ยน (ล็อตที่ใส่ราคาแล้วไม่ย้อนกลับไปเป็น "ยังไม่ใส่ราคา")
  if (form.value.cost != null && form.value.cost !== lot.totalCost) input.totalCost = form.value.cost
  if (!Object.keys(input).length) {
    editingId.value = null
    return
  }
  savingId.value = lot.id
  try {
    await api.lots.update(lot.id, input)
    const parts = [at && 'วันที่รับ', input.sellerId !== undefined && 'คนขาย', input.totalCost !== undefined && 'ราคา'].filter(Boolean)
    toast.add({
      severity: 'success',
      summary: `แก้${parts.join(' ')}แล้ว`,
      detail: at ? `ปูในล็อตนี้นับวันเลี้ยงจาก${fmtDayLong(at)}` : undefined,
      life: 3500,
    })
    await afterSave(lot.id)
  } catch (e) {
    toast.add({ severity: 'error', summary: errorMessage(e), life: 4000 })
  } finally {
    savingId.value = null
  }
}

const avg = (l: LotSummary) => (l.totalCost != null && l.crabCount ? l.totalCost / l.crabCount : null)
</script>

<template>
  <Dialog v-model:visible="visible" modal header="ล็อตปู" :style="{ width: '42rem' }" :breakpoints="{ '640px': '100vw' }" :dismissable-mask="editingId == null">
    <div v-if="loading && !lots.length" class="flex justify-center py-6"><ProgressSpinner style="width: 2.5rem; height: 2.5rem" /></div>
    <p v-else-if="!lots.length" class="text-muted-color">ยังไม่มีล็อต กด "รับปูเข้า" เพื่อเริ่ม</p>

    <div v-else class="flex flex-col gap-3">
      <div v-for="l in lots" :key="l.id" class="fd-lot" :class="{ 'is-missing': l.totalCost == null && l.crabCount > 0, 'is-editing': editingId === l.id }">
        <button type="button" class="fd-lot-head" :aria-expanded="openId === l.id" @click="toggle(l.id)">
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

        <!-- ✏️ แก้ไขล็อต -->
        <div v-if="editingId === l.id" class="fd-edit">
          <div class="font-semibold text-lg">แก้ไขล็อต</div>
          <div class="flex flex-col gap-1">
            <span class="font-medium">วันที่รับปู</span>
            <DatePicker v-model="form.date" :max-date="new Date()" date-format="d/m/yy" show-icon class="w-full" input-class="fd-date" />
            <span class="text-sm text-muted-color">ใช้นับ "เลี้ยงมากี่วัน" ของปูทั้งล็อต · รอบเช็คตอนรับเข้าเลื่อนตามให้เอง</span>
          </div>
          <!-- ⚠️ ห้ามครอบ SelectOrCreate ด้วย <label> (แตะช่องแล้วปุ่มเพิ่มคนขายเด้ง) -->
          <div class="flex flex-col gap-1">
            <span class="font-medium">ซื้อจากใคร</span>
            <SelectOrCreate v-model="form.sellerId" type="SELLER" />
          </div>
          <div class="flex flex-col gap-1">
            <span class="font-medium">ราคาทั้งล็อต (บาท)</span>
            <InputNumber v-model="form.cost" :min="0" :placeholder="l.totalCost == null ? 'ยังไม่รู้ เว้นว่างไว้ก่อนได้' : 'ราคาทั้งล็อต'" class="w-full" input-class="w-full" />
          </div>
          <div class="flex gap-2">
            <Button label="ยกเลิก" severity="secondary" text @click="editingId = null" />
            <Button label="บันทึก" icon="pi pi-check" class="flex-1" :loading="savingId === l.id" @click="saveEdit(l)" />
          </div>
        </div>

        <!-- ใส่ราคาที่ค้าง -->
        <div v-else-if="l.totalCost == null && l.crabCount > 0" class="fd-cost">
          <span class="font-medium text-amber-600"><i class="pi pi-exclamation-triangle" /> ยังไม่ใส่ราคา</span>
          <div class="flex gap-2">
            <InputNumber v-model="costInput[l.id]" :min="0" placeholder="ราคาทั้งล็อต (บาท)" class="flex-1" input-class="w-full" />
            <Button label="บันทึก" icon="pi pi-save" :loading="savingId === l.id" :disabled="costInput[l.id] == null" @click="saveCost(l)" />
          </div>
        </div>

        <div v-if="editingId !== l.id" class="fd-lot-foot">
          <Button label="แก้ไขล็อต (วันที่รับ · คนขาย · ราคา)" icon="pi pi-pencil" size="small" text @click="startEdit(l)" />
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
              <span class="text-sm text-muted-color">{{ c.lastWeightG != null ? fmtWeight(c.lastWeightG, auth.weightUnit) : '-' }}</span>
              <span class="fd-cost-cell">{{ c.allocatedCost != null ? fmtBaht(c.allocatedCost) : '-' }}</span>
            </div>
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
  &.is-editing {
    border: 2px solid var(--p-primary-color);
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

.fd-edit {
  display: flex;
  flex-direction: column;
  gap: 0.9rem;
  padding: 0.25rem 1rem 1rem;
}

.fd-lot-foot {
  padding: 0 0.5rem 0.4rem;
  margin-top: -0.35rem;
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
