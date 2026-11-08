<script setup lang="ts">
import { computed, onMounted, ref } from 'vue'
import { storeToRefs } from 'pinia'
import { useDisplay } from 'vuetify'
import { ledgerApi } from '@/services'
import { apiErrorMessage } from '@/lib/api'
import { baht, shortDate, numOrNull } from '@/lib/format'
import { useSystemStore } from '@/stores/system'
import { useUiStore } from '@/stores/ui'
import type { LedgerEntry, LedgerKind, LedgerCategory } from '@/types/api'

const { mobile } = useDisplay() // dialog เต็มจอบนมือถือ (ข้อ 7)
const systemStore = useSystemStore()
const ui = useUiStore()
const { systems, activeId } = storeToRefs(systemStore)
const loading = ref(true)
const error = ref<string | null>(null)
const entries = ref<LedgerEntry[]>([])

const dialog = ref(false)
const saving = ref(false)
// systemId: ผูกรายการกับระบบ (null = ไม่ผูกระบบ) — default = ระบบที่เลือกอยู่
// เพื่อให้รายจ่ายไปโผล่ในแดชบอร์ดของระบบนั้น (แก้บั๊ก item 2.3)
// id != null = กำลังแก้ไขรายการเดิม (ไม่ใช่เพิ่มใหม่)
const empty = () => ({
  id: null as number | null,
  systemId: null as number | null,
  kind: 'EXPENSE' as LedgerKind,
  category: 'FOOD' as LedgerCategory,
  amount: 0,
  occurredAt: new Date().toISOString().slice(0, 10),
  note: '',
})
const form = ref(empty())
const isEdit = computed(() => form.value.id != null)

const manualCategories: LedgerCategory[] = ['FOOD', 'SUBSTANCE', 'EQUIPMENT', 'OTHER']

// ป้ายหมวดมีชื่อไทย + ไอคอน (ข้อ 4.1 — ตารางมีสีสัน/ไอคอน)
const categoryMeta: Record<string, { label: string; icon: string }> = {
  CRAB_SALE: { label: 'ขายปู', icon: 'mdi-cash' },
  CRAB_PURCHASE: { label: 'ซื้อปู', icon: 'mdi-cart' },
  FOOD: { label: 'อาหาร', icon: 'mdi-food' },
  SUBSTANCE: { label: 'สาร/จุลินทรีย์', icon: 'mdi-flask' },
  EQUIPMENT: { label: 'อุปกรณ์', icon: 'mdi-tools' },
  OTHER: { label: 'อื่นๆ', icon: 'mdi-dots-horizontal' },
}

// ข้อ 3.1: dropdown เลือกหมวดโชว์ชื่อไทย (เหมือน listing) — ไม่ใช่ enum อังกฤษดิบ
const manualCategoryItems = manualCategories.map((c) => ({ title: categoryMeta[c].label, value: c }))

function openCreate() {
  form.value = empty()
  form.value.systemId = activeId.value // default ระบบปัจจุบัน
  dialog.value = true
}

// รายการที่มาจากการซื้อขาย (transactionId != null) แก้/ลบที่นี่ไม่ได้ — ต้องไปแก้ที่ Transaction
function openEdit(e: LedgerEntry) {
  form.value = {
    id: e.id,
    systemId: e.systemId ?? null,
    kind: e.kind,
    category: e.category as LedgerCategory,
    amount: e.amount,
    occurredAt: e.occurredAt.slice(0, 10),
    note: e.note ?? '',
  }
  dialog.value = true
}

async function load() {
  loading.value = true
  error.value = null
  try {
    entries.value = await ledgerApi.list()
  } catch (e) {
    error.value = apiErrorMessage(e)
  } finally {
    loading.value = false
  }
}

async function save() {
  saving.value = true
  error.value = null
  const body = {
    systemId: form.value.systemId,
    kind: form.value.kind,
    category: form.value.category,
    amount: numOrNull(form.value.amount) ?? 0,
    occurredAt: new Date(form.value.occurredAt).toISOString(),
    note: form.value.note || null,
  }
  try {
    if (isEdit.value) await ledgerApi.update(form.value.id!, body)
    else await ledgerApi.create(body)
    ui.success(isEdit.value ? 'บันทึกแล้ว' : 'เพิ่มรายการแล้ว')
    dialog.value = false
    await load()
  } catch (e) {
    error.value = apiErrorMessage(e)
  } finally {
    saving.value = false
  }
}

async function remove(e: LedgerEntry) {
  if (!confirm(`ลบรายการนี้ (${baht(e.amount)}) ออกจากสมุดบัญชี?`)) return
  try {
    await ledgerApi.remove(e.id)
    ui.success('ลบแล้ว')
    await load()
  } catch (err) {
    ui.error(err)
  }
}

onMounted(() => {
  systemStore.load()
  load()
})
</script>

<template>
  <div>
    <div class="d-flex align-center mb-4">
      <h1 class="text-h5 font-weight-bold">สมุดบัญชี</h1>
      <v-spacer />
      <v-btn color="primary" prepend-icon="mdi-plus" @click="openCreate">เพิ่มรายการ</v-btn>
    </div>

    <v-alert v-if="error" type="error" variant="tonal" class="mb-4">{{ error }}</v-alert>

    <v-card>
      <!-- ข้อ 10.1 ตารางกว้างขึ้น (min-width) เลื่อนแนวนอนได้ · 10.2 เรียง: ประเภท / หมวด / จำนวนเงิน / วันที่ / หมายเหตุ · freeze คอลัมน์แรก -->
      <v-table v-if="!loading" class="freeze-first ledger-table">
        <thead>
          <tr>
            <th>ประเภท</th>
            <th class="text-no-wrap">จัดการ</th>
            <th>หมวด</th>
            <th class="text-right">จำนวนเงิน</th>
            <th>วันที่</th>
            <th>หมายเหตุ</th>
          </tr>
        </thead>
        <tbody>
          <tr v-for="e in entries" :key="e.id">
            <td>
              <v-chip :color="e.kind === 'INCOME' ? 'success' : 'error'" size="x-small" label>
                {{ e.kind === 'INCOME' ? 'รับ' : 'จ่าย' }}
              </v-chip>
            </td>
            <!-- ข้อ 3.2: ย้ายคอลัมน์แก้ไข/ลบ มาไว้ถัดจากประเภท (เข้าถึงง่ายบนมือถือ ไม่ต้องเลื่อนสุดขวา) -->
            <td class="text-no-wrap">
              <!-- รายการจากการซื้อขาย (auto) แก้/ลบที่นี่ไม่ได้ — ต้องไปแก้ที่หน้าคู่ค้า & ขายปู -->
              <template v-if="e.transactionId">
                <span class="text-caption text-medium-emphasis">แก้ที่การขาย</span>
              </template>
              <template v-else>
                <v-btn icon="mdi-pencil" size="x-small" variant="text" @click="openEdit(e)" />
                <v-btn icon="mdi-delete" size="x-small" variant="text" color="error" @click="remove(e)" />
              </template>
            </td>
            <td>
              <v-icon :icon="(categoryMeta[e.category] ?? { icon: 'mdi-tag' }).icon" size="18" class="me-2 text-medium-emphasis" />
              {{ (categoryMeta[e.category] ?? { label: e.category }).label }}
              <v-icon v-if="e.transactionId" icon="mdi-link-variant" size="x-small" title="มาจากการซื้อขาย" />
            </td>
            <td class="text-right" :class="e.kind === 'INCOME' ? 'text-success' : 'text-error'">{{ baht(e.amount) }}</td>
            <td class="text-no-wrap">{{ shortDate(e.occurredAt) }}</td>
            <td class="text-medium-emphasis">{{ e.note ?? '—' }}</td>
          </tr>
          <tr v-if="!entries.length">
            <td colspan="6" class="text-center text-medium-emphasis py-6">ยังไม่มีรายการ</td>
          </tr>
        </tbody>
      </v-table>
      <v-card-text v-else><v-skeleton-loader type="table-row@5" /></v-card-text>
    </v-card>

    <!-- dialog เพิ่มรายการ manual -->
    <v-dialog v-model="dialog" :fullscreen="mobile" :max-width="mobile ? undefined : 460">
      <v-card>
        <v-card-title>{{ isEdit ? 'แก้ไขรายการบัญชี' : 'เพิ่มรายการบัญชี' }}</v-card-title>
        <v-card-text>
          <v-btn-toggle v-model="form.kind" mandatory divided class="mb-4">
            <v-btn value="EXPENSE" color="error">รายจ่าย</v-btn>
            <v-btn value="INCOME" color="success">รายรับ</v-btn>
          </v-btn-toggle>
          <v-select
            v-model="form.systemId"
            :items="[{ title: 'ไม่ผูกระบบ', value: null }, ...systems.map((s) => ({ title: s.name, value: s.id }))]"
            label="ระบบ (ผูกรายจ่ายให้ขึ้นในแดชบอร์ดของระบบ)"
            variant="outlined"
            density="comfortable"
            prepend-inner-icon="mdi-fishbowl-outline"
          />
          <v-select v-model="form.category" :items="manualCategoryItems" label="หมวด" variant="outlined" density="comfortable" prepend-inner-icon="mdi-shape-outline" />
          <v-text-field v-model.number="form.amount" type="number" label="จำนวนเงิน (บาท)" variant="outlined" density="comfortable" prepend-inner-icon="mdi-cash" />
          <v-text-field v-model="form.occurredAt" type="date" label="วันที่" variant="outlined" density="comfortable" prepend-inner-icon="mdi-calendar" />
          <v-text-field v-model="form.note" label="หมายเหตุ" variant="outlined" density="comfortable" prepend-inner-icon="mdi-note-text-outline" />
        </v-card-text>
        <v-card-actions>
          <v-spacer />
          <v-btn @click="dialog = false">ยกเลิก</v-btn>
          <v-btn color="primary" :loading="saving" @click="save">บันทึก</v-btn>
        </v-card-actions>
      </v-card>
    </v-dialog>
  </div>
</template>

<style scoped>
/* ข้อ 10.1: บนมือถือให้ตารางกว้างพอ (หมายเหตุไม่ถูกบีบยาวเฟื้อย) — เลื่อนแนวนอนได้ */
.ledger-table :deep(table) {
  min-width: 640px;
}
</style>
