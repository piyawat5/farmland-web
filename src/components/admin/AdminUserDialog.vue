<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { useConfirm } from 'primevue/useconfirm'
import { useToast } from 'primevue/usetoast'
import { api, errorMessage } from '@/api'
import type { AdminUserDetail, Plan, Subscription } from '@/api/types'
import AccessTag from './AccessTag.vue'
import { useAuthStore } from '@/stores/auth'
import { fmtDayShort, fmtDayWithRel } from '@/lib/date'
import { fmtBaht } from '@/lib/format'

// รายละเอียดผู้ใช้ 1 คน: ให้/ต่อ/ยกเลิกสิทธิ์ · ระงับบัญชี · เปลี่ยนเป็นแอดมิน · ดูสลิป
const props = defineProps<{ userId: number | null }>()
const emit = defineEmits<{ close: []; changed: [] }>()

const toast = useToast()
const confirm = useConfirm()
const auth = useAuthStore()

const visible = computed({
  get: () => props.userId != null,
  set: (v) => {
    if (!v) emit('close')
  },
})

const detail = ref<AdminUserDetail | null>(null)
const plans = ref<Plan[]>([])
const loading = ref(false)

async function load() {
  if (props.userId == null) return
  loading.value = true
  try {
    const [d, p] = await Promise.all([api.admin.user(props.userId), plans.value.length ? Promise.resolve(plans.value) : api.admin.plans()])
    detail.value = d
    plans.value = p
  } catch (e) {
    toast.add({ severity: 'error', summary: errorMessage(e), life: 4000 })
  } finally {
    loading.value = false
  }
}
watch(
  () => props.userId,
  (id) => {
    detail.value = null
    if (id != null) load()
  },
  { immediate: true },
)

// ── ให้สิทธิ์ ──
type GrantMode = 'plan' | 'days' | 'lifetime'
const grantMode = ref<GrantMode>('days')
const grantPlanId = ref<number | null>(null)
const grantDays = ref<number | null>(7)
const grantSource = ref<'MANUAL' | 'TRIAL'>('TRIAL')
const grantNote = ref('')
const granting = ref(false)

const grantModes = [
  { label: 'ทดลอง/กำหนดวัน', value: 'days' },
  { label: 'ตามแพ็กเกจ', value: 'plan' },
  { label: 'ถาวร', value: 'lifetime' },
]
const sources = [
  { label: 'ทดลองใช้', value: 'TRIAL' },
  { label: 'จ่ายช่องทางอื่น / ให้เอง', value: 'MANUAL' },
]

async function grant() {
  if (!detail.value) return
  granting.value = true
  try {
    await api.admin.grant(detail.value.user.id, {
      planId: grantMode.value === 'plan' ? grantPlanId.value : null,
      days: grantMode.value === 'days' ? grantDays.value : null,
      lifetime: grantMode.value === 'lifetime',
      source: grantSource.value,
      note: grantNote.value.trim() || null,
    })
    toast.add({ severity: 'success', summary: 'ให้สิทธิ์แล้ว', life: 3000 })
    grantNote.value = ''
    await load()
    emit('changed')
  } catch (e) {
    toast.add({ severity: 'error', summary: errorMessage(e), life: 4000 })
  } finally {
    granting.value = false
  }
}

function revoke(s: Subscription) {
  confirm.require({
    header: 'ยกเลิกสิทธิ์นี้?',
    message: `${s.plan?.name ?? 'สิทธิ์จากแอดมิน'} มีผลทันที ลูกค้าจะใช้งานไม่ได้ถ้าไม่มีสิทธิ์อื่นเหลือ`,
    acceptLabel: 'ยกเลิกสิทธิ์',
    rejectLabel: 'ไม่',
    acceptProps: { severity: 'danger' },
    accept: async () => {
      try {
        await api.admin.revoke(s.id)
        await load()
        emit('changed')
      } catch (e) {
        toast.add({ severity: 'error', summary: errorMessage(e), life: 4000 })
      }
    },
  })
}

const isSelf = computed(() => detail.value?.user.id === auth.me?.id)

function toggleActive() {
  const u = detail.value?.user
  if (!u) return
  const next = !u.active
  confirm.require({
    header: next ? 'เปิดบัญชีกลับมา?' : 'ระงับบัญชีนี้?',
    message: next ? 'ผู้ใช้จะเข้าสู่ระบบได้อีกครั้ง' : 'ผู้ใช้จะถูกออกจากระบบทุกเครื่อง และเข้าใหม่ไม่ได้ ข้อมูลยังอยู่ครบ',
    acceptLabel: next ? 'เปิดบัญชี' : 'ระงับ',
    rejectLabel: 'ไม่',
    acceptProps: { severity: next ? 'success' : 'danger' },
    accept: async () => {
      try {
        await api.admin.updateUser(u.id, { active: next })
        await load()
        emit('changed')
      } catch (e) {
        toast.add({ severity: 'error', summary: errorMessage(e), life: 4000 })
      }
    },
  })
}

function toggleAdmin() {
  const u = detail.value?.user
  if (!u) return
  const toAdmin = u.role !== 'ADMIN'
  confirm.require({
    header: toAdmin ? 'ตั้งเป็นแอดมิน?' : 'ลดเป็นผู้ใช้ทั่วไป?',
    message: toAdmin ? 'แอดมินเข้าหลังบ้านได้ทั้งหมด รวมถึงอนุมัติสลิปและให้สิทธิ์' : 'จะเข้าหลังบ้านไม่ได้อีก',
    acceptLabel: 'ยืนยัน',
    rejectLabel: 'ไม่',
    accept: async () => {
      try {
        await api.admin.updateUser(u.id, { role: toAdmin ? 'ADMIN' : 'USER' })
        await load()
        emit('changed')
      } catch (e) {
        toast.add({ severity: 'error', summary: errorMessage(e), life: 4000 })
      }
    },
  })
}

const sourceLabel = { SLIP: 'สลิป', MANUAL: 'ให้เอง', TRIAL: 'ทดลอง' } as const
const slipLabel = { PENDING: 'รอตรวจ', APPROVED: 'ผ่าน', REJECTED: 'ไม่ผ่าน' } as const
const slipSeverity = { PENDING: 'warn', APPROVED: 'success', REJECTED: 'danger' } as const
</script>

<template>
  <Dialog v-model:visible="visible" modal header="ผู้ใช้" :style="{ width: '44rem' }" :breakpoints="{ '768px': '100vw' }" :dismissable-mask="true">
    <div v-if="loading && !detail" class="flex justify-center py-6"><ProgressSpinner style="width: 2.5rem; height: 2.5rem" /></div>

    <div v-else-if="detail" class="flex flex-col gap-5">
      <div class="flex items-center gap-3">
        <Avatar
          :image="detail.user.avatarUrl ?? undefined"
          :label="detail.user.avatarUrl ? undefined : (detail.user.name || detail.user.email).charAt(0).toUpperCase()"
          size="large"
          shape="circle"
        />
        <div class="flex-1 min-w-0">
          <div class="text-lg font-semibold truncate">{{ detail.user.name || '(ไม่มีชื่อ)' }}</div>
          <div class="text-muted-color truncate">{{ detail.user.email }}</div>
          <div class="text-sm text-muted-color">
            สมัคร{{ fmtDayShort(detail.user.createdAt) }} · เข้าล่าสุด {{ detail.user.lastLoginAt ? fmtDayShort(detail.user.lastLoginAt) : '-' }}
          </div>
        </div>
        <AccessTag :access="detail.access" />
      </div>

      <div v-if="detail.access.expiresAt" class="text-muted-color">ใช้ได้ถึง {{ fmtDayWithRel(detail.access.expiresAt) }}</div>

      <!-- ให้สิทธิ์ -->
      <section class="fd-box">
        <h3>ให้สิทธิ์ / ต่ออายุ</h3>
        <p class="text-sm text-muted-color mt-0">ถ้ายังมีสิทธิ์อยู่ วันจะนับต่อจากวันหมดเดิม</p>
        <SelectButton v-model="grantMode" :options="grantModes" option-label="label" option-value="value" :allow-empty="false" class="mb-3" />
        <div class="flex flex-col gap-3">
          <Select
            v-if="grantMode === 'plan'"
            v-model="grantPlanId"
            :options="plans"
            option-value="id"
            :option-label="(p: Plan) => `${p.name} · ${fmtBaht(p.priceTHB)}`"
            placeholder="เลือกแพ็กเกจ"
          />
          <div v-if="grantMode === 'days'" class="flex items-center gap-2">
            <InputNumber v-model="grantDays" :min="1" :max="3650" show-buttons button-layout="horizontal" input-class="w-20 text-center" />
            <span>วัน</span>
            <Button v-for="d in [7, 14, 30]" :key="d" :label="`${d}`" size="small" text @click="grantDays = d" />
          </div>
          <SelectButton v-model="grantSource" :options="sources" option-label="label" option-value="value" :allow-empty="false" />
          <InputText v-model="grantNote" placeholder="โน้ต (เช่น โอนทางไลน์ / เพื่อน)" />
          <Button
            label="ให้สิทธิ์"
            icon="pi pi-check"
            :loading="granting"
            :disabled="(grantMode === 'plan' && !grantPlanId) || (grantMode === 'days' && !grantDays)"
            @click="grant"
          />
        </div>
      </section>

      <!-- ประวัติสิทธิ์ -->
      <section>
        <h3 class="fd-h3">ประวัติสิทธิ์</h3>
        <p v-if="!detail.subscriptions.length" class="text-muted-color">ยังไม่เคยมีสิทธิ์</p>
        <div v-for="s in detail.subscriptions" :key="s.id" class="fd-row" :class="{ 'is-revoked': s.revokedAt }">
          <div class="flex-1">
            <div class="font-medium">
              {{ s.plan?.name ?? (s.source === 'TRIAL' && !s.grantedBy ? 'ลูกค้ากดทดลองใช้เอง' : 'สิทธิ์จากแอดมิน') }}
              <Tag :value="sourceLabel[s.source]" severity="secondary" class="ml-1" />
            </div>
            <div class="text-sm text-muted-color">
              {{ fmtDayShort(s.startsAt) }} → {{ s.expiresAt ? fmtDayShort(s.expiresAt) : 'ตลอดไป' }}
              <span v-if="s.revokedAt"> · ยกเลิกแล้ว</span>
              <span v-if="s.note"> · {{ s.note }}</span>
            </div>
          </div>
          <Button v-if="!s.revokedAt" label="ยกเลิก" size="small" severity="danger" text @click="revoke(s)" />
        </div>
      </section>

      <!-- สลิป -->
      <section v-if="detail.slips.length">
        <h3 class="fd-h3">สลิป</h3>
        <div v-for="s in detail.slips" :key="s.id" class="fd-row">
          <a :href="s.imageUrl" target="_blank" rel="noopener"><img :src="s.imageUrl" alt="สลิป" class="fd-thumb" /></a>
          <div class="flex-1">
            <div class="font-medium">{{ s.plan.name }} · {{ fmtBaht(s.amount) }}</div>
            <div class="text-sm text-muted-color">{{ fmtDayShort(s.createdAt) }}<span v-if="s.reviewNote"> · {{ s.reviewNote }}</span></div>
          </div>
          <Tag :value="slipLabel[s.status]" :severity="slipSeverity[s.status]" />
        </div>
      </section>

      <!-- บัญชี -->
      <section v-if="!isSelf" class="flex flex-wrap gap-2 pt-2 border-t border-surface">
        <Button
          :label="detail.user.active ? 'ระงับบัญชี' : 'เปิดบัญชีกลับมา'"
          :icon="detail.user.active ? 'pi pi-ban' : 'pi pi-check-circle'"
          :severity="detail.user.active ? 'danger' : 'success'"
          outlined
          @click="toggleActive"
        />
        <Button
          :label="detail.user.role === 'ADMIN' ? 'ลดเป็นผู้ใช้ทั่วไป' : 'ตั้งเป็นแอดมิน'"
          icon="pi pi-shield"
          severity="secondary"
          outlined
          @click="toggleAdmin"
        />
      </section>
    </div>
  </Dialog>
</template>

<style scoped lang="scss">
.fd-box {
  padding: 1rem;
  border-radius: 0.9rem;
  background: color-mix(in srgb, var(--p-primary-500) 8%, transparent);

  h3 {
    margin: 0 0 0.25rem;
    font-size: 1.1rem;
  }
}

.fd-h3 {
  font-size: 1.05rem;
  margin: 0 0 0.5rem;
}

.fd-row {
  display: flex;
  align-items: center;
  gap: 0.75rem;
  padding: 0.6rem 0;
  border-bottom: 1px solid var(--surface-border);

  &.is-revoked {
    opacity: 0.55;
  }
}

.fd-thumb {
  width: 3rem;
  height: 3rem;
  object-fit: cover;
  border-radius: 0.5rem;
}
</style>
