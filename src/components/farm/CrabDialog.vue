<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { useConfirm } from 'primevue/useconfirm'
import { useToast } from 'primevue/usetoast'
import { api, errorMessage } from '@/api'
import type { CrabCheck, CrabDetail, CrabGrade, CrabSex, CrabType } from '@/api/types'
import { useAuthStore } from '@/stores/auth'
import { useFarmStore } from '@/stores/farm'
import { useTipsStore } from '@/stores/tips'
import { checkProblem, draftFromCheck, draftToInput, emptyDraft, type CheckDraft } from '@/lib/checkDraft'
import { CRAB_GRADES, CRAB_SEXES, CRAB_TYPES, TIE_COLORS, boxLabel, crabTypeOf, daysInFarm, isCheckDue, pctLabel } from '@/lib/farm'
import { fmtDayLong, relDay } from '@/lib/date'
import { fmtBaht, fmtWeight } from '@/lib/format'
import { openPhotos, type ViewerPhoto } from '@/lib/photoViewer'
import CheckFields from './CheckFields.vue'
import TipCards from '@/components/learn/TipCards.vue'

// ════════════════════════════════════════════════════════════════════
//  ป๊อปอัปปู (ข้อ 4.6.13)
//  - การ์ด "ล่าสุด" อ่านอย่างเดียว · ปุ่มใหญ่ "เช็ควันนี้" = เพิ่มรอบใหม่ (วันที่ลงวันนี้ให้เอง)
//  - ประวัติเป็นการ์ดมีรูป · จะแก้รอบเก่าต้องกด "แก้รอบนี้" ที่รอบนั้นตรงๆ
//  - ปุ่มรอง (แก้ข้อมูลปู / ย้ายกล่อง / ปูตาย / ลบ) แยกไว้ล่างสุด ไม่ปนกับการเช็ค
// ════════════════════════════════════════════════════════════════════

const crabId = defineModel<number | null>('crabId', { required: true })
/** openLots edit = เปิดฟอร์มแก้ไขล็อตนั้นเลย */
const emit = defineEmits<{ changed: []; openLots: [lotId: number, edit?: boolean]; openSale: [saleId: number] }>()

const auth = useAuthStore()
const farm = useFarmStore()
const toast = useToast()
const confirm = useConfirm()
const tips = useTipsStore()

const crab = ref<CrabDetail | null>(null)
const loading = ref(false)
const saving = ref(false)
/** โหมดที่เปิดอยู่: เช็ควันนี้ / แก้รอบ / แก้ข้อมูลปู / ย้ายกล่อง */
const mode = ref<'none' | 'check' | 'editCheck' | 'editCrab' | 'move'>('none')
const draft = ref<CheckDraft>(emptyDraft())
const busy = ref(false)
const editingCheckId = ref<number | null>(null)

const visible = computed({
  get: () => crabId.value != null,
  set: (v) => {
    if (!v) crabId.value = null
  },
})

watch(crabId, async (id) => {
  mode.value = 'none'
  crab.value = null
  if (id == null) return
  loading.value = true
  try {
    crab.value = await api.crabs.get(id)
  } catch (e) {
    toast.add({ severity: 'error', summary: errorMessage(e), life: 4000 })
    crabId.value = null
  } finally {
    loading.value = false
  }
})

const place = computed(() => (crab.value?.box ? boxLabel(crab.value.system.layout, crab.value.box.side, crab.value.box.code) : 'ไม่มีกล่อง'))
/** "กล่อง A1" หรือ "กล่อง A1 · ชื่อปู" (ถ้าตั้งชื่อต่างจากรหัสกล่อง) — ใช้เป็นหัวรูปในตัวดูรูป */
const who = computed(() => (crab.value && crab.value.name !== place.value ? `กล่อง ${place.value} · ${crab.value.name}` : `กล่อง ${place.value}`))
const label = computed(() => (crab.value ? pctLabel(crab.value.type) : null))
const due = computed(() =>
  crab.value
    ? isCheckDue(
        { lastCheckedAt: crab.value.lastCheckedAt, lot: { receivedAt: crab.value.lot.receivedAt } },
        // รอบเช็คจากแจ้งเตือนของระบบนี้ (ผังที่เปิดอยู่) — ไม่ใช่ระบบเดียวกันใช้ค่าเริ่มต้น
        farm.grid?.system.id === crab.value.systemId ? farm.grid.checkEveryDays : undefined,
      )
    : false,
)

function photoItem(c: CrabCheck): ViewerPhoto {
  const parts = [`เช็ค${fmtDayLong(c.checkedAt)}`]
  if (c.weightG != null) parts.push(fmtWeight(c.weightG, auth.weightUnit))
  if (c.pct != null && label.value) parts.push(`${label.value} ${c.pct}%`)
  return { url: c.photoUrl!, title: who.value, subtitle: parts.join(' · ') }
}
const photoChecks = computed(() => (crab.value?.checks ?? []).filter((c) => c.photoUrl))
function viewPhoto(check?: CrabCheck) {
  const list = photoChecks.value
  if (!list.length) return
  openPhotos(list.map(photoItem), check ? list.findIndex((c) => c.id === check.id) : 0)
}

function apply(updated: CrabDetail) {
  crab.value = updated
  mode.value = 'none'
  editingCheckId.value = null
  emit('changed')
}

// ── เช็ควันนี้ / แก้รอบนี้ ──
function startCheck() {
  draft.value = emptyDraft()
  mode.value = 'check'
}
function startEditCheck(c: CrabCheck) {
  draft.value = draftFromCheck(c)
  editingCheckId.value = c.id
  mode.value = 'editCheck'
}
const problem = computed(() => (crab.value ? checkProblem(draft.value, crab.value.type, { unit: auth.weightUnit }) : null))

async function saveCheck() {
  if (!crab.value || problem.value || busy.value) return
  saving.value = true
  try {
    const input = draftToInput(draft.value, crab.value.type)
    const updated =
      mode.value === 'editCheck' && editingCheckId.value
        ? await api.crabs.updateCheck(editingCheckId.value, input)
        : await api.crabs.addCheck(crab.value.id, input)
    toast.add({ severity: 'success', summary: mode.value === 'editCheck' ? 'แก้รอบนี้แล้ว' : 'บันทึกการเช็คแล้ว', life: 2000 })
    apply(updated)
  } catch (e) {
    toast.add({ severity: 'error', summary: errorMessage(e), life: 5000 })
  } finally {
    saving.value = false
  }
}

function removeCheck() {
  const id = editingCheckId.value
  if (!id) return
  confirm.require({
    header: 'ลบรอบนี้?',
    message: 'รูปและตัวเลขของรอบนี้จะหายไป',
    acceptLabel: 'ลบรอบนี้',
    rejectLabel: 'ไม่',
    acceptProps: { severity: 'danger' },
    accept: async () => {
      try {
        apply(await api.crabs.removeCheck(id))
      } catch (e) {
        toast.add({ severity: 'error', summary: errorMessage(e), life: 4000 })
      }
    },
  })
}

// ── แก้ข้อมูลปู ──
const form = ref({ name: '', type: 'EGG' as CrabType, sex: null as CrabSex | null, grade: null as CrabGrade | null, tie: null as string | null })
function startEditCrab() {
  const c = crab.value!
  form.value = { name: c.name, type: c.type, sex: c.sex, grade: c.grade, tie: c.cableTieColor }
  mode.value = 'editCrab'
}
async function saveCrab() {
  if (!crab.value || !form.value.name.trim()) return
  saving.value = true
  try {
    apply(
      await api.crabs.update(crab.value.id, {
        name: form.value.name,
        type: form.value.type,
        sex: form.value.sex,
        grade: form.value.grade,
        cableTieColor: form.value.tie,
      }),
    )
  } catch (e) {
    toast.add({ severity: 'error', summary: errorMessage(e), life: 4000 })
  } finally {
    saving.value = false
  }
}

// ── ย้ายกล่อง ──
const moveTo = ref<number | null>(null)
const boxOptions = computed(() => {
  const g = farm.grid
  if (!g || !crab.value) return []
  return g.boxes.map((b) => {
    const n = g.crabs.filter((c) => c.boxId === b.id && c.id !== crab.value!.id).length
    return { id: b.id, label: `${boxLabel(g.system.layout, b.side, b.code)}${n ? ` (มีปู ${n} ตัว)` : ' (ว่าง)'}` }
  })
})
function startMove() {
  moveTo.value = crab.value?.box?.id ?? null
  mode.value = 'move'
}
async function saveMove() {
  if (!crab.value || !moveTo.value) return
  saving.value = true
  try {
    apply(await api.crabs.update(crab.value.id, { boxId: moveTo.value }))
    toast.add({ severity: 'success', summary: `ย้ายไป ${place.value} แล้ว`, life: 2500 })
  } catch (e) {
    toast.add({ severity: 'error', summary: errorMessage(e), life: 4000 })
  } finally {
    saving.value = false
  }
}

// ── ปูตาย / ลบ ──
function markDead(dead: boolean) {
  const c = crab.value!
  const run = async () => {
    try {
      apply(await api.crabs.setDead(c.id, dead))
      if (dead) {
        toast.add({ severity: 'info', summary: `${c.name} ถูกบันทึกว่าตายแล้ว`, life: 3000 })
        crabId.value = null
        // L3: ป๊อปอัปต้องทำอะไรต่อ + สาเหตุที่น่าจะเป็น (สวิตช์ tips ปิด = ไม่เด้ง)
        void tips.openDeath(c.id)
      }
    } catch (e) {
      toast.add({ severity: 'error', summary: errorMessage(e), life: 4000 })
    }
  }
  if (!dead) return void run()
  confirm.require({
    header: `${c.name} ตายแล้ว?`,
    message: 'ปูจะหายจากผังกล่อง แต่ยังอยู่ในประวัติและต้นทุนล็อต',
    acceptLabel: 'ใช่ ปูตาย',
    rejectLabel: 'ไม่',
    acceptProps: { severity: 'danger' },
    accept: run,
  })
}

function removeCrab() {
  const c = crab.value!
  confirm.require({
    header: `ลบ ${c.name}?`,
    message: 'ใช้เมื่อบันทึกผิด (ไม่ใช่ปูตาย) ต้นทุนล็อตจะแบ่งให้ตัวอื่นใหม่',
    acceptLabel: 'ลบ',
    rejectLabel: 'ไม่',
    acceptProps: { severity: 'danger' },
    accept: async () => {
      try {
        await api.crabs.remove(c.id)
        emit('changed')
        crabId.value = null
      } catch (e) {
        toast.add({ severity: 'error', summary: errorMessage(e), life: 4000 })
      }
    },
  })
}
</script>

<template>
  <Dialog v-model:visible="visible" modal :style="{ width: '40rem' }" :breakpoints="{ '640px': '100vw' }" :dismissable-mask="mode === 'none'">
    <template #header>
      <div v-if="crab" class="flex items-center gap-2 min-w-0">
        <span v-if="crab.cableTieColor" class="fd-tie-dot" :style="{ background: crab.cableTieColor }" />
        <span class="text-xl font-semibold truncate">{{ crab.name }}</span>
        <Tag :value="crabTypeOf(crab.type).label" :style="{ background: crabTypeOf(crab.type).color, color: '#fff' }" />
      </div>
      <span v-else class="text-xl font-semibold">ปู</span>
    </template>

    <div v-if="loading || !crab" class="flex justify-center py-8"><ProgressSpinner style="width: 2.5rem; height: 2.5rem" /></div>

    <div v-else class="flex flex-col gap-4">
      <div class="text-muted-color">กล่อง {{ place }} · อยู่มา {{ daysInFarm(crab.lot.receivedAt) }} วัน</div>

      <Message v-if="crab.status === 'DEAD'" severity="error">
        <div class="flex flex-wrap items-center gap-2">
          <span>ปูตัวนี้ตายแล้ว ({{ fmtDayLong(crab.diedAt) }})</span>
          <Button label="ไม่ได้ตาย (กดผิด)" size="small" severity="secondary" @click="markDead(false)" />
        </div>
      </Message>

      <!-- การ์ดแนะนำของปูตัวนี้ (L5: ไม่กินหลายรอบ · % ไข่ไม่ขึ้น) -->
      <TipCards v-if="crab.status === 'ALIVE'" :system-id="crab.systemId" place="crab" :crab-id="crab.id" />

      <!-- ล่าสุด -->
      <div class="fd-latest">
        <button type="button" class="fd-latest-photo" :disabled="!photoChecks.length" aria-label="ดูรูป" @click="viewPhoto()">
          <img v-if="crab.lastPhotoUrl" :src="crab.lastPhotoUrl" alt="รูปล่าสุด" />
          <span v-else class="flex flex-col items-center gap-1 text-muted-color"><i class="pi pi-image text-2xl" />ยังไม่มีรูป</span>
          <span v-if="photoChecks.length" class="fd-zoom"><i class="pi pi-search-plus" /></span>
        </button>
        <div class="flex flex-col gap-2 min-w-0">
          <div>
            <div class="text-sm text-muted-color">น้ำหนัก</div>
            <div class="fd-big">{{ crab.lastWeightG != null ? fmtWeight(crab.lastWeightG, auth.weightUnit) : '-' }}</div>
          </div>
          <div v-if="label">
            <div class="text-sm text-muted-color">% {{ label }}</div>
            <div class="flex items-center gap-2">
              <span class="fd-big">{{ crab.lastPct != null ? `${crab.lastPct}%` : '-' }}</span>
              <span v-if="crab.lastPct != null" class="fd-bar" :style="{ '--type': crabTypeOf(crab.type).color }"><i :style="{ width: `${crab.lastPct}%` }" /></span>
            </div>
          </div>
          <div class="text-sm">
            <template v-if="crab.lastCheckedAt">เช็คล่าสุด {{ fmtDayLong(crab.lastCheckedAt) }} ({{ relDay(crab.lastCheckedAt) }})</template>
            <template v-else>ยังไม่เคยเช็ค</template>
            <div v-if="due" class="text-amber-500 font-medium"><i class="pi pi-exclamation-triangle" /> ถึงรอบเช็คแล้ว</div>
          </div>
        </div>
      </div>

      <!-- เช็ควันนี้ -->
      <Button v-if="mode === 'none' && crab.status === 'ALIVE'" label="📷 เช็ควันนี้" size="large" class="w-full fd-primary" @click="startCheck" />
      <div v-if="mode === 'check'" class="fd-card">
        <div class="text-lg font-semibold mb-3">เช็ควันนี้</div>
        <CheckFields v-model="draft" v-model:busy="busy" :crab-type="crab.type" :crab-id="crab.id" date-mode="today" :viewer-title="who" />
        <Message v-if="problem && (draft.photo || draft.weightG != null)" severity="warn" size="small" class="mt-3">{{ problem }}</Message>
        <div class="flex gap-2 mt-4">
          <Button label="ยกเลิก" severity="secondary" text @click="mode = 'none'" />
          <Button class="flex-1" :label="busy ? 'รอรูป/AI สักครู่…' : 'บันทึก'" icon="pi pi-check" :loading="saving" :disabled="!!problem || busy" @click="saveCheck" />
        </div>
      </div>

      <!-- อยู่ในใบจอง/ใบขาย (P6) -->
      <div v-if="crab.sale" class="fd-held">
        <span class="flex-1">
          🔖 {{ crab.sale.status === 'DONE' ? 'ขายแล้ว' : 'จองไว้ให้' }}<b v-if="crab.sale.customer"> {{ crab.sale.customer }}</b> (ใบที่ {{ crab.sale.no }})
        </span>
        <Button :label="crab.sale.status === 'DONE' ? 'ดูใบเสร็จ' : 'ดูใบจอง'" size="small" severity="info" outlined @click="emit('openSale', crab.sale.id)" />
      </div>

      <!-- ล็อต / ต้นทุน -->
      <div class="fd-lot">
        <div class="flex flex-wrap items-center gap-x-2">
          <span class="flex-1 min-w-0">
            <span class="text-muted-color">รับเข้า (ล็อต)</span> {{ fmtDayLong(crab.lot.receivedAt) }}<template v-if="crab.lot.seller"> · {{ crab.lot.seller.name }}</template>
          </span>
          <Button label="แก้ไขล็อต" icon="pi pi-pencil" size="small" text @click="emit('openLots', crab.lot.id, true)" />
        </div>
        <div v-if="crab.lot.totalCost != null" class="text-muted-color">ต้นทุนตัวนี้ {{ fmtBaht(crab.allocatedCost) }}</div>
        <div v-else class="flex flex-wrap items-center gap-2 text-amber-600 font-medium">
          <i class="pi pi-exclamation-triangle" /> ล็อตนี้ยังไม่ใส่ราคา
          <Button label="ใส่ราคาล็อต" size="small" severity="warn" @click="emit('openLots', crab.lot.id)" />
        </div>
      </div>

      <!-- ประวัติ -->
      <div>
        <div class="text-lg font-semibold mb-2">ประวัติการเช็ค ({{ crab.checks.length }})</div>
        <p v-if="!crab.checks.length" class="text-muted-color m-0">ยังไม่มี</p>
        <div v-for="c in crab.checks" :key="c.id" class="fd-hist" :class="{ 'is-editing': mode === 'editCheck' && editingCheckId === c.id }">
          <template v-if="mode === 'editCheck' && editingCheckId === c.id">
            <div class="font-semibold mb-3">แก้รอบนี้</div>
            <!-- ผู้ใช้ 2026-11-22: จะแก้วันรับปู แต่มาแก้วันเช็คตรงนี้แทน (แก้แค่ตัวเดียว + "เลี้ยงมากี่วัน" ไม่เปลี่ยน) -->
            <Message severity="info" size="small" class="mb-3">
              <div class="flex flex-wrap items-center gap-2">
                <span class="flex-1 min-w-0">วันที่ตรงนี้ = วันที่เช็คปูตัวนี้ตัวเดียว · จะเปลี่ยนวันรับปูทั้งล็อต (ใช้นับวันเลี้ยง) ไปที่</span>
                <Button label="แก้ไขล็อต" icon="pi pi-pencil" size="small" severity="info" outlined @click="emit('openLots', crab.lot.id, true)" />
              </div>
            </Message>
            <CheckFields v-model="draft" v-model:busy="busy" :crab-type="crab.type" :crab-id="crab.id" date-mode="pick" :viewer-title="who" />
            <Message v-if="problem" severity="warn" size="small" class="mt-3">{{ problem }}</Message>
            <div class="flex flex-wrap gap-2 mt-4">
              <Button label="ลบรอบนี้" icon="pi pi-trash" severity="danger" text @click="removeCheck" />
              <Button label="ยกเลิก" severity="secondary" text class="ml-auto" @click="mode = 'none'" />
              <Button label="บันทึก" icon="pi pi-check" :loading="saving" :disabled="!!problem || busy" @click="saveCheck" />
            </div>
          </template>
          <template v-else>
            <button v-if="c.photoUrl" type="button" class="fd-hist-photo" aria-label="ดูรูป" @click="viewPhoto(c)">
              <img :src="c.photoUrl" alt="" />
            </button>
            <div class="flex-1 min-w-0">
              <div class="font-medium">{{ fmtDayLong(c.checkedAt) }} <span class="text-sm text-muted-color">({{ relDay(c.checkedAt) }})</span></div>
              <div class="flex flex-wrap gap-2 mt-1">
                <Tag v-if="c.weightG != null" :value="fmtWeight(c.weightG, auth.weightUnit)" severity="secondary" />
                <Tag v-if="c.pct != null && label" :value="`${label} ${c.pct}%`" severity="secondary" />
                <Tag v-if="c.aiPct != null" :value="`AI ${c.aiPct}%`" severity="info" />
              </div>
              <div v-if="c.note" class="text-sm mt-1">{{ c.note }}</div>
            </div>
            <Button v-if="mode === 'none'" label="แก้รอบนี้" size="small" text icon="pi pi-pencil" @click="startEditCheck(c)" />
          </template>
        </div>
      </div>

      <!-- แก้ข้อมูลปู -->
      <div v-if="mode === 'editCrab'" class="fd-card flex flex-col gap-3">
        <div class="text-lg font-semibold">แก้ข้อมูลปู</div>
        <label class="flex flex-col gap-1">
          <span>ชื่อ</span>
          <InputText v-model="form.name" />
        </label>
        <div class="flex flex-col gap-1">
          <span>ชนิด</span>
          <SelectButton v-model="form.type" :options="CRAB_TYPES" option-label="label" option-value="value" :allow-empty="false" />
        </div>
        <div class="flex flex-col gap-1">
          <span>เพศ</span>
          <SelectButton v-model="form.sex" :options="CRAB_SEXES" option-label="label" option-value="value" />
        </div>
        <div class="flex flex-col gap-1">
          <span>เกรด</span>
          <SelectButton v-model="form.grade" :options="CRAB_GRADES" option-label="label" option-value="value" />
        </div>
        <div class="flex flex-col gap-1">
          <span>สีเคเบิ้ลไทล์</span>
          <div class="flex flex-wrap gap-2">
            <button
              v-for="t in TIE_COLORS"
              :key="t.value"
              type="button"
              class="fd-tie"
              :class="{ 'is-active': form.tie === t.value }"
              :style="{ background: t.value }"
              :aria-label="t.label"
              @click="form.tie = form.tie === t.value ? null : t.value"
            />
          </div>
        </div>
        <div class="flex gap-2">
          <Button label="ยกเลิก" text severity="secondary" @click="mode = 'none'" />
          <Button class="flex-1" label="บันทึก" icon="pi pi-check" :loading="saving" :disabled="!form.name.trim()" @click="saveCrab" />
        </div>
      </div>

      <!-- ย้ายกล่อง -->
      <div v-if="mode === 'move'" class="fd-card flex flex-col gap-3">
        <div class="text-lg font-semibold">ย้ายไปกล่องไหน</div>
        <Select v-model="moveTo" :options="boxOptions" option-label="label" option-value="id" filter filter-placeholder="พิมพ์รหัสกล่อง เช่น B3" />
        <div class="flex gap-2">
          <Button label="ยกเลิก" text severity="secondary" @click="mode = 'none'" />
          <Button class="flex-1" label="ย้าย" icon="pi pi-arrows-h" :loading="saving" :disabled="!moveTo || moveTo === crab.box?.id" @click="saveMove" />
        </div>
      </div>

      <!-- ปุ่มรอง -->
      <div v-if="mode === 'none'" class="fd-actions">
        <Button label="แก้ข้อมูลปู" icon="pi pi-pencil" severity="secondary" outlined @click="startEditCrab" />
        <Button v-if="crab.status === 'ALIVE'" label="ย้ายกล่อง" icon="pi pi-arrows-h" severity="secondary" outlined @click="startMove" />
        <!-- ปูในใบจอง: ตาย/ลบไม่ได้จนกว่าจะเอาออกจากใบ (backend กันไว้ด้วย) -->
        <Button v-if="crab.status === 'ALIVE' && !crab.sale" label="ปูตาย" icon="pi pi-times-circle" severity="danger" outlined @click="markDead(true)" />
        <Button v-if="!crab.sale" label="ลบ (บันทึกผิด)" icon="pi pi-trash" severity="danger" text @click="removeCrab" />
      </div>
    </div>
  </Dialog>
</template>

<style scoped lang="scss">
.fd-held {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 0.5rem;
  padding: 0.7rem 0.9rem;
  border-radius: 0.9rem;
  background: color-mix(in srgb, #3b82f6 14%, var(--surface-card));
}
.fd-tie-dot {
  width: 1rem;
  height: 1rem;
  border-radius: 999px;
  border: 1px solid rgba(0, 0, 0, 0.3);
  flex: 0 0 auto;
}

.fd-latest {
  display: grid;
  grid-template-columns: 10rem 1fr;
  gap: 1rem;
  align-items: center;

  @media (max-width: 420px) {
    grid-template-columns: 8rem 1fr;
  }
}

.fd-latest-photo {
  position: relative;
  aspect-ratio: 4 / 3;
  width: 100%;
  padding: 0;
  border: 1px solid var(--surface-border);
  border-radius: 0.9rem;
  overflow: hidden;
  background: var(--surface-hover);
  color: inherit;
  font: inherit;
  cursor: zoom-in;
  display: flex;
  align-items: center;
  justify-content: center;

  &:disabled {
    cursor: default;
  }

  img {
    width: 100%;
    height: 100%;
    object-fit: cover;
  }
}

.fd-zoom {
  position: absolute;
  right: 0.4rem;
  bottom: 0.4rem;
  width: 2rem;
  height: 2rem;
  border-radius: 999px;
  display: flex;
  align-items: center;
  justify-content: center;
  background: rgba(0, 0, 0, 0.6);
  color: #fff;
}

.fd-big {
  font-size: 1.5rem;
  font-weight: 700;
  line-height: 1.2;
}

.fd-bar {
  flex: 1;
  max-width: 7rem;
  height: 0.55rem;
  border-radius: 999px;
  background: var(--surface-border);
  overflow: hidden;

  i {
    display: block;
    height: 100%;
    background: var(--type);
  }
}

:deep(.fd-primary) {
  font-size: 1.2rem;
  min-height: 3.4rem;
}

.fd-card {
  padding: 1rem;
  border-radius: 1rem;
  border: 2px solid var(--p-primary-color);
}

.fd-lot {
  padding: 0.75rem 1rem;
  border-radius: 0.75rem;
  background: var(--surface-hover);
  display: flex;
  flex-direction: column;
  gap: 0.25rem;
}

.fd-hist {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 0.75rem;
  padding: 0.75rem 0;
  border-bottom: 1px solid var(--surface-border);

  &.is-editing {
    display: block;
  }
}

.fd-hist-photo {
  width: 4.5rem;
  height: 3.5rem;
  padding: 0;
  border: 0;
  border-radius: 0.5rem;
  overflow: hidden;
  cursor: zoom-in;

  img {
    width: 100%;
    height: 100%;
    object-fit: cover;
  }
}

.fd-actions {
  display: flex;
  flex-wrap: wrap;
  gap: 0.5rem;
  padding-top: 0.5rem;
  border-top: 1px solid var(--surface-border);
}

.fd-tie {
  width: 2.4rem;
  height: 2.4rem;
  border-radius: 999px;
  border: 2px solid rgba(0, 0, 0, 0.2);
  cursor: pointer;

  &.is-active {
    outline: 3px solid var(--p-primary-color);
    outline-offset: 2px;
  }
}
</style>
