<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { useRouter } from 'vue-router'
import { useToast } from 'primevue/usetoast'
import QRCode from 'qrcode'
import { api, errorMessage, isDemo } from '@/api'
import type { MyBilling, Plan, ShopInfo } from '@/api/types'
import AuthShell from '@/components/AuthShell.vue'
import { useAuthStore } from '@/stores/auth'
import { fmtDayLong, fmtDayShort } from '@/lib/date'
import { fmtBaht } from '@/lib/format'
import { promptPayPayload } from '@/lib/promptpay'

// ════════════════════════════════════════════════════════════════════
//  หน้าแพ็กเกจ — 2 บทบาทในหน้าเดียว
//    ยังไม่มีสิทธิ์: "รอเปิดใช้งาน" (เข้าระบบตัวจริงไม่ได้จนกว่าแอดมินอนุมัติ — ข้อ 5.1)
//    มีสิทธิ์แล้ว:   ดูวันหมดอายุ + ต่ออายุล่วงหน้า (นับต่อจากวันหมดเดิม)
//  3 ขั้นใหญ่ เลขกำกับชัดๆ: เลือกแพ็กเกจ → สแกนจ่าย → ส่งสลิป
// ════════════════════════════════════════════════════════════════════

const auth = useAuthStore()
const router = useRouter()
const toast = useToast()

const shop = ref<ShopInfo | null>(null)
const plans = ref<Plan[]>([])
const billing = ref<MyBilling | null>(null)
const loading = ref(true)
const selectedPlanId = ref<number | null>(null)
const qrDataUrl = ref('')

const slipFile = ref<File | null>(null)
const slipPreview = ref('')
const slipNote = ref('')
const sending = ref(false)
const fileInput = ref<HTMLInputElement | null>(null)

const access = computed(() => billing.value?.access ?? auth.access)
const selectedPlan = computed(() => plans.value.find((p) => p.id === selectedPlanId.value) ?? null)
const pendingSlips = computed(() => billing.value?.slips.filter((s) => s.status === 'PENDING') ?? [])

const status = computed(() => {
  const a = access.value
  if (!a) return null
  switch (a.reason) {
    case 'ADMIN':
      return { tone: 'ok', icon: 'pi-shield', title: 'คุณเป็นแอดมิน', text: 'ใช้งานได้ทุกอย่างโดยไม่ต้องมีแพ็กเกจ' }
    case 'ACTIVE':
      return a.lifetime
        ? { tone: 'ok', icon: 'pi-verified', title: `${a.planName ?? 'แพ็กเกจ'} · ใช้ได้ตลอด`, text: 'ขอบคุณที่ใช้งานครับ' }
        : { tone: 'ok', icon: 'pi-verified', title: `ใช้งานได้ถึง${fmtDayLong(a.expiresAt)}`, text: `เหลืออีก ${a.daysLeft} วัน · ต่ออายุตอนนี้ได้เลย วันจะนับต่อจากวันหมดเดิม` }
    case 'GRACE':
      return { tone: 'warn', icon: 'pi-exclamation-triangle', title: 'แพ็กเกจหมดอายุแล้ว', text: `ยังใช้ได้ถึง${fmtDayLong(a.graceUntil)} ต่ออายุก่อนวันนั้นนะครับ` }
    case 'EXPIRED':
      return { tone: 'danger', icon: 'pi-clock', title: 'แพ็กเกจหมดอายุแล้ว', text: 'ข้อมูลฟาร์มยังอยู่ครบ ต่ออายุแล้วใช้ต่อได้ทันที' }
    case 'SUSPENDED':
      return { tone: 'danger', icon: 'pi-ban', title: 'บัญชีนี้ถูกระงับ', text: 'กรุณาติดต่อแอดมิน' }
    default:
      return { tone: 'info', icon: 'pi-gift', title: 'ยินดีต้อนรับ! 🎉', text: 'บัญชียังไม่เปิดใช้งาน เลือกแพ็กเกจ โอนเงิน แล้วส่งสลิป แอดมินจะเปิดให้เร็วที่สุด' }
  }
})

const canBuy = computed(() => access.value?.reason !== 'ADMIN' && access.value?.reason !== 'SUSPENDED' && !access.value?.lifetime)

const planLabel = (p: Plan) => (p.durationDays == null ? 'จ่ายครั้งเดียว ใช้ได้ตลอด' : `ใช้ได้ ${p.durationDays} วัน`)
const perMonth = (p: Plan) =>
  p.durationDays && p.durationDays >= 60 ? `ตกเดือนละ ${fmtBaht(Math.round((p.priceTHB / p.durationDays) * 30))}` : ''

async function load() {
  loading.value = true
  try {
    const [s, p, b] = await Promise.all([api.billing.shop(), api.billing.plans(), api.billing.me()])
    shop.value = s
    plans.value = p
    billing.value = b
    if (!selectedPlanId.value) selectedPlanId.value = p.find((x) => x.code === 'YEARLY')?.id ?? p[0]?.id ?? null
  } catch (e) {
    toast.add({ severity: 'error', summary: errorMessage(e), life: 4000 })
  } finally {
    loading.value = false
  }
}

watch(
  [selectedPlan, shop],
  async () => {
    if (!selectedPlan.value || !shop.value?.promptPayId) {
      qrDataUrl.value = ''
      return
    }
    const payload = promptPayPayload(shop.value.promptPayId, selectedPlan.value.priceTHB)
    qrDataUrl.value = await QRCode.toDataURL(payload, { width: 320, margin: 1 })
  },
  { immediate: true },
)

function pickFile() {
  fileInput.value?.click()
}
function onFile(e: Event) {
  const f = (e.target as HTMLInputElement).files?.[0]
  if (!f) return
  slipFile.value = f
  if (slipPreview.value) URL.revokeObjectURL(slipPreview.value)
  slipPreview.value = URL.createObjectURL(f)
}

async function sendSlip() {
  // กันกดซ้ำระหว่างอัปรูป/ส่ง (เจอจริง: กด 2 ครั้งได้สลิป 2 ใบห่างกัน 1 วิ) — เช็คก่อน await ใดๆ
  if (sending.value || !slipFile.value || !selectedPlan.value) return
  sending.value = true
  try {
    const img = await api.uploads.image(slipFile.value, 'slip')
    await api.billing.createSlip({
      planId: selectedPlan.value.id,
      imageUrl: img.url,
      imagePublicId: img.publicId,
      note: slipNote.value.trim() || null,
    })
    toast.add({ severity: 'success', summary: 'ส่งสลิปแล้ว', detail: 'แอดมินจะตรวจและเปิดให้เร็วที่สุดครับ', life: 5000 })
    slipFile.value = null
    slipNote.value = ''
    if (slipPreview.value) URL.revokeObjectURL(slipPreview.value)
    slipPreview.value = ''
    await load()
  } catch (e) {
    toast.add({ severity: 'error', summary: 'ส่งสลิปไม่สำเร็จ', detail: errorMessage(e), life: 5000 })
  } finally {
    sending.value = false
  }
}

function copyPromptPay() {
  if (!shop.value?.promptPayId) return
  navigator.clipboard?.writeText(shop.value.promptPayId).then(
    () => toast.add({ severity: 'success', summary: 'คัดลอกเลขพร้อมเพย์แล้ว', life: 2000 }),
    () => undefined,
  )
}

// รอแอดมินตรวจ → เช็คทุก 30 วิ เปิดสิทธิ์แล้วพาเข้าแอปเอง
let poll: ReturnType<typeof setInterval> | null = null
watch(
  () => pendingSlips.value.length > 0 && !access.value?.active,
  (waiting) => {
    if (poll) clearInterval(poll)
    poll = null
    if (!waiting) return
    poll = setInterval(async () => {
      const me = await auth.fetchMe().catch(() => null)
      if (me?.access.active) {
        toast.add({ severity: 'success', summary: 'เปิดใช้งานแล้ว 🎉', life: 4000 })
        router.replace('/')
      }
    }, 30_000)
  },
)
onBeforeUnmount(() => {
  if (poll) clearInterval(poll)
  if (slipPreview.value) URL.revokeObjectURL(slipPreview.value)
})

async function logout() {
  await auth.logout()
  router.replace('/login')
}

onMounted(load)
</script>

<template>
  <AuthShell wide>
    <div v-if="loading" class="flex justify-center py-8"><ProgressSpinner style="width: 3rem; height: 3rem" /></div>

    <template v-else>
      <!-- สถานะ -->
      <div v-if="status" class="fd-status" :class="`is-${status.tone}`">
        <i class="pi" :class="status.icon" />
        <div class="flex-1">
          <div class="text-xl font-semibold">{{ status.title }}</div>
          <div>{{ status.text }}</div>
        </div>
        <Button v-if="access?.active" label="เข้าใช้งาน" icon="pi pi-arrow-right" icon-pos="right" @click="router.push('/')" />
      </div>

      <Message v-if="pendingSlips.length" severity="warn" class="mt-4">
        ส่งสลิปแล้ว {{ pendingSlips.length }} ใบ กำลังรอแอดมินตรวจ เปิดหน้านี้ทิ้งไว้ได้ ระบบจะพาเข้าเองเมื่อเปิดใช้งาน
      </Message>

      <template v-if="canBuy">
        <!-- ① เลือกแพ็กเกจ -->
        <h2 class="fd-step"><span>1</span>เลือกแพ็กเกจ</h2>
        <div class="fd-plans">
          <button
            v-for="p in plans"
            :key="p.id"
            type="button"
            class="fd-plan"
            :class="{ 'is-active': p.id === selectedPlanId }"
            @click="selectedPlanId = p.id"
          >
            <span v-if="p.code === 'YEARLY'" class="fd-plan-tag">แนะนำ</span>
            <span class="text-lg font-semibold">{{ p.name }}</span>
            <span class="fd-plan-price">{{ fmtBaht(p.priceTHB) }}</span>
            <span class="text-muted-color">{{ planLabel(p) }}</span>
            <span v-if="perMonth(p)" class="text-sm text-primary">{{ perMonth(p) }}</span>
            <span v-if="p.description && p.description !== planLabel(p)" class="text-sm text-muted-color">{{ p.description }}</span>
          </button>
        </div>

        <!-- ② จ่าย -->
        <h2 class="fd-step"><span>2</span>สแกนจ่ายด้วยแอปธนาคาร</h2>
        <div v-if="shop?.promptPayId && selectedPlan" class="fd-pay">
          <img v-if="qrDataUrl" :src="qrDataUrl" alt="QR พร้อมเพย์" class="fd-qr" />
          <div class="flex flex-col gap-2">
            <div class="text-3xl font-semibold">{{ fmtBaht(selectedPlan.priceTHB) }}</div>
            <div class="text-muted-color">QR นี้ใส่ยอดให้แล้ว สแกนแล้วกดโอนได้เลย</div>
            <div class="flex items-center gap-2 mt-2">
              <span>พร้อมเพย์ <b>{{ shop.promptPayId }}</b></span>
              <Button icon="pi pi-copy" text rounded aria-label="คัดลอกเลขพร้อมเพย์" @click="copyPromptPay" />
            </div>
            <div v-if="shop.promptPayName" class="text-muted-color">ชื่อบัญชี: {{ shop.promptPayName }}</div>
          </div>
        </div>
        <Message v-else severity="info">ทักแอดมินเพื่อขอช่องทางชำระเงินได้เลยครับ (ปุ่มด้านล่าง)</Message>

        <!-- ③ ส่งสลิป -->
        <h2 class="fd-step"><span>3</span>ส่งรูปสลิป</h2>
        <div class="flex flex-col gap-3">
          <input ref="fileInput" type="file" accept="image/*" class="hidden" @change="onFile" />
          <button type="button" class="fd-slip-drop" :class="{ 'has-file': slipPreview }" :disabled="sending" @click="pickFile">
            <img v-if="slipPreview" :src="slipPreview" alt="รูปสลิป" />
            <template v-else>
              <i class="pi pi-image text-4xl" />
              <span class="text-lg">แตะเพื่อเลือกรูปสลิป</span>
            </template>
          </button>
          <InputText v-model="slipNote" placeholder="ข้อความถึงแอดมิน (ไม่ใส่ก็ได้)" />
          <Button
            label="ส่งสลิป"
            icon="pi pi-send"
            size="large"
            :disabled="!slipFile || !selectedPlan || isDemo || sending"
            :loading="sending"
            @click="sendSlip"
          />
          <small v-if="isDemo" class="text-muted-color">เดโมส่งสลิปไม่ได้</small>
        </div>
      </template>

      <!-- ติดต่อแอดมิน -->
      <h2 class="fd-step fd-step--plain">ติดต่อแอดมิน</h2>
      <div class="flex flex-wrap gap-2">
        <a v-if="shop?.facebookUrl" :href="shop.facebookUrl" target="_blank" rel="noopener" class="fd-contact is-facebook">
          <i class="pi pi-facebook" /> {{ shop.facebookName || 'Facebook' }}
        </a>
        <span v-else-if="shop?.facebookName" class="fd-contact is-facebook"><i class="pi pi-facebook" /> {{ shop.facebookName }}</span>
        <a v-if="shop?.lineOaUrl" :href="shop.lineOaUrl" target="_blank" rel="noopener" class="fd-contact is-line">LINE</a>
        <span v-if="shop?.phone" class="fd-contact"><i class="pi pi-phone" /> {{ shop.phone }}</span>
      </div>

      <!-- สลิปที่ส่งไป -->
      <template v-if="billing?.slips.length">
        <h2 class="fd-step fd-step--plain">สลิปที่ส่งไป</h2>
        <div class="flex flex-col gap-2">
          <div v-for="s in billing.slips" :key="s.id" class="fd-slip-row">
            <img :src="s.imageUrl" alt="" />
            <div class="flex-1">
              <div class="font-semibold">{{ s.plan.name }} · {{ fmtBaht(s.amount) }}</div>
              <div class="text-sm text-muted-color">ส่งเมื่อ{{ fmtDayShort(s.createdAt) }}</div>
              <div v-if="s.status === 'REJECTED' && s.reviewNote" class="text-sm text-red-500">เหตุผล: {{ s.reviewNote }}</div>
            </div>
            <Tag
              :value="s.status === 'PENDING' ? 'รอตรวจ' : s.status === 'APPROVED' ? 'ผ่านแล้ว' : 'ไม่ผ่าน'"
              :severity="s.status === 'PENDING' ? 'warn' : s.status === 'APPROVED' ? 'success' : 'danger'"
            />
          </div>
        </div>
      </template>

      <div class="flex justify-between items-center mt-6">
        <span class="text-sm text-muted-color">เข้าสู่ระบบเป็น {{ auth.displayName }}</span>
        <Button label="ออกจากระบบ" icon="pi pi-sign-out" text severity="secondary" @click="logout" />
      </div>
    </template>
  </AuthShell>
</template>

<style scoped lang="scss">
.fd-status {
  display: flex;
  align-items: center;
  gap: 1rem;
  padding: 1rem 1.25rem;
  border-radius: 1rem;
  flex-wrap: wrap;

  > .pi {
    font-size: 2rem;
  }
  &.is-ok {
    background: color-mix(in srgb, var(--p-primary-500) 14%, transparent);
  }
  &.is-info {
    background: color-mix(in srgb, #3b82f6 14%, transparent);
  }
  &.is-warn {
    background: rgba(245, 158, 11, 0.18);
  }
  &.is-danger {
    background: rgba(239, 68, 68, 0.16);
  }
}

.fd-step {
  display: flex;
  align-items: center;
  gap: 0.75rem;
  font-size: 1.3rem;
  font-weight: 600;
  margin: 2rem 0 0.9rem;

  span {
    display: inline-flex;
    align-items: center;
    justify-content: center;
    width: 2.2rem;
    height: 2.2rem;
    border-radius: 999px;
    background: var(--p-primary-color);
    color: var(--p-primary-contrast-color);
    font-size: 1.15rem;
  }

  &--plain {
    font-size: 1.1rem;
  }
}

.fd-plans {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(13rem, 1fr));
  gap: 0.75rem;
}

.fd-plan {
  position: relative;
  display: flex;
  flex-direction: column;
  align-items: flex-start;
  gap: 0.2rem;
  padding: 1.1rem 1.1rem 1rem;
  border-radius: 1rem;
  border: 2px solid var(--surface-border);
  background: var(--surface-card);
  color: inherit;
  font: inherit;
  text-align: left;
  cursor: pointer;

  &.is-active {
    border-color: var(--p-primary-color);
    background: color-mix(in srgb, var(--p-primary-500) 10%, var(--surface-card));
  }
}

.fd-plan-price {
  font-size: 1.9rem;
  font-weight: 700;
  color: var(--p-primary-color);
}

.fd-plan-tag {
  position: absolute;
  top: -0.7rem;
  right: 0.9rem;
  padding: 0.1rem 0.6rem;
  border-radius: 999px;
  background: #f59e0b;
  color: #1f1300;
  font-size: 0.85rem;
  font-weight: 600;
}

.fd-pay {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 1.25rem;
}

.fd-qr {
  width: 14rem;
  height: 14rem;
  border-radius: 0.75rem;
  background: #fff;
  padding: 0.5rem;
}

.fd-slip-drop {
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: 0.5rem;
  min-height: 10rem;
  border-radius: 1rem;
  border: 2px dashed var(--surface-border);
  background: transparent;
  color: var(--text-color-secondary);
  font: inherit;
  cursor: pointer;
  overflow: hidden;

  img {
    max-height: 18rem;
    max-width: 100%;
    object-fit: contain;
  }
  &.has-file {
    border-style: solid;
    padding: 0.5rem;
  }
}

.fd-contact {
  display: inline-flex;
  align-items: center;
  gap: 0.5rem;
  min-height: 2.75rem;
  padding: 0 1rem;
  border-radius: 0.75rem;
  background: var(--surface-hover);
  color: inherit;

  &.is-facebook {
    background: #1877f2;
    color: #fff;
  }
  &.is-line {
    background: #06c755;
    color: #fff;
    font-weight: 700;
  }
}

.fd-slip-row {
  display: flex;
  align-items: center;
  gap: 0.75rem;
  padding: 0.6rem;
  border-radius: 0.75rem;
  border: 1px solid var(--surface-border);

  img {
    width: 3.5rem;
    height: 3.5rem;
    object-fit: cover;
    border-radius: 0.5rem;
  }
}
</style>
