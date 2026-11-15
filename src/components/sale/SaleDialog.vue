<script setup lang="ts">
import { computed, onBeforeUnmount, ref, watch } from 'vue'
import { useConfirm } from 'primevue/useconfirm'
import { useToast } from 'primevue/usetoast'
import { api, errorMessage } from '@/api'
import type { CrabType, SaleDetail } from '@/api/types'
import SelectOrCreate from '@/components/SelectOrCreate.vue'
import { useAuthStore } from '@/stores/auth'
import { CRAB_TYPES, crabTypeOf, pctLabel } from '@/lib/farm'
import { fmtDayLong, fmtTime, relDay } from '@/lib/date'
import { fmtBaht, fmtWeight, inputNum } from '@/lib/format'
import { SALE_STATUS, fmtKg, priceOf, repriceLines, totalOf, weightOf, type SaleLine } from '@/lib/sale'
import { canvasToBlob, drawReceipt, receiptTitle } from '@/lib/receipt'
import { canShareFiles, copyBlob, downloadBlob, shareBlob } from '@/lib/share'
import { openPhotos } from '@/lib/photoViewer'

// ════════════════════════════════════════════════════════════════════
//  ขายปู ขั้น 2–3 (ข้อ 4.14): ลูกค้า + ราคา/กก. (แบ่งรายตัว แก้ทีละตัวได้) → จองไว้ก่อน / ขายแล้ว → ใบเสร็จมีรูปปูทุกตัว
//  เปิดได้ 3 แบบ: draft ใหม่ (จากผังกล่อง) · draft.editSaleId (เลือกปูใหม่ให้ใบจองเดิม) · saleId (เปิดใบเดิม → หน้าใบเสร็จ)
//  ⚠ ปูจากล็อตที่ยังไม่ใส่ราคา → เตือน + ใส่ราคาล็อตได้ตรงนี้ (ไม่บังคับ ไม่ขวางการขาย)
// ════════════════════════════════════════════════════════════════════

export type SaleDraft = { systemId: number; lines: SaleLine[]; editSaleId?: number | null }

const visible = defineModel<boolean>('visible', { required: true })
const props = defineProps<{ draft?: SaleDraft | null; saleId?: number | null }>()
/** changed = ข้อมูลฟาร์มเปลี่ยน (รีเฟรชผัง) · saved = บันทึกใบแล้ว (ออกจากโหมดขาย) · repick = เลือกปูบนผังใหม่ให้ใบจองนี้ */
const emit = defineEmits<{ changed: []; saved: [sale: SaleDetail]; repick: [sale: SaleDetail] }>()

const auth = useAuthStore()
const toast = useToast()
const confirm = useConfirm()

type Prefs = { salePrices?: Partial<Record<CrabType, number>>; receiptName?: string }
const prefs = computed(() => (auth.me?.uiPrefs ?? {}) as Prefs)

const step = ref<'form' | 'receipt'>('form')
const loading = ref(false)
const busy = ref<string | null>(null)
const sale = ref<SaleDetail | null>(null)
const systemId = ref(0)
const lines = ref<SaleLine[]>([])
const perKg = ref<Partial<Record<CrabType, number | null>>>({})
const customerId = ref<number | null>(null)
const customer = ref<{ name: string; phone: string | null } | null>(null)
const soldAt = ref<Date | null>(null)
const pickTime = ref(false)
const note = ref('')
const lotCost = ref<Record<number, number | null>>({})

function adopt(s: SaleDetail) {
  sale.value = s
  systemId.value = s.system.id
  customerId.value = s.customer?.id ?? null
  customer.value = s.customer
  note.value = s.note ?? ''
  soldAt.value = s.soldAt ? new Date(s.soldAt) : null
  lines.value = s.items.map((i) => ({
    crabId: i.crabId,
    name: i.name,
    place: i.place,
    type: i.type,
    weightG: i.weightG,
    pct: i.pct,
    photoUrl: i.photoUrl,
    lot: i.lot,
    price: i.price,
    manual: i.pricePerKg == null,
  }))
  const pk: Partial<Record<CrabType, number | null>> = { ...(prefs.value.salePrices ?? {}) }
  for (const i of s.items) if (i.pricePerKg != null) pk[i.type] = i.pricePerKg
  perKg.value = pk
}

watch(visible, async (v) => {
  if (!v) {
    dropImage()
    return
  }
  step.value = 'form'
  sale.value = null
  pickTime.value = false
  soldAt.value = null
  lotCost.value = {}
  busy.value = null
  editingName.value = false
  try {
    if (props.saleId) {
      loading.value = true
      adopt(await api.sales.get(props.saleId))
      step.value = 'receipt'
    } else if (props.draft) {
      systemId.value = props.draft.systemId
      if (props.draft.editSaleId) {
        loading.value = true
        adopt(await api.sales.get(props.draft.editSaleId))
        const keep = new Map(lines.value.map((l) => [l.crabId, l]))
        lines.value = props.draft.lines.map((l) => keep.get(l.crabId) ?? { ...l, manual: false, price: priceOf(l.weightG, perKg.value[l.type]) })
      } else {
        customerId.value = null
        customer.value = null
        note.value = ''
        perKg.value = { ...(prefs.value.salePrices ?? {}) }
        lines.value = repriceLines(
          props.draft.lines.map((l) => ({ ...l, manual: false })),
          perKg.value,
        )
      }
    }
  } catch (e) {
    toast.add({ severity: 'error', summary: errorMessage(e), life: 4000 })
    visible.value = false
  } finally {
    loading.value = false
  }
})

// ── ฟอร์ม ──
const types = computed(() => CRAB_TYPES.filter((t) => lines.value.some((l) => l.type === t.value)))
const total = computed(() => totalOf(lines.value))
const weight = computed(() => weightOf(lines.value))
const missingPrice = computed(() => lines.value.filter((l) => l.price == null).length)
const costMissing = computed(() => {
  const m = new Map<number, { lotId: number; receivedAt: string; n: number }>()
  for (const l of lines.value) {
    if (!l.lot.costMissing) continue
    const cur = m.get(l.lot.id) ?? { lotId: l.lot.id, receivedAt: l.lot.receivedAt, n: 0 }
    cur.n++
    m.set(l.lot.id, cur)
  }
  return [...m.values()]
})
const costMissingCount = computed(() => costMissing.value.reduce((s, x) => s + x.n, 0))
const isNew = computed(() => !sale.value)
const status = computed(() => sale.value?.status ?? null)

function onPerKg(t: CrabType, v: number | null) {
  perKg.value = { ...perKg.value, [t]: v }
  lines.value = repriceLines(lines.value, perKg.value)
}
function setPrice(l: SaleLine, v: number | null) {
  l.price = v
  l.manual = true
}
function resetPrice(l: SaleLine) {
  l.manual = false
  l.price = priceOf(l.weightG, perKg.value[l.type])
}
function removeLine(crabId: number) {
  lines.value = lines.value.filter((l) => l.crabId !== crabId)
}
function viewPhoto(i: number) {
  const withPhoto = lines.value.filter((l) => l.photoUrl)
  const idx = withPhoto.findIndex((l) => l.crabId === lines.value[i].crabId)
  openPhotos(
    withPhoto.map((l) => ({ url: l.photoUrl!, title: l.place && l.place !== l.name ? `${l.name} · ${l.place}` : l.name, subtitle: facts(l) })),
    Math.max(0, idx),
  )
}
const facts = (l: { type: CrabType; weightG: number | null; pct: number | null }) =>
  [crabTypeOf(l.type).label, l.weightG != null ? fmtWeight(l.weightG, auth.weightUnit) : null, pctLabel(l.type) && l.pct != null ? `${pctLabel(l.type)} ${l.pct}%` : null]
    .filter(Boolean)
    .join(' · ')

const itemsInput = () =>
  lines.value.map((l) => ({ crabId: l.crabId, price: l.price ?? 0, pricePerKg: l.manual ? null : (perKg.value[l.type] ?? null) }))

function rememberPrices() {
  const p = { ...(prefs.value.salePrices ?? {}) }
  let changed = false
  for (const t of types.value) {
    const v = perKg.value[t.value]
    if (v && v > 0 && p[t.value] !== v) {
      p[t.value] = v
      changed = true
    }
  }
  if (changed) auth.savePrefs({ salePrices: p })
}

async function save(kind: 'RESERVED' | 'DONE' | 'SAVE') {
  if (missingPrice.value || !lines.value.length) return
  busy.value = kind
  try {
    let s: SaleDetail
    const at = soldAt.value ? soldAt.value.toISOString() : undefined
    if (sale.value) {
      s = await api.sales.update(sale.value.id, {
        customerId: customerId.value,
        note: note.value.trim() || null,
        items: itemsInput(),
        ...(sale.value.status === 'DONE' && at ? { soldAt: at } : {}),
      })
      if (kind === 'DONE' && s.status === 'RESERVED') s = await api.sales.done(s.id, at)
    } else {
      s = await api.sales.create({
        systemId: systemId.value,
        status: kind === 'RESERVED' ? 'RESERVED' : 'DONE',
        customerId: customerId.value,
        soldAt: kind === 'DONE' ? at : undefined,
        note: note.value.trim() || null,
        items: itemsInput(),
      })
    }
    rememberPrices()
    adopt(s)
    step.value = 'receipt'
    emit('changed')
    emit('saved', s)
    toast.add({
      severity: 'success',
      summary: kind === 'RESERVED' ? `จองไว้ให้${s.customer?.name ?? ''}แล้ว` : kind === 'DONE' ? `ขายแล้ว ${s.items.length} ตัว ${fmtBaht(s.total)}` : 'บันทึกแล้ว',
      life: 3000,
    })
  } catch (e) {
    toast.add({ severity: 'error', summary: errorMessage(e), life: 5000 })
  } finally {
    busy.value = null
  }
}

async function saveLotCost(lotId: number) {
  const v = lotCost.value[lotId]
  if (v == null) return
  busy.value = `lot${lotId}`
  try {
    await api.lots.update(lotId, { totalCost: v })
    lines.value = lines.value.map((l) => (l.lot.id === lotId ? { ...l, lot: { ...l.lot, costMissing: false } } : l))
    toast.add({ severity: 'success', summary: 'ใส่ราคาล็อตแล้ว — แบ่งต้นทุนให้ปูทุกตัวในล็อตแล้ว', life: 3000 })
    emit('changed')
  } catch (e) {
    toast.add({ severity: 'error', summary: errorMessage(e), life: 4000 })
  } finally {
    busy.value = null
  }
}

// ── ใบเสร็จ ──
const shopName = computed(() => prefs.value.receiptName || auth.me?.name || 'ฟาร์มปู')
const editingName = ref(false)
const nameDraft = ref('')
function saveName() {
  const n = nameDraft.value.trim()
  if (n) auth.savePrefs({ receiptName: n })
  editingName.value = false
}

const imgUrl = ref<string | null>(null)
const rendering = ref(false)
let blob: Blob | null = null
function dropImage() {
  if (imgUrl.value) URL.revokeObjectURL(imgUrl.value)
  imgUrl.value = null
  blob = null
}
onBeforeUnmount(dropImage)

async function render() {
  const s = sale.value
  if (!s) return
  rendering.value = true
  try {
    const canvas = await drawReceipt({
      shopName: shopName.value,
      status: s.status,
      no: s.no,
      date: fmtDayLong(s.soldAt ?? s.reservedAt ?? s.createdAt),
      customer: s.customer ? { name: s.customer.name, phone: s.customer.phone } : null,
      items: s.items.map((i) => ({ name: i.name, place: i.place, type: i.type, weightG: i.weightG, pct: i.pct, photoUrl: i.photoUrl, price: i.price, pricePerKg: i.pricePerKg })),
      total: s.total,
      note: s.note,
      weightUnit: auth.weightUnit,
    })
    const b = await canvasToBlob(canvas)
    dropImage()
    blob = b
    imgUrl.value = URL.createObjectURL(b)
  } catch {
    toast.add({ severity: 'error', summary: 'สร้างรูปใบเสร็จไม่สำเร็จ', life: 4000 })
  } finally {
    rendering.value = false
  }
}
watch([step, sale, shopName, () => auth.weightUnit], () => {
  if (visible.value && step.value === 'receipt') void render()
})

const fileName = computed(() => `${receiptTitle(status.value ?? 'DONE')}-${sale.value?.no ?? ''}.png`)
const canShare = canShareFiles()
const canCopy = typeof ClipboardItem !== 'undefined' && !!navigator.clipboard?.write
async function share() {
  if (!blob) return
  if (!(await shareBlob(blob, receiptTitle(status.value ?? 'DONE'), fileName.value))) downloadBlob(blob, fileName.value)
}
async function copy() {
  if (!blob) return
  const ok = await copyBlob(blob)
  toast.add(ok ? { severity: 'success', summary: 'คัดลอกรูปแล้ว — วางในแชทได้เลย', life: 2500 } : { severity: 'warn', summary: 'เครื่องนี้คัดลอกรูปไม่ได้ — กดดาวน์โหลดแทน', life: 4000 })
}
function download() {
  if (blob) downloadBlob(blob, fileName.value)
}

async function markDone() {
  if (!sale.value) return
  busy.value = 'done'
  try {
    adopt(await api.sales.done(sale.value.id))
    emit('changed')
    toast.add({ severity: 'success', summary: `ขายแล้ว ${fmtBaht(sale.value!.total)} — ลงบัญชีให้แล้ว`, life: 3000 })
  } catch (e) {
    toast.add({ severity: 'error', summary: errorMessage(e), life: 5000 })
  } finally {
    busy.value = null
  }
}

function cancelSale() {
  const s = sale.value
  if (!s) return
  const reserved = s.status === 'RESERVED'
  confirm.require({
    header: reserved ? 'ยกเลิกการจองนี้?' : 'ยกเลิกการขายนี้?',
    message: reserved ? `ปู ${s.items.length} ตัวจะว่าง ขายให้คนอื่นได้` : `ปู ${s.items.length} ตัวจะกลับเข้ากล่องเดิม และรายรับ ${fmtBaht(s.total)} จะหายจากบัญชี`,
    acceptLabel: reserved ? 'ยกเลิกการจอง' : 'ยกเลิกการขาย',
    rejectLabel: 'ไม่',
    acceptProps: { severity: 'danger' },
    accept: async () => {
      busy.value = 'cancel'
      try {
        adopt(await api.sales.cancel(s.id))
        emit('changed')
        toast.add({ severity: 'success', summary: reserved ? 'ยกเลิกการจองแล้ว' : 'ยกเลิกการขายแล้ว — ปูกลับเข้ากล่องเดิม', life: 3000 })
      } catch (e) {
        toast.add({ severity: 'error', summary: errorMessage(e), life: 5000 })
      } finally {
        busy.value = null
      }
    },
  })
}

function repick() {
  if (!sale.value) return
  emit('repick', sale.value)
  visible.value = false
}

const header = computed(() => {
  if (step.value === 'receipt' && sale.value) return `${receiptTitle(sale.value.status)} ใบที่ ${sale.value.no}`
  return sale.value ? `แก้ใบที่ ${sale.value.no}` : 'ขายปู'
})
const now = () => new Date()
</script>

<template>
  <Dialog
    v-model:visible="visible"
    modal
    :header="header"
    :style="{ width: '44rem' }"
    :breakpoints="{ '760px': '100vw' }"
    :dismissable-mask="step === 'receipt'"
    class="fd-sale-dlg"
  >
    <div v-if="loading" class="flex justify-center py-10"><ProgressSpinner style="width: 2.5rem; height: 2.5rem" /></div>

    <!-- ── ขั้น 2: ลูกค้า + ราคา ── -->
    <div v-else-if="step === 'form'" class="flex flex-col gap-4">
      <section class="flex flex-col gap-2">
        <span class="fd-label">ลูกค้า <span class="fd-hint">— จองต้องเลือก · ขายหน้าฟาร์มไม่ใส่ก็ได้</span></span>
        <SelectOrCreate v-model="customerId" type="CUSTOMER" placeholder="เลือกลูกค้า หรือกด + เพิ่มใหม่" @change="(c) => (customer = c)" />
      </section>

      <section v-if="types.length" class="flex flex-col gap-2">
        <span class="fd-label">ราคาต่อกิโล</span>
        <div class="fd-perkg">
          <label v-for="t in types" :key="t.value" class="fd-perkg-row">
            <span class="fd-perkg-type"><i :style="{ background: t.color }" />{{ t.label }}</span>
            <InputNumber
              :model-value="perKg[t.value] ?? null"
              :min="0"
              :max="100000"
              :use-grouping="false"
              inputmode="numeric"
              placeholder="เช่น 650"
              input-class="fd-perkg-input"
              :aria-label="`ราคา${t.label}ต่อกิโล`"
              @update:model-value="(v: number | null) => onPerKg(t.value, v)"
              @input="(e) => onPerKg(t.value, inputNum(e.value))"
            />
            <span class="text-muted-color">บาท/กก.</span>
          </label>
        </div>
        <span class="fd-hint">ระบบคิดราคาแต่ละตัวจากน้ำหนักให้ — แก้ทีละตัวได้</span>
      </section>

      <section class="flex flex-col gap-2">
        <span class="fd-label">ปูในใบนี้ ({{ lines.length }} ตัว)</span>
        <ul class="fd-lines">
          <li v-for="(l, i) in lines" :key="l.crabId" class="fd-line" :class="{ 'no-price': l.price == null }">
            <button type="button" class="fd-line-photo" :disabled="!l.photoUrl" :aria-label="`ดูรูป ${l.name}`" @click="viewPhoto(i)">
              <img v-if="l.photoUrl" :src="l.photoUrl" alt="" />
              <span v-else aria-hidden="true">🦀</span>
            </button>
            <div class="fd-line-text">
              <div class="font-medium truncate">
                {{ l.name }}<span v-if="l.place && l.place !== l.name" class="text-muted-color font-normal"> · {{ l.place }}</span>
              </div>
              <div class="text-sm text-muted-color">{{ facts(l) }}</div>
              <div v-if="l.weightG == null" class="text-sm fd-warn-text">ไม่มีน้ำหนัก — ใส่ราคาเอง</div>
              <button v-else-if="l.manual && perKg[l.type]" type="button" class="fd-link text-sm" @click="resetPrice(l)">คิดตามน้ำหนัก</button>
            </div>
            <InputNumber
              :model-value="l.price"
              :min="0"
              :max="1000000"
              :use-grouping="false"
              inputmode="numeric"
              prefix="฿"
              placeholder="ราคา"
              input-class="fd-line-price"
              :aria-label="`ราคา ${l.name}`"
              @update:model-value="(v: number | null) => setPrice(l, v)"
              @input="(e) => setPrice(l, inputNum(e.value))"
            />
            <Button icon="pi pi-times" text rounded severity="secondary" :aria-label="`เอา ${l.name} ออก`" @click="removeLine(l.crabId)" />
          </li>
        </ul>
        <div v-if="!lines.length" class="text-muted-color">ไม่มีปูในใบนี้แล้ว</div>
        <Button v-if="sale?.status === 'RESERVED'" label="เลือกปูบนผังใหม่" icon="pi pi-th-large" severity="secondary" text class="self-start" @click="repick" />
      </section>

      <!-- ⚠ ปูไม่มีต้นทุน (ข้อ 4.14.3) -->
      <section v-if="costMissing.length" class="fd-costwarn">
        <div class="flex items-start gap-2">
          <i class="pi pi-exclamation-triangle mt-1" />
          <span>ปู {{ costMissingCount }} ตัวยังไม่มีต้นทุน กำไรจะไม่ถูกต้อง — ใส่ราคาล็อตตรงนี้ได้เลย (ไม่ใส่ก็ขายได้)</span>
        </div>
        <div v-for="c in costMissing" :key="c.lotId" class="fd-costrow">
          <span class="fd-costrow-text">ล็อต{{ fmtDayLong(c.receivedAt) }} <span class="text-muted-color">({{ c.n }} ตัวในใบนี้)</span></span>
          <InputNumber v-model="lotCost[c.lotId]" :min="0" :use-grouping="false" inputmode="numeric" prefix="฿" placeholder="ราคาทั้งล็อต" input-class="fd-cost-input" aria-label="ราคาทั้งล็อต" @input="(e) => (lotCost[c.lotId] = inputNum(e.value))" />
          <Button label="ใส่ราคา" size="small" severity="warn" :disabled="lotCost[c.lotId] == null" :loading="busy === `lot${c.lotId}`" @click="saveLotCost(c.lotId)" />
        </div>
      </section>

      <section class="flex flex-col gap-2">
        <div v-if="!sale || sale.status === 'DONE'" class="fd-when">
          <i class="pi pi-clock" />
          <template v-if="!pickTime">
            <span class="flex-1">{{ sale ? 'ขายเมื่อ' : 'ถ้ากด "ขายแล้ว" ลงวันที่' }} {{ soldAt ? `${relDay(soldAt) === 'วันนี้' ? 'วันนี้' : fmtDayLong(soldAt)} ${fmtTime(soldAt)}` : `วันนี้ ${fmtTime(now())}` }}</span>
            <button type="button" class="fd-link" @click="pickTime = true">{{ sale ? 'เปลี่ยน' : 'ไม่ใช่วันนี้?' }}</button>
          </template>
          <DatePicker v-else v-model="soldAt" :max-date="now()" show-time hour-format="24" date-format="d/m/yy" show-icon class="flex-1" placeholder="วันเวลาที่ขาย" />
        </div>
        <InputText v-model="note" maxlength="500" placeholder="หมายเหตุ เช่น มารับวันเสาร์ (ไม่ใส่ก็ได้)" />
      </section>

      <div class="fd-total">
        <span>{{ lines.length }} ตัว<template v-if="weight"> · {{ fmtKg(weight) }}</template></span>
        <b>{{ fmtBaht(total) }}</b>
      </div>
      <div v-if="missingPrice" class="fd-warn-text text-sm">ยังไม่มีราคา {{ missingPrice }} ตัว — ใส่ราคา/กก. หรือใส่ราคาตัวนั้นเอง</div>
    </div>

    <!-- ── ขั้น 3: ใบเสร็จ ── -->
    <div v-else-if="sale" class="flex flex-col gap-3">
      <div class="flex flex-wrap items-center gap-2">
        <Tag :value="SALE_STATUS[sale.status].label" :severity="SALE_STATUS[sale.status].severity" />
        <span class="font-medium">{{ sale.customer?.name ?? 'ลูกค้าหน้าฟาร์ม' }}</span>
        <span class="text-muted-color">· {{ sale.items.length }} ตัว · {{ fmtBaht(sale.total) }}</span>
      </div>

      <div class="fd-receipt">
        <div v-if="rendering && !imgUrl" class="flex justify-center py-10"><ProgressSpinner style="width: 2.5rem; height: 2.5rem" /></div>
        <img v-if="imgUrl" :src="imgUrl" :alt="header" />
      </div>

      <div class="fd-share">
        <Button v-if="canShare" label="ส่งให้ลูกค้า" icon="pi pi-send" :disabled="!imgUrl" @click="share" />
        <Button v-if="canCopy" label="คัดลอกรูป" icon="pi pi-copy" :severity="canShare ? 'secondary' : undefined" :outlined="canShare" :disabled="!imgUrl" @click="copy" />
        <Button label="ดาวน์โหลด" icon="pi pi-download" severity="secondary" outlined :disabled="!imgUrl" @click="download" />
      </div>

      <div class="text-sm text-muted-color flex flex-wrap items-center gap-2">
        <template v-if="!editingName">
          ชื่อบนใบ: <b class="text-color">{{ shopName }}</b>
          <button type="button" class="fd-link" @click="(nameDraft = shopName), (editingName = true)">เปลี่ยน</button>
        </template>
        <form v-else class="flex gap-2 w-full" @submit.prevent="saveName">
          <InputText v-model="nameDraft" maxlength="40" class="flex-1" aria-label="ชื่อร้านบนใบเสร็จ" autofocus />
          <Button type="submit" label="บันทึก" size="small" />
        </form>
      </div>
    </div>

    <template #footer>
      <template v-if="step === 'form' && !loading">
        <Button label="ยกเลิก" severity="secondary" text :disabled="!!busy" @click="sale ? (step = 'receipt') : (visible = false)" />
        <template v-if="isNew">
          <Button
            label="จองไว้ก่อน"
            icon="pi pi-bookmark"
            severity="secondary"
            outlined
            :disabled="!customerId || !!missingPrice || !lines.length"
            :loading="busy === 'RESERVED'"
            v-tooltip.top="!customerId ? 'เลือกลูกค้าก่อน' : undefined"
            @click="save('RESERVED')"
          />
          <Button label="ขายแล้ว" icon="pi pi-check" :disabled="!!missingPrice || !lines.length" :loading="busy === 'DONE'" @click="save('DONE')" />
        </template>
        <template v-else>
          <Button label="บันทึก" icon="pi pi-save" :severity="status === 'RESERVED' ? 'secondary' : undefined" :outlined="status === 'RESERVED'" :disabled="!!missingPrice || !lines.length || (status === 'RESERVED' && !customerId)" :loading="busy === 'SAVE'" @click="save('SAVE')" />
          <Button v-if="status === 'RESERVED'" label="ขายแล้ว" icon="pi pi-check" :disabled="!!missingPrice || !lines.length || !customerId" :loading="busy === 'DONE'" @click="save('DONE')" />
        </template>
      </template>
      <template v-else-if="step === 'receipt' && sale">
        <Button v-if="sale.status !== 'CANCELLED'" :label="sale.status === 'RESERVED' ? 'ยกเลิกการจอง' : 'ยกเลิกการขาย'" severity="danger" text class="mr-auto" :loading="busy === 'cancel'" @click="cancelSale" />
        <Button v-if="sale.status !== 'CANCELLED'" label="แก้ไข" icon="pi pi-pencil" severity="secondary" text @click="step = 'form'" />
        <Button v-if="sale.status === 'RESERVED'" label="ขายแล้ว" icon="pi pi-check" :loading="busy === 'done'" @click="markDone" />
        <Button v-else label="เสร็จ" icon="pi pi-check" @click="visible = false" />
      </template>
    </template>
  </Dialog>
</template>

<style scoped lang="scss">
.fd-label {
  font-weight: 600;
  font-size: 1.05rem;
}
.fd-hint {
  font-weight: 400;
  font-size: 0.88rem;
  color: var(--text-color-secondary);
}
.fd-perkg {
  display: flex;
  flex-direction: column;
  gap: 0.45rem;
}
.fd-perkg-row {
  display: flex;
  align-items: center;
  gap: 0.6rem;
}
.fd-perkg-type {
  display: inline-flex;
  align-items: center;
  gap: 0.4rem;
  min-width: 5rem;

  i {
    width: 0.7rem;
    height: 0.7rem;
    border-radius: 999px;
  }
}
:deep(.fd-perkg-input) {
  width: 7.5rem;
  font-size: 1.2rem;
  text-align: center;
}
.fd-lines {
  list-style: none;
  margin: 0;
  padding: 0;
  display: flex;
  flex-direction: column;
  gap: 0.45rem;
}
.fd-line {
  display: grid;
  grid-template-columns: auto minmax(0, 1fr) auto auto;
  align-items: center;
  gap: 0.6rem;
  padding: 0.45rem 0.4rem 0.45rem 0.45rem;
  border-radius: 0.9rem;
  border: 1px solid var(--surface-border);

  &.no-price {
    border-color: #f59e0b;
  }
}
.fd-line-photo {
  width: 3.4rem;
  height: 3.4rem;
  border-radius: 0.7rem;
  overflow: hidden;
  border: 0;
  padding: 0;
  display: grid;
  place-items: center;
  background: var(--surface-hover);
  font-size: 1.5rem;
  cursor: pointer;

  &:disabled {
    cursor: default;
  }
  img {
    width: 100%;
    height: 100%;
    object-fit: cover;
  }
}
.fd-line-text {
  min-width: 0;
}
:deep(.fd-line-price) {
  width: 6.5rem;
  font-size: 1.1rem;
  font-weight: 600;
  text-align: right;
}
.fd-warn-text {
  color: #b45309;
}
:global(.app-dark .fd-warn-text) {
  color: #fcd34d;
}
.fd-costwarn {
  display: flex;
  flex-direction: column;
  gap: 0.6rem;
  padding: 0.8rem;
  border-radius: 0.9rem;
  background: color-mix(in srgb, #f59e0b 14%, transparent);

  .pi {
    color: #f59e0b;
  }
}
.fd-costrow {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 0.5rem;
}
:deep(.fd-cost-input) {
  width: 8rem;
}
.fd-costrow-text {
  flex: 1 1 14rem;
  min-width: 0;
}
.fd-when {
  display: flex;
  align-items: center;
  gap: 0.6rem;
  .pi {
    color: var(--p-primary-color);
  }
}
.fd-total {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 1rem;
  padding: 0.8rem 1rem;
  border-radius: 1rem;
  background: color-mix(in srgb, var(--p-primary-500) 12%, var(--surface-card));
  font-size: 1.05rem;

  b {
    font-size: 1.6rem;
    color: var(--p-primary-color);
  }
}
.fd-receipt {
  max-height: 58vh;
  overflow-y: auto;
  border-radius: 0.9rem;
  border: 1px solid var(--surface-border);
  background: #fff;

  img {
    display: block;
    width: 100%;
  }
}
.fd-share {
  display: flex;
  flex-wrap: wrap;
  gap: 0.5rem;

  :deep(.p-button) {
    flex: 1 1 9rem;
    min-height: 3rem;
  }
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
@media (max-width: 480px) {
  .fd-line {
    grid-template-columns: auto minmax(0, 1fr) auto;
    grid-template-areas: 'photo text close' 'photo price close';
  }
  .fd-line-photo {
    grid-area: photo;
  }
  .fd-line-text {
    grid-area: text;
  }
  .fd-line :deep(.p-inputnumber) {
    grid-area: price;
    justify-self: start;
  }
  .fd-line > :last-child {
    grid-area: close;
  }
}
</style>
