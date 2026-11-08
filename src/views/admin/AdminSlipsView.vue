<script setup lang="ts">
import { onMounted, ref, watch } from 'vue'
import { useConfirm } from 'primevue/useconfirm'
import { useToast } from 'primevue/usetoast'
import { api, errorMessage } from '@/api'
import type { AdminSlip, SlipStatus } from '@/api/types'
import { useAdminStore } from '@/stores/admin'
import { fmtDayShort, fmtTime, relDay } from '@/lib/date'
import { fmtBaht } from '@/lib/format'

// ตรวจสลิป: ดูรูป → อนุมัติ (ลูกค้าได้สิทธิ์ทันที) หรือไม่ผ่าน (ต้องใส่เหตุผล ลูกค้าเห็น)
const toast = useToast()
const confirm = useConfirm()
const adminStore = useAdminStore()

const tabs: { label: string; value: SlipStatus }[] = [
  { label: 'รอตรวจ', value: 'PENDING' },
  { label: 'ผ่านแล้ว', value: 'APPROVED' },
  { label: 'ไม่ผ่าน', value: 'REJECTED' },
]
const status = ref<SlipStatus>('PENDING')
const slips = ref<AdminSlip[]>([])
const total = ref(0)
const loading = ref(false)
const busyId = ref<number | null>(null)
const preview = ref<string | null>(null)

async function load() {
  loading.value = true
  try {
    const res = await api.admin.slips({ status: status.value, take: 50 })
    slips.value = res.items
    total.value = res.total
  } catch (e) {
    toast.add({ severity: 'error', summary: errorMessage(e), life: 4000 })
  } finally {
    loading.value = false
  }
}
watch(status, load)
onMounted(load)

const amountMismatch = (s: AdminSlip) => Math.abs(s.amount - s.plan.priceTHB) > 0.009

function approve(s: AdminSlip) {
  confirm.require({
    header: 'อนุมัติสลิปนี้?',
    message: `${s.user.name || s.user.email} จะได้แพ็กเกจ ${s.plan.name} ทันที`,
    acceptLabel: 'อนุมัติ',
    rejectLabel: 'ยังก่อน',
    acceptProps: { severity: 'success' },
    accept: async () => {
      busyId.value = s.id
      try {
        await api.admin.approveSlip(s.id)
        toast.add({ severity: 'success', summary: 'อนุมัติแล้ว ลูกค้าใช้งานได้ทันที', life: 3000 })
        await Promise.all([load(), adminStore.refreshCounts()])
      } catch (e) {
        toast.add({ severity: 'error', summary: errorMessage(e), life: 4000 })
      } finally {
        busyId.value = null
      }
    },
  })
}

// ── ไม่ผ่าน (ต้องมีเหตุผล) ──
const rejecting = ref<AdminSlip | null>(null)
const reason = ref('')
const QUICK_REASONS = ['ยอดเงินไม่ตรงกับแพ็กเกจ', 'รูปสลิปไม่ชัด', 'ยังไม่พบยอดเข้าบัญชี', 'สลิปซ้ำกับที่เคยส่ง']

function openReject(s: AdminSlip) {
  rejecting.value = s
  reason.value = ''
}

async function submitReject() {
  const s = rejecting.value
  if (!s || !reason.value.trim()) return
  busyId.value = s.id
  try {
    await api.admin.rejectSlip(s.id, reason.value.trim())
    rejecting.value = null
    toast.add({ severity: 'info', summary: 'แจ้งลูกค้าแล้วว่าสลิปไม่ผ่าน', life: 3000 })
    await Promise.all([load(), adminStore.refreshCounts()])
  } catch (e) {
    toast.add({ severity: 'error', summary: errorMessage(e), life: 4000 })
  } finally {
    busyId.value = null
  }
}
</script>

<template>
  <div class="card">
    <h1 class="page-title mb-4">สลิป</h1>
    <SelectButton v-model="status" :options="tabs" option-label="label" option-value="value" :allow-empty="false" class="mb-4" />

    <div v-if="loading" class="flex justify-center py-6"><ProgressSpinner style="width: 2.5rem; height: 2.5rem" /></div>
    <div v-else-if="!slips.length" class="fd-empty">
      <i class="pi pi-inbox text-4xl" />
      <span>{{ status === 'PENDING' ? 'ไม่มีสลิปรอตรวจ 🎉' : 'ยังไม่มีรายการ' }}</span>
    </div>

    <div v-else class="fd-slips">
      <div v-for="s in slips" :key="s.id" class="fd-slip">
        <button type="button" class="fd-slip-img" aria-label="ดูรูปสลิปใหญ่" @click="preview = s.imageUrl">
          <img :src="s.imageUrl" alt="สลิป" />
        </button>
        <div class="flex flex-col gap-1 flex-1 min-w-0">
          <div class="font-semibold text-lg truncate">{{ s.user.name || s.user.email }}</div>
          <div v-if="s.user.name" class="text-sm text-muted-color truncate">{{ s.user.email }}</div>
          <div>{{ s.plan.name }} · <b>{{ fmtBaht(s.amount) }}</b></div>
          <Message v-if="amountMismatch(s)" severity="warn" size="small">ราคาแพ็กเกจ {{ fmtBaht(s.plan.priceTHB) }} — ยอดไม่ตรง</Message>
          <div class="text-sm text-muted-color">ส่ง{{ fmtDayShort(s.createdAt) }} {{ fmtTime(s.createdAt) }} ({{ relDay(s.createdAt) }})</div>
          <div v-if="s.note" class="text-sm">💬 {{ s.note }}</div>
          <div v-if="s.reviewNote && s.status !== 'PENDING'" class="text-sm text-muted-color">หมายเหตุ: {{ s.reviewNote }}</div>

          <div v-if="s.status === 'PENDING'" class="flex gap-2 mt-2">
            <Button label="อนุมัติ" icon="pi pi-check" severity="success" :loading="busyId === s.id" @click="approve(s)" />
            <Button label="ไม่ผ่าน" icon="pi pi-times" severity="danger" outlined :disabled="busyId === s.id" @click="openReject(s)" />
          </div>
        </div>
      </div>
    </div>

    <Dialog :visible="!!preview" modal header="รูปสลิป" :dismissable-mask="true" :style="{ width: '32rem' }" :breakpoints="{ '640px': '100vw' }" @update:visible="preview = null">
      <img v-if="preview" :src="preview" alt="สลิป" class="w-full rounded-lg" />
    </Dialog>

    <Dialog :visible="!!rejecting" modal header="สลิปไม่ผ่าน" :style="{ width: '28rem' }" :breakpoints="{ '640px': '100vw' }" @update:visible="rejecting = null">
      <p class="mt-0">บอกเหตุผลให้ลูกค้า (ลูกค้าจะเห็นข้อความนี้)</p>
      <div class="flex flex-wrap gap-2 mb-3">
        <Button v-for="r in QUICK_REASONS" :key="r" :label="r" size="small" severity="secondary" outlined @click="reason = r" />
      </div>
      <Textarea v-model="reason" rows="3" auto-resize class="w-full" placeholder="เหตุผล" />
      <template #footer>
        <Button label="ยกเลิก" text severity="secondary" @click="rejecting = null" />
        <Button label="แจ้งลูกค้า" icon="pi pi-send" severity="danger" :disabled="!reason.trim()" :loading="busyId === rejecting?.id" @click="submitReject" />
      </template>
    </Dialog>
  </div>
</template>

<style scoped lang="scss">
.fd-empty {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 0.75rem;
  padding: 3rem 0;
  color: var(--text-color-secondary);
  font-size: 1.1rem;
}

.fd-slips {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(22rem, 1fr));
  gap: 0.75rem;

  @media (max-width: 576px) {
    grid-template-columns: 1fr;
  }
}

.fd-slip {
  display: flex;
  gap: 0.9rem;
  padding: 0.9rem;
  border-radius: 1rem;
  border: 1px solid var(--surface-border);
}

.fd-slip-img {
  flex: 0 0 auto;
  width: 6.5rem;
  height: 9rem;
  padding: 0;
  border: 0;
  border-radius: 0.6rem;
  overflow: hidden;
  cursor: zoom-in;
  background: var(--surface-hover);

  img {
    width: 100%;
    height: 100%;
    object-fit: cover;
  }
}
</style>
