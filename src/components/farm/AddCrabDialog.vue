<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { useToast } from 'primevue/usetoast'
import { api, errorMessage } from '@/api'
import type { CrabBox, LotSummary } from '@/api/types'
import SelectOrCreate from '@/components/SelectOrCreate.vue'
import { useFarmStore } from '@/stores/farm'
import { useAuthStore } from '@/stores/auth'
import { checkProblem, draftToInput, emptyDraft, type CheckDraft } from '@/lib/checkDraft'
import { boxLabel } from '@/lib/farm'
import { fmtDayLong, fmtDayShort } from '@/lib/date'
import CrabQuickForm from './CrabQuickForm.vue'

// ════════════════════════════════════════════════════════════════════
//  เพิ่มปูลงกล่องโดยตรง (แตะกล่องว่าง / "เพิ่มอีกตัวในกล่องนี้")
//  ต้องบอกว่ามาจากล็อตไหน — เลือกล็อตล่าสุดไว้ให้แล้ว หรือ "ล็อตใหม่" (ปูทุกตัวต้องมีล็อต)
// ════════════════════════════════════════════════════════════════════

const box = defineModel<CrabBox | null>('box', { required: true })
const emit = defineEmits<{ added: [crabId: number] }>()

const farm = useFarmStore()
const auth = useAuthStore()
const toast = useToast()

const NEW_LOT = -1
const lots = ref<LotSummary[]>([])
const lotChoice = ref<number>(NEW_LOT)
const sellerId = ref<number | null>(null)
const cost = ref<number | null>(null)
const pick = ref({ ...farm.lastPick })
const tie = ref<string | null>(null)
const draft = ref<CheckDraft>(emptyDraft())
const busy = ref(false)
const saving = ref(false)

const visible = computed({
  get: () => box.value != null,
  set: (v) => {
    if (!v) box.value = null
  },
})

watch(box, async (b) => {
  if (!b) return
  pick.value = { ...farm.lastPick }
  tie.value = null
  draft.value = emptyDraft()
  sellerId.value = null
  cost.value = null
  lots.value = await api.lots.list({ systemId: farm.current?.id }).catch(() => [])
  lotChoice.value = lots.value[0]?.id ?? NEW_LOT
})

const lotOptions = computed(() => [
  ...lots.value.map((l) => ({
    id: l.id,
    label: `ล็อต ${fmtDayShort(l.receivedAt)}${l.seller ? ` · ${l.seller.name}` : ''} (${l.aliveCount} ตัว)`,
  })),
  { id: NEW_LOT, label: '+ ล็อตใหม่ (ซื้อวันนี้)' },
])

const occupied = computed(() => (box.value ? (farm.grid?.crabs ?? []).filter((c) => c.boxId === box.value!.id).length : 0))
const title = computed(() => (box.value && farm.grid ? `กล่อง ${boxLabel(farm.grid.system.layout, box.value.side, box.value.code)}` : ''))
const problem = computed(() => checkProblem(draft.value, pick.value.type, { unit: auth.weightUnit }))
// ปูที่ยังไม่ได้ชั่ง/ถ่ายรูปก็เพิ่มได้ (อาจแค่ย้ายมาใส่ก่อน)
const hasCheck = computed(() => draft.value.weightG != null || draft.value.pct != null || !!draft.value.photo || !!draft.value.note.trim())

async function save() {
  const b = box.value
  if (!b || (hasCheck.value && problem.value) || busy.value || saving.value) return
  saving.value = true
  try {
    const crab = await api.crabs.create({
      boxId: b.id,
      ...(lotChoice.value === NEW_LOT ? { newLot: { sellerId: sellerId.value, totalCost: cost.value } } : { lotId: lotChoice.value }),
      type: pick.value.type,
      sex: pick.value.sex,
      grade: pick.value.grade,
      cableTieColor: tie.value,
      check: hasCheck.value ? draftToInput(draft.value, pick.value.type) : undefined,
    })
    farm.rememberPick(pick.value)
    toast.add({ severity: 'success', summary: `เพิ่ม ${crab.name} แล้ว`, life: 2000 })
    box.value = null
    emit('added', crab.id)
  } catch (e) {
    toast.add({ severity: 'error', summary: errorMessage(e), life: 5000 })
  } finally {
    saving.value = false
  }
}
</script>

<template>
  <Dialog v-model:visible="visible" modal header="เพิ่มปู" :style="{ width: '36rem' }" :breakpoints="{ '640px': '100vw' }" :dismissable-mask="!saving">
    <div v-if="box" class="flex flex-col gap-4">
      <div class="fd-lot">
        <span class="font-medium">ปูตัวนี้มาจากล็อตไหน?</span>
        <Select v-model="lotChoice" :options="lotOptions" option-label="label" option-value="id" class="w-full" />
        <template v-if="lotChoice === NEW_LOT">
          <span class="text-sm text-muted-color">ล็อตใหม่ วันที่รับ = {{ fmtDayLong(new Date()) }} (ถ้ารับหลายตัว ใช้ปุ่ม "รับปูเข้า" จะเร็วกว่า)</span>
          <SelectOrCreate v-model="sellerId" type="SELLER" placeholder="ซื้อจากใคร (ไม่ใส่ก็ได้)" />
          <InputNumber v-model="cost" :min="0" placeholder="ราคา (บาท) ใส่ทีหลังได้" class="w-full" input-class="w-full" />
        </template>
      </div>

      <CrabQuickForm v-model:pick="pick" v-model:tie="tie" v-model:draft="draft" v-model:busy="busy" :box-title="title" :occupied="occupied" />
      <Message v-if="hasCheck && problem" severity="warn" size="small">{{ problem }}</Message>
    </div>

    <template #footer>
      <Button label="ยกเลิก" text severity="secondary" @click="box = null" />
      <Button
        :label="busy ? 'รอรูป/AI สักครู่…' : 'เพิ่มปู'"
        icon="pi pi-check"
        :loading="saving"
        :disabled="(hasCheck && !!problem) || busy"
        @click="save"
      />
    </template>
  </Dialog>
</template>

<style scoped>
.fd-lot {
  display: flex;
  flex-direction: column;
  gap: 0.5rem;
  padding: 0.9rem;
  border-radius: 0.9rem;
  background: var(--surface-hover);
}
</style>
