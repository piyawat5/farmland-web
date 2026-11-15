<script setup lang="ts">
import { computed, onMounted, ref, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { useToast } from 'primevue/usetoast'
import { api, errorMessage } from '@/api'
import type { LedgerGroup, LedgerRow, LotProfit, SaleDetail, SaleRow } from '@/api/types'
import EntryDialog from '@/components/ledger/EntryDialog.vue'
import ElectricDialog from '@/components/ledger/ElectricDialog.vue'
import SaleDialog from '@/components/sale/SaleDialog.vue'
import { fmtDayLong } from '@/lib/date'
import { fmtBaht, inputNum } from '@/lib/format'
import { CATEGORY_META, GROUP_META, SOURCE_NOTE, exportLedgerExcel, monthLabel, monthRange, summarize, ymdOf } from '@/lib/ledger'
import { addMonths, monthKey } from '@/lib/profit'
import { SALE_STATUS, fmtKg } from '@/lib/sale'

// ════════════════════════════════════════════════════════════════════
//  บัญชี (ข้อ 4.15–4.16) — คำง่ายแทนศัพท์บัญชี · ระบบลงให้เกือบหมด (ซื้อปู · ซื้ออาหาร · ขายปู · ค่าไฟจากตัวช่วย)
//  แท็บ: รายเดือน (กำไร + รายการ) · กำไรรายล็อต · การขาย (ใบจอง + ใบที่ขาย)
// ════════════════════════════════════════════════════════════════════

const route = useRoute()
const router = useRouter()
const toast = useToast()

const month = ref(monthKey(new Date()))
const thisMonth = monthKey(new Date())
const tab = ref<'month' | 'lots' | 'sales'>('month')
const loading = ref(false)
const rows = ref<LedgerRow[]>([])
const sales = ref<SaleRow[]>([])
const lots = ref<LotProfit[]>([])

async function load() {
  loading.value = true
  try {
    const r = monthRange(month.value)
    const [a, b, c] = await Promise.all([api.ledger.list(r), api.sales.list(r), api.ledger.lots()])
    rows.value = a
    sales.value = b
    lots.value = c
  } catch (e) {
    toast.add({ severity: 'error', summary: errorMessage(e), life: 4000 })
  } finally {
    loading.value = false
  }
}
onMounted(() => {
  const t = route.query.tab
  if (t === 'lots' || t === 'sales') tab.value = t
  if (route.query.action === 'electric') electricOpen.value = true
  if (t || route.query.action) router.replace({ query: {} })
  void load()
})
watch(month, load)

const sum = computed(() => summarize(rows.value))
const groups = computed(() =>
  (['INCOME', 'DIRECT', 'INDIRECT'] as LedgerGroup[]).map((g) => {
    const cats = sum.value.byCat.filter((c) => c.group === g)
    return { g, total: cats.reduce((s, c) => s + c.amount, 0), cats }
  }),
)
const maxCat = computed(() => Math.max(1, ...sum.value.byCat.map((c) => c.amount)))
const byDay = computed(() => {
  const m = new Map<string, LedgerRow[]>()
  for (const r of rows.value) {
    const k = ymdOf(new Date(r.at))
    m.set(k, [...(m.get(k) ?? []), r])
  }
  return [...m.entries()].map(([day, list]) => ({ day, list }))
})
const reserved = computed(() => sales.value.filter((s) => s.status === 'RESERVED'))
const monthSales = computed(() => sales.value.filter((s) => s.status !== 'RESERVED'))
const multiSystem = computed(() => new Set(lots.value.map((l) => l.systemId)).size > 1)
const finishedLots = computed(() => lots.value.filter((l) => l.finished && !l.costMissing))

// ── รายการ ──
const entryOpen = ref(false)
const entryRow = ref<LedgerRow | null>(null)
const entryIncome = ref(false)
const electricOpen = ref(false)
function newEntry(income = false) {
  entryRow.value = null
  entryIncome.value = income
  entryOpen.value = true
}
function openRow(r: LedgerRow) {
  if (r.source === 'SALE') return openSale(r.refId)
  if (r.source === 'LOT') return router.push({ path: '/crabs', query: { action: 'lots', lot: r.refId } })
  if (r.source === 'FEED') return router.push('/feed')
  entryRow.value = r
  entryOpen.value = true
}

// ── ใบขาย ──
const saleOpen = ref(false)
const saleId = ref<number | null>(null)
function openSale(id: number) {
  saleId.value = id
  saleOpen.value = true
}
function onRepick(s: SaleDetail) {
  router.push({ path: '/crabs', query: { sale: s.id } })
}

// ── ใส่ราคาล็อตตรงนี้ ──
const lotCost = ref<Record<number, number | null>>({})
const savingLot = ref<number | null>(null)
async function saveLotCost(lotId: number) {
  const v = lotCost.value[lotId]
  if (v == null) return
  savingLot.value = lotId
  try {
    await api.lots.update(lotId, { totalCost: v })
    toast.add({ severity: 'success', summary: 'ใส่ราคาล็อตแล้ว', life: 2500 })
    await load()
  } catch (e) {
    toast.add({ severity: 'error', summary: errorMessage(e), life: 4000 })
  } finally {
    savingLot.value = null
  }
}

// ── Excel ──
const excelOpen = ref(false)
const excelRange = ref<'month' | 'year' | 'custom'>('month')
const excelDates = ref<Date[] | null>(null)
const exporting = ref(false)
async function doExport() {
  let from: string
  let to: string
  let title: string
  if (excelRange.value === 'month') {
    ;({ from, to } = monthRange(month.value))
    title = `บัญชีฟาร์ม เดือน${monthLabel(month.value)}`
  } else if (excelRange.value === 'year') {
    const y = Number(month.value.slice(0, 4))
    from = `${y}-01-01`
    to = `${y}-12-31`
    title = `บัญชีฟาร์ม ปี ${y + 543}`
  } else {
    const [a, b] = excelDates.value ?? []
    if (!a) return
    from = ymdOf(a)
    to = ymdOf(b ?? a)
    title = `บัญชีฟาร์ม ${fmtDayLong(a)} – ${fmtDayLong(b ?? a)}`
  }
  exporting.value = true
  try {
    const list = await api.ledger.list({ from, to })
    await exportLedgerExcel({ title, fileName: `บัญชีฟาร์ม_${from}_${to}.xlsx`, rows: list, lots: lots.value })
    excelOpen.value = false
  } catch (e) {
    toast.add({ severity: 'error', summary: errorMessage(e), life: 4000 })
  } finally {
    exporting.value = false
  }
}

const sign = (r: LedgerRow) => (r.group === 'INCOME' ? '+' : '−')
const profitText = (n: number) => `${n < 0 ? '−' : ''}${fmtBaht(Math.abs(n))}`
const saleDate = (s: SaleRow) => s.soldAt ?? s.cancelledAt ?? s.reservedAt ?? s.createdAt
</script>

<template>
  <div class="flex flex-col gap-3">
    <!-- หัว -->
    <div class="card fd-section">
      <div class="fd-top">
        <div class="flex-1 min-w-0">
          <h1 class="page-title">บัญชี</h1>
          <p class="page-sub">ระบบลงให้เอง: ซื้อปู · ซื้ออาหาร · ขายปู · ค่าไฟ — ลงเองแค่ค่าใช้จ่ายอื่นๆ</p>
        </div>
        <div class="fd-top-actions">
          <Button label="ลงรายการ" icon="pi pi-plus" data-tour="ledger-add" @click="newEntry()" />
          <Button label="ค่าไฟ" icon="pi pi-bolt" severity="secondary" outlined @click="electricOpen = true" />
          <Button label="Excel" icon="pi pi-download" severity="secondary" outlined data-tour="ledger-excel" @click="excelOpen = true" />
        </div>
      </div>
      <div class="fd-month" data-tour="ledger-month">
        <Button icon="pi pi-chevron-left" text rounded aria-label="เดือนก่อน" @click="month = addMonths(month, -1)" />
        <span class="fd-month-label">{{ monthLabel(month) }}</span>
        <Button icon="pi pi-chevron-right" text rounded aria-label="เดือนถัดไป" :disabled="month >= thisMonth" @click="month = addMonths(month, 1)" />
        <Button v-if="month !== thisMonth" label="เดือนนี้" size="small" text @click="month = thisMonth" />
      </div>
    </div>

    <SelectButton
      v-model="tab"
      :options="[
        { v: 'month', l: 'รายเดือน' },
        { v: 'lots', l: 'กำไรรายล็อต' },
        { v: 'sales', l: `การขาย${reserved.length ? ` (จอง ${reserved.length})` : ''}` },
      ]"
      option-label="l"
      option-value="v"
      :allow-empty="false"
      class="fd-tabs"
      data-tour="ledger-tabs"
    />

    <div v-if="loading && !rows.length && !lots.length" class="flex justify-center py-10"><ProgressSpinner style="width: 2.5rem; height: 2.5rem" /></div>

    <!-- ── รายเดือน ── -->
    <template v-else-if="tab === 'month'">
      <div class="card fd-section">
        <div class="fd-profit" :class="sum.profit < 0 ? 'is-loss' : 'is-gain'">
          <span class="text-muted-color">กำไร{{ month === thisMonth ? 'เดือนนี้' : `เดือน${monthLabel(month)}` }}</span>
          <b>{{ profitText(sum.profit) }}</b>
        </div>
        <div class="fd-stats">
          <div class="fd-stat"><span>รายรับ</span><b class="is-in">{{ fmtBaht(sum.income) }}</b></div>
          <div class="fd-stat"><span>ต้นทุนปู</span><b>{{ fmtBaht(sum.direct) }}</b></div>
          <div class="fd-stat"><span>ค่าใช้จ่ายฟาร์ม</span><b>{{ fmtBaht(sum.indirect) }}</b></div>
        </div>
        <p class="m-0 text-sm text-muted-color">ซื้อปูนับในเดือนที่รับเข้า — อยากรู้ว่าปูชุดไหนได้กำไรจริง ดูแท็บ "กำไรรายล็อต"</p>
      </div>

      <div v-if="sum.byCat.length" class="card fd-section">
        <h2 class="fd-h">แยกตามหมวด</h2>
        <div v-for="g in groups.filter((x) => x.cats.length)" :key="g.g" class="fd-group">
          <div class="fd-group-head">
            <span class="font-semibold">{{ GROUP_META[g.g].label }}</span>
            <span class="font-semibold">{{ fmtBaht(g.total) }}</span>
          </div>
          <div v-for="c in g.cats" :key="c.cat" class="fd-cat-row">
            <span class="fd-cat-label"><span aria-hidden="true">{{ CATEGORY_META[c.cat].icon }}</span> {{ CATEGORY_META[c.cat].label }}</span>
            <span class="fd-cat-bar"><i :style="{ width: `${(c.amount / maxCat) * 100}%`, background: CATEGORY_META[c.cat].color }" /></span>
            <span class="fd-cat-amt">{{ fmtBaht(c.amount) }}</span>
          </div>
        </div>
      </div>

      <div class="card fd-section">
        <div class="fd-sec-head">
          <h2 class="fd-h">รายการ ({{ rows.length }})</h2>
          <Button label="ลงรายรับอื่นๆ" icon="pi pi-plus" size="small" text @click="newEntry(true)" />
        </div>
        <p v-if="!rows.length" class="m-0 text-muted-color">ยังไม่มีรายการเดือนนี้</p>
        <div v-for="d in byDay" :key="d.day" class="fd-day">
          <div class="fd-day-head">{{ fmtDayLong(d.day) }}</div>
          <button v-for="r in d.list" :key="r.key" type="button" class="fd-row" @click="openRow(r)">
            <span class="fd-row-icon" :style="{ background: `${CATEGORY_META[r.category].color}22` }" aria-hidden="true">{{ CATEGORY_META[r.category].icon }}</span>
            <span class="fd-row-text">
              <span class="font-medium">{{ r.title }}</span>
              <span v-if="r.detail || r.systemName" class="text-sm text-muted-color">{{ [r.detail, multiSystem ? r.systemName : null].filter(Boolean).join(' · ') }}</span>
              <span v-if="SOURCE_NOTE[r.source]" class="fd-auto">ลงให้อัตโนมัติ · {{ SOURCE_NOTE[r.source] }}</span>
            </span>
            <span class="fd-row-amt" :class="{ 'is-in': r.group === 'INCOME' }">{{ sign(r) }}{{ fmtBaht(r.amount) }}</span>
          </button>
        </div>
      </div>
    </template>

    <!-- ── กำไรรายล็อต ── -->
    <template v-else-if="tab === 'lots'">
      <div v-if="finishedLots.length" class="card fd-section fd-lots-sum">
        <span>ล็อตที่ขายหมดแล้ว {{ finishedLots.length }} ล็อต · กำไรรวม</span>
        <b :class="finishedLots.reduce((s, l) => s + l.profit, 0) < 0 ? 'is-loss' : 'is-gain'">{{ profitText(finishedLots.reduce((s, l) => s + l.profit, 0)) }}</b>
      </div>
      <p v-if="!lots.length" class="card m-0 text-muted-color">ยังไม่มีล็อตปู — รับปูเข้าที่หน้ากล่องปู</p>
      <div v-for="l in lots" :key="l.lotId" class="card fd-lot">
        <div class="fd-lot-head">
          <div class="min-w-0">
            <div class="font-semibold text-lg">ล็อต{{ fmtDayLong(l.receivedAt) }}</div>
            <div class="text-sm text-muted-color">{{ [l.seller ? `จาก${l.seller}` : null, multiSystem ? l.systemName : null].filter(Boolean).join(' · ') || ' ' }}</div>
          </div>
          <Tag v-if="l.costMissing" value="ยังไม่ใส่ราคา" severity="warn" />
          <Tag v-else-if="!l.finished" value="ยังขายไม่หมด" severity="secondary" />
          <Tag v-else :value="l.profit >= 0 ? 'กำไร ✓' : 'ขาดทุน'" :severity="l.profit >= 0 ? 'success' : 'danger'" />
        </div>
        <div class="fd-lot-chips">
          <span>ขายแล้ว {{ l.sold }}</span>
          <span v-if="l.reserved">จอง {{ l.reserved }}</span>
          <span v-if="l.alive - l.reserved > 0">ยังเลี้ยง {{ l.alive - l.reserved }}</span>
          <span v-if="l.dead">ตาย {{ l.dead }}</span>
          <span class="text-muted-color">จาก {{ l.crabs }} ตัว</span>
        </div>
        <div class="fd-lot-lines">
          <div><span>ขายได้</span><span class="is-in">{{ fmtBaht(l.revenue) }}</span></div>
          <div><span>ค่าปู (ราคาล็อต)</span><span>{{ l.cost != null ? `−${fmtBaht(l.cost)}` : '?' }}</span></div>
          <div><span>ค่าอาหาร + ค่าฟาร์ม <small class="text-muted-color">(ประมาณ)</small></span><span>−{{ fmtBaht(l.shared) }}</span></div>
          <div class="fd-lot-total">
            <span>{{ l.finished ? 'กำไร' : 'กำไรถึงวันนี้' }}</span>
            <!-- ยังขายไม่หมด = ตัวเลขชั่วคราว ไม่ทาสีแดง/เขียวให้ตกใจ -->
            <b :class="l.finished ? (l.profit < 0 ? 'is-loss' : 'is-gain') : 'is-pending'">{{ l.costMissing ? '?' : profitText(l.profit) }}</b>
          </div>
        </div>
        <div v-if="l.costMissing" class="fd-costrow">
          <span class="fd-costrow-text"><i class="pi pi-exclamation-triangle" /> ใส่ราคาล็อตก่อน กำไรถึงจะถูกต้อง</span>
          <InputNumber v-model="lotCost[l.lotId]" :min="0" :use-grouping="false" inputmode="numeric" prefix="฿" placeholder="ราคาทั้งล็อต" input-class="fd-cost-input" aria-label="ราคาทั้งล็อต" @input="(e) => (lotCost[l.lotId] = inputNum(e.value))" />
          <Button label="ใส่ราคา" size="small" severity="warn" :disabled="lotCost[l.lotId] == null" :loading="savingLot === l.lotId" @click="saveLotCost(l.lotId)" />
        </div>
        <p v-else-if="!l.finished" class="m-0 text-sm text-muted-color">ยังมีปูเหลือ — ตัวเลขจะดีขึ้นเมื่อขายตัวที่เหลือ</p>
      </div>
      <p v-if="lots.length" class="m-0 text-sm text-muted-color px-1">ค่าอาหาร + ค่าฟาร์ม แบ่งให้แต่ละล็อตตามจำนวนตัวและจำนวนวันที่ปูอยู่ในฟาร์ม (ปูอยู่นาน/ตัวเยอะ = ใช้อาหารและไฟมากกว่า)</p>
    </template>

    <!-- ── การขาย ── -->
    <template v-else>
      <div v-if="reserved.length" class="card fd-section">
        <h2 class="fd-h">🔖 จองไว้ ({{ reserved.length }})</h2>
        <button v-for="s in reserved" :key="s.id" type="button" class="fd-sale" @click="openSale(s.id)">
          <span class="fd-thumbs">
            <img v-for="(p, i) in s.photos.slice(0, 3)" :key="i" :src="p" alt="" />
            <span v-if="!s.photos.length" aria-hidden="true">🦀</span>
          </span>
          <span class="fd-row-text">
            <span class="font-medium">ใบที่ {{ s.no }} · {{ s.customer?.name ?? 'ลูกค้า' }}</span>
            <span class="text-sm text-muted-color">{{ s.count }} ตัว<template v-if="s.weightG"> · {{ fmtKg(s.weightG) }}</template> · จอง{{ fmtDayLong(s.reservedAt) }}</span>
          </span>
          <span class="fd-row-amt">{{ fmtBaht(s.total) }}</span>
        </button>
      </div>
      <div class="card fd-section">
        <div class="fd-sec-head">
          <h2 class="fd-h">ขายใน{{ month === thisMonth ? 'เดือนนี้' : `เดือน${monthLabel(month)}` }} ({{ monthSales.filter((s) => s.status === 'DONE').length }})</h2>
          <Button label="ขายปู" icon="pi pi-wallet" size="small" severity="success" @click="router.push({ path: '/crabs', query: { action: 'sell' } })" />
        </div>
        <p v-if="!monthSales.length" class="m-0 text-muted-color">ยังไม่มีการขายเดือนนี้ — ขายได้ที่หน้ากล่องปู ปุ่ม "ขายปู"</p>
        <button v-for="s in monthSales" :key="s.id" type="button" class="fd-sale" :class="{ 'is-cancel': s.status === 'CANCELLED' }" @click="openSale(s.id)">
          <span class="fd-thumbs">
            <img v-for="(p, i) in s.photos.slice(0, 3)" :key="i" :src="p" alt="" />
            <span v-if="!s.photos.length" aria-hidden="true">🦀</span>
          </span>
          <span class="fd-row-text">
            <span class="font-medium">ใบที่ {{ s.no }} · {{ s.customer?.name ?? 'ลูกค้าหน้าฟาร์ม' }}</span>
            <span class="text-sm text-muted-color">{{ s.count }} ตัว<template v-if="s.weightG"> · {{ fmtKg(s.weightG) }}</template> · {{ fmtDayLong(saleDate(s)) }}</span>
          </span>
          <span class="flex flex-col items-end gap-1">
            <span class="fd-row-amt" :class="{ 'is-in': s.status === 'DONE' }">{{ fmtBaht(s.total) }}</span>
            <Tag v-if="s.status !== 'DONE'" :value="SALE_STATUS[s.status].label" :severity="SALE_STATUS[s.status].severity" />
          </span>
        </button>
      </div>
    </template>

    <EntryDialog v-model:visible="entryOpen" :entry="entryRow" :income="entryIncome" @saved="load" />
    <ElectricDialog v-model:visible="electricOpen" @saved="load" />
    <SaleDialog v-model:visible="saleOpen" :sale-id="saleId" @changed="load" @repick="onRepick" />

    <Dialog v-model:visible="excelOpen" modal header="ดาวน์โหลด Excel" :style="{ width: '26rem' }" :breakpoints="{ '480px': '94vw' }">
      <div class="flex flex-col gap-3">
        <SelectButton
          v-model="excelRange"
          :options="[
            { v: 'month', l: 'เดือนนี้' },
            { v: 'year', l: 'ทั้งปี' },
            { v: 'custom', l: 'เลือกวัน' },
          ]"
          option-label="l"
          option-value="v"
          :allow-empty="false"
        />
        <p v-if="excelRange === 'month'" class="m-0">{{ monthLabel(month) }}</p>
        <p v-else-if="excelRange === 'year'" class="m-0">ปี {{ Number(month.slice(0, 4)) + 543 }}</p>
        <DatePicker v-else v-model="excelDates" selection-mode="range" :manual-input="false" date-format="d/m/yy" show-icon placeholder="เลือกวันเริ่ม – วันสุดท้าย" />
        <p class="m-0 text-sm text-muted-color">ในไฟล์มี 3 แผ่น: สรุป · รายการ · กำไรรายล็อต</p>
      </div>
      <template #footer>
        <Button label="ยกเลิก" severity="secondary" text @click="excelOpen = false" />
        <Button label="ดาวน์โหลด" icon="pi pi-download" :loading="exporting" :disabled="excelRange === 'custom' && !excelDates?.[0]" @click="doExport" />
      </template>
    </Dialog>
  </div>
</template>

<style scoped lang="scss">
.card {
  margin-bottom: 0;
}
.fd-section {
  display: flex;
  flex-direction: column;
  gap: 0.9rem;
}
.fd-top {
  display: flex;
  align-items: flex-start;
  gap: 0.75rem;
  flex-wrap: wrap;
}
.fd-top-actions {
  display: flex;
  flex-wrap: wrap;
  gap: 0.4rem;
}
.fd-month {
  display: flex;
  align-items: center;
  gap: 0.25rem;
}
.fd-month-label {
  min-width: 10rem;
  text-align: center;
  font-size: 1.15rem;
  font-weight: 600;
}
.fd-tabs {
  align-self: flex-start;
  max-width: 100%;
  overflow-x: auto;
}
.fd-sec-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 0.75rem;
  flex-wrap: wrap;
}
.fd-h {
  font-size: 1.2rem;
  font-weight: 600;
  margin: 0;
}
.is-in {
  color: #16a34a;
}
:global(.app-dark .is-in) {
  color: #4ade80;
}
.is-gain {
  color: #16a34a;
}
.is-loss {
  color: #dc2626;
}
:global(.app-dark .is-gain) {
  color: #4ade80;
}
:global(.app-dark .is-loss) {
  color: #f87171;
}
.fd-profit {
  display: flex;
  flex-direction: column;

  b {
    font-size: 2.4rem;
    line-height: 1.1;
  }
}
.fd-stats {
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  gap: 0.5rem;
}
.fd-stat {
  display: flex;
  flex-direction: column;
  gap: 0.15rem;
  padding: 0.7rem 0.8rem;
  border-radius: 0.9rem;
  background: var(--surface-hover);

  span {
    font-size: 0.85rem;
    color: var(--text-color-secondary);
  }
  b {
    font-size: 1.1rem;
  }
}
.fd-group {
  display: flex;
  flex-direction: column;
  gap: 0.4rem;
}
.fd-group-head {
  display: flex;
  justify-content: space-between;
  padding-bottom: 0.2rem;
  border-bottom: 1px solid var(--surface-border);
}
.fd-cat-row {
  display: grid;
  grid-template-columns: 8.5rem minmax(0, 1fr) auto;
  align-items: center;
  gap: 0.6rem;
}
.fd-cat-bar {
  height: 0.55rem;
  border-radius: 999px;
  background: var(--surface-hover);
  overflow: hidden;

  i {
    display: block;
    height: 100%;
    border-radius: 999px;
  }
}
.fd-cat-amt {
  font-variant-numeric: tabular-nums;
}
.fd-day {
  display: flex;
  flex-direction: column;
  gap: 0.35rem;
}
.fd-day-head {
  font-size: 0.9rem;
  color: var(--text-color-secondary);
  font-weight: 600;
}
.fd-row,
.fd-sale {
  display: flex;
  align-items: center;
  gap: 0.75rem;
  width: 100%;
  padding: 0.6rem 0.7rem;
  border-radius: 0.9rem;
  border: 1px solid var(--surface-border);
  background: var(--surface-card);
  color: inherit;
  font: inherit;
  text-align: left;
  cursor: pointer;

  &:hover {
    background: var(--surface-hover);
  }
  &.is-cancel {
    opacity: 0.55;
  }
}
.fd-row-icon {
  display: grid;
  place-items: center;
  width: 2.6rem;
  height: 2.6rem;
  border-radius: 999px;
  font-size: 1.25rem;
  flex-shrink: 0;
}
.fd-row-text {
  flex: 1;
  min-width: 0;
  display: flex;
  flex-direction: column;
}
.fd-auto {
  font-size: 0.78rem;
  color: var(--p-primary-color);
}
.fd-row-amt {
  font-weight: 600;
  font-size: 1.05rem;
  white-space: nowrap;
}
.fd-lots-sum {
  flex-direction: row;
  align-items: center;
  justify-content: space-between;
  flex-wrap: wrap;

  b {
    font-size: 1.5rem;
  }
}
.fd-lot {
  display: flex;
  flex-direction: column;
  gap: 0.7rem;
}
.fd-lot-head {
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: 0.75rem;

  :deep(.p-tag) {
    flex-shrink: 0;
    white-space: nowrap;
  }
}
.fd-costrow-text {
  flex: 1 1 100%;
}
.fd-lot-chips {
  display: flex;
  flex-wrap: wrap;
  gap: 0.35rem 0.9rem;
  font-size: 0.95rem;
}
.fd-lot-lines {
  display: flex;
  flex-direction: column;
  gap: 0.3rem;

  > div {
    display: flex;
    justify-content: space-between;
    gap: 1rem;
  }
}
.is-pending {
  color: var(--text-color-secondary);
}
.fd-lot-total {
  margin-top: 0.2rem;
  padding-top: 0.45rem;
  border-top: 1px solid var(--surface-border);
  font-weight: 600;

  b {
    font-size: 1.35rem;
  }
}
.fd-costrow {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 0.5rem;
  padding: 0.7rem;
  border-radius: 0.8rem;
  background: color-mix(in srgb, #f59e0b 14%, transparent);

  .pi {
    color: #f59e0b;
  }
}
:deep(.fd-cost-input) {
  width: 8rem;
}
.fd-thumbs {
  display: flex;
  flex-shrink: 0;
  width: 4.6rem;
  font-size: 1.6rem;

  img {
    width: 2.4rem;
    height: 2.4rem;
    border-radius: 0.6rem;
    object-fit: cover;
    border: 2px solid var(--surface-card);

    & + img {
      margin-left: -1.1rem;
    }
  }
}
@media (max-width: 480px) {
  .fd-stats {
    grid-template-columns: 1fr 1fr;
  }
  .fd-stat:first-child {
    grid-column: 1 / -1;
  }
  .fd-cat-row {
    grid-template-columns: 6.5rem minmax(0, 1fr) auto;
  }
  .fd-top-actions {
    width: 100%;

    :deep(.p-button) {
      flex: 1;
      white-space: nowrap;
      padding-inline: 0.6rem;
    }
  }
}
</style>
