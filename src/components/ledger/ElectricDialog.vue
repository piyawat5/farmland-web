<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { useToast } from 'primevue/usetoast'
import { api, errorMessage } from '@/api'
import type { ElectricDevice } from '@/api/types'
import { fmtBaht, inputNum } from '@/lib/format'
import { DEFAULT_RATE, DEVICE_PRESETS, deviceIcon } from '@/lib/ledger'
import { electricMonthly, electricUnits } from '@/lib/profit'

// ════════════════════════════════════════════════════════════════════
//  ตัวช่วยคิดค่าไฟ (ข้อ 4.15.2): เลือกอุปกรณ์ × จำนวน × วัตต์ (มีค่าเฉลี่ยให้) × ชม./วัน × ค่าไฟต่อหน่วย
//  → "≈ 263 บาท/เดือน" แล้วลงบัญชีให้ทุกเดือนเอง (ค่าประมาณ — ใส่ยอดจริงจากบิลทับได้ที่รายการเดือนนั้น)
// ════════════════════════════════════════════════════════════════════

const visible = defineModel<boolean>('visible', { required: true })
const emit = defineEmits<{ saved: [] }>()
const toast = useToast()

const loading = ref(false)
const saving = ref(false)
const devices = ref<ElectricDevice[]>([])
const rate = ref<number | null>(DEFAULT_RATE)
const active = ref(true)
const existed = ref(false)

watch(visible, async (v) => {
  if (!v) return
  loading.value = true
  try {
    const s = await api.ledger.electric()
    existed.value = !!s
    devices.value = s ? s.devices.map((d) => ({ ...d })) : []
    rate.value = s?.rate ?? DEFAULT_RATE
    active.value = s?.active ?? true
  } catch (e) {
    toast.add({ severity: 'error', summary: errorMessage(e), life: 4000 })
  } finally {
    loading.value = false
  }
})

function addPreset(key: string) {
  const old = devices.value.find((d) => d.key === key)
  if (old) {
    old.qty++
    return
  }
  const p = DEVICE_PRESETS.find((d) => d.key === key)!
  devices.value.push({ key: p.key, name: p.name, watts: p.watts, qty: 1, hours: p.hours })
}
function addCustom() {
  devices.value.push({ key: `custom-${Date.now()}`, name: '', watts: 0, qty: 1, hours: 24 })
}
function removeAt(i: number) {
  devices.value.splice(i, 1)
}

const valid = computed(() => devices.value.every((d) => d.name.trim() && d.qty >= 1 && d.hours >= 0 && d.hours <= 24 && d.watts >= 0))
const units = computed(() => electricUnits(devices.value))
const monthly = computed(() => electricMonthly(devices.value, rate.value ?? 0))

async function save() {
  if (!valid.value || rate.value == null) return
  saving.value = true
  try {
    const s = await api.ledger.saveElectric({ devices: devices.value.map((d) => ({ ...d, name: d.name.trim() })), rate: rate.value, active: active.value })
    toast.add({
      severity: 'success',
      summary: s.active ? `ลงค่าไฟเดือนนี้ให้แล้ว ≈ ${fmtBaht(s.monthly)} · เดือนต่อไปลงให้เอง` : 'ปิดตัวช่วยค่าไฟแล้ว',
      life: 3500,
    })
    visible.value = false
    emit('saved')
  } catch (e) {
    toast.add({ severity: 'error', summary: errorMessage(e), life: 4000 })
  } finally {
    saving.value = false
  }
}
</script>

<template>
  <Dialog v-model:visible="visible" modal header="⚡ ตัวช่วยคิดค่าไฟ" :style="{ width: '36rem' }" :breakpoints="{ '640px': '100vw' }">
    <div v-if="loading" class="flex justify-center py-8"><ProgressSpinner style="width: 2.5rem; height: 2.5rem" /></div>
    <div v-else class="flex flex-col gap-4">
      <p class="m-0 text-muted-color">แตะอุปกรณ์ที่ฟาร์มใช้ (แตะซ้ำ = เพิ่มจำนวน) — มีวัตต์เฉลี่ยใส่ไว้ให้ รู้ค่าจริงก็แก้ได้ (ดูที่ป้ายข้างเครื่อง)</p>
      <div class="fd-presets">
        <button v-for="p in DEVICE_PRESETS" :key="p.key" type="button" class="fd-preset" @click="addPreset(p.key)">
          <span aria-hidden="true">{{ p.icon }}</span> {{ p.name }}
        </button>
        <button type="button" class="fd-preset" @click="addCustom"><span aria-hidden="true">🔌</span> อื่นๆ</button>
      </div>

      <ul v-if="devices.length" class="fd-devs">
        <li v-for="(d, i) in devices" :key="d.key" class="fd-dev">
          <div class="flex items-center gap-2">
            <span class="text-xl" aria-hidden="true">{{ deviceIcon(d.key) }}</span>
            <InputText v-model="d.name" maxlength="40" placeholder="ชื่ออุปกรณ์" class="flex-1 min-w-0" aria-label="ชื่ออุปกรณ์" />
            <Button icon="pi pi-times" text rounded severity="secondary" :aria-label="`เอา ${d.name} ออก`" @click="removeAt(i)" />
          </div>
          <div class="fd-dev-nums">
            <label><InputNumber v-model="d.watts" :min="0" :max="20000" :use-grouping="false" inputmode="numeric" input-class="fd-n" aria-label="วัตต์" @input="(e) => (d.watts = inputNum(e.value) ?? 0)" /> <span>วัตต์</span></label>
            <span class="fd-x">×</span>
            <InputNumber v-model="d.qty" :min="1" :max="500" show-buttons button-layout="horizontal" :step="1" input-class="fd-n fd-qty" decrement-button-icon="pi pi-minus" increment-button-icon="pi pi-plus" aria-label="จำนวนเครื่อง" />
            <span>เครื่อง</span>
            <span class="fd-x">×</span>
            <label><InputNumber v-model="d.hours" :min="0" :max="24" :max-fraction-digits="1" inputmode="decimal" input-class="fd-n" aria-label="ชั่วโมงต่อวัน" @input="(e) => (d.hours = inputNum(e.value) ?? 0)" /> <span>ชม./วัน</span></label>
          </div>
        </li>
      </ul>
      <p v-else class="m-0 text-muted-color">ยังไม่ได้เลือกอุปกรณ์</p>

      <label class="flex items-center gap-2 flex-wrap">
        <span class="font-medium">ค่าไฟต่อหน่วย</span>
        <InputNumber v-model="rate" :min="0" :max="50" :max-fraction-digits="2" inputmode="decimal" input-class="fd-n" aria-label="ค่าไฟต่อหน่วย" @input="(e) => (rate = inputNum(e.value))" />
        <span class="text-muted-color">บาท (ดูในบิล รวมค่า Ft)</span>
      </label>

      <div class="fd-result">
        <div class="text-muted-color">ประมาณเดือนละ {{ units.toLocaleString('th-TH', { maximumFractionDigits: 0 }) }} หน่วย</div>
        <div class="fd-result-num">≈ {{ fmtBaht(monthly) }} <span>/ เดือน</span></div>
        <div class="text-sm text-muted-color">ค่าประมาณ (คิดเดือนละ 30 วัน) — ได้บิลจริงแล้วแตะรายการค่าไฟเดือนนั้นเพื่อแก้ยอดได้</div>
      </div>

      <label class="flex items-center gap-3">
        <ToggleSwitch v-model="active" />
        <span>ลงบัญชีให้ทุกเดือนอัตโนมัติ</span>
      </label>
    </div>

    <template #footer>
      <Button label="ยกเลิก" severity="secondary" text :disabled="saving" @click="visible = false" />
      <Button :label="existed ? 'บันทึก' : 'เริ่มลงค่าไฟให้'" icon="pi pi-check" :disabled="!valid || rate == null || (active && !devices.length)" :loading="saving" @click="save" />
    </template>
  </Dialog>
</template>

<style scoped lang="scss">
.fd-presets {
  display: flex;
  flex-wrap: wrap;
  gap: 0.4rem;
}
.fd-preset {
  min-height: 2.6rem;
  padding: 0 0.85rem;
  border-radius: 999px;
  border: 1px solid var(--surface-border);
  background: var(--surface-card);
  color: inherit;
  font: inherit;
  cursor: pointer;

  &:hover {
    background: var(--surface-hover);
  }
}
.fd-devs {
  list-style: none;
  margin: 0;
  padding: 0;
  display: flex;
  flex-direction: column;
  gap: 0.6rem;
}
.fd-dev {
  display: flex;
  flex-direction: column;
  gap: 0.5rem;
  padding: 0.7rem;
  border-radius: 0.9rem;
  border: 1px solid var(--surface-border);
}
.fd-dev-nums {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 0.4rem;

  label {
    display: inline-flex;
    align-items: center;
    gap: 0.35rem;
  }
}
.fd-x {
  color: var(--text-color-secondary);
}
:deep(.fd-n) {
  width: 4.5rem;
  text-align: center;
}
:deep(.fd-qty) {
  width: 3rem;
}
.fd-result {
  padding: 0.9rem 1rem;
  border-radius: 1rem;
  background: color-mix(in srgb, #eab308 14%, var(--surface-card));
}
.fd-result-num {
  font-size: 1.8rem;
  font-weight: 700;

  span {
    font-size: 1rem;
    font-weight: 400;
    color: var(--text-color-secondary);
  }
}
</style>
