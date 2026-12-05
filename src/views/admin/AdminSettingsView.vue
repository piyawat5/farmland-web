<script setup lang="ts">
import { onMounted, reactive, ref, watch } from 'vue'
import { useToast } from 'primevue/usetoast'
import QRCode from 'qrcode'
import { api, errorMessage } from '@/api'
import type { FeatureMode, FeatureRow, ShopSettings } from '@/api/types'
import { promptPayPayload } from '@/lib/promptpay'
import { useAuthStore } from '@/stores/auth'

// ตั้งค่าร้าน: พร้อมเพย์ + ช่องทางติดต่อ (โชว์บนหน้ารอเปิดใช้งาน และหน้านโยบาย)
const toast = useToast()
const loading = ref(true)
const saving = ref(false)
const form = reactive<ShopSettings>({
  shopName: '',
  promptPayId: null,
  promptPayName: null,
  phone: null,
  facebookName: null,
  facebookUrl: null,
  lineOaUrl: null,
  graceDays: 3,
  trialDays: 14,
})
const qr = ref('')

// ── ของใหม่ (เปิดให้แอดมินลองก่อน → ทุกคน) · docs/beginner-plan.md ข้อ 9 ──
const auth = useAuthStore()
const features = ref<FeatureRow[]>([])
const featureBusy = ref<string | null>(null)
const MODE_OPTIONS: { value: FeatureMode; label: string }[] = [
  { value: 'off', label: 'ปิด' },
  { value: 'admin', label: 'แอดมินเท่านั้น' },
  { value: 'all', label: 'ทุกคน' },
]
async function setMode(f: FeatureRow, mode: FeatureMode | null) {
  if (!mode || mode === f.mode || featureBusy.value) return
  featureBusy.value = f.key
  try {
    features.value = await api.admin.updateFeatures({ [f.key]: mode })
    await auth.fetchMe() // ของตัวเองเปลี่ยนตามทันที (คนอื่นภายใน 30 วิ + ตอนเปิดแอปใหม่)
    toast.add({ severity: 'success', summary: mode === 'all' ? 'เปิดให้ทุกคนแล้ว' : mode === 'admin' ? 'เปิดให้แอดมินเท่านั้น' : 'ปิดแล้ว', life: 2500 })
  } catch (e) {
    toast.add({ severity: 'error', summary: errorMessage(e), life: 4000 })
  } finally {
    featureBusy.value = null
  }
}

onMounted(async () => {
  try {
    const [st, fs] = await Promise.all([api.admin.settings(), api.admin.features()])
    Object.assign(form, st)
    features.value = fs
  } catch (e) {
    toast.add({ severity: 'error', summary: errorMessage(e), life: 4000 })
  } finally {
    loading.value = false
  }
})

// พรีวิว QR (ยอด 1 บาท) ให้ลองสแกนเช็คว่าชื่อบัญชีถูกคนก่อนเปิดใช้จริง
watch(
  () => form.promptPayId,
  async (id) => {
    const digits = (id ?? '').replace(/[^0-9]/g, '')
    qr.value = digits.length === 10 || digits.length === 13 ? await QRCode.toDataURL(promptPayPayload(digits, 1), { width: 220, margin: 1 }) : ''
  },
)

const blankToNull = (v: string | null) => (v && v.trim() ? v.trim() : null)

async function save() {
  saving.value = true
  try {
    const saved = await api.admin.updateSettings({
      shopName: form.shopName.trim() || 'ทองหลางฟาร์ม',
      promptPayId: blankToNull(form.promptPayId)?.replace(/[^0-9]/g, '') ?? null,
      promptPayName: blankToNull(form.promptPayName),
      phone: blankToNull(form.phone),
      facebookName: blankToNull(form.facebookName),
      facebookUrl: blankToNull(form.facebookUrl) ?? '',
      lineOaUrl: blankToNull(form.lineOaUrl) ?? '',
      graceDays: form.graceDays,
      trialDays: form.trialDays,
    })
    Object.assign(form, saved)
    toast.add({ severity: 'success', summary: 'บันทึกแล้ว', life: 2500 })
  } catch (e) {
    toast.add({ severity: 'error', summary: errorMessage(e), life: 5000 })
  } finally {
    saving.value = false
  }
}
</script>

<template>
  <div class="card">
    <h1 class="page-title mb-4">ตั้งค่าร้าน</h1>
    <div v-if="loading" class="flex justify-center py-6"><ProgressSpinner style="width: 2.5rem; height: 2.5rem" /></div>

    <div v-else class="flex flex-col gap-5 max-w-2xl">
      <section class="flex flex-col gap-3">
        <h2 class="text-lg font-semibold m-0">รับเงิน</h2>
        <div class="flex flex-wrap gap-4 items-start">
          <div class="flex flex-col gap-3 flex-1 min-w-64">
            <label class="flex flex-col gap-1">
              <span>เลขพร้อมเพย์ (เบอร์ 10 หลัก หรือเลขบัตร 13 หลัก)</span>
              <InputText v-model="form.promptPayId" inputmode="numeric" />
            </label>
            <label class="flex flex-col gap-1">
              <span>ชื่อบัญชี (ให้ลูกค้าเช็คก่อนโอน)</span>
              <InputText v-model="form.promptPayName" placeholder="เช่น นาย ... ..." />
            </label>
          </div>
          <div v-if="qr" class="text-center">
            <img :src="qr" alt="QR ทดสอบ" class="fd-qr" />
            <div class="text-sm text-muted-color">ลองสแกน (1 บาท) เช็คชื่อบัญชี</div>
          </div>
        </div>
      </section>

      <section class="flex flex-col gap-3">
        <h2 class="text-lg font-semibold m-0">ช่องทางติดต่อ</h2>
        <label class="flex flex-col gap-1">
          <span>ชื่อ Facebook ที่ลูกค้าค้นหาได้</span>
          <InputText v-model="form.facebookName" />
        </label>
        <label class="flex flex-col gap-1">
          <span>ลิงก์ Facebook / Messenger (ไม่ใส่ก็ได้)</span>
          <InputText v-model="form.facebookUrl" placeholder="https://m.me/..." />
        </label>
        <label class="flex flex-col gap-1">
          <span>ลิงก์ LINE OA (ไม่ใส่ก็ได้)</span>
          <InputText v-model="form.lineOaUrl" placeholder="https://lin.ee/..." />
        </label>
        <label class="flex flex-col gap-1">
          <span>เบอร์โทร (ไม่ใส่ก็ได้)</span>
          <InputText v-model="form.phone" inputmode="tel" />
        </label>
      </section>

      <section class="flex flex-col gap-3">
        <h2 class="text-lg font-semibold m-0">กติกา</h2>
        <label class="flex flex-col gap-1">
          <span>ชื่อระบบ</span>
          <InputText v-model="form.shopName" />
        </label>
        <label class="flex flex-col gap-1">
          <span>หมดอายุแล้วยังใช้ต่อได้อีกกี่วัน (ช่วงให้โอนต่ออายุ)</span>
          <InputNumber v-model="form.graceDays" :min="0" :max="30" show-buttons class="w-40" />
        </label>
        <label class="flex flex-col gap-1">
          <span>ทดลองใช้ฟรีกี่วัน (0 = ปิด)</span>
          <InputNumber v-model="form.trialDays" :min="0" :max="90" show-buttons class="w-40" />
          <small class="text-muted-color">ลูกค้าใหม่กดเริ่มเองที่หน้าแพ็กเกจ เปิดใช้ทันทีไม่ต้องแนบสลิป บัญชีละครั้ง · มีคนเริ่มทดลองแล้วระบบส่งอีเมลบอก</small>
        </label>
      </section>

      <div>
        <Button label="บันทึก" icon="pi pi-save" :loading="saving" @click="save" />
      </div>
    </div>
  </div>

  <!-- ของใหม่: เปิดให้แอดมินลองบนเว็บจริงก่อน แล้วค่อยเปิดให้ทุกคน -->
  <div v-if="features.length" class="card mt-4">
    <h2 class="text-lg font-semibold m-0">ของใหม่ (ลองก่อนเปิดให้ลูกค้า)</h2>
    <p class="text-muted-color mt-1 mb-4">ของใหม่เริ่มที่ "แอดมินเท่านั้น" ลองกับฟาร์มของคุณบนเว็บจริงก่อน พอใจแล้วเปลี่ยนเป็น "ทุกคน" · มีผลกับลูกค้าภายใน 30 วินาที</p>
    <div class="flex flex-col gap-4 max-w-2xl">
      <div v-for="f in features" :key="f.key" class="flex flex-col gap-2">
        <span>{{ f.label }}</span>
        <SelectButton
          :model-value="f.mode"
          :options="MODE_OPTIONS"
          option-label="label"
          option-value="value"
          :allow-empty="false"
          :disabled="!!featureBusy"
          :aria-label="f.label"
          @update:model-value="(m: FeatureMode) => setMode(f, m)"
        />
      </div>
    </div>
  </div>
</template>

<style scoped>
.fd-qr {
  width: 11rem;
  height: 11rem;
  background: #fff;
  padding: 0.4rem;
  border-radius: 0.6rem;
}
</style>
