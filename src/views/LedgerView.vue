<script setup lang="ts">
import { onMounted, ref } from 'vue'
import { ledgerApi } from '@/services'
import { apiErrorMessage } from '@/lib/api'
import { baht, shortDate, numOrNull } from '@/lib/format'
import type { LedgerEntry, LedgerKind, LedgerCategory } from '@/types/api'

const loading = ref(true)
const error = ref<string | null>(null)
const entries = ref<LedgerEntry[]>([])

const dialog = ref(false)
const saving = ref(false)
const form = ref<{ kind: LedgerKind; category: LedgerCategory; amount: number; occurredAt: string; note: string }>({
  kind: 'EXPENSE',
  category: 'FOOD',
  amount: 0,
  occurredAt: new Date().toISOString().slice(0, 10),
  note: '',
})

const manualCategories: LedgerCategory[] = ['FOOD', 'SUBSTANCE', 'EQUIPMENT', 'OTHER']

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
  try {
    await ledgerApi.create({
      kind: form.value.kind,
      category: form.value.category,
      amount: numOrNull(form.value.amount) ?? 0,
      occurredAt: new Date(form.value.occurredAt).toISOString(),
      note: form.value.note || null,
    })
    dialog.value = false
    form.value.amount = 0
    form.value.note = ''
    await load()
  } catch (e) {
    error.value = apiErrorMessage(e)
  } finally {
    saving.value = false
  }
}

onMounted(load)
</script>

<template>
  <div>
    <div class="d-flex align-center mb-4">
      <h1 class="text-h5 font-weight-bold">สมุดบัญชี</h1>
      <v-spacer />
      <v-btn color="primary" prepend-icon="mdi-plus" @click="dialog = true">เพิ่มรายการ</v-btn>
    </div>

    <v-alert v-if="error" type="error" variant="tonal" class="mb-4">{{ error }}</v-alert>

    <v-card>
      <v-table v-if="!loading">
        <thead>
          <tr>
            <th>วันที่</th>
            <th>ประเภท</th>
            <th>หมวด</th>
            <th class="text-right">จำนวนเงิน</th>
            <th>หมายเหตุ</th>
          </tr>
        </thead>
        <tbody>
          <tr v-for="e in entries" :key="e.id">
            <td>{{ shortDate(e.occurredAt) }}</td>
            <td>
              <v-chip :color="e.kind === 'INCOME' ? 'success' : 'error'" size="x-small" label>
                {{ e.kind === 'INCOME' ? 'รับ' : 'จ่าย' }}
              </v-chip>
            </td>
            <td>
              {{ e.category }}
              <v-icon v-if="e.transactionId" icon="mdi-link-variant" size="x-small" title="มาจากการซื้อขาย" />
            </td>
            <td class="text-right" :class="e.kind === 'INCOME' ? 'text-success' : 'text-error'">{{ baht(e.amount) }}</td>
            <td class="text-medium-emphasis">{{ e.note ?? '—' }}</td>
          </tr>
          <tr v-if="!entries.length">
            <td colspan="5" class="text-center text-medium-emphasis py-6">ยังไม่มีรายการ</td>
          </tr>
        </tbody>
      </v-table>
      <v-card-text v-else><v-skeleton-loader type="table-row@5" /></v-card-text>
    </v-card>

    <!-- dialog เพิ่มรายการ manual -->
    <v-dialog v-model="dialog" max-width="460">
      <v-card>
        <v-card-title>เพิ่มรายการบัญชี</v-card-title>
        <v-card-text>
          <v-btn-toggle v-model="form.kind" mandatory divided class="mb-4">
            <v-btn value="EXPENSE" color="error">รายจ่าย</v-btn>
            <v-btn value="INCOME" color="success">รายรับ</v-btn>
          </v-btn-toggle>
          <v-select v-model="form.category" :items="manualCategories" label="หมวด" variant="outlined" density="comfortable" />
          <v-text-field v-model.number="form.amount" type="number" label="จำนวนเงิน (บาท)" variant="outlined" density="comfortable" />
          <v-text-field v-model="form.occurredAt" type="date" label="วันที่" variant="outlined" density="comfortable" />
          <v-text-field v-model="form.note" label="หมายเหตุ" variant="outlined" density="comfortable" />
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
