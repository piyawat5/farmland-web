<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { useConfirm } from 'primevue/useconfirm'
import { useToast } from 'primevue/usetoast'
import { api, errorMessage } from '@/api'
import type { CrabSystem, SystemLayout } from '@/api/types'
import { useRouter } from 'vue-router'
import { useFarmStore } from '@/stores/farm'
import { useAuthStore } from '@/stores/auth'
import { canReadArticle, loadLearn } from '@/lib/learn'
import { LAYOUTS, layoutOf, rowLetter } from '@/lib/farm'
import LayoutIcon from './LayoutIcon.vue'

// ════════════════════════════════════════════════════════════════════
//  สร้าง/แก้ระบบปู (ข้อ 4.6.14) — เลือกแบบจากรูป → ตั้งชื่อ + ชั้น × ช่อง
//  แบบระบบเปลี่ยนทีหลังไม่ได้ (ผังกล่องผูกกับแบบ) · ขยาย/ย่อผังได้
//  ปริมาณน้ำ (ลิตร) = ใช้คำนวณจำนวนสารปรุงน้ำในค่ามาตรฐาน · สร้างใหม่ต้องใส่ (ประมาณก็ได้)
//  แต่ละชั้นไม่เท่ากัน (ลูกค้าขอ 2026-12-02: ชั้นบน 9 ชั้นสอง 8 ชั้นสาม 8) → ติ๊กแล้วใส่จำนวนทีละชั้น
//   กล่องที่ขาดอยู่ด้านขวาของชั้น · หน้า-หลัง: ด้านหลังใช้จำนวนเดียวกับด้านหน้า
// ════════════════════════════════════════════════════════════════════

const visible = defineModel<boolean>('visible', { required: true })
const props = defineProps<{ edit?: CrabSystem | null }>()

const farm = useFarmStore()
const toast = useToast()
const confirm = useConfirm()
const auth = useAuthStore()
const router = useRouter()

// L3: ลิงก์ "ของที่ต้องมี" (แท็บอุปกรณ์ในศูนย์การเรียนรู้) ตอนสร้างระบบ · สวิตช์ tips
const gearLink = computed(() => auth.has('tips') && canReadArticle('gear-test-kits', auth.isAdmin))
function goGear() {
  visible.value = false
  void router.push({ name: 'learn', query: { tab: 'gear' } })
}

const step = ref<'layout' | 'size'>('layout')
const layout = ref<SystemLayout>('CONDO_SINGLE')
const name = ref('')
const rows = ref<number | null>(4)
const cols = ref<number | null>(8)
const liters = ref<number | null>(null)
const saving = ref(false)
/** แต่ละชั้นมีกล่องไม่เท่ากัน → rowCols[i] = จำนวนกล่องของชั้น i (A ก่อน) */
const uneven = ref(false)
const rowCols = ref<(number | null)[]>([])

watch(visible, (open) => {
  if (!open) return
  void loadLearn()
  if (props.edit) {
    step.value = 'size'
    layout.value = props.edit.layout
    name.value = props.edit.name
    rows.value = props.edit.rows
    cols.value = props.edit.cols
    liters.value = props.edit.waterLiters
    uneven.value = !!props.edit.rowCols?.length
    rowCols.value = props.edit.rowCols?.length ? [...props.edit.rowCols] : []
  } else {
    step.value = 'layout'
    name.value = farm.systems.length ? `ระบบปู ${farm.systems.length + 1}` : 'ระบบปู 1'
    rows.value = 4
    cols.value = 8
    liters.value = null
    uneven.value = false
    rowCols.value = []
  }
})

// ติ๊ก "ไม่เท่ากัน" → เริ่มจากจำนวนเดิมทุกชั้น · เปลี่ยนจำนวนชั้น → เพิ่ม/ตัดช่องท้ายตาม (ชั้นใหม่ใช้จำนวนของชั้นล่างสุดเดิม)
watch(uneven, (on) => {
  if (on && rowCols.value.length !== (rows.value ?? 0)) rowCols.value = Array.from({ length: rows.value ?? 0 }, () => cols.value ?? 1)
  if (!on && rowCols.value.length) cols.value = Math.max(...rowCols.value.map((n) => n ?? 0)) || cols.value
})
watch(rows, (n) => {
  if (!uneven.value || !n) return
  const a = rowCols.value
  rowCols.value = n > a.length ? [...a, ...Array.from({ length: n - a.length }, () => a[a.length - 1] ?? cols.value ?? 1)] : a.slice(0, n)
})
const rowColsOk = computed(() => !uneven.value || (rowCols.value.length > 0 && rowCols.value.every((n) => n != null && n >= 1 && n <= 60)))

const isBasket = computed(() => layout.value === 'BASKET')
const sides = computed(() => (layout.value === 'CONDO_DOUBLE' ? 2 : 1))
const perSide = computed(() => (uneven.value ? rowCols.value.reduce<number>((s, n) => s + (n ?? 0), 0) : (rows.value ?? 0) * (cols.value ?? 0)))
const total = computed(() => perSide.value * sides.value)
const rowWord = computed(() => (isBasket.value ? 'แถว' : 'ชั้น'))
// ตัวอย่างรหัสด้านหลัง (หน้า 4 ชั้น A-D → หลัง E-H)
const rowEnd = computed(() => rowLetter(Math.max(0, (rows.value ?? 1) - 1)))
const backStart = computed(() => rowLetter(rows.value ?? 1))
const backEnd = computed(() => rowLetter(Math.max(0, (rows.value ?? 1) * 2 - 1)))
const colWord = computed(() => (isBasket.value ? 'ตะกร้าต่อแถว' : 'กล่องต่อชั้น'))
const boxWord = computed(() => (isBasket.value ? 'ตะกร้า' : 'กล่อง'))
/** สร้างใหม่ต้องใส่ลิตร (คำนวณสารปรุงน้ำ) · แก้ระบบเก่าเว้นว่างได้ */
const litersOk = computed(() => (liters.value != null ? liters.value >= 10 && liters.value <= 100_000 : !!props.edit))
const canSave = computed(() => !!name.value.trim() && !!rows.value && (uneven.value ? rowColsOk.value : !!cols.value) && litersOk.value)

function chooseLayout(l: SystemLayout) {
  layout.value = l
  step.value = 'size'
}

async function save() {
  // กันกดซ้ำ (เจอจริง: ได้ "ระบบปู 1" 2 ระบบในมิลลิวินาทีเดียวกัน → แจ้งเตือนขึ้นซ้ำทุกเรื่อง)
  if (saving.value || !canSave.value || !rows.value) return
  // ไม่เท่ากัน → ส่งจำนวนทีละชั้น (backend คิด rows/cols จาก array · ทุกชั้นเท่ากันพอดี = เก็บเป็นแบบเท่ากัน) · null = ทุกชั้นเท่ากัน
  const list = uneven.value ? rowCols.value.map((n) => n ?? 1) : null
  const size = { rows: list ? list.length : rows.value, cols: list ? Math.max(...list) : (cols.value ?? 1), rowCols: list }
  saving.value = true
  try {
    if (props.edit) {
      await farm.updateSystem(props.edit.id, { name: name.value, ...size, waterLiters: liters.value })
      toast.add({ severity: 'success', summary: 'บันทึกแล้ว', life: 2500 })
    } else {
      await farm.createSystem({ name: name.value, layout: layout.value, ...size, waterLiters: liters.value })
      toast.add({ severity: 'success', summary: 'สร้างระบบปูแล้ว 🎉', detail: 'ต่อไปกด "รับปูเข้า" เพื่อใส่ปูล็อตแรก', life: 5000 })
    }
    visible.value = false
  } catch (e) {
    toast.add({ severity: 'error', summary: errorMessage(e), life: 6000 })
  } finally {
    saving.value = false
  }
}

function remove() {
  const s = props.edit
  if (!s) return
  confirm.require({
    header: `ลบ "${s.name}"?`,
    message: 'ลบได้เฉพาะระบบที่ไม่เคยมีปู',
    acceptLabel: 'ลบ',
    rejectLabel: 'ไม่',
    acceptProps: { severity: 'danger' },
    accept: async () => {
      try {
        await api.systems.remove(s.id)
        visible.value = false
        await farm.loadSystems()
        await farm.loadGrid()
      } catch (e) {
        toast.add({ severity: 'error', summary: errorMessage(e), life: 5000 })
      }
    },
  })
}
</script>

<template>
  <Dialog
    v-model:visible="visible"
    modal
    :header="edit ? 'แก้ระบบปู' : 'สร้างระบบปู'"
    :style="{ width: '40rem' }"
    :breakpoints="{ '640px': '100vw' }"
    :dismissable-mask="!saving"
  >
    <!-- 1) เลือกแบบ -->
    <div v-if="step === 'layout'" class="flex flex-col gap-3">
      <p class="m-0 text-lg">ปูของคุณเลี้ยงแบบไหน?</p>
      <button v-for="l in LAYOUTS" :key="l.value" type="button" class="fd-layout" @click="chooseLayout(l.value)">
        <LayoutIcon :layout="l.value" />
        <span class="flex flex-col gap-1 text-left">
          <span class="text-lg font-semibold">{{ l.label }}</span>
          <span class="text-muted-color">{{ l.hint }}</span>
        </span>
        <i class="pi pi-chevron-right ml-auto text-muted-color" />
      </button>
      <button v-if="!edit && gearLink" type="button" class="fd-gear" @click="goGear">
        <span class="text-2xl" aria-hidden="true">🧰</span>
        <span class="flex-1 text-left"><b>ยังไม่มีอุปกรณ์?</b> ดูของที่ต้องมีก่อนรับปู: ชุดตรวจน้ำ วัสดุกรอง จุลินทรีย์</span>
        <i class="pi pi-chevron-right text-muted-color" />
      </button>
    </div>

    <!-- 2) ชื่อ + ขนาด -->
    <div v-else class="flex flex-col gap-4">
      <div class="fd-chosen">
        <LayoutIcon :layout="layout" />
        <div class="flex-1">
          <div class="font-semibold">{{ layoutOf(layout).label }}</div>
          <button v-if="!edit" type="button" class="fd-link" @click="step = 'layout'">เปลี่ยนแบบ</button>
          <div v-else class="text-sm text-muted-color">แบบระบบเปลี่ยนทีหลังไม่ได้</div>
        </div>
      </div>

      <label class="flex flex-col gap-1">
        <span class="font-medium">ชื่อระบบ</span>
        <InputText v-model="name" placeholder="เช่น ระบบหน้าบ้าน" />
      </label>

      <div class="grid grid-cols-2 gap-3">
        <label class="flex flex-col gap-1">
          <span class="font-medium">จำนวน{{ rowWord }}</span>
          <InputNumber v-model="rows" :min="1" :max="30" :max-fraction-digits="0" show-buttons button-layout="horizontal" input-class="w-full text-center" />
        </label>
        <label v-if="!uneven" class="flex flex-col gap-1">
          <span class="font-medium">{{ colWord }}</span>
          <InputNumber v-model="cols" :min="1" :max="60" :max-fraction-digits="0" show-buttons button-layout="horizontal" input-class="w-full text-center" />
        </label>
      </div>

      <label class="flex items-center gap-2 cursor-pointer" data-tour="system-uneven">
        <Checkbox v-model="uneven" binary />
        <span>แต่ละ{{ rowWord }}มี{{ boxWord }}ไม่เท่ากัน <span class="text-sm text-muted-color">(เช่น {{ rowWord }}บน 9 {{ rowWord }}ล่าง 8)</span></span>
      </label>
      <div v-if="uneven" class="flex flex-col gap-2">
        <div class="grid grid-cols-2 gap-3">
          <label v-for="(_, i) in rowCols" :key="i" class="flex flex-col gap-1">
            <span class="font-medium">{{ rowWord }} {{ rowLetter(i) }}<span v-if="i === 0" class="text-sm text-muted-color"> ({{ isBasket ? 'แถวแรก' : 'บนสุด' }})</span></span>
            <InputNumber
              v-model="rowCols[i]"
              :min="1"
              :max="60"
              :max-fraction-digits="0"
              show-buttons
              button-layout="horizontal"
              :suffix="` ${boxWord}`"
              input-class="w-full text-center"
            />
          </label>
        </div>
        <small class="text-muted-color">
          {{ boxWord }}ที่ขาดจะอยู่ด้านขวาของ{{ rowWord }} (รหัสเริ่มจากเลข 1 ซ้ายสุดเหมือนเดิม)<template v-if="sides === 2"> · ด้านหลังใช้จำนวนเดียวกับด้านหน้า</template>
        </small>
      </div>

      <div class="fd-total">
        <i class="pi pi-th-large" />
        <span>
          รวม <b>{{ total }}</b> {{ isBasket ? 'ตะกร้า' : 'กล่อง' }}
          <template v-if="sides === 2">(ด้านหน้า {{ total / 2 }} + ด้านหลัง {{ total / 2 }})</template>
        </span>
      </div>
      <Message v-if="edit && sides === 2 && rows != null && rows !== edit.rows" severity="warn" size="small">
        เปลี่ยนจำนวนชั้นแล้ว รหัสกล่องด้านหลังจะเลื่อนเป็น {{ backStart }}-{{ backEnd }} (ถ้าเขียนรหัสติดกล่องไว้ ต้องเขียนใหม่)
      </Message>
      <label class="flex flex-col gap-1">
        <span class="font-medium">น้ำทั้งระบบประมาณกี่ลิตร</span>
        <InputNumber v-model="liters" :min="10" :max="100000" :max-fraction-digits="0" suffix=" ลิตร" placeholder="เช่น 400 ลิตร" inputmode="numeric" input-class="w-full" data-tour="system-liters" />
        <small class="text-muted-color">รวมกล่องปู + ถังกรอง ระบบใช้คำนวณว่าต้องใส่สารปรุงน้ำเท่าไร · ไม่แน่ใจใส่ประมาณไว้ก่อน แก้ทีหลังได้</small>
      </label>

      <p v-if="!edit" class="m-0 text-sm text-muted-color">
        รหัสกล่องจะเป็น A1, A2, … (A = {{ isBasket ? 'แถวแรก' : 'ชั้นบนสุด' }}, เลข 1 = ซ้ายสุด)<template v-if="sides === 2"> · ด้านหลังต่อตัวอักษรจากด้านหน้า (หน้า A-{{ rowEnd }} หลัง {{ backStart }}-{{ backEnd }}) รหัสไม่ซ้ำกัน</template> · เพิ่ม/ลดทีหลังได้
      </p>
    </div>

    <template v-if="step === 'size'" #footer>
      <Button v-if="edit && edit.aliveCrabs === 0" label="ลบระบบ" icon="pi pi-trash" severity="danger" text class="mr-auto" @click="remove" />
      <Button label="ยกเลิก" text severity="secondary" @click="visible = false" />
      <Button :label="edit ? 'บันทึก' : 'สร้างระบบปู'" icon="pi pi-check" :loading="saving" :disabled="!canSave" @click="save" />
    </template>
  </Dialog>
</template>

<style scoped lang="scss">
.fd-gear {
  display: flex;
  align-items: center;
  gap: 0.75rem;
  width: 100%;
  padding: 0.75rem 1rem;
  border: 1px dashed var(--p-primary-color);
  border-radius: 1rem;
  background: color-mix(in srgb, var(--p-primary-color) 7%, var(--surface-card));
  color: inherit;
  font: inherit;
  cursor: pointer;
}

.fd-layout {
  display: flex;
  align-items: center;
  gap: 1rem;
  padding: 0.9rem 1rem;
  border-radius: 1rem;
  border: 2px solid var(--surface-border);
  background: var(--surface-card);
  color: inherit;
  font: inherit;
  cursor: pointer;

  &:hover {
    border-color: var(--p-primary-color);
  }

  :deep(svg) {
    flex: 0 0 7rem;
  }
}

.fd-chosen {
  display: flex;
  align-items: center;
  gap: 1rem;

  :deep(svg) {
    flex: 0 0 6rem;
  }
}

.fd-total {
  display: flex;
  align-items: center;
  gap: 0.6rem;
  padding: 0.75rem 1rem;
  border-radius: 0.75rem;
  background: color-mix(in srgb, var(--p-primary-500) 12%, transparent);
  font-size: 1.05rem;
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
</style>
