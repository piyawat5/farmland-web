<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { useToast } from 'primevue/usetoast'
import { api, errorMessage } from '@/api'
import type { WeightUnit } from '@/api/types'
import AttentionMark from '@/components/AttentionMark.vue'
import { useAuthStore } from '@/stores/auth'
import { useAttentionStore } from '@/stores/attention'
import { useAppTheme } from '@/lib/theme'
import { WEIGHT_UNITS } from '@/lib/format'
import { EMAIL_HOUR_CHIPS } from '@/lib/reminders'
import { playAlert } from '@/lib/sound'
import { THEME_FAMILIES } from '@/theme/families'

// บัญชี & การแจ้งเตือน — ตั้งค่าส่วนตัวทั้งหมดอยู่หน้านี้หน้าเดียว (v2 ไม่มีเมนู "การตั้งค่า" แยก)
const auth = useAuthStore()
const attention = useAttentionStore()
const toast = useToast()
const theme = useAppTheme()

const name = ref(auth.me?.name ?? '')
const notifyEmail = ref(auth.me?.notifyEmail ?? '')
const savingEmail = ref(false)
const savingName = ref(false)

watch(
  () => auth.me,
  (m) => {
    name.value = m?.name ?? ''
    notifyEmail.value = m?.notifyEmail ?? ''
  },
)

// ล็อกอินด้วยอีเมลจริง (เช่น Google) แต่ยังไม่ได้ตั้งอีเมลแจ้งเตือน → เสนอให้กดครั้งเดียว
const suggestEmail = computed(() => {
  const m = auth.me
  return m && !m.notifyEmail && !m.emailIsPlaceholder ? m.email : null
})

async function saveEmail(value = notifyEmail.value) {
  savingEmail.value = true
  try {
    await auth.updateProfile({ notifyEmail: value.trim() || null })
    notifyEmail.value = auth.me?.notifyEmail ?? ''
    await attention.load()
    toast.add({
      severity: 'success',
      summary: auth.me?.notifyEmail ? 'จะส่งแจ้งเตือนไปที่อีเมลนี้' : 'ปิดการแจ้งเตือนทางอีเมลแล้ว',
      life: 3000,
    })
  } catch (e) {
    toast.add({ severity: 'error', summary: errorMessage(e), life: 4000 })
  } finally {
    savingEmail.value = false
  }
}

async function saveName() {
  savingName.value = true
  try {
    await auth.updateProfile({ name: name.value.trim() || null })
    toast.add({ severity: 'success', summary: 'บันทึกชื่อแล้ว', life: 2500 })
  } catch (e) {
    toast.add({ severity: 'error', summary: errorMessage(e), life: 4000 })
  } finally {
    savingName.value = false
  }
}

// ── เวลาส่งอีเมลสรุปงานค้าง (ค่าเริ่มต้น 08/12/16/20) ──
// แตะแล้วเปลี่ยนบนจอทันที แล้วค่อยบันทึก "ค่าสุดท้าย" ครั้งเดียว
// ⚠️ เจอจริงตอนทดสอบ: ถ้าบันทึกทุกครั้งที่แตะ แล้วแตะ 2 ปุ่มติดกันเร็วๆ ครั้งที่ 2 คิดจากค่าเก่า → ครั้งแรกหาย
const hours = ref<number[]>([...(auth.me?.emailHours ?? [])])
let hoursTimer: ReturnType<typeof setTimeout> | null = null
let hoursSaving = false
watch(
  () => auth.me?.emailHours,
  (h) => {
    if (!hoursTimer && !hoursSaving) hours.value = [...(h ?? [])]
  },
)
const pad = (h: number) => String(h).padStart(2, '0')
function toggleHour(h: number) {
  hours.value = hours.value.includes(h) ? hours.value.filter((x) => x !== h) : [...hours.value, h].sort((a, b) => a - b)
  if (hoursTimer) clearTimeout(hoursTimer)
  hoursTimer = setTimeout(saveHours, 600)
}
async function saveHours() {
  hoursTimer = null
  hoursSaving = true
  try {
    await auth.updateProfile({ emailHours: hours.value })
  } catch (e) {
    toast.add({ severity: 'error', summary: errorMessage(e), life: 4000 })
    hours.value = [...(auth.me?.emailHours ?? [])]
  } finally {
    hoursSaving = false
  }
}
const testing = ref(false)
async function testEmail() {
  testing.value = true
  try {
    const r = await api.reminders.testEmail()
    toast.add({ severity: 'success', summary: `ส่งอีเมลทดสอบไปที่ ${r.sentTo} แล้ว`, detail: 'ถ้าไม่เห็นในกล่องจดหมาย ลองดูในจดหมายขยะ (Spam)', life: 6000 })
  } catch (e) {
    toast.add({ severity: 'warn', summary: errorMessage(e), life: 5000 })
  } finally {
    testing.value = false
  }
}

// ── เสียงเตือนงานด่วน ──
const sound = computed({
  get: () => auth.me?.uiPrefs?.sound !== false,
  set: (v: boolean) => {
    auth.savePrefs({ sound: v })
    if (v) void playAlert()
  },
})

const unit = computed({
  get: () => auth.weightUnit,
  set: (v: WeightUnit) => {
    if (v) auth.updateProfile({ weightUnit: v }).catch((e) => toast.add({ severity: 'error', summary: errorMessage(e), life: 4000 }))
  },
})

const mode = computed({
  get: () => theme.mode.value,
  set: (v) => v && theme.setMode(v),
})
const reduceMotion = computed({
  get: () => theme.reduceMotion.value,
  set: (v: boolean) => theme.setReduceMotion(v),
})

// ── รหัสผ่าน ──
const pwOpen = ref(false)
const currentPassword = ref('')
const newPassword = ref('')
const savingPw = ref(false)
async function savePassword() {
  if (newPassword.value.length < 8) {
    toast.add({ severity: 'warn', summary: 'รหัสผ่านอย่างน้อย 8 ตัวอักษร', life: 3000 })
    return
  }
  savingPw.value = true
  try {
    await api.auth.changePassword({ currentPassword: currentPassword.value || undefined, newPassword: newPassword.value })
    await auth.fetchMe()
    pwOpen.value = false
    currentPassword.value = ''
    newPassword.value = ''
    toast.add({ severity: 'success', summary: 'บันทึกรหัสผ่านแล้ว', life: 3000 })
  } catch (e) {
    toast.add({ severity: 'error', summary: errorMessage(e), life: 4000 })
  } finally {
    savingPw.value = false
  }
}

const providerLabel: Record<string, string> = { GOOGLE: 'Google', LINE: 'LINE', FACEBOOK: 'Facebook' }
</script>

<template>
  <div class="flex flex-col gap-4">
    <div class="card fd-section">
      <h1 class="page-title">บัญชี & การแจ้งเตือน</h1>
    </div>

    <!-- อีเมลแจ้งเตือน (เรื่องสำคัญสุดของหน้านี้ — ไว้บนสุด) -->
    <div class="card fd-section">
      <h2 class="fd-h"><i class="pi pi-envelope" /> อีเมลรับแจ้งเตือน</h2>
      <p class="text-muted-color mt-0">ระบบจะส่งสรุปงานที่ยังไม่ได้ทำไปที่อีเมลนี้ · <b>เว้นว่าง = ไม่ส่งอีเมล</b></p>

      <div v-if="suggestEmail" class="fd-suggest">
        <span>ใช้ <b>{{ suggestEmail }}</b> ไหม?</span>
        <Button label="ใช้อีเมลนี้" icon="pi pi-check" :loading="savingEmail" @click="saveEmail(suggestEmail)" />
      </div>

      <AttentionMark k="profile-notify-email" bubble block>
        <div class="flex flex-wrap gap-2 w-full">
          <InputText v-model="notifyEmail" type="email" placeholder="เช่น farm@gmail.com" class="flex-1 min-w-0" />
          <Button label="บันทึก" icon="pi pi-save" :loading="savingEmail" @click="saveEmail()" />
        </div>
      </AttentionMark>

      <div v-if="auth.me?.notifyEmail" class="flex flex-col gap-2 mt-5">
        <div class="font-semibold text-lg">ส่งสรุปงานค้างตอนกี่โมง</div>
        <div class="fd-hours">
          <button
            v-for="h in EMAIL_HOUR_CHIPS"
            :key="h"
            type="button"
            class="fd-hour"
            :class="{ 'is-on': hours.includes(h) }"
            :aria-pressed="hours.includes(h)"
            @click="toggleHour(h)"
          >
            {{ pad(h) }}:00
          </button>
        </div>
        <p class="text-sm text-muted-color m-0">
          {{ hours.length ? `ส่งวันละ ${hours.length} ครั้ง · ` : 'ไม่ได้เลือกเวลา = ไม่ส่งอีเมล · ' }}ไม่มีงานค้าง = ไม่ส่ง
        </p>
        <div>
          <Button label="ส่งอีเมลทดสอบ" icon="pi pi-send" severity="secondary" outlined :loading="testing" @click="testEmail" />
        </div>
      </div>
    </div>

    <div class="card fd-section">
      <h2 class="fd-h"><i class="pi pi-volume-up" /> เสียงเตือน</h2>
      <div class="flex flex-wrap items-center gap-3">
        <label class="flex items-center gap-3 flex-1 min-w-[14rem]">
          <ToggleSwitch v-model="sound" />
          <span>เสียงตอนป๊อปอัปงานด่วนเด้ง</span>
        </label>
        <Button label="ลองฟัง" icon="pi pi-play" severity="secondary" text @click="playAlert()" />
      </div>
    </div>

    <div class="card fd-section">
      <h2 class="fd-h"><i class="pi pi-user" /> ชื่อที่แสดง</h2>
      <div class="flex flex-wrap gap-2">
        <InputText v-model="name" placeholder="ชื่อฟาร์ม หรือชื่อของคุณ" class="flex-1 min-w-0" />
        <Button label="บันทึก" icon="pi pi-save" severity="secondary" :loading="savingName" @click="saveName" />
      </div>
    </div>

    <div class="card fd-section">
      <h2 class="fd-h"><i class="pi pi-sliders-h" /> หน่วยน้ำหนัก</h2>
      <p class="text-muted-color mt-0">ใช้ทั้งระบบ — เปลี่ยนเมื่อไรก็ได้ ตัวเลขที่บันทึกไว้ไม่เปลี่ยน</p>
      <SelectButton v-model="unit" :options="WEIGHT_UNITS" option-label="label" option-value="value" :allow-empty="false" />
    </div>

    <div class="card fd-section">
      <h2 class="fd-h"><i class="pi pi-palette" /> หน้าตา</h2>
      <div class="flex flex-col gap-4">
        <SelectButton
          v-model="mode"
          :options="[
            { label: '🌙 มืด', value: 'dark' },
            { label: '☀️ สว่าง', value: 'light' },
          ]"
          option-label="label"
          option-value="value"
          :allow-empty="false"
        />
        <div class="fd-theme-grid">
          <button
            v-for="f in THEME_FAMILIES"
            :key="f.value"
            type="button"
            class="fd-theme-chip"
            :class="{ 'is-active': theme.family.value === f.value }"
            :style="{ '--chip': f.swatch }"
            @click="theme.setFamily(f.value)"
          >
            <span class="text-2xl" aria-hidden="true">{{ f.emoji }}</span>
            <span>{{ f.label }}</span>
          </button>
        </div>
        <label class="flex items-center gap-3">
          <ToggleSwitch v-model="reduceMotion" />
          <span>ลดภาพเคลื่อนไหว (ช่วยให้มือถือไม่ร้อน)</span>
        </label>
      </div>
    </div>

    <div class="card fd-section">
      <h2 class="fd-h"><i class="pi pi-lock" /> เข้าสู่ระบบ</h2>
      <div v-if="auth.me?.providers.length" class="flex flex-wrap gap-2 mb-3">
        <Tag v-for="p in auth.me.providers" :key="p" :value="`เชื่อมกับ ${providerLabel[p] ?? p}`" severity="secondary" />
      </div>
      <Button
        v-if="!pwOpen"
        :label="auth.me?.hasPassword ? 'เปลี่ยนรหัสผ่าน' : 'ตั้งรหัสผ่าน (เข้าด้วยอีเมลได้ด้วย)'"
        icon="pi pi-key"
        severity="secondary"
        @click="pwOpen = true"
      />
      <div v-else class="flex flex-col gap-3 max-w-md">
        <Password
          v-if="auth.me?.hasPassword"
          v-model="currentPassword"
          placeholder="รหัสผ่านเดิม"
          :feedback="false"
          toggle-mask
          input-class="w-full"
          class="w-full"
        />
        <Password v-model="newPassword" placeholder="รหัสผ่านใหม่ (อย่างน้อย 8 ตัว)" :feedback="false" toggle-mask input-class="w-full" class="w-full" />
        <div class="flex gap-2">
          <Button label="บันทึกรหัสผ่าน" icon="pi pi-save" :loading="savingPw" @click="savePassword" />
          <Button label="ยกเลิก" text severity="secondary" @click="pwOpen = false" />
        </div>
      </div>
    </div>
  </div>
</template>

<style scoped lang="scss">
.fd-section {
  margin-bottom: 0;
}

.fd-h {
  display: flex;
  align-items: center;
  gap: 0.6rem;
  font-size: 1.25rem;
  font-weight: 600;
  margin: 0 0 0.75rem;

  .pi {
    color: var(--p-primary-color);
  }
}

.fd-suggest {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 0.75rem;
  padding: 0.75rem 1rem;
  margin-bottom: 0.75rem;
  border-radius: 0.75rem;
  background: color-mix(in srgb, var(--p-primary-500) 12%, transparent);
}

.fd-hours {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(4.5rem, 1fr));
  gap: 0.4rem;
}
.fd-hour {
  min-height: 2.75rem;
  border-radius: 0.7rem;
  border: 2px solid var(--surface-border);
  background: transparent;
  color: inherit;
  font: inherit;
  cursor: pointer;

  &.is-on {
    border-color: var(--p-primary-color);
    background: color-mix(in srgb, var(--p-primary-500) 16%, transparent);
    font-weight: 600;
  }
}

.fd-theme-grid {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(8rem, 1fr));
  gap: 0.5rem;
}

.fd-theme-chip {
  display: flex;
  align-items: center;
  gap: 0.5rem;
  min-height: 3rem;
  padding: 0.4rem 0.75rem;
  border-radius: 0.75rem;
  border: 2px solid var(--surface-border);
  background: transparent;
  color: inherit;
  font: inherit;
  cursor: pointer;

  &.is-active {
    border-color: var(--chip);
    background: color-mix(in srgb, var(--chip) 14%, transparent);
    font-weight: 600;
  }
}
</style>
