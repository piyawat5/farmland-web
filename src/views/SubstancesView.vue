<script setup lang="ts">
import { onMounted, ref, computed } from 'vue'
import { useDisplay } from 'vuetify'
import { substanceApi } from '@/services'
import { numOrNull } from '@/lib/format'
import { useUiStore } from '@/stores/ui'
import type { Substance, SubstanceCategory } from '@/types/api'

const ui = useUiStore()
const { mobile } = useDisplay() // dialog เต็มจอบนมือถือ (ข้อ 7)
const loading = ref(true)
const items = ref<Substance[]>([])
const showInactive = ref(false)

const categoryOptions = [
  { title: 'แร่ธาตุ/สาร', value: 'MINERAL' },
  { title: 'จุลินทรีย์/แบคทีเรีย', value: 'MICROORGANISM' },
  { title: 'อื่น ๆ', value: 'OTHER' },
]
const categoryColor: Record<string, string> = {
  MINERAL: 'blue-grey',
  MICROORGANISM: 'green',
  OTHER: 'grey',
}

async function load() {
  loading.value = true
  try {
    items.value = await substanceApi.list(showInactive.value)
  } catch (e) {
    ui.error(e)
  } finally {
    loading.value = false
  }
}
onMounted(load)

// แยกตามหมวดให้ดูง่าย (จุลินทรีย์อยู่กลุ่มเดียวกัน)
const grouped = computed(() => {
  const g: Record<string, Substance[]> = { MINERAL: [], MICROORGANISM: [], OTHER: [] }
  for (const s of items.value) g[s.category]?.push(s)
  return g
})

// ── ฟอร์ม ──
type Form = {
  id: number | null
  name: string
  category: SubstanceCategory
  unit: string
  needsPrep: boolean
  prepLeadDays: number | null
  needsRepurchase: boolean
  note: string
  active: boolean
}
const empty = (): Form => ({
  id: null, name: '', category: 'MINERAL', unit: '', needsPrep: false,
  prepLeadDays: null, needsRepurchase: false, note: '', active: true,
})
const dialog = ref(false)
const saving = ref(false)
const form = ref<Form>(empty())
const isEdit = computed(() => form.value.id != null)

function openCreate() {
  form.value = empty()
  dialog.value = true
}
function openEdit(s: Substance) {
  form.value = {
    id: s.id, name: s.name, category: s.category, unit: s.unit, needsPrep: s.needsPrep,
    prepLeadDays: s.prepLeadDays, needsRepurchase: s.needsRepurchase, note: s.note ?? '', active: s.active,
  }
  dialog.value = true
}
async function save() {
  if (!form.value.name || !form.value.unit) {
    ui.notify('ใส่ชื่อและหน่วยก่อน', 'warning')
    return
  }
  saving.value = true
  const body: Partial<Substance> = {
    name: form.value.name,
    category: form.value.category,
    unit: form.value.unit,
    needsPrep: form.value.needsPrep,
    prepLeadDays: form.value.needsPrep ? numOrNull(form.value.prepLeadDays) : null,
    needsRepurchase: form.value.needsRepurchase,
    note: form.value.note || null,
    active: form.value.active,
  }
  try {
    if (isEdit.value) await substanceApi.update(form.value.id!, body)
    else await substanceApi.create(body)
    ui.success(isEdit.value ? 'บันทึกแล้ว' : 'เพิ่มสารแล้ว')
    dialog.value = false
    await load()
  } catch (e) {
    ui.error(e)
  } finally {
    saving.value = false
  }
}
</script>

<template>
  <div>
    <div class="d-flex align-center mb-4 flex-wrap ga-2">
      <h1 class="text-h5 font-weight-bold">คลังสาร & จุลินทรีย์</h1>
      <v-spacer />
      <v-switch v-model="showInactive" label="แสดงที่ปิดใช้" color="primary" hide-details density="compact" @update:model-value="load" />
      <v-btn color="primary" prepend-icon="mdi-plus" @click="openCreate">เพิ่มสาร</v-btn>
    </div>

    <template v-if="loading">
      <v-skeleton-loader type="table-row@4" />
    </template>

    <template v-else>
      <v-card v-for="cat in categoryOptions" :key="cat.value" class="mb-4">
        <v-card-title class="text-subtitle-1 d-flex align-center ga-2">
          <v-icon :color="categoryColor[cat.value]" icon="mdi-flask-outline" />
          {{ cat.title }}
          <v-chip size="x-small" variant="tonal">{{ grouped[cat.value].length }}</v-chip>
        </v-card-title>
        <v-divider />
        <!-- ข้อ 12: ย้าย "จัดการ" มาเป็นคอลัมน์ที่ 2 · freeze คอลัมน์แรก -->
        <v-table density="comfortable" class="freeze-first">
          <thead>
            <tr>
              <th>ชื่อ</th>
              <th class="text-center">จัดการ</th>
              <th>หน่วย</th>
              <th>คุณสมบัติ</th>
              <th>หมายเหตุ</th>
            </tr>
          </thead>
          <tbody>
            <tr v-for="s in grouped[cat.value]" :key="s.id" :class="{ 'text-disabled': !s.active }">
              <td class="font-weight-medium">{{ s.name }}</td>
              <td class="text-center">
                <v-btn icon="mdi-pencil" size="x-small" variant="text" @click="openEdit(s)" />
              </td>
              <td>{{ s.unit }}</td>
              <td>
                <v-chip v-if="s.needsPrep" size="x-small" color="orange" label class="me-1">
                  ต้องเตรียมล่วงหน้า {{ s.prepLeadDays ?? '?' }} วัน
                </v-chip>
                <v-chip v-if="s.needsRepurchase" size="x-small" color="red" label class="me-1">ต้องซื้อเรื่อย ๆ</v-chip>
                <v-chip v-if="!s.active" size="x-small" variant="outlined" label>ปิดใช้</v-chip>
              </td>
              <td class="text-medium-emphasis">{{ s.note ?? '—' }}</td>
            </tr>
            <tr v-if="!grouped[cat.value].length">
              <td colspan="5" class="text-center text-medium-emphasis py-4">ยังไม่มี</td>
            </tr>
          </tbody>
        </v-table>
      </v-card>
    </template>

    <!-- dialog เพิ่ม/แก้สาร -->
    <v-dialog v-model="dialog" :fullscreen="mobile" :max-width="mobile ? undefined : 500">
      <v-card>
        <v-card-title>{{ isEdit ? 'แก้ไขสาร' : 'เพิ่มสาร' }}</v-card-title>
        <v-card-text>
          <v-text-field v-model="form.name" label="ชื่อ" variant="outlined" density="comfortable" prepend-inner-icon="mdi-bottle-tonic-outline" />
          <v-row dense>
            <v-col cols="7"><v-select v-model="form.category" :items="categoryOptions" label="หมวด" variant="outlined" density="comfortable" prepend-inner-icon="mdi-shape-outline" /></v-col>
            <v-col cols="5"><v-text-field v-model="form.unit" label="หน่วย (ช้อนแกง/มล./กรัม)" variant="outlined" density="comfortable" prepend-inner-icon="mdi-ruler" /></v-col>
          </v-row>
          <v-switch v-model="form.needsPrep" label="ต้องเพาะ/เตรียมล่วงหน้าก่อนใช้ (จุลินทรีย์)" color="primary" hide-details density="compact" />
          <v-text-field v-if="form.needsPrep" v-model.number="form.prepLeadDays" type="number" label="เตรียมล่วงหน้ากี่วัน" variant="outlined" density="comfortable" prepend-inner-icon="mdi-clock-outline" class="mt-2" />
          <v-switch v-model="form.needsRepurchase" label="ต้องซื้อเติมเรื่อย ๆ (เช่น biodigest)" color="primary" hide-details density="compact" />
          <v-switch v-model="form.active" label="เปิดใช้งาน" color="primary" hide-details density="compact" class="mb-2" />
          <v-textarea v-model="form.note" label="หมายเหตุ" variant="outlined" density="comfortable" rows="2" prepend-inner-icon="mdi-note-text-outline" />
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
