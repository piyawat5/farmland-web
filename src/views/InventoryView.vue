<script setup lang="ts">
import { onMounted, ref, computed } from 'vue'
import { useDisplay } from 'vuetify'
import { inventoryApi } from '@/services'
import { num, numOrNull } from '@/lib/format'
import { useUiStore } from '@/stores/ui'
import type { InventoryItem, InventoryCategory } from '@/types/api'

const ui = useUiStore()
const { mobile } = useDisplay() // dialog เต็มจอบนมือถือ (ข้อ 7)
const loading = ref(true)
const items = ref<InventoryItem[]>([])

const categoryOptions: { title: string; value: InventoryCategory }[] = [
  { title: 'อาหารปู', value: 'FOOD' },
  { title: 'สาร/จุลินทรีย์', value: 'SUBSTANCE' },
  { title: 'อุปกรณ์', value: 'EQUIPMENT' },
  { title: 'อื่น ๆ', value: 'OTHER' },
]
const catColor: Record<string, string> = { FOOD: 'orange', SUBSTANCE: 'green', EQUIPMENT: 'blue-grey', OTHER: 'grey' }

const isLow = (i: InventoryItem) => i.lowThreshold != null && i.currentQty <= i.lowThreshold
const lowItems = computed(() => items.value.filter(isLow))
const grouped = computed(() => {
  const g: Record<string, InventoryItem[]> = { FOOD: [], SUBSTANCE: [], EQUIPMENT: [], OTHER: [] }
  for (const i of items.value) g[i.category]?.push(i)
  return g
})

async function load() {
  loading.value = true
  try {
    items.value = await inventoryApi.list()
  } catch (e) {
    ui.error(e)
  } finally {
    loading.value = false
  }
}
onMounted(load)

// ── เพิ่ม/แก้ ──
type Form = {
  id: number | null
  name: string
  category: InventoryCategory
  currentQty: number | null
  unit: string
  lowThreshold: number | null
  note: string
}
const empty = (): Form => ({ id: null, name: '', category: 'FOOD', currentQty: 0, unit: '', lowThreshold: null, note: '' })
const dialog = ref(false)
const saving = ref(false)
const form = ref<Form>(empty())
const isEdit = computed(() => form.value.id != null)

function openCreate() {
  form.value = empty()
  dialog.value = true
}
function openEdit(i: InventoryItem) {
  form.value = { id: i.id, name: i.name, category: i.category, currentQty: i.currentQty, unit: i.unit, lowThreshold: i.lowThreshold, note: i.note ?? '' }
  dialog.value = true
}
async function save() {
  if (!form.value.name || !form.value.unit) {
    ui.notify('ใส่ชื่อและหน่วยก่อน', 'warning')
    return
  }
  saving.value = true
  const body: Partial<InventoryItem> = {
    name: form.value.name,
    category: form.value.category,
    currentQty: numOrNull(form.value.currentQty) ?? 0,
    unit: form.value.unit,
    lowThreshold: numOrNull(form.value.lowThreshold),
    note: form.value.note || null,
  }
  try {
    if (isEdit.value) await inventoryApi.update(form.value.id!, body)
    else await inventoryApi.create(body)
    ui.success(isEdit.value ? 'บันทึกแล้ว' : 'เพิ่มของแล้ว')
    dialog.value = false
    await load()
  } catch (e) {
    ui.error(e)
  } finally {
    saving.value = false
  }
}
async function remove(i: InventoryItem) {
  if (!confirm(`ลบ "${i.name}" ออกจากคลัง?`)) return
  try {
    await inventoryApi.remove(i.id)
    ui.success('ลบแล้ว')
    await load()
  } catch (e) {
    ui.error(e)
  }
}

// ── ปรับสต็อก ──
const adjustDialog = ref(false)
const adjustItem = ref<InventoryItem | null>(null)
const adjustAmount = ref<number | null>(null)
function openAdjust(i: InventoryItem) {
  adjustItem.value = i
  adjustAmount.value = null
  adjustDialog.value = true
}
async function doAdjust(sign: 1 | -1) {
  const amt = numOrNull(adjustAmount.value)
  if (adjustItem.value == null || amt == null || amt <= 0) {
    ui.notify('ใส่จำนวนก่อน', 'warning')
    return
  }
  try {
    await inventoryApi.adjust(adjustItem.value.id, sign * amt)
    ui.success(sign > 0 ? 'เพิ่มสต็อกแล้ว' : 'ตัดสต็อกแล้ว')
    adjustDialog.value = false
    await load()
  } catch (e) {
    ui.error(e)
  }
}
</script>

<template>
  <div>
    <div class="d-flex align-center mb-4">
      <h1 class="text-h5 font-weight-bold">คลังของ</h1>
      <v-spacer />
      <v-btn color="primary" prepend-icon="mdi-plus" @click="openCreate">เพิ่มของ</v-btn>
    </div>

    <!-- ของใกล้หมด -->
    <v-alert v-if="lowItems.length" type="warning" variant="tonal" class="mb-4">
      <div class="font-weight-bold mb-1">⚠️ ของใกล้หมด {{ lowItems.length }} รายการ — ควรไปซื้อเพิ่ม</div>
      <span v-for="(i, idx) in lowItems" :key="i.id">
        {{ i.name }} (เหลือ {{ num(i.currentQty) }} {{ i.unit }}){{ idx < lowItems.length - 1 ? ', ' : '' }}
      </span>
      <div class="text-caption mt-1">ระบบจะสร้างงาน "ของใกล้หมด" + ส่งเมลเตือนอัตโนมัติตามรอบ scheduler</div>
    </v-alert>

    <template v-if="loading">
      <v-skeleton-loader type="table-row@4" />
    </template>

    <template v-else>
      <v-card v-for="cat in categoryOptions" :key="cat.value" class="mb-4">
        <v-card-title class="text-subtitle-1 d-flex align-center ga-2">
          <v-icon :color="catColor[cat.value]" icon="mdi-package-variant" />
          {{ cat.title }}
          <v-chip size="x-small" variant="tonal">{{ grouped[cat.value].length }}</v-chip>
        </v-card-title>
        <v-divider />
        <v-table density="comfortable" class="freeze-first">
          <thead>
            <tr>
              <th>ชื่อ</th>
              <th class="text-right">คงเหลือ</th>
              <th class="text-right">เกณฑ์ต่ำสุด</th>
              <th class="text-right">จัดการ</th>
            </tr>
          </thead>
          <tbody>
            <tr v-for="i in grouped[cat.value]" :key="i.id">
              <td class="font-weight-medium">
                {{ i.name }}
                <v-chip v-if="isLow(i)" size="x-small" color="error" label class="ms-1">ใกล้หมด</v-chip>
              </td>
              <td class="text-right" :class="{ 'text-error font-weight-bold': isLow(i) }">{{ num(i.currentQty) }} {{ i.unit }}</td>
              <td class="text-right text-medium-emphasis">{{ i.lowThreshold != null ? num(i.lowThreshold) + ' ' + i.unit : '—' }}</td>
              <td class="text-right text-no-wrap">
                <v-btn size="x-small" variant="tonal" prepend-icon="mdi-plus-minus-variant" class="me-1" @click="openAdjust(i)">ปรับ</v-btn>
                <v-btn icon="mdi-pencil" size="x-small" variant="text" @click="openEdit(i)" />
                <v-btn icon="mdi-delete" size="x-small" variant="text" color="error" @click="remove(i)" />
              </td>
            </tr>
            <tr v-if="!grouped[cat.value].length">
              <td colspan="4" class="text-center text-medium-emphasis py-4">ยังไม่มี</td>
            </tr>
          </tbody>
        </v-table>
      </v-card>
    </template>

    <!-- dialog เพิ่ม/แก้ -->
    <v-dialog v-model="dialog" :fullscreen="mobile" :max-width="mobile ? undefined : 480">
      <v-card>
        <v-card-title>{{ isEdit ? 'แก้ไขของ' : 'เพิ่มของ' }}</v-card-title>
        <v-card-text>
          <v-text-field v-model="form.name" label="ชื่อ (เช่น อาหารปูเม็ด)" variant="outlined" density="comfortable" prepend-inner-icon="mdi-package-variant" />
          <v-select v-model="form.category" :items="categoryOptions" label="หมวด" variant="outlined" density="comfortable" prepend-inner-icon="mdi-shape-outline" />
          <v-row dense>
            <v-col cols="6"><v-text-field v-model.number="form.currentQty" type="number" label="จำนวนคงเหลือ" variant="outlined" density="comfortable" prepend-inner-icon="mdi-counter" /></v-col>
            <v-col cols="6"><v-text-field v-model="form.unit" label="หน่วย (ถุง/กก./ขวด)" variant="outlined" density="comfortable" prepend-inner-icon="mdi-ruler" /></v-col>
          </v-row>
          <v-text-field v-model.number="form.lowThreshold" type="number" label="เตือนเมื่อเหลือต่ำกว่า (เว้นว่าง = ไม่เตือน)" variant="outlined" density="comfortable" prepend-inner-icon="mdi-bell-alert-outline" />
          <v-textarea v-model="form.note" label="หมายเหตุ" variant="outlined" density="comfortable" rows="2" prepend-inner-icon="mdi-note-text-outline" />
        </v-card-text>
        <v-card-actions>
          <v-spacer />
          <v-btn @click="dialog = false">ยกเลิก</v-btn>
          <v-btn color="primary" :loading="saving" @click="save">บันทึก</v-btn>
        </v-card-actions>
      </v-card>
    </v-dialog>

    <!-- dialog ปรับสต็อก -->
    <v-dialog v-model="adjustDialog" :fullscreen="mobile" :max-width="mobile ? undefined : 380">
      <v-card v-if="adjustItem">
        <v-card-title>ปรับสต็อก — {{ adjustItem.name }}</v-card-title>
        <v-card-text>
          <div class="text-medium-emphasis mb-2">คงเหลือตอนนี้ {{ num(adjustItem.currentQty) }} {{ adjustItem.unit }}</div>
          <v-text-field v-model.number="adjustAmount" type="number" label="จำนวน" :suffix="adjustItem.unit" variant="outlined" density="comfortable" prepend-inner-icon="mdi-counter" autofocus />
        </v-card-text>
        <v-card-actions>
          <v-btn color="error" variant="tonal" prepend-icon="mdi-minus" @click="doAdjust(-1)">ตัดออก (ใช้ไป)</v-btn>
          <v-spacer />
          <v-btn color="success" variant="tonal" prepend-icon="mdi-plus" @click="doAdjust(1)">เพิ่มเข้า (ซื้อมา)</v-btn>
        </v-card-actions>
      </v-card>
    </v-dialog>
  </div>
</template>
