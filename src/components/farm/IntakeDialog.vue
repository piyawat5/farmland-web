<script setup lang="ts">
import { computed, nextTick, ref, watch } from 'vue'
import { useConfirm } from 'primevue/useconfirm'
import { useToast } from 'primevue/usetoast'
import { api, errorMessage } from '@/api'
import type { BoxSide, CrabBox } from '@/api/types'
import ScrollHint from '@/components/ScrollHint.vue'
import SelectOrCreate from '@/components/SelectOrCreate.vue'
import { useAuthStore } from '@/stores/auth'
import { useFarmStore } from '@/stores/farm'
import { checkProblem, draftFromCheck, draftToInput, emptyDraft, type CheckDraft } from '@/lib/checkDraft'
import { boxLabel, rowRange } from '@/lib/farm'
import { dayOffset, fmtDayLong } from '@/lib/date'
import { fmtBaht, fmtWeight } from '@/lib/format'
import CrabGrid from './CrabGrid.vue'
import CrabQuickForm from './CrabQuickForm.vue'

// ════════════════════════════════════════════════════════════════════
//  ➕ รับปูเข้า (ข้อ 4.6.4 / 4.6.5) — ปุ่มเดียว ไม่มี "จัดล็อตย้อนหลัง" แล้ว
//   1) ล็อต: ซื้อจากใคร · วันที่รับ · ราคาทั้งล็อต (หรือ "ยังไม่รู้ ใส่ทีหลัง")
//   2) แตะกล่อง → กรอกปูทีละตัว (รูป / น้ำหนัก / % ไข่ — AI เติมให้) → บันทึก → ไปกล่องว่างถัดไปเอง
//   3) สรุป · ยังไม่ใส่ราคา = บอกว่าระบบจะเตือนจนกว่าจะใส่ (+ ช่องใส่ราคาตรงนั้นเลย)
//  ล็อตถูกสร้างตอนบันทึกปูตัวแรก (ไม่มีล็อตว่างค้างถ้าปิดกลางทาง)
//  แก้ระหว่างรับได้ (ลูกค้าขอ 2026-12-02: เดิมต้องบันทึกจบก่อนถึงแก้ได้ · แตะ A6 ซ้ำเพื่อแก้ = ได้ปูตัวที่ 2 ในกล่องเดียวกัน)
//   - แตะกล่อง ✓ ที่ใส่ไปในรอบนี้ = เปิดตัวเดิมพร้อมค่าเดิม → บันทึกการแก้ไข / ลบตัวนี้ (ใส่ผิด) / ใส่เพิ่มอีกตัว
//   - "แก้ข้อมูลล็อต" (คนขาย · วันรับ · ราคา) ได้ตลอด ทั้งก่อนและหลังบันทึกตัวแรก · หน้าสรุปกลับไปแก้ได้
//   - ลบจนไม่เหลือปูแล้วปิดหน้าต่าง = ลบล็อตว่างทิ้ง
// ════════════════════════════════════════════════════════════════════

const visible = defineModel<boolean>('visible', { required: true })

const farm = useFarmStore()
const auth = useAuthStore()
const toast = useToast()
const confirm = useConfirm()

const step = ref<'lot' | 'boxes' | 'done'>('lot')
const sellerId = ref<number | null>(null)
const receivedAt = ref<Date>(new Date())
const changeDate = ref(false)
const cost = ref<number | null>(null)
const costLater = ref(false)

const lotId = ref<number | null>(null)
const side = ref<BoxSide>('FRONT')
const selected = ref<CrabBox | null>(null)
const pick = ref({ ...farm.lastPick })
const tie = ref<string | null>(null)
const draft = ref<CheckDraft>(emptyDraft())
const busy = ref(false)
const saving = ref(false)
const added = ref<{ crabId: number; boxId: number; weightG: number | null }[]>([])
const formKey = ref(0)
/** กำลังแก้ปูที่ใส่ไปแล้วในรอบนี้ (null = ใส่ตัวใหม่) */
const editing = ref<{ crabId: number; checkId: number | null; name: string } | null>(null)
const loadingCrab = ref(false)
/** มีการเขียนข้อมูลในรอบนี้ → ปิดแล้วโหลดหน้าฟาร์ม/⚠ ใหม่ */
const changed = ref(false)
/** ค่าล็อตก่อนกด "แก้ข้อมูลล็อต" (กดยกเลิก = คืนค่า) */
const lotBackup = ref<{ sellerId: number | null; receivedAt: Date; cost: number | null; costLater: boolean } | null>(null)
const savingLot = ref(false)
/** บอกชัดๆ ว่าบันทึกแล้ว + ต่อไปกล่องไหน (เดิมกดบันทึกแล้วจอค้างอยู่ล่างสุด เหมือนไม่มีอะไรเกิดขึ้น) */
const lastSaved = ref<string | null>(null)
const topEl = ref<HTMLElement | null>(null)

watch(visible, (open) => {
  if (!open) {
    // ลบปูจนไม่เหลือแล้วปิด → ล็อตว่างไม่ต้องค้าง (backend ลบได้เฉพาะล็อตที่ไม่มีปู)
    if (lotId.value && !added.value.length) void api.lots.remove(lotId.value).catch(() => undefined)
    if (changed.value) void farm.refresh()
    return
  }
  step.value = 'lot'
  sellerId.value = null
  receivedAt.value = new Date()
  changeDate.value = false
  cost.value = null
  costLater.value = false
  lotId.value = null
  side.value = 'FRONT'
  selected.value = null
  pick.value = { ...farm.lastPick }
  tie.value = null
  draft.value = emptyDraft()
  added.value = []
  lastSaved.value = null
  editing.value = null
  changed.value = false
  lotBackup.value = null
})

const system = computed(() => farm.grid?.system ?? null)
const isDouble = computed(() => system.value?.layout === 'CONDO_DOUBLE')
const sideBoxes = computed(() => (farm.grid?.boxes ?? []).filter((b) => b.side === side.value))
const sideOptions = computed(() =>
  (['FRONT', 'BACK'] as const).map((v) => {
    const range = rowRange((farm.grid?.boxes ?? []).filter((b) => b.side === v))
    return { value: v, label: `${v === 'FRONT' ? 'ด้านหน้า' : 'ด้านหลัง'}${range ? ` ${range}` : ''}` }
  }),
)
const marked = computed(() => new Set(added.value.map((a) => a.boxId)))
const occupiedCount = (boxId: number) => (farm.grid?.crabs ?? []).filter((c) => c.boxId === boxId).length
const boxTitle = computed(() => (selected.value && system.value ? `กล่อง ${boxLabel(system.value.layout, selected.value.side, selected.value.code)}` : ''))
const totalWeight = computed(() => added.value.reduce((s, a) => s + (a.weightG ?? 0), 0))
const isToday = computed(() => dayOffset(receivedAt.value) === 0)

const canNext = computed(() => costLater.value || (cost.value != null && cost.value >= 0))

function startBoxes() {
  step.value = 'boxes'
  if (!selected.value) pickBox(nextEmpty(null))
}

// ── แก้ข้อมูลล็อตระหว่างรับ (ล็อตถูกสร้างแล้ว = บันทึกลงล็อตเลย) ──
function editLot() {
  lotBackup.value = { sellerId: sellerId.value, receivedAt: receivedAt.value, cost: cost.value, costLater: costLater.value }
  step.value = 'lot'
}
function cancelLotEdit() {
  const b = lotBackup.value
  if (b) {
    sellerId.value = b.sellerId
    receivedAt.value = b.receivedAt
    cost.value = b.cost
    costLater.value = b.costLater
  }
  lotBackup.value = null
  step.value = 'boxes'
}
async function saveLot() {
  if (!lotId.value) return startBoxes()
  if (savingLot.value || !canNext.value) return
  savingLot.value = true
  try {
    await api.lots.update(lotId.value, {
      sellerId: sellerId.value,
      receivedAt: receivedAt.value.toISOString(),
      totalCost: costLater.value ? null : cost.value,
    })
    changed.value = true
    lotBackup.value = null
    toast.add({ severity: 'success', summary: 'แก้ข้อมูลล็อตแล้ว', life: 2500 })
    await farm.loadGrid()
    step.value = 'boxes'
  } catch (e) {
    toast.add({ severity: 'error', summary: errorMessage(e), life: 5000 })
  } finally {
    savingLot.value = false
  }
}

/** กล่องว่างถัดไปตามลำดับ A1, A2, … (ข้ามกล่องที่มีปูแล้ว) */
function nextEmpty(after: CrabBox | null): CrabBox | null {
  const list = sideBoxes.value
  const start = after ? list.findIndex((b) => b.id === after.id) + 1 : 0
  for (let i = start; i < list.length; i++) {
    if (!occupiedCount(list[i].id) && !marked.value.has(list[i].id)) return list[i]
  }
  return null
}

/** เลือกกล่อง · กล่องที่ใส่ไปในรอบนี้ (✓) = เปิดตัวเดิมมาแก้ */
function pickBox(b: CrabBox | null, opts: { addMore?: boolean } = {}) {
  selected.value = b
  tie.value = null
  draft.value = emptyDraft()
  editing.value = null
  formKey.value++
  const mine = b && !opts.addMore ? [...added.value].reverse().find((a) => a.boxId === b.id) : undefined
  if (b && mine) void startEdit(mine.crabId, b.id)
}

async function startEdit(crabId: number, boxId: number) {
  loadingCrab.value = true
  try {
    const c = await api.crabs.get(crabId)
    if (selected.value?.id !== boxId) return // แตะกล่องอื่นไปแล้วระหว่างโหลด
    // รอบรับเข้า = รอบเช็คแรก (checks เรียงใหม่ → เก่า)
    const first = c.checks[c.checks.length - 1] ?? null
    pick.value = { type: c.type, sex: c.sex, grade: c.grade }
    tie.value = c.cableTieColor
    // ไม่ส่งวันที่ (คงวันรับเข้าเดิม)
    draft.value = first ? { ...draftFromCheck(first), checkedAt: null } : emptyDraft()
    editing.value = { crabId: c.id, checkId: first?.id ?? null, name: c.name }
    formKey.value++
  } catch (e) {
    toast.add({ severity: 'error', summary: errorMessage(e), life: 4000 })
  } finally {
    loadingCrab.value = false
  }
}

/** ใส่ปูอีกตัวในกล่องที่กำลังแก้ (ตั้งใจเลี้ยง 2 ตัวในกล่องเดียว) */
function addAnother() {
  if (selected.value) pickBox(selected.value, { addMore: true })
}

/** ไปกล่องว่างถัดไป + บอกบนจอว่าทำอะไรไปแล้ว */
async function goNext(done: string, after: CrabBox | null) {
  let nxt = nextEmpty(after)
  // ด้านหน้าเต็มแล้ว → ไปด้านหลังให้เอง
  if (!nxt && isDouble.value && side.value === 'FRONT') {
    side.value = 'BACK'
    nxt = nextEmpty(null)
  }
  if (nxt) {
    pickBox(nxt)
    lastSaved.value = `${done} · ต่อไปกล่อง ${nxt.code}`
  } else {
    pickBox(null)
    lastSaved.value = `${done} · ไม่มีกล่องว่างแล้ว กด "เสร็จแล้ว" ได้เลย`
  }
  // เลื่อนกลับขึ้นบนสุดของหน้าต่าง ให้เห็นผังกับกล่องถัดไป
  await nextTick()
  document.querySelector('.fd-mini-grid .is-selected')?.scrollIntoView({ block: 'nearest', inline: 'nearest' })
  topEl.value?.scrollIntoView({ block: 'start', behavior: 'smooth' })
}

const problem = computed(() => checkProblem(draft.value, pick.value.type, { requireWeight: true, unit: auth.weightUnit }))

async function saveEdit() {
  const ed = editing.value
  if (!ed || !selected.value || problem.value || busy.value || saving.value) return
  saving.value = true
  try {
    // ชนิดก่อน (กติกา "มีรูปต้องมี %" ของรอบเช็คขึ้นกับชนิด)
    await api.crabs.update(ed.crabId, { type: pick.value.type, sex: pick.value.sex, grade: pick.value.grade, cableTieColor: tie.value })
    if (ed.checkId) await api.crabs.updateCheck(ed.checkId, draftToInput(draft.value, pick.value.type))
    changed.value = true
    added.value = added.value.map((a) => (a.crabId === ed.crabId ? { ...a, weightG: draft.value.weightG } : a))
    farm.rememberPick(pick.value)
    toast.add({ severity: 'success', summary: `แก้ ${ed.name} แล้ว`, life: 1500 })
    await farm.loadGrid()
    await goNext(`แก้ ${ed.name} แล้ว`, null)
  } catch (e) {
    toast.add({ severity: 'error', summary: errorMessage(e), life: 5000 })
  } finally {
    saving.value = false
  }
}

function removeEditing() {
  const ed = editing.value
  const box = selected.value
  if (!ed || !box) return
  confirm.require({
    header: `ลบ ${ed.name}?`,
    message: 'ใช้เมื่อใส่ผิด ปูตัวนี้จะหายจากล็อตนี้ แล้วใส่ใหม่ที่กล่องเดิมได้เลย',
    acceptLabel: 'ลบ',
    rejectLabel: 'ไม่',
    acceptProps: { severity: 'danger' },
    accept: async () => {
      try {
        await api.crabs.remove(ed.crabId)
        changed.value = true
        added.value = added.value.filter((a) => a.crabId !== ed.crabId)
        await farm.loadGrid()
        pickBox(box)
        lastSaved.value = `ลบ ${ed.name} แล้ว · ใส่ใหม่ที่กล่อง ${box.code} ได้เลย`
      } catch (e) {
        toast.add({ severity: 'error', summary: errorMessage(e), life: 4000 })
      }
    },
  })
}

async function saveCrab() {
  if (editing.value) return saveEdit()
  const box = selected.value
  if (!box || problem.value || busy.value || saving.value || loadingCrab.value) return
  saving.value = true
  try {
    const check = draftToInput(draft.value, pick.value.type)
    // รับปูย้อนหลัง → รอบรับเข้าลงวันที่รับล็อต (เที่ยงวัน)
    if (!isToday.value) {
      const d = new Date(receivedAt.value)
      d.setHours(12, 0, 0, 0)
      check.checkedAt = d.toISOString()
    }
    const crab = await api.crabs.create({
      boxId: box.id,
      ...(lotId.value
        ? { lotId: lotId.value }
        : {
            newLot: {
              sellerId: sellerId.value,
              receivedAt: receivedAt.value.toISOString(),
              totalCost: costLater.value ? null : cost.value,
            },
          }),
      type: pick.value.type,
      sex: pick.value.sex,
      grade: pick.value.grade,
      cableTieColor: tie.value,
      check,
    })
    lotId.value = crab.lot.id
    changed.value = true
    added.value = [...added.value, { crabId: crab.id, boxId: box.id, weightG: draft.value.weightG }]
    farm.rememberPick(pick.value)
    toast.add({ severity: 'success', summary: `บันทึก ${crab.name} แล้ว`, life: 1500 })
    await farm.loadGrid()
    await goNext(`บันทึก ${crab.name} แล้ว`, box)
  } catch (e) {
    toast.add({ severity: 'error', summary: errorMessage(e), life: 5000 })
  } finally {
    saving.value = false
  }
}

// ── สรุป ──
const finalCost = ref<number | null>(null)
const savingCost = ref(false)
async function saveCost() {
  if (!lotId.value || finalCost.value == null) return
  savingCost.value = true
  try {
    await api.lots.update(lotId.value, { totalCost: finalCost.value })
    changed.value = true
    costLater.value = false
    cost.value = finalCost.value
    toast.add({ severity: 'success', summary: 'ใส่ราคาแล้ว ระบบแบ่งต้นทุนให้ทุกตัวตามน้ำหนัก', life: 4000 })
    void farm.refresh()
  } catch (e) {
    toast.add({ severity: 'error', summary: errorMessage(e), life: 4000 })
  } finally {
    savingCost.value = false
  }
}
</script>

<template>
  <Dialog
    v-model:visible="visible"
    modal
    header="รับปูเข้า"
    :style="{ width: '52rem' }"
    :breakpoints="{ '768px': '100vw' }"
    :dismissable-mask="false"
    class="fd-intake"
  >
    <!-- 1) ล็อต -->
    <div v-if="step === 'lot'" class="flex flex-col gap-4">
      <Message v-if="lotId" severity="info" size="small" icon="pi pi-pencil">แก้ข้อมูลล็อตนี้ (ปูที่ใส่ไปแล้ว {{ added.length }} ตัวอยู่ครบ)</Message>
      <p v-else class="m-0 text-muted-color">ปูที่ซื้อเข้ามาพร้อมกัน = 1 ล็อต · ระบบจะแบ่งราคาให้แต่ละตัวตามน้ำหนักเอง</p>

      <!-- ⚠️ ห้ามครอบด้วย <label>: แตะช่องเลือกแล้วเบราว์เซอร์ส่งคลิกต่อให้ปุ่มแรกใน label (ปุ่ม + เพิ่มคนขาย)
           เจอจริง: แตะหาคนขายเดิม แต่หน้าต่าง "เพิ่มคนขายใหม่" เด้งทับ ผู้ใช้เลยเพิ่มคนเดิมซ้ำ -->
      <div class="flex flex-col gap-1">
        <span class="font-medium">ซื้อจากใคร <span class="text-sm text-muted-color">(ไม่ใส่ก็ได้)</span></span>
        <SelectOrCreate v-model="sellerId" type="SELLER" />
      </div>

      <div class="flex flex-col gap-1">
        <span class="font-medium">วันที่รับปู</span>
        <div v-if="!changeDate" class="fd-row">
          <i class="pi pi-calendar" />
          <span class="flex-1">{{ isToday ? 'วันนี้ · ' : '' }}{{ fmtDayLong(receivedAt) }}</span>
          <button type="button" class="fd-link" @click="changeDate = true">เปลี่ยนวัน</button>
        </div>
        <DatePicker v-else v-model="receivedAt" :max-date="new Date()" date-format="d/m/yy" show-icon class="w-full" />
      </div>

      <div class="flex flex-col gap-2">
        <span class="font-medium">ราคาทั้งล็อต (บาท)</span>
        <InputNumber v-model="cost" :min="0" :disabled="costLater" placeholder="เช่น 3500" input-class="w-full fd-big" class="w-full" />
        <label class="flex items-center gap-2">
          <Checkbox v-model="costLater" binary />
          <span>ยังไม่รู้ราคา ใส่ทีหลัง</span>
        </label>
        <Message v-if="costLater" severity="warn" size="small">ระบบจะขึ้น ⚠ เตือนทุกวันจนกว่าจะใส่ราคา ไม่งั้นตอนขายจะไม่รู้ว่ากำไรเท่าไร</Message>
      </div>

      <div v-if="lotId" class="flex flex-col gap-2">
        <Button label="บันทึกข้อมูลล็อต" icon="pi pi-check" size="large" :loading="savingLot" :disabled="!canNext" @click="saveLot" />
        <Button label="ไม่แก้ กลับไปใส่ปู" text severity="secondary" :disabled="savingLot" @click="cancelLotEdit" />
      </div>
      <Button v-else label="ถัดไป: เลือกกล่อง" icon="pi pi-arrow-right" icon-pos="right" size="large" :disabled="!canNext" @click="startBoxes" />
    </div>

    <!-- 2) ใส่ปูทีละกล่อง -->
    <div v-else-if="step === 'boxes'" ref="topEl" class="flex flex-col gap-4">
      <div class="fd-lotbar">
        <span>ล็อต {{ fmtDayLong(receivedAt) }}</span>
        <span>· {{ costLater ? 'ยังไม่ใส่ราคา' : fmtBaht(cost) }}</span>
        <button type="button" class="fd-link" data-test="intake-edit-lot" @click="lotId ? editLot() : (step = 'lot')"><i class="pi pi-pencil text-xs" /> แก้</button>
        <span class="ml-auto font-semibold">รับแล้ว {{ added.length }} ตัว<template v-if="totalWeight"> · {{ fmtWeight(totalWeight, auth.weightUnit) }}</template></span>
      </div>

      <Message v-if="lastSaved" severity="success" size="small" icon="pi pi-check-circle">{{ lastSaved }}</Message>

      <SelectButton
        v-if="isDouble"
        v-model="side"
        :options="sideOptions"
        option-label="label"
        option-value="value"
        :allow-empty="false"
      />
      <p class="m-0 text-muted-color">
        แตะกล่องที่จะใส่ปู (กล่องว่างถัดไปถูกเลือกไว้ให้แล้ว)<template v-if="added.length"> · <b>ใส่ผิด แตะกล่องที่มี ✓ เพื่อแก้ได้เลย</b></template>
      </p>
      <div class="fd-mini-grid">
        <CrabGrid
          v-if="system"
          :layout="system.layout"
          :boxes="sideBoxes"
          :crabs="farm.grid?.crabs ?? []"
          compact
          :selected-box-id="selected?.id"
          :marked-box-ids="marked"
          @pick="(b: CrabBox) => pickBox(b)"
        />
      </div>

      <div v-if="selected" class="fd-card fd-intake-form" :class="{ 'is-editing': editing }">
        <div v-if="loadingCrab" class="flex items-center gap-2 text-muted-color py-6 justify-center">
          <i class="pi pi-spin pi-spinner" /> กำลังเปิดปูกล่อง {{ selected.code }}…
        </div>
        <template v-else>
          <Message v-if="editing" severity="info" size="small" icon="pi pi-pencil" class="mb-3">
            กำลังแก้ปูที่ใส่ไปแล้ว ({{ editing.name }}) · แก้เสร็จกด "บันทึกการแก้ไข"
          </Message>
          <CrabQuickForm
            :key="formKey"
            v-model:pick="pick"
            v-model:tie="tie"
            v-model:draft="draft"
            v-model:busy="busy"
            :box-title="boxTitle"
            :occupied="occupiedCount(selected.id) - (editing ? 1 : 0)"
            require-weight
            hide-date
          />
          <Message v-if="problem && (draft.weightG != null || draft.photo)" severity="warn" size="small" class="mt-3">{{ problem }}</Message>
          <Button
            class="w-full mt-4"
            size="large"
            icon="pi pi-check"
            :label="busy ? 'รอรูป/AI สักครู่…' : editing ? 'บันทึกการแก้ไข' : 'บันทึกตัวนี้ แล้วไปกล่องถัดไป'"
            :loading="saving"
            :disabled="!!problem || busy"
            @click="saveCrab"
          />
          <div v-if="editing" class="flex flex-wrap items-center justify-between gap-2 mt-3">
            <Button label="ลบตัวนี้ (ใส่ผิด)" icon="pi pi-trash" severity="danger" text size="small" :disabled="saving" @click="removeEditing" />
            <button type="button" class="fd-link text-sm" :disabled="saving" @click="addAnother">ใส่ปูอีกตัวในกล่องนี้</button>
          </div>
        </template>
      </div>
    </div>

    <!-- 3) สรุป -->
    <div v-else class="flex flex-col gap-4 items-stretch">
      <div class="fd-done">
        <i class="pi pi-check-circle" />
        <div>
          <div class="text-2xl font-semibold">รับปู {{ added.length }} ตัว</div>
          <div class="text-muted-color">น้ำหนักรวม {{ fmtWeight(totalWeight, auth.weightUnit) }} · ล็อต {{ fmtDayLong(receivedAt) }}</div>
        </div>
      </div>
      <template v-if="costLater">
        <Message severity="warn">ล็อตนี้ยังไม่ใส่ราคา ระบบจะเตือนทุกวันจนกว่าจะใส่</Message>
        <div class="flex gap-2">
          <InputNumber v-model="finalCost" :min="0" placeholder="ราคาทั้งล็อต (บาท)" class="flex-1" input-class="w-full fd-big" />
          <Button label="ใส่ราคาเลย" icon="pi pi-save" :loading="savingCost" :disabled="finalCost == null" @click="saveCost" />
        </div>
      </template>
      <Message v-else severity="success">ต้นทุน {{ fmtBaht(cost) }} แบ่งให้ปูแต่ละตัวตามน้ำหนักแล้ว</Message>
    </div>

    <!-- ลูกศรเลื่อนลง (ผู้ใช้ใหม่ไม่รู้ว่าช่องกรอกปู + ปุ่มบันทึกอยู่ข้างล่างผัง) -->
    <ScrollHint
      :label="step === 'boxes' && selected ? 'เลื่อนลงใส่ข้อมูลปู' : 'เลื่อนลงดูต่อ'"
      :to="step === 'boxes' && selected ? '.fd-intake-form' : undefined"
    />

    <template #footer>
      <template v-if="step === 'boxes'">
        <Button v-if="lotId" label="แก้ข้อมูลล็อต" icon="pi pi-pencil" text severity="secondary" :disabled="saving" @click="editLot" />
        <Button v-else label="กลับ" text severity="secondary" @click="step = 'lot'" />
        <Button label="เสร็จแล้ว" icon="pi pi-flag" :severity="added.length ? 'primary' : 'secondary'" :disabled="!added.length || saving" @click="step = 'done'" />
      </template>
      <template v-else-if="step === 'done'">
        <Button label="กลับไปแก้" icon="pi pi-arrow-left" text severity="secondary" @click="step = 'boxes'" />
        <Button label="ปิด" icon="pi pi-check" @click="visible = false" />
      </template>
    </template>
  </Dialog>
</template>

<style scoped lang="scss">
.fd-row {
  display: flex;
  align-items: center;
  gap: 0.6rem;
  min-height: 2.9rem;
  padding: 0 0.85rem;
  border-radius: 0.75rem;
  background: var(--surface-hover);

  .pi {
    color: var(--p-primary-color);
  }
}

.fd-link {
  border: 0;
  background: none;
  padding: 0;
  color: var(--p-primary-color);
  font: inherit;
  text-decoration: underline;
  cursor: pointer;
}

:deep(.fd-big) {
  font-size: 1.2rem;
}

.fd-lotbar {
  display: flex;
  flex-wrap: wrap;
  gap: 0.4rem;
  padding: 0.7rem 0.9rem;
  border-radius: 0.75rem;
  background: color-mix(in srgb, var(--p-primary-500) 12%, transparent);
}

.fd-mini-grid {
  max-height: 34vh;
  overflow: auto;
  padding: 0.25rem;
}

.fd-card {
  padding: 1rem;
  border-radius: 1rem;
  border: 1px solid var(--surface-border);

  &.is-editing {
    border: 2px solid var(--p-primary-color);
  }
}

.fd-done {
  display: flex;
  align-items: center;
  gap: 1rem;

  > .pi {
    font-size: 3rem;
    color: #22c55e;
  }
}
</style>
