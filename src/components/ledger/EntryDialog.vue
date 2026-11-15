<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { useConfirm } from 'primevue/useconfirm'
import { useToast } from 'primevue/usetoast'
import { api, errorMessage } from '@/api'
import type { LedgerRow, ManualCat } from '@/api/types'
import { fmtDayLong, relDay } from '@/lib/date'
import { fmtBaht, inputNum } from '@/lib/format'
import { CATEGORY_META, MANUAL_EXPENSE, MANUAL_INCOME } from '@/lib/ledger'

// ════════════════════════════════════════════════════════════════════
//  ลงรายการเอง (ข้อ 4.15.1) — ปุ่มใหญ่ตามหมวด + ยอด + วันที่ · ซื้อปู/ขายปู/ซื้ออาหารในสต็อก ระบบลงให้แล้ว
//  entry = แก้รายการเดิม (ลงเอง / ค่าไฟจากตัวช่วย — แก้ยอดได้ ตัวช่วยจะไม่ทับอีก)
// ════════════════════════════════════════════════════════════════════

const visible = defineModel<boolean>('visible', { required: true })
const props = defineProps<{ entry?: LedgerRow | null; income?: boolean }>()
const emit = defineEmits<{ saved: [] }>()
const toast = useToast()
const confirm = useConfirm()

const kind = ref<'expense' | 'income'>('expense')
const category = ref<ManualCat | null>(null)
const amount = ref<number | null>(null)
const at = ref<Date>(new Date())
const pickDate = ref(false)
const note = ref('')
const saving = ref(false)

const editing = computed(() => !!props.entry)
const isElectricAuto = computed(() => props.entry?.source === 'ELECTRIC')
const cats = computed(() => (kind.value === 'income' ? MANUAL_INCOME : MANUAL_EXPENSE))

watch(visible, (v) => {
  if (!v) return
  pickDate.value = false
  const e = props.entry
  if (e) {
    kind.value = e.group === 'INCOME' ? 'income' : 'expense'
    category.value = e.category as ManualCat
    amount.value = e.amount
    at.value = new Date(e.at)
    note.value = e.detail ?? ''
  } else {
    kind.value = props.income ? 'income' : 'expense'
    category.value = props.income ? 'INCOME' : null
    amount.value = null
    at.value = new Date()
    note.value = ''
  }
})
watch(kind, (k) => {
  if (k === 'income') category.value = 'INCOME'
  else if (category.value === 'INCOME') category.value = null
})

async function save() {
  if (!category.value || !amount.value) return
  saving.value = true
  try {
    const input = { category: category.value, amount: amount.value, at: at.value.toISOString(), note: note.value.trim() || null }
    if (props.entry) await api.ledger.update(props.entry.refId, input)
    else await api.ledger.create(input)
    toast.add({ severity: 'success', summary: `${editing.value ? 'แก้' : 'ลง'}${CATEGORY_META[category.value].label} ${fmtBaht(amount.value)} แล้ว`, life: 2500 })
    visible.value = false
    emit('saved')
  } catch (e) {
    toast.add({ severity: 'error', summary: errorMessage(e), life: 4000 })
  } finally {
    saving.value = false
  }
}

function remove() {
  const e = props.entry
  if (!e) return
  confirm.require({
    header: 'ลบรายการนี้?',
    message: `${e.title} ${fmtBaht(e.amount)} (${fmtDayLong(e.at)})`,
    acceptLabel: 'ลบ',
    rejectLabel: 'ไม่',
    acceptProps: { severity: 'danger' },
    accept: async () => {
      try {
        await api.ledger.remove(e.refId)
        visible.value = false
        emit('saved')
      } catch (err) {
        toast.add({ severity: 'error', summary: errorMessage(err), life: 4000 })
      }
    },
  })
}
const now = () => new Date()
</script>

<template>
  <Dialog v-model:visible="visible" modal :header="editing ? 'แก้รายการ' : 'ลงรายการเอง'" :style="{ width: '32rem' }" :breakpoints="{ '640px': '100vw' }">
    <div class="flex flex-col gap-4">
      <SelectButton
        v-if="!isElectricAuto"
        v-model="kind"
        :options="[
          { v: 'expense', l: 'รายจ่าย' },
          { v: 'income', l: 'รายรับ' },
        ]"
        option-label="l"
        option-value="v"
        :allow-empty="false"
        class="fd-kind"
      />
      <p v-if="isElectricAuto" class="m-0 fd-note">⚡ ค่าไฟที่ตัวช่วยประมาณให้ — ใส่ยอดจริงจากบิลได้เลย เดือนนี้ตัวช่วยจะไม่แก้ทับอีก</p>

      <div v-if="!isElectricAuto" class="fd-cats">
        <button v-for="c in cats" :key="c" type="button" class="fd-cat" :class="{ on: category === c }" @click="category = c">
          <span class="fd-cat-icon" aria-hidden="true">{{ CATEGORY_META[c].icon }}</span>
          <span>{{ CATEGORY_META[c].label }}</span>
        </button>
      </div>
      <p v-if="category === 'FEED'" class="m-0 text-sm text-muted-color">ซื้ออาหารที่หน้า "อาหารปู" ลงบัญชีให้เองแล้ว — ช่องนี้สำหรับอาหารที่ไม่ได้นับสต็อก</p>
      <p v-if="kind === 'expense' && !category" class="m-0 text-sm text-muted-color">ซื้อปู (ล็อต) · ขายปู · ซื้ออาหารในสต็อก ระบบลงให้เองแล้ว ไม่ต้องลงซ้ำ</p>

      <label class="flex flex-col gap-1">
        <span class="font-medium">จำนวนเงิน</span>
        <InputNumber v-model="amount" :min="0" :max="100000000" :max-fraction-digits="2" inputmode="decimal" prefix="฿" placeholder="0" input-class="fd-amount" aria-label="จำนวนเงิน" @input="(e) => (amount = inputNum(e.value))" />
      </label>

      <div class="fd-when">
        <i class="pi pi-calendar" />
        <template v-if="!pickDate">
          <span class="flex-1">{{ relDay(at) === 'วันนี้' ? 'วันนี้' : fmtDayLong(at) }}</span>
          <button type="button" class="fd-link" @click="pickDate = true">{{ relDay(at) === 'วันนี้' ? 'ไม่ใช่วันนี้?' : 'เปลี่ยน' }}</button>
        </template>
        <DatePicker v-else v-model="at" :max-date="now()" date-format="d/m/yy" show-icon class="flex-1" />
      </div>

      <InputText v-model="note" maxlength="200" :placeholder="kind === 'income' ? 'เช่น ขายกล่องคอนโดเก่า' : 'รายละเอียด เช่น ปั๊มลมตัวใหม่ (ไม่ใส่ก็ได้)'" />
    </div>

    <template #footer>
      <Button v-if="editing" label="ลบ" icon="pi pi-trash" severity="danger" text class="mr-auto" @click="remove" />
      <Button label="ยกเลิก" severity="secondary" text :disabled="saving" @click="visible = false" />
      <Button label="บันทึก" icon="pi pi-check" :disabled="!category || !amount" :loading="saving" @click="save" />
    </template>
  </Dialog>
</template>

<style scoped lang="scss">
.fd-kind {
  display: flex;
  :deep(.p-togglebutton) {
    flex: 1;
    min-height: 2.75rem;
  }
}
.fd-cats {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(7rem, 1fr));
  gap: 0.5rem;
}
.fd-cat {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 0.25rem;
  min-height: 4.5rem;
  padding: 0.6rem 0.4rem;
  border-radius: 0.9rem;
  border: 1px solid var(--surface-border);
  background: var(--surface-card);
  color: inherit;
  font: inherit;
  cursor: pointer;

  &.on {
    border-color: var(--p-primary-color);
    background: color-mix(in srgb, var(--p-primary-500) 16%, var(--surface-card));
    font-weight: 600;
  }
}
.fd-cat-icon {
  font-size: 1.6rem;
  line-height: 1;
}
:deep(.fd-amount) {
  width: 100%;
  font-size: 1.6rem;
  font-weight: 600;
  text-align: center;
}
.fd-when {
  display: flex;
  align-items: center;
  gap: 0.6rem;
  .pi {
    color: var(--p-primary-color);
  }
}
.fd-note {
  padding: 0.7rem 0.9rem;
  border-radius: 0.8rem;
  background: color-mix(in srgb, #eab308 14%, var(--surface-card));
}
.fd-link {
  background: none;
  border: 0;
  padding: 0;
  color: var(--p-primary-color);
  font: inherit;
  text-decoration: underline;
  cursor: pointer;
}
</style>
