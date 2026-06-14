<script setup lang="ts">
import { onMounted, onUnmounted, ref, computed, watch } from 'vue'
import { storeToRefs } from 'pinia'
import { crabApi, systemApi, contactApi, transactionApi } from '@/services'
import { apiErrorMessage } from '@/lib/api'
import { numOrNull, baht } from '@/lib/format'
import { useSystemStore } from '@/stores/system'
import { useUiStore } from '@/stores/ui'
import type { Crab, CrabStatus, CrabType, CrabBox, Contact } from '@/types/api'

const systemStore = useSystemStore()
const { activeId, systems, activeSystem } = storeToRefs(systemStore)
const ui = useUiStore()

const loading = ref(true)
const error = ref<string | null>(null)
const boxes = ref<CrabBox[]>([])
const crabs = ref<Crab[]>([])
const contacts = ref<Contact[]>([])

const typeOptions = [
  { title: 'ขุนเนื้อ', value: 'MEAT' },
  { title: 'ขุนไข่', value: 'EGG' },
  { title: 'ไม่ระบุ', value: 'UNKNOWN' },
]
const statusOptions = [
  { title: 'กำลังขุน', value: 'FATTENING' },
  { title: 'พร้อมขาย', value: 'READY' },
  { title: 'ขายแล้ว', value: 'SOLD' },
  { title: 'ตาย', value: 'DEAD' },
]
// ── โหลด ──
async function load() {
  if (activeId.value == null) {
    boxes.value = []
    crabs.value = []
    loading.value = false
    return
  }
  loading.value = true
  error.value = null
  try {
    const [b, c, ct] = await Promise.all([
      systemApi.boxes(activeId.value),
      crabApi.list({ systemId: activeId.value }),
      contactApi.list(),
    ])
    boxes.value = b
    crabs.value = c
    contacts.value = ct
  } catch (e) {
    error.value = apiErrorMessage(e)
  } finally {
    loading.value = false
  }
}
onMounted(() => systemStore.load().then(load))
watch(activeId, load)

// ── จัดกล่องเป็นตาราง (row อักษร × col เลข) ──
const grid = computed(() => {
  const rowsMap = new Map<string, { box: CrabBox; col: number }[]>()
  const others: CrabBox[] = []
  for (const b of boxes.value) {
    const m = /^([A-Za-z]+)(\d+)$/.exec(b.code)
    if (!m) {
      others.push(b)
      continue
    }
    const row = m[1].toUpperCase()
    if (!rowsMap.has(row)) rowsMap.set(row, [])
    rowsMap.get(row)!.push({ box: b, col: parseInt(m[2], 10) })
  }
  const rows = [...rowsMap.entries()]
    .sort((a, b) => a[0].localeCompare(b[0]))
    .map(([row, cells]) => ({ row, cells: cells.sort((a, b) => a.col - b.col) }))
  return { rows, others }
})

const occupiedCount = computed(() => boxes.value.filter((b) => b.status === 'OCCUPIED').length)

// ปูที่ active อยู่ในกล่องนี้ (ไม่นับขาย/ตาย)
function crabInBox(boxId: number): Crab | undefined {
  return crabs.value.find((c) => c.boxId === boxId && c.status !== 'SOLD' && c.status !== 'DEAD')
}

// ── ฟอร์มปู ──
type CrabForm = {
  id: number | null
  boxId: number | null
  boxCode: string
  code: string
  type: CrabType
  status: CrabStatus
  purchasePrice: number | null
  purchaseDate: string | null
  weightG: number | null
  currentFirmnessPct: number | null
  sellPrice: number | null
  sellDate: string | null
  note: string
}
const emptyForm = (): CrabForm => ({
  id: null, boxId: null, boxCode: '', code: '', type: 'UNKNOWN', status: 'FATTENING',
  purchasePrice: null, purchaseDate: null, weightG: null, currentFirmnessPct: null,
  sellPrice: null, sellDate: null, note: '',
})
const dialog = ref(false)
const saving = ref(false)
const form = ref<CrabForm>(emptyForm())
const isEdit = computed(() => form.value.id != null)

function clickBox(box: CrabBox) {
  if (selectMode.value) return // โหมดรับล็อต: เลือกผ่าน pointer (กด/ลาก) แทน
  const crab = crabInBox(box.id)
  if (crab) {
    form.value = {
      id: crab.id,
      boxId: box.id,
      boxCode: box.code,
      code: crab.code ?? '',
      type: crab.type,
      status: crab.status,
      purchasePrice: crab.purchasePrice,
      purchaseDate: crab.purchaseDate ? crab.purchaseDate.slice(0, 10) : null,
      weightG: crab.weightG,
      currentFirmnessPct: crab.currentFirmnessPct,
      sellPrice: crab.sellPrice,
      sellDate: crab.sellDate ? crab.sellDate.slice(0, 10) : null,
      note: crab.note ?? '',
    }
  } else {
    form.value = { ...emptyForm(), boxId: box.id, boxCode: box.code }
  }
  dialog.value = true
}

const toIso = (d: string | null) => (d ? new Date(d).toISOString() : null)

async function save() {
  if (activeId.value == null) return
  saving.value = true
  error.value = null
  const body: Partial<Crab> = {
    systemId: activeId.value,
    boxId: form.value.boxId,
    code: form.value.code || null,
    type: form.value.type,
    status: form.value.status,
    purchasePrice: numOrNull(form.value.purchasePrice),
    purchaseDate: toIso(form.value.purchaseDate),
    weightG: numOrNull(form.value.weightG),
    currentFirmnessPct: numOrNull(form.value.currentFirmnessPct),
    sellPrice: numOrNull(form.value.sellPrice),
    sellDate: toIso(form.value.sellDate),
    note: form.value.note || null,
  }
  try {
    if (isEdit.value) await crabApi.update(form.value.id!, body)
    else await crabApi.create(body)
    ui.success(isEdit.value ? 'บันทึกการแก้ไขแล้ว' : 'เพิ่มปูแล้ว')
    dialog.value = false
    await load()
  } catch (e) {
    ui.error(e)
  } finally {
    saving.value = false
  }
}

async function removeCrab() {
  if (form.value.id == null) return
  if (!confirm(`ลบปูในกล่อง ${form.value.boxCode}?`)) return
  try {
    await crabApi.remove(form.value.id)
    ui.success('ลบปูแล้ว')
    dialog.value = false
    await load()
  } catch (e) {
    ui.error(e)
  }
}

// ── ลบระบบปู ──
async function deleteSystem() {
  if (activeId.value == null) return
  const name = activeSystem.value?.name ?? ''
  if (!confirm(`ลบระบบ "${name}" ทั้งหมด? กล่อง/ปู/ค่าน้ำในระบบนี้จะถูกลบด้วย — ย้อนกลับไม่ได้`)) return
  try {
    await systemApi.remove(activeId.value)
    ui.success('ลบระบบแล้ว')
    activeId.value = null
    await systemStore.load(true)
    await load()
  } catch (e) {
    ui.error(e)
  }
}

// ── โหมดรับปูเข้าล็อต (เลือกหลายกล่อง + กระจายต้นทุนตามน้ำหนัก) ──
const selectMode = ref(false)
const selectedIds = ref<Set<number>>(new Set())

function toggleSelectMode() {
  selectMode.value = !selectMode.value
  selectedIds.value = new Set()
}

// ── กดค้างแล้วลากเพื่อเลือกหลายกล่องรวด ──
const dragging = ref(false)
const dragSelecting = ref(true) // true = ลากเพื่อเลือก, false = ลากเพื่อยกเลิก (อิงกล่องแรกที่กด)

function applyDrag(boxId: number) {
  const s = new Set(selectedIds.value)
  if (dragSelecting.value) s.add(boxId)
  else s.delete(boxId)
  selectedIds.value = s
}
function onBoxPointerdown(box: CrabBox, e: PointerEvent) {
  if (!selectMode.value || box.status === 'OCCUPIED') return
  e.preventDefault()
  dragging.value = true
  dragSelecting.value = !selectedIds.value.has(box.id) // กล่องแรกกำหนดว่าจะเลือกหรือยกเลิก
  applyDrag(box.id)
}
function onBoxPointerenter(box: CrabBox) {
  if (!dragging.value || !selectMode.value || box.status === 'OCCUPIED') return
  applyDrag(box.id)
}
function stopDrag() {
  dragging.value = false
}
// ทัช: pointerenter ไม่ยิงตอนลากนิ้ว → หา element ใต้นิ้วเอง
function onTouchMove(e: TouchEvent) {
  if (!dragging.value || !selectMode.value) return
  const t = e.touches[0]
  if (!t) return
  const el = document.elementFromPoint(t.clientX, t.clientY) as HTMLElement | null
  const idAttr = el?.closest('[data-box-id]')?.getAttribute('data-box-id')
  if (!idAttr) return
  const box = boxes.value.find((b) => b.id === Number(idAttr))
  if (box && box.status !== 'OCCUPIED') {
    e.preventDefault() // กันหน้าจอเลื่อนระหว่างลากเลือก
    applyDrag(box.id)
  }
}

onMounted(() => {
  window.addEventListener('pointerup', stopDrag)
  window.addEventListener('touchend', stopDrag)
})
onUnmounted(() => {
  window.removeEventListener('pointerup', stopDrag)
  window.removeEventListener('touchend', stopDrag)
})

const sellerItems = computed(() =>
  contacts.value
    .filter((c) => c.type === 'SELLER' || c.type === 'BOTH')
    .map((c) => ({ title: c.name, value: c.id })),
)

const batchDialog = ref(false)
const batchSaving = ref(false)
const batchForm = ref<{
  sellerId: number | null
  type: CrabType
  purchaseDate: string | null
  totalCost: number | null
  weights: Record<number, number | null>
}>({ sellerId: null, type: 'UNKNOWN', purchaseDate: null, totalCost: null, weights: {} })

const selectedBoxes = computed(() =>
  boxes.value.filter((b) => selectedIds.value.has(b.id)).sort((a, b) => a.code.localeCompare(b.code)),
)

// คำนวณต้นทุนต่อตัว = totalCost × (น้ำหนักตัวนี้ / น้ำหนักรวม); ถ้าไม่กรอกน้ำหนัก → หารเท่ากัน
const allocations = computed(() => {
  const sel = selectedBoxes.value
  const total = numOrNull(batchForm.value.totalCost) ?? 0
  const weights = sel.map((b) => numOrNull(batchForm.value.weights[b.id]) ?? 0)
  const sumW = weights.reduce((a, b) => a + b, 0)
  return sel.map((b, i) => {
    const w = weights[i]
    const price =
      sumW > 0
        ? Math.round(total * (w / sumW) * 100) / 100
        : sel.length > 0
          ? Math.round((total / sel.length) * 100) / 100
          : 0
    return { box: b, weight: w, price }
  })
})

function openBatch() {
  if (selectedIds.value.size === 0) {
    ui.notify('เลือกกล่องที่จะลงปูก่อน (คลิกกล่องว่าง)', 'warning')
    return
  }
  batchForm.value = { sellerId: null, type: 'UNKNOWN', purchaseDate: null, totalCost: null, weights: {} }
  batchDialog.value = true
}

async function saveBatch() {
  if (activeId.value == null) return
  batchSaving.value = true
  error.value = null
  const date = toIso(batchForm.value.purchaseDate)
  try {
    // 1) สร้างปูทีละตัวตามกล่องที่เลือก + ต้นทุนที่กระจายแล้ว
    const createdIds: number[] = []
    for (const a of allocations.value) {
      const crab = await crabApi.create({
        systemId: activeId.value,
        boxId: a.box.id,
        type: batchForm.value.type,
        status: 'FATTENING',
        purchaseDate: date,
        weightG: a.weight || null,
        purchasePrice: a.price,
      })
      createdIds.push(crab.id)
    }
    // 2) ลง BUY transaction 1 ใบ (status DONE → เข้า ledger อัตโนมัติ) ผูกปูตัวแรกเพื่อให้ ledger ได้ systemId
    const total = numOrNull(batchForm.value.totalCost) ?? 0
    if (batchForm.value.sellerId != null && createdIds.length > 0 && total > 0) {
      await transactionApi.create({
        contactId: batchForm.value.sellerId,
        kind: 'BUY',
        status: 'DONE',
        crabId: createdIds[0],
        qty: createdIds.length,
        pricePerUnit: Math.round((total / createdIds.length) * 100) / 100,
        note: `รับปูเข้าล็อต ${createdIds.length} ตัว`,
      })
    }
    ui.success(`รับปูเข้า ${createdIds.length} ตัวแล้ว`)
    batchDialog.value = false
    selectMode.value = false
    selectedIds.value = new Set()
    await load()
  } catch (e) {
    ui.error(e)
  } finally {
    batchSaving.value = false
  }
}

// ── สร้างระบบใหม่ ──
const sysDialog = ref(false)
const sysSaving = ref(false)
const sysForm = ref({ name: '', waterVolumeL: null as number | null, rows: 6, cols: 5 })
const sysBoxCount = computed(() => (sysForm.value.rows || 0) * (sysForm.value.cols || 0))

async function createSystem() {
  if (!sysForm.value.name) {
    ui.notify('ใส่ชื่อระบบก่อน', 'warning')
    return
  }
  sysSaving.value = true
  error.value = null
  try {
    await systemStore.createSystem({ ...sysForm.value })
    ui.success('สร้างระบบแล้ว')
    sysDialog.value = false
    sysForm.value = { name: '', waterVolumeL: null, rows: 6, cols: 5 }
    await load()
  } catch (e) {
    ui.error(e)
  } finally {
    sysSaving.value = false
  }
}
</script>

<template>
  <div>
    <div class="d-flex align-center mb-4 flex-wrap ga-2">
      <h1 class="text-h5 font-weight-bold">กล่องปู</h1>
      <v-chip v-if="boxes.length" variant="tonal" size="small">
        มีปู {{ occupiedCount }} / {{ boxes.length }} กล่อง
      </v-chip>
      <v-spacer />
      <v-btn
        v-if="boxes.length"
        :color="selectMode ? 'secondary' : 'grey'"
        :variant="selectMode ? 'flat' : 'tonal'"
        prepend-icon="mdi-checkbox-multiple-marked-outline"
        @click="toggleSelectMode"
      >
        {{ selectMode ? 'กำลังเลือก…' : 'รับปูเข้าล็อต' }}
      </v-btn>
      <v-btn color="primary" variant="tonal" prepend-icon="mdi-plus-box-multiple" @click="sysDialog = true">
        เพิ่มระบบปู
      </v-btn>
      <v-btn
        v-if="activeId != null"
        color="error"
        variant="text"
        icon="mdi-trash-can-outline"
        title="ลบระบบนี้"
        @click="deleteSystem"
      />
    </div>

    <!-- แถบโหมดรับล็อต -->
    <v-slide-y-transition>
      <v-card v-if="selectMode" color="secondary" variant="tonal" class="mb-3 pa-3 d-flex align-center flex-wrap ga-2">
        <v-icon icon="mdi-cursor-default-click" />
        <span>คลิก หรือ<strong>กดค้างแล้วลาก</strong>คลุมกล่อง<strong>ว่าง</strong> — เลือกแล้ว <strong>{{ selectedIds.size }}</strong> กล่อง</span>
        <v-spacer />
        <v-btn variant="text" @click="toggleSelectMode">ยกเลิก</v-btn>
        <v-btn color="primary" :disabled="selectedIds.size === 0" prepend-icon="mdi-tray-arrow-down" @click="openBatch">
          รับปูเข้า ({{ selectedIds.size }})
        </v-btn>
      </v-card>
    </v-slide-y-transition>

    <v-alert v-if="error" type="error" variant="tonal" class="mb-4">{{ error }}</v-alert>

    <!-- ไม่มีระบบเลย -->
    <v-card v-if="!systems.length && !loading" class="pa-8 text-center">
      <v-icon icon="mdi-fishbowl-outline" size="64" color="grey" />
      <div class="text-h6 mt-2">ยังไม่มีระบบปู</div>
      <div class="text-medium-emphasis mb-4">สร้างระบบแรก แล้วระบุจำนวนกล่อง (แถว × คอลัมน์)</div>
      <v-btn color="primary" prepend-icon="mdi-plus" @click="sysDialog = true">สร้างระบบปู</v-btn>
    </v-card>

    <template v-else-if="loading">
      <v-skeleton-loader type="image, image, image" />
    </template>

    <!-- ตารางกล่อง -->
    <template v-else>
      <div class="d-flex align-center ga-4 mb-3 text-caption">
        <span><v-icon icon="mdi-square-rounded" color="grey-lighten-1" size="small" /> ว่าง</span>
        <span><v-icon icon="mdi-square-rounded" color="blue-darken-2" size="small" /> มีปู — คลิกเพื่อดู/แก้</span>
      </div>

      <v-card class="pa-3 pa-md-4 box-grid-card" :class="{ 'no-select': selectMode }" @touchmove="onTouchMove">
        <div v-for="r in grid.rows" :key="r.row" class="d-flex ga-2 mb-2 align-center">
          <div class="row-label text-medium-emphasis font-weight-bold">{{ r.row }}</div>
          <div class="d-flex ga-2 flex-wrap">
            <button
              v-for="cell in r.cells"
              :key="cell.box.id"
              type="button"
              class="box-cell"
              :data-box-id="cell.box.id"
              :class="[
                cell.box.status === 'OCCUPIED' ? 'box-occupied' : 'box-empty',
                selectedIds.has(cell.box.id) ? 'box-selected' : '',
              ]"
              @click="clickBox(cell.box)"
              @pointerdown="onBoxPointerdown(cell.box, $event)"
              @pointerenter="onBoxPointerenter(cell.box)"
            >
              <span class="box-code">{{ cell.box.code }}</span>
              <v-icon
                v-if="cell.box.status === 'OCCUPIED'"
                :icon="crabInBox(cell.box.id)?.status === 'READY' ? 'mdi-check-decagram' : 'mdi-fishbowl'"
                size="small"
              />
            </button>
          </div>
        </div>

        <!-- กล่องที่ไม่เข้ารูปแบบตาราง -->
        <div v-if="grid.others.length" class="d-flex ga-2 flex-wrap mt-2">
          <button
            v-for="b in grid.others"
            :key="b.id"
            type="button"
            class="box-cell"
            :data-box-id="b.id"
            :class="[
              b.status === 'OCCUPIED' ? 'box-occupied' : 'box-empty',
              selectedIds.has(b.id) ? 'box-selected' : '',
            ]"
            @click="clickBox(b)"
            @pointerdown="onBoxPointerdown(b, $event)"
            @pointerenter="onBoxPointerenter(b)"
          >
            <span class="box-code">{{ b.code }}</span>
          </button>
        </div>

        <div v-if="!boxes.length" class="text-center text-medium-emphasis py-6">
          ระบบนี้ยังไม่มีกล่อง
        </div>
      </v-card>
    </template>

    <!-- dialog ปู -->
    <v-dialog v-model="dialog" max-width="640">
      <v-card>
        <v-card-title class="d-flex align-center">
          <v-icon icon="mdi-fishbowl" class="me-2" />
          กล่อง {{ form.boxCode }} — {{ isEdit ? 'ปูในกล่อง' : 'เพิ่มปู' }}
        </v-card-title>
        <v-card-text>
          <v-row dense>
            <v-col cols="12" sm="6">
              <v-text-field v-model="form.code" label="รหัสปู (เว้นว่าง = ใช้รหัสกล่อง)" variant="outlined" density="comfortable" />
            </v-col>
            <v-col cols="6" sm="3">
              <v-select v-model="form.type" :items="typeOptions" label="ชนิด" variant="outlined" density="comfortable" />
            </v-col>
            <v-col cols="6" sm="3">
              <v-select v-model="form.status" :items="statusOptions" label="สถานะ" variant="outlined" density="comfortable" />
            </v-col>
            <v-col cols="6"><v-text-field v-model.number="form.purchasePrice" type="number" label="ราคาซื้อ" variant="outlined" density="comfortable" prefix="฿" /></v-col>
            <v-col cols="6"><v-text-field v-model="form.purchaseDate" type="date" label="วันที่ซื้อ" variant="outlined" density="comfortable" /></v-col>
            <v-col cols="6"><v-text-field v-model.number="form.weightG" type="number" label="น้ำหนัก (กรัม)" variant="outlined" density="comfortable" /></v-col>
            <v-col cols="6"><v-text-field v-model.number="form.currentFirmnessPct" type="number" label="ความแน่น %" variant="outlined" density="comfortable" /></v-col>
            <v-col cols="6"><v-text-field v-model.number="form.sellPrice" type="number" label="ราคาขาย" variant="outlined" density="comfortable" prefix="฿" /></v-col>
            <v-col cols="6"><v-text-field v-model="form.sellDate" type="date" label="วันที่ขาย" variant="outlined" density="comfortable" /></v-col>
            <v-col cols="12"><v-textarea v-model="form.note" label="หมายเหตุ" variant="outlined" density="comfortable" rows="2" /></v-col>
          </v-row>
        </v-card-text>
        <v-card-actions>
          <v-btn v-if="isEdit" color="error" variant="text" prepend-icon="mdi-delete" @click="removeCrab">ลบปู</v-btn>
          <v-spacer />
          <v-btn @click="dialog = false">ยกเลิก</v-btn>
          <v-btn color="primary" :loading="saving" @click="save">บันทึก</v-btn>
        </v-card-actions>
      </v-card>
    </v-dialog>

    <!-- dialog รับปูเข้าล็อต -->
    <v-dialog v-model="batchDialog" max-width="640">
      <v-card>
        <v-card-title>รับปูเข้าล็อต — {{ selectedBoxes.length }} ตัว</v-card-title>
        <v-card-text>
          <v-row dense>
            <v-col cols="12" sm="6">
              <v-select v-model="batchForm.sellerId" :items="sellerItems" label="ผู้ขาย (ลง BUY เข้าบัญชี)" variant="outlined" density="comfortable" clearable />
            </v-col>
            <v-col cols="6" sm="3">
              <v-select v-model="batchForm.type" :items="typeOptions" label="ชนิด (ตั้งให้ทุกตัว)" variant="outlined" density="comfortable" />
            </v-col>
            <v-col cols="6" sm="3">
              <v-text-field v-model="batchForm.purchaseDate" type="date" label="วันที่ซื้อ" variant="outlined" density="comfortable" />
            </v-col>
            <v-col cols="12">
              <v-text-field v-model.number="batchForm.totalCost" type="number" label="ราคารวมทั้งล็อต (รวมค่าส่ง)" variant="outlined" density="comfortable" prefix="฿" />
            </v-col>
          </v-row>

          <div class="text-subtitle-2 mb-1">น้ำหนักรายตัว (กรัม) — ใช้กระจายต้นทุน</div>
          <div class="text-caption text-medium-emphasis mb-2">เว้นว่างทุกตัว = หารเท่ากัน · ชนิดที่ต่างกันแก้รายตัวทีหลังได้</div>
          <v-table density="compact" class="alloc-table">
            <thead>
              <tr><th>กล่อง</th><th style="width: 130px">น้ำหนัก (g)</th><th class="text-right">ต้นทุนที่คิด</th></tr>
            </thead>
            <tbody>
              <tr v-for="a in allocations" :key="a.box.id">
                <td>{{ a.box.code }}</td>
                <td>
                  <v-text-field v-model.number="batchForm.weights[a.box.id]" type="number" variant="plain" density="compact" hide-details />
                </td>
                <td class="text-right">{{ baht(a.price) }}</td>
              </tr>
            </tbody>
          </v-table>
        </v-card-text>
        <v-card-actions>
          <v-spacer />
          <v-btn @click="batchDialog = false">ยกเลิก</v-btn>
          <v-btn color="primary" :loading="batchSaving" @click="saveBatch">รับเข้า {{ selectedBoxes.length }} ตัว</v-btn>
        </v-card-actions>
      </v-card>
    </v-dialog>

    <!-- dialog สร้างระบบ -->
    <v-dialog v-model="sysDialog" max-width="460">
      <v-card>
        <v-card-title>สร้างระบบปูใหม่</v-card-title>
        <v-card-text>
          <v-text-field v-model="sysForm.name" label="ชื่อระบบ (เช่น ระบบข้างบ้าน)" variant="outlined" density="comfortable" />
          <v-text-field v-model.number="sysForm.waterVolumeL" type="number" label="ปริมาตรน้ำ (ลิตร)" variant="outlined" density="comfortable" suffix="L" />
          <div class="text-subtitle-2 mt-2 mb-1">ขนาดตารางกล่อง</div>
          <v-row dense>
            <v-col cols="6"><v-text-field v-model.number="sysForm.rows" type="number" label="แถว (A,B,C..)" variant="outlined" density="comfortable" min="1" max="26" /></v-col>
            <v-col cols="6"><v-text-field v-model.number="sysForm.cols" type="number" label="คอลัมน์ (1,2,3..)" variant="outlined" density="comfortable" min="1" max="50" /></v-col>
          </v-row>
          <v-alert type="info" variant="tonal" density="compact">
            จะสร้าง <strong>{{ sysBoxCount }}</strong> กล่อง:
            A1–A{{ sysForm.cols }} … {{ String.fromCharCode(64 + (sysForm.rows || 1)) }}{{ sysForm.cols }}
          </v-alert>
        </v-card-text>
        <v-card-actions>
          <v-spacer />
          <v-btn @click="sysDialog = false">ยกเลิก</v-btn>
          <v-btn color="primary" :loading="sysSaving" @click="createSystem">สร้างระบบ</v-btn>
        </v-card-actions>
      </v-card>
    </v-dialog>
  </div>
</template>

<style scoped>
.box-grid-card {
  overflow-x: auto;
}
/* ระหว่างโหมดเลือก: กันการ select ข้อความ + ปิด touch scroll เพื่อให้ลากเลือกได้ลื่น */
.box-grid-card.no-select {
  user-select: none;
  -webkit-user-select: none;
  touch-action: none;
}
.row-label {
  width: 20px;
  text-align: center;
  flex-shrink: 0;
}
.box-cell {
  width: 76px;
  height: 64px;
  border-radius: 10px;
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: 2px;
  cursor: pointer;
  transition: transform 0.08s ease, box-shadow 0.08s ease;
  border: none;
}
.box-cell:hover {
  transform: translateY(-2px);
  box-shadow: 0 4px 10px rgba(0, 0, 0, 0.18);
}
.box-code {
  font-weight: 700;
  font-size: 0.9rem;
}
.box-empty {
  background: #e0e0e0;
  color: #9e9e9e;
}
.box-occupied {
  background: #1565c0;
  color: #fff;
}
.box-selected {
  outline: 3px solid #ff9800;
  outline-offset: 1px;
}
</style>
