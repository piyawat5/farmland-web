<script setup lang="ts">
import { onMounted, reactive, ref } from 'vue'
import { useConfirm } from 'primevue/useconfirm'
import { useToast } from 'primevue/usetoast'
import { api, errorMessage } from '@/api'
import type { Plan, PlanInput } from '@/api/types'
import { fmtBaht } from '@/lib/format'

// แพ็กเกจ & ราคา — ลูกค้าเห็นเฉพาะที่ "เปิดขาย" · ที่มีคนซื้อแล้วลบไม่ได้ ให้ปิดขายแทน
const toast = useToast()
const confirm = useConfirm()

const plans = ref<Plan[]>([])
const loading = ref(false)

async function load() {
  loading.value = true
  try {
    plans.value = await api.admin.plans()
  } catch (e) {
    toast.add({ severity: 'error', summary: errorMessage(e), life: 4000 })
  } finally {
    loading.value = false
  }
}
onMounted(load)

const editing = ref<Plan | null>(null)
const dialogOpen = ref(false)
const saving = ref(false)
const form = reactive<PlanInput & { lifetime: boolean }>({
  code: '',
  name: '',
  description: null,
  priceTHB: 0,
  durationDays: 30,
  active: true,
  sortOrder: 0,
  lifetime: false,
})

function openNew() {
  editing.value = null
  Object.assign(form, { code: '', name: '', description: null, priceTHB: 0, durationDays: 30, active: true, sortOrder: plans.value.length + 1, lifetime: false })
  dialogOpen.value = true
}
function openEdit(p: Plan) {
  editing.value = p
  Object.assign(form, { ...p, lifetime: p.durationDays == null })
  dialogOpen.value = true
}

async function save() {
  saving.value = true
  const { lifetime, ...rest } = form
  const body: PlanInput = { ...rest, durationDays: lifetime ? null : rest.durationDays, description: rest.description || null }
  try {
    if (editing.value) await api.admin.updatePlan(editing.value.id, body)
    else await api.admin.createPlan(body)
    dialogOpen.value = false
    toast.add({ severity: 'success', summary: 'บันทึกแพ็กเกจแล้ว', life: 2500 })
    await load()
  } catch (e) {
    toast.add({ severity: 'error', summary: errorMessage(e), life: 4000 })
  } finally {
    saving.value = false
  }
}

function remove(p: Plan) {
  confirm.require({
    header: `ลบแพ็กเกจ ${p.name}?`,
    message: 'ลบได้เฉพาะแพ็กเกจที่ยังไม่มีใครซื้อ',
    acceptLabel: 'ลบ',
    rejectLabel: 'ไม่',
    acceptProps: { severity: 'danger' },
    accept: async () => {
      try {
        await api.admin.deletePlan(p.id)
        await load()
      } catch (e) {
        toast.add({ severity: 'error', summary: errorMessage(e), life: 5000 })
      }
    },
  })
}
</script>

<template>
  <div class="card">
    <div class="flex flex-wrap items-center justify-between gap-3 mb-4">
      <h1 class="page-title">แพ็กเกจ & ราคา</h1>
      <Button label="เพิ่มแพ็กเกจ" icon="pi pi-plus" @click="openNew" />
    </div>

    <DataTable :value="plans" :loading="loading" data-key="id" scrollable>
      <Column field="name" header="ชื่อ" style="min-width: 10rem">
        <template #body="{ data }">
          <div class="font-medium">{{ data.name }}</div>
          <div class="text-sm text-muted-color">{{ data.code }}</div>
        </template>
      </Column>
      <Column header="ราคา" style="min-width: 7rem">
        <template #body="{ data }">{{ fmtBaht(data.priceTHB) }}</template>
      </Column>
      <Column header="ใช้ได้" style="min-width: 7rem">
        <template #body="{ data }">{{ data.durationDays == null ? 'ตลอดไป' : `${data.durationDays} วัน` }}</template>
      </Column>
      <Column header="สถานะ" style="min-width: 7rem">
        <template #body="{ data }">
          <Tag :value="data.active ? 'เปิดขาย' : 'ปิดขาย'" :severity="data.active ? 'success' : 'secondary'" />
        </template>
      </Column>
      <Column style="width: 7rem">
        <template #body="{ data }">
          <div class="flex gap-1">
            <Button icon="pi pi-pencil" text rounded aria-label="แก้ไข" @click="openEdit(data)" />
            <Button icon="pi pi-trash" text rounded severity="danger" aria-label="ลบ" @click="remove(data)" />
          </div>
        </template>
      </Column>
    </DataTable>

    <Dialog v-model:visible="dialogOpen" modal :header="editing ? 'แก้แพ็กเกจ' : 'เพิ่มแพ็กเกจ'" :style="{ width: '30rem' }" :breakpoints="{ '640px': '100vw' }">
      <div class="flex flex-col gap-3">
        <label class="flex flex-col gap-1">
          <span>ชื่อที่ลูกค้าเห็น</span>
          <InputText v-model="form.name" placeholder="เช่น รายเดือน" />
        </label>
        <label class="flex flex-col gap-1">
          <span>รหัส (ภาษาอังกฤษ ไม่ซ้ำ)</span>
          <InputText v-model="form.code" placeholder="เช่น MONTHLY" />
        </label>
        <label class="flex flex-col gap-1">
          <span>ราคา (บาท)</span>
          <InputNumber v-model="form.priceTHB" :min="0" :max-fraction-digits="2" />
        </label>
        <label class="flex items-center gap-3">
          <ToggleSwitch v-model="form.lifetime" />
          <span>ซื้อขาด (ไม่หมดอายุ)</span>
        </label>
        <label v-if="!form.lifetime" class="flex flex-col gap-1">
          <span>ใช้ได้กี่วัน</span>
          <InputNumber v-model="form.durationDays" :min="1" />
        </label>
        <label class="flex flex-col gap-1">
          <span>คำอธิบายสั้นๆ (ไม่ใส่ก็ได้)</span>
          <InputText v-model="form.description" placeholder="เช่น คุ้มกว่ารายเดือน" />
        </label>
        <label class="flex items-center gap-3">
          <ToggleSwitch v-model="form.active" />
          <span>เปิดขาย</span>
        </label>
      </div>
      <template #footer>
        <Button label="ยกเลิก" text severity="secondary" @click="dialogOpen = false" />
        <Button label="บันทึก" icon="pi pi-save" :loading="saving" :disabled="!form.name || !form.code" @click="save" />
      </template>
    </Dialog>
  </div>
</template>
