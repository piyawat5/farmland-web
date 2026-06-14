<script setup lang="ts">
import { onMounted, ref, watch, computed } from 'vue'
import { contactApi, transactionApi, crabApi } from '@/services'
import { apiErrorMessage } from '@/lib/api'
import { baht, numOrNull } from '@/lib/format'
import type {
  Contact,
  ContactType,
  Transaction,
  TxnKind,
  TxnStatus,
  TxnFinancials,
  Crab,
} from '@/types/api'

const tab = ref<'contacts' | 'txns'>('txns')
const error = ref<string | null>(null)

const contacts = ref<Contact[]>([])
const txns = ref<Transaction[]>([])
const crabs = ref<Crab[]>([])
const loading = ref(true)

const contactName = (id: number) => contacts.value.find((c) => c.id === id)?.name ?? `#${id}`

const contactTypeOptions = [
  { title: 'ผู้ซื้อ', value: 'BUYER' },
  { title: 'ผู้ขาย', value: 'SELLER' },
  { title: 'ทั้งคู่', value: 'BOTH' },
]
const statusColor: Record<string, string> = {
  QUOTE: 'grey',
  CONFIRMED: 'info',
  DONE: 'success',
  CANCELLED: 'error',
}
const nextStatus: Partial<Record<TxnStatus, TxnStatus>> = {
  QUOTE: 'CONFIRMED',
  CONFIRMED: 'DONE',
}

async function loadAll() {
  loading.value = true
  error.value = null
  try {
    const [c, t, cr] = await Promise.all([
      contactApi.list(),
      transactionApi.list(),
      crabApi.list(),
    ])
    contacts.value = c
    txns.value = t
    crabs.value = cr
  } catch (e) {
    error.value = apiErrorMessage(e)
  } finally {
    loading.value = false
  }
}
onMounted(loadAll)

// ════════ Contacts ════════
const contactDialog = ref(false)
const contactSaving = ref(false)
type ContactForm = { id: number | null; name: string; type: ContactType; phone: string; isRegular: boolean; note: string }
const emptyContact = (): ContactForm => ({ id: null, name: '', type: 'BUYER', phone: '', isRegular: false, note: '' })
const contactForm = ref<ContactForm>(emptyContact())

function openContactCreate() {
  contactForm.value = emptyContact()
  contactDialog.value = true
}
function openContactEdit(c: Contact) {
  contactForm.value = { id: c.id, name: c.name, type: c.type, phone: c.phone ?? '', isRegular: c.isRegular, note: c.note ?? '' }
  contactDialog.value = true
}
async function saveContact() {
  contactSaving.value = true
  error.value = null
  const body: Partial<Contact> = {
    name: contactForm.value.name,
    type: contactForm.value.type,
    phone: contactForm.value.phone || null,
    isRegular: contactForm.value.isRegular,
    note: contactForm.value.note || null,
  }
  try {
    if (contactForm.value.id) await contactApi.update(contactForm.value.id, body)
    else await contactApi.create(body)
    contactDialog.value = false
    await loadAll()
  } catch (e) {
    error.value = apiErrorMessage(e)
  } finally {
    contactSaving.value = false
  }
}

// ════════ Transactions (พร้อม preview กำไร) ════════
const txnDialog = ref(false)
const txnSaving = ref(false)
type TxnForm = {
  contactId: number | null
  kind: TxnKind
  crabId: number | null
  qty: number
  pricePerUnit: number
  costBasis: number | null
}
const emptyTxn = (): TxnForm => ({ contactId: null, kind: 'SELL', crabId: null, qty: 1, pricePerUnit: 0, costBasis: null })
const txnForm = ref<TxnForm>(emptyTxn())
const preview = ref<TxnFinancials | null>(null)
const previewing = ref(false)

const contactItems = computed(() => contacts.value.map((c) => ({ title: `${c.name} (${c.type})`, value: c.id })))
const crabItems = computed(() => crabs.value.map((c) => ({ title: c.code ?? `ปู #${c.id}`, value: c.id })))

function openTxnCreate() {
  txnForm.value = emptyTxn()
  preview.value = null
  txnDialog.value = true
}

// คำนวณกำไรล่วงหน้าทุกครั้งที่ปัจจัยเปลี่ยน (ข้อ 4.5)
async function runPreview() {
  if (txnForm.value.pricePerUnit <= 0) {
    preview.value = null
    return
  }
  previewing.value = true
  try {
    preview.value = await transactionApi.preview({
      kind: txnForm.value.kind,
      qty: numOrNull(txnForm.value.qty) ?? 1,
      pricePerUnit: numOrNull(txnForm.value.pricePerUnit) ?? 0,
      costBasis: numOrNull(txnForm.value.costBasis),
      crabId: txnForm.value.crabId,
    })
  } catch (e) {
    error.value = apiErrorMessage(e)
  } finally {
    previewing.value = false
  }
}
watch(
  () => [txnForm.value.kind, txnForm.value.qty, txnForm.value.pricePerUnit, txnForm.value.costBasis, txnForm.value.crabId],
  runPreview,
)

async function saveTxn(status: TxnStatus) {
  if (txnForm.value.contactId == null) {
    error.value = 'เลือกคู่ค้าก่อน'
    return
  }
  txnSaving.value = true
  error.value = null
  try {
    await transactionApi.create({
      contactId: txnForm.value.contactId,
      kind: txnForm.value.kind,
      status,
      crabId: txnForm.value.crabId,
      qty: numOrNull(txnForm.value.qty) ?? 1,
      pricePerUnit: numOrNull(txnForm.value.pricePerUnit) ?? 0,
      costBasis: numOrNull(txnForm.value.costBasis),
    })
    txnDialog.value = false
    await loadAll()
  } catch (e) {
    error.value = apiErrorMessage(e)
  } finally {
    txnSaving.value = false
  }
}

async function advance(t: Transaction) {
  const ns = nextStatus[t.status]
  if (!ns) return
  try {
    await transactionApi.update(t.id, { status: ns })
    await loadAll()
  } catch (e) {
    error.value = apiErrorMessage(e)
  }
}
async function removeTxn(t: Transaction) {
  if (!confirm('ลบรายการซื้อขายนี้?')) return
  try {
    await transactionApi.remove(t.id)
    await loadAll()
  } catch (e) {
    error.value = apiErrorMessage(e)
  }
}
</script>

<template>
  <div>
    <h1 class="text-h5 font-weight-bold mb-4">คู่ค้า & ซื้อขาย</h1>
    <v-alert v-if="error" type="error" variant="tonal" class="mb-4">{{ error }}</v-alert>

    <v-tabs v-model="tab" color="primary" class="mb-4">
      <v-tab value="txns">ซื้อขาย</v-tab>
      <v-tab value="contacts">คู่ค้า</v-tab>
    </v-tabs>

    <!-- ════════ ซื้อขาย ════════ -->
    <template v-if="tab === 'txns'">
      <div class="d-flex mb-3">
        <v-spacer />
        <v-btn color="primary" prepend-icon="mdi-plus" @click="openTxnCreate">รายการซื้อขายใหม่</v-btn>
      </div>
      <v-card>
        <v-table v-if="!loading">
          <thead>
            <tr>
              <th>คู่ค้า</th>
              <th>ประเภท</th>
              <th>สถานะ</th>
              <th class="text-right">จำนวน</th>
              <th class="text-right">ราคา/หน่วย</th>
              <th class="text-right">รวม</th>
              <th class="text-right">กำไร</th>
              <th class="text-right">จัดการ</th>
            </tr>
          </thead>
          <tbody>
            <tr v-for="t in txns" :key="t.id">
              <td>{{ contactName(t.contactId) }}</td>
              <td>{{ t.kind === 'SELL' ? 'ขาย' : 'ซื้อ' }}</td>
              <td><v-chip :color="statusColor[t.status]" size="x-small" label>{{ t.status }}</v-chip></td>
              <td class="text-right">{{ t.qty }}</td>
              <td class="text-right">{{ baht(t.pricePerUnit) }}</td>
              <td class="text-right">{{ baht(t.totalPrice) }}</td>
              <td class="text-right" :class="(t.profit ?? 0) >= 0 ? 'text-success' : 'text-error'">{{ baht(t.profit) }}</td>
              <td class="text-right text-no-wrap">
                <v-btn
                  v-if="nextStatus[t.status]"
                  size="x-small"
                  variant="tonal"
                  color="primary"
                  class="me-1"
                  @click="advance(t)"
                >
                  → {{ nextStatus[t.status] }}
                </v-btn>
                <v-btn icon="mdi-delete" size="x-small" variant="text" color="error" @click="removeTxn(t)" />
              </td>
            </tr>
            <tr v-if="!txns.length">
              <td colspan="8" class="text-center text-medium-emphasis py-6">ยังไม่มีรายการซื้อขาย</td>
            </tr>
          </tbody>
        </v-table>
        <v-card-text v-else><v-skeleton-loader type="table-row@4" /></v-card-text>
      </v-card>
    </template>

    <!-- ════════ คู่ค้า ════════ -->
    <template v-else>
      <div class="d-flex mb-3">
        <v-spacer />
        <v-btn color="primary" prepend-icon="mdi-account-plus" @click="openContactCreate">เพิ่มคู่ค้า</v-btn>
      </div>
      <v-card>
        <v-table v-if="!loading">
          <thead>
            <tr>
              <th>ชื่อ</th>
              <th>ประเภท</th>
              <th>เบอร์</th>
              <th>ลูกค้าประจำ</th>
              <th class="text-right">จัดการ</th>
            </tr>
          </thead>
          <tbody>
            <tr v-for="c in contacts" :key="c.id">
              <td>{{ c.name }}</td>
              <td>{{ c.type }}</td>
              <td>{{ c.phone ?? '—' }}</td>
              <td><v-icon v-if="c.isRegular" icon="mdi-star" color="amber" size="small" /></td>
              <td class="text-right">
                <v-btn icon="mdi-pencil" size="x-small" variant="text" @click="openContactEdit(c)" />
              </td>
            </tr>
            <tr v-if="!contacts.length">
              <td colspan="5" class="text-center text-medium-emphasis py-6">ยังไม่มีคู่ค้า</td>
            </tr>
          </tbody>
        </v-table>
        <v-card-text v-else><v-skeleton-loader type="table-row@4" /></v-card-text>
      </v-card>
    </template>

    <!-- dialog รายการซื้อขาย + preview กำไร -->
    <v-dialog v-model="txnDialog" max-width="560">
      <v-card>
        <v-card-title>รายการซื้อขายใหม่</v-card-title>
        <v-card-text>
          <v-btn-toggle v-model="txnForm.kind" mandatory divided class="mb-4">
            <v-btn value="SELL" color="success">ขายปู</v-btn>
            <v-btn value="BUY" color="secondary">ซื้อปูเข้า</v-btn>
          </v-btn-toggle>
          <v-select v-model="txnForm.contactId" :items="contactItems" label="คู่ค้า" variant="outlined" density="comfortable" />
          <v-select v-model="txnForm.crabId" :items="crabItems" label="ปูที่เกี่ยวข้อง (ถ้ามี — ใช้ดึงต้นทุน)" variant="outlined" density="comfortable" clearable />
          <v-row dense>
            <v-col cols="6">
              <v-text-field v-model.number="txnForm.qty" type="number" label="จำนวน" variant="outlined" density="comfortable" min="1" />
            </v-col>
            <v-col cols="6">
              <v-text-field v-model.number="txnForm.pricePerUnit" type="number" label="ราคา/หน่วย" variant="outlined" density="comfortable" prefix="฿" />
            </v-col>
            <v-col v-if="txnForm.kind === 'SELL'" cols="12">
              <v-text-field v-model.number="txnForm.costBasis" type="number" label="ต้นทุน (เว้นว่าง = ดึงจากราคาซื้อปู)" variant="outlined" density="comfortable" prefix="฿" clearable />
            </v-col>
          </v-row>

          <!-- ผลคำนวณกำไรล่วงหน้า -->
          <v-card variant="tonal" :color="(preview?.profit ?? 0) >= 0 ? 'success' : 'error'" class="mt-2">
            <v-card-text>
              <div class="d-flex justify-space-between"><span>ยอดรวม</span><strong>{{ baht(preview?.totalPrice) }}</strong></div>
              <div v-if="txnForm.kind === 'SELL'" class="d-flex justify-space-between"><span>ต้นทุน</span><span>{{ baht(preview?.costBasis) }}</span></div>
              <div v-if="txnForm.kind === 'SELL'" class="d-flex justify-space-between text-h6">
                <span>กำไร</span><strong>{{ baht(preview?.profit) }}</strong>
              </div>
              <div v-if="previewing" class="text-caption">กำลังคำนวณ…</div>
            </v-card-text>
          </v-card>
        </v-card-text>
        <v-card-actions>
          <v-spacer />
          <v-btn @click="txnDialog = false">ยกเลิก</v-btn>
          <v-btn variant="tonal" :loading="txnSaving" @click="saveTxn('QUOTE')">บันทึกเป็นใบเสนอราคา</v-btn>
          <v-btn color="primary" :loading="txnSaving" @click="saveTxn('CONFIRMED')">ยืนยันตกลง</v-btn>
        </v-card-actions>
      </v-card>
    </v-dialog>

    <!-- dialog คู่ค้า -->
    <v-dialog v-model="contactDialog" max-width="460">
      <v-card>
        <v-card-title>{{ contactForm.id ? 'แก้ไขคู่ค้า' : 'เพิ่มคู่ค้า' }}</v-card-title>
        <v-card-text>
          <v-text-field v-model="contactForm.name" label="ชื่อ" variant="outlined" density="comfortable" />
          <v-select v-model="contactForm.type" :items="contactTypeOptions" label="ประเภท" variant="outlined" density="comfortable" />
          <v-text-field v-model="contactForm.phone" label="เบอร์โทร" variant="outlined" density="comfortable" />
          <v-switch v-model="contactForm.isRegular" label="ลูกค้าประจำ (ล็อกออเดอร์ให้ได้)" color="primary" hide-details class="mb-2" />
          <v-textarea v-model="contactForm.note" label="หมายเหตุ" variant="outlined" density="comfortable" rows="2" />
        </v-card-text>
        <v-card-actions>
          <v-spacer />
          <v-btn @click="contactDialog = false">ยกเลิก</v-btn>
          <v-btn color="primary" :loading="contactSaving" @click="saveContact">บันทึก</v-btn>
        </v-card-actions>
      </v-card>
    </v-dialog>
  </div>
</template>
