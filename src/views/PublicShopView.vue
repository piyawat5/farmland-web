<script setup lang="ts">
import { computed, onMounted, ref, nextTick, watch } from 'vue'
import { useRoute } from 'vue-router'
import html2canvas from 'html2canvas'
import { publicApi } from '@/services'
import { apiErrorMessage } from '@/lib/api'
import { baht, khitLabel, gramLabel } from '@/lib/format'
import { copyImageBlob, downloadBlob, shareBlob } from '@/lib/imageShare'
import {
  buildDocMarkup,
  DEFAULT_ACCENT,
  DEFAULT_BLOCKS,
  type DocItem,
  type ReceiptCfg,
} from '@/lib/receipt'
import type { PublicShop, PublicShopCrab, CrabType } from '@/types/api'

// ── หน้าร้าน public (ข้อ 5) — ลูกค้าแสกน QR เลือกปู → ใบเสร็จ (ไม่ต้อง login) ──
const route = useRoute()
const slug = String(route.params.slug ?? '')

const loading = ref(true)
const error = ref<string | null>(null)
const data = ref<PublicShop | null>(null)

const shop = computed(() => data.value?.shop ?? null)
const crabs = computed(() => data.value?.crabs ?? [])
const accent = computed(() => shop.value?.color || DEFAULT_ACCENT)

const typeLabel: Record<CrabType, string> = { EGG: 'ปูไข่', MEAT: 'ปูเนื้อ', UNKNOWN: 'ปู' }
const typeShort: Record<CrabType, string> = { EGG: 'ไข่', MEAT: 'เนื้อ', UNKNOWN: '' }

function firmness(c: PublicShopCrab): string {
  if (c.firmnessPct == null) return ''
  const base = typeShort[c.type]
  return base ? `${base} ${c.firmnessPct}%` : `${c.firmnessPct}%`
}

async function load() {
  loading.value = true
  error.value = null
  try {
    data.value = await publicApi.shop(slug)
  } catch (e) {
    error.value = apiErrorMessage(e)
  } finally {
    loading.value = false
  }
}
onMounted(load)

// ── รูปปู (ข้อ 3) — ถ้าไม่มีรูป/โหลดไม่ขึ้น → โชว์ป้าย "ไม่มีรูปภาพ" ──
const imgError = ref<Set<number>>(new Set())
function onImgError(id: number) {
  const s = new Set(imgError.value)
  s.add(id)
  imgError.value = s
}
const hasImage = (c: PublicShopCrab) => !!c.imageUrl && !imgError.value.has(c.id)

// ── ระบบกรอง (ข้อ 2) ──────────────────────────────────────────────────
type SortKey = 'khit-desc' | 'khit-asc' | 'price-asc' | 'price-desc' | 'firm-desc' | 'days-desc'
const sortOptions: { value: SortKey; label: string }[] = [
  { value: 'khit-desc', label: 'ตัวใหญ่ → เล็ก' },
  { value: 'khit-asc', label: 'ตัวเล็ก → ใหญ่' },
  { value: 'price-asc', label: 'ราคาน้อย → มาก' },
  { value: 'price-desc', label: 'ราคามาก → น้อย' },
  { value: 'firm-desc', label: 'แน่น/ไข่มากสุด' },
  { value: 'days-desc', label: 'เลี้ยงนานสุด' },
]

const filterType = ref<'ALL' | CrabType>('ALL')
const sortBy = ref<SortKey>('khit-desc')
// ข้อ 3.1: กรอง/แสดงขนาดเป็น "กรัม" (จากเดิม "ขีด")
const gramRange = ref<[number, number] | null>(null)
const firmMin = ref(0)
const priceRange = ref<[number, number] | null>(null)
const onlyWithImage = ref(false)
const filtersOpen = ref(false)

const hasAnyPrice = computed(() => crabs.value.some((c) => c.price != null))

const gramBounds = computed<[number, number]>(() => {
  const gs = crabs.value
    .map((c) => c.weightG)
    .filter((g): g is number => g != null && g > 0)
  if (!gs.length) return [0, 1000]
  return [Math.floor(Math.min(...gs) / 10) * 10, Math.ceil(Math.max(...gs) / 10) * 10]
})
const priceBounds = computed<[number, number]>(() => {
  const ps = crabs.value.map((c) => c.price).filter((p): p is number => p != null)
  if (!ps.length) return [0, 0]
  return [Math.floor(Math.min(...ps)), Math.ceil(Math.max(...ps))]
})

// ตั้งช่วง slider ตามข้อมูลจริงเมื่อโหลดเสร็จ
watch(
  () => crabs.value.length,
  () => {
    gramRange.value = [...gramBounds.value]
    priceRange.value = [...priceBounds.value]
  },
)

const typeCount = (t: CrabType) => crabs.value.filter((c) => c.type === t).length

// จำนวนตัวกรองขั้นสูงที่ยัง active (แสดงเป็น badge)
const activeAdvanced = computed(() => {
  let n = 0
  const [kMin, kMax] = gramRange.value ?? gramBounds.value
  const [bMin, bMax] = gramBounds.value
  if (kMin > bMin + 0.001 || kMax < bMax - 0.001) n++
  if (firmMin.value > 0) n++
  if (hasAnyPrice.value) {
    const [pMin, pMax] = priceRange.value ?? priceBounds.value
    const [pbMin, pbMax] = priceBounds.value
    if (pMin > pbMin + 0.001 || pMax < pbMax - 0.001) n++
  }
  if (onlyWithImage.value) n++
  return n
})

function sortVal(c: PublicShopCrab, key: string): number {
  switch (key) {
    case 'khit':
      return c.weightG ?? 0
    case 'price':
      return c.price ?? 0
    case 'firm':
      return c.firmnessPct ?? 0
    case 'days':
      return c.daysRaised ?? 0
    default:
      return 0
  }
}

const filtered = computed(() => {
  const [kMin, kMax] = gramRange.value ?? gramBounds.value
  const [pMin, pMax] = priceRange.value ?? priceBounds.value
  const list = crabs.value.filter((c) => {
    if (filterType.value !== 'ALL' && c.type !== filterType.value) return false
    if (onlyWithImage.value && !c.imageUrl) return false
    const k = c.weightG
    if (k != null && (k < kMin - 0.001 || k > kMax + 0.001)) return false
    if (firmMin.value > 0 && (c.firmnessPct == null || c.firmnessPct < firmMin.value)) return false
    if (hasAnyPrice.value && c.price != null && (c.price < pMin - 0.001 || c.price > pMax + 0.001))
      return false
    return true
  })
  const dir = sortBy.value.endsWith('asc') ? 1 : -1
  const key = sortBy.value.split('-')[0]
  return list.slice().sort((a, b) => (sortVal(a, key) - sortVal(b, key)) * dir)
})

function resetFilters() {
  filterType.value = 'ALL'
  sortBy.value = 'khit-desc'
  gramRange.value = [...gramBounds.value]
  priceRange.value = [...priceBounds.value]
  firmMin.value = 0
  onlyWithImage.value = false
}

// ── ตะกร้า ──
const selected = ref<Set<number>>(new Set())
function toggle(c: PublicShopCrab) {
  const s = new Set(selected.value)
  if (s.has(c.id)) s.delete(c.id)
  else s.add(c.id)
  selected.value = s
}
const isPicked = (c: PublicShopCrab) => selected.value.has(c.id)
const cartCrabs = computed(() => crabs.value.filter((c) => selected.value.has(c.id)))
const cartTotal = computed(() => cartCrabs.value.reduce((s, c) => s + (c.price ?? 0), 0))
const cartHasPrice = computed(() => cartCrabs.value.some((c) => c.price != null))
function clearCart() {
  selected.value = new Set()
}

// ข้อ 8 — เลือก/ยกเลิกทั้งหมดที่กรองอยู่
const allFilteredPicked = computed(
  () => filtered.value.length > 0 && filtered.value.every((c) => selected.value.has(c.id)),
)
function toggleSelectAllFiltered() {
  const s = new Set(selected.value)
  if (allFilteredPicked.value) {
    for (const c of filtered.value) s.delete(c.id)
  } else {
    for (const c of filtered.value) s.add(c.id)
  }
  selected.value = s
}

// ── โหมดกำหนดสเปก (ระบบเลือกให้) ──
const specDialog = ref(false)
const specForm = ref<{ egg: number; meat: number }>({ egg: 0, meat: 0 })
function availableOf(type: CrabType) {
  return crabs.value
    .filter((c) => c.type === type && !selected.value.has(c.id))
    .sort((a, b) => (b.weightG ?? 0) - (a.weightG ?? 0))
}
function applySpec() {
  const s = new Set(selected.value)
  for (const [type, n] of [
    ['EGG', specForm.value.egg],
    ['MEAT', specForm.value.meat],
  ] as [CrabType, number][]) {
    const pool = availableOf(type)
    for (let i = 0; i < Math.min(n, pool.length); i++) s.add(pool[i].id)
  }
  selected.value = s
  specDialog.value = false
}
const eggAvail = computed(() => typeCount('EGG'))
const meatAvail = computed(() => typeCount('MEAT'))

// ── ยืนยัน → ใบเสร็จ (เหมือนหน้าขายปู) ──
const buyerName = ref('')
const docDialog = ref(false)
const docMarkup = ref('')
const docImage = ref('')
const docBlob = ref<Blob | null>(null)
const docGenerating = ref(false)
const captureEl = ref<HTMLElement | null>(null)
const canShare =
  typeof navigator !== 'undefined' &&
  typeof (navigator as Navigator & { canShare?: unknown }).canShare === 'function'

function crabToDocItem(c: PublicShopCrab): DocItem {
  return {
    code: c.code ?? `#${c.id}`,
    typeLabel: typeLabel[c.type],
    khit: khitLabel(c.weightG),
    kg: c.weightG != null ? (c.weightG / 1000).toFixed(3) : '—',
    price: c.price != null ? c.price.toLocaleString('th-TH', { minimumFractionDigits: 2, maximumFractionDigits: 2 }) : '—',
  }
}

async function openReceipt() {
  if (!cartCrabs.value.length || !shop.value) return
  const items = cartCrabs.value.map(crabToDocItem)
  const eggCount = cartCrabs.value.filter((c) => c.type === 'EGG').length
  const meatCount = cartCrabs.value.filter((c) => c.type === 'MEAT').length
  const totalKg = (cartCrabs.value.reduce((s, c) => s + (c.weightG ?? 0), 0) / 1000).toFixed(3)
  const now = new Date()
  const ymd = now.toISOString().slice(0, 10).replace(/-/g, '')
  const rand = Math.floor(100 + Math.random() * 900)
  const cfg: ReceiptCfg = {
    shopName: shop.value.name,
    logoUrl: shop.value.logoUrl,
    color: accent.value,
    footerNote: shop.value.footerNote,
    blockOrder: [...DEFAULT_BLOCKS],
  }
  docMarkup.value = buildDocMarkup(
    {
      kind: 'receipt',
      docNo: `R-${ymd}-${rand}`,
      date: now.toLocaleDateString('th-TH'),
      buyer: buyerName.value.trim() ? { name: buyerName.value.trim() } : null,
      items,
      eggCount,
      meatCount,
      totalKg,
      pricePerKg: null,
      total: cartTotal.value,
    },
    cfg,
    shop.value.name,
  )
  docImage.value = ''
  docBlob.value = null
  docDialog.value = true
  await nextTick()
  await renderDoc()
}

async function renderDoc() {
  if (!captureEl.value) return
  docGenerating.value = true
  try {
    const canvas = await html2canvas(captureEl.value, { useCORS: true, scale: 2, backgroundColor: '#fff' })
    docImage.value = canvas.toDataURL('image/png')
    await new Promise<void>((resolve) => canvas.toBlob((b) => { docBlob.value = b; resolve() }, 'image/png'))
  } catch {
    /* ถ้า render ไม่สำเร็จ ปล่อยให้ผู้ใช้ลองใหม่ */
  } finally {
    docGenerating.value = false
  }
}
function downloadDoc() {
  if (docBlob.value) downloadBlob(docBlob.value, 'receipt.png')
}
async function copyDoc() {
  if (docBlob.value) await copyImageBlob(docBlob.value)
}
async function shareDoc() {
  if (docBlob.value) await shareBlob(docBlob.value, 'ใบเสร็จสั่งปู', 'receipt.png')
}
</script>

<template>
  <div class="shop-wrap" :style="{ '--fd-accent': accent }">
    <template v-if="loading">
      <div class="pa-8 text-center"><v-progress-circular indeterminate size="40" /></div>
    </template>

    <v-alert v-else-if="error" type="error" variant="tonal" class="ma-4">
      {{ error }}
    </v-alert>

    <template v-else-if="shop">
      <!-- หัวร้าน -->
      <header class="shop-head">
        <div class="shop-head-inner">
          <div class="shop-logo-box">
            <img v-if="shop.logoUrl" :src="shop.logoUrl" class="shop-logo" alt="logo" />
            <span v-else class="shop-logo-emoji">🦀</span>
          </div>
          <div class="shop-titles">
            <div class="shop-name">{{ shop.name }}</div>
            <div class="shop-sub">เลือกปูที่ต้องการ แล้วกดยืนยันเพื่อรับใบเสร็จ</div>
          </div>
          <div class="shop-avail">
            <div class="shop-avail-n">{{ crabs.length }}</div>
            <div class="shop-avail-l">ตัวพร้อมขาย</div>
          </div>
        </div>
      </header>

      <!-- แถบกรอง (sticky) -->
      <div class="filter-bar">
        <div class="filter-bar-inner">
          <div class="type-chips">
            <button
              class="type-chip"
              :class="{ on: filterType === 'ALL' }"
              @click="filterType = 'ALL'"
            >
              ทั้งหมด <span class="cnt">{{ crabs.length }}</span>
            </button>
            <button
              class="type-chip"
              :class="{ on: filterType === 'EGG' }"
              @click="filterType = 'EGG'"
            >
              🥚 ปูไข่ <span class="cnt">{{ typeCount('EGG') }}</span>
            </button>
            <button
              class="type-chip"
              :class="{ on: filterType === 'MEAT' }"
              @click="filterType = 'MEAT'"
            >
              🦀 ปูเนื้อ <span class="cnt">{{ typeCount('MEAT') }}</span>
            </button>
          </div>

          <div class="filter-tools">
            <v-menu>
              <template #activator="{ props }">
                <button v-bind="props" class="tool-btn">
                  <v-icon icon="mdi-sort" size="18" />
                  <span class="d-none d-sm-inline">
                    {{ sortOptions.find((o) => o.value === sortBy)?.label }}
                  </span>
                </button>
              </template>
              <v-list density="compact">
                <v-list-item
                  v-for="o in sortOptions"
                  :key="o.value"
                  :active="sortBy === o.value"
                  @click="sortBy = o.value"
                >
                  <v-list-item-title>{{ o.label }}</v-list-item-title>
                </v-list-item>
              </v-list>
            </v-menu>

            <button class="tool-btn" :class="{ on: filtersOpen }" @click="filtersOpen = !filtersOpen">
              <v-icon icon="mdi-tune-variant" size="18" />
              <span class="d-none d-sm-inline">ตัวกรอง</span>
              <span v-if="activeAdvanced" class="adv-badge">{{ activeAdvanced }}</span>
            </button>
          </div>
        </div>

        <!-- ตัวกรองขั้นสูง -->
        <v-expand-transition>
          <div v-show="filtersOpen" class="adv-panel">
            <div class="adv-row">
              <div class="adv-label">
                ขนาด (กรัม)
                <span class="adv-val" v-if="gramRange">{{ gramRange[0] }} – {{ gramRange[1] }}</span>
              </div>
              <v-range-slider
                v-if="gramRange"
                v-model="gramRange"
                :min="gramBounds[0]"
                :max="gramBounds[1]"
                :step="10"
                color="var(--fd-accent)"
                density="compact"
                hide-details
                thumb-label
              />
            </div>

            <div class="adv-row">
              <div class="adv-label">
                ความแน่น/ไข่ อย่างน้อย
                <span class="adv-val">{{ firmMin }}%</span>
              </div>
              <v-slider
                v-model="firmMin"
                :min="0"
                :max="100"
                :step="5"
                color="var(--fd-accent)"
                density="compact"
                hide-details
                thumb-label
              />
            </div>

            <div v-if="hasAnyPrice && priceRange" class="adv-row">
              <div class="adv-label">
                ราคา (บาท)
                <span class="adv-val">{{ priceRange[0] }} – {{ priceRange[1] }}</span>
              </div>
              <v-range-slider
                v-model="priceRange"
                :min="priceBounds[0]"
                :max="priceBounds[1]"
                :step="10"
                color="var(--fd-accent)"
                density="compact"
                hide-details
                thumb-label
              />
            </div>

            <div class="adv-foot">
              <v-switch
                v-model="onlyWithImage"
                label="เฉพาะปูที่มีรูป"
                color="var(--fd-accent)"
                density="compact"
                hide-details
                inset
              />
              <v-spacer />
              <v-btn size="small" variant="text" prepend-icon="mdi-restore" @click="resetFilters">
                ล้างตัวกรอง
              </v-btn>
            </div>
          </div>
        </v-expand-transition>
      </div>

      <div class="shop-body">
        <!-- แถวผลลัพธ์ + เลือกทั้งหมด (ข้อ 8) -->
        <div class="result-row">
          <div class="result-count">พบ {{ filtered.length }} ตัว</div>
          <v-btn
            v-if="filtered.length"
            size="small"
            variant="tonal"
            :prepend-icon="allFilteredPicked ? 'mdi-checkbox-multiple-marked' : 'mdi-checkbox-multiple-outline'"
            @click="toggleSelectAllFiltered"
          >
            {{ allFilteredPicked ? 'ยกเลิกที่เลือก' : `เลือกทั้งหมด (${filtered.length})` }}
          </v-btn>
          <v-btn size="small" variant="text" prepend-icon="mdi-auto-fix" @click="specDialog = true">
            ให้ร้านเลือกให้
          </v-btn>
        </div>

        <div v-if="!crabs.length" class="empty-state">
          <div class="empty-emoji">🦀</div>
          <div>ตอนนี้ยังไม่มีปูพร้อมขาย</div>
        </div>
        <div v-else-if="!filtered.length" class="empty-state">
          <div class="empty-emoji">🔍</div>
          <div>ไม่พบปูตามตัวกรอง</div>
          <v-btn class="mt-2" size="small" variant="tonal" @click="resetFilters">ล้างตัวกรอง</v-btn>
        </div>

        <!-- กริดปู -->
        <div class="crab-grid">
          <button
            v-for="c in filtered"
            :key="c.id"
            type="button"
            class="crab-card"
            :class="{ picked: isPicked(c) }"
            @click="toggle(c)"
          >
            <!-- รูป (ข้อ 3) -->
            <div class="crab-photo">
              <img v-if="hasImage(c)" :src="c.imageUrl!" alt="รูปปู" @error="onImgError(c.id)" />
              <div v-else class="crab-noimg">
                <v-icon icon="mdi-image-off-outline" size="26" />
                <span>ไม่มีรูปภาพ</span>
              </div>
              <span class="crab-badge" :class="c.type === 'EGG' ? 'egg' : 'meat'">
                {{ typeLabel[c.type] }}
              </span>
              <span
                v-if="c.cableTieColor"
                class="crab-dot"
                :style="{ background: c.cableTieColor }"
                title="สีเคเบิ้ลไทล์"
              />
              <transition name="pick">
                <span v-if="isPicked(c)" class="crab-check">
                  <v-icon icon="mdi-check" size="20" />
                </span>
              </transition>
            </div>

            <!-- ข้อมูล -->
            <div class="crab-body">
              <div class="crab-khit">{{ gramLabel(c.weightG) }}</div>
              <div class="crab-meta">
                <span v-if="firmness(c)" class="meta-pill">{{ firmness(c) }}</span>
                <span v-if="c.daysRaised != null" class="meta-pill soft">
                  <v-icon icon="mdi-calendar-clock" size="12" /> เลี้ยง {{ c.daysRaised }} วัน
                </span>
              </div>
              <div v-if="c.price != null" class="crab-price">{{ baht(c.price) }}</div>
            </div>
          </button>
        </div>
      </div>

      <!-- แถบตะกร้า (ล่างสุด) -->
      <transition name="cart">
        <div v-if="cartCrabs.length" class="cart-bar">
          <div class="cart-info">
            <div class="cart-count">
              <v-icon icon="mdi-basket" size="16" /> {{ cartCrabs.length }} ตัวในตะกร้า
            </div>
            <div v-if="cartHasPrice" class="cart-total">{{ baht(cartTotal) }}</div>
          </div>
          <v-btn variant="text" size="small" @click="clearCart">ล้าง</v-btn>
          <v-btn class="cart-cta" variant="flat" prepend-icon="mdi-receipt-text" @click="openReceipt">
            ยืนยัน
          </v-btn>
        </div>
      </transition>
    </template>

    <!-- dialog กำหนดสเปก -->
    <v-dialog v-model="specDialog" max-width="380">
      <v-card>
        <v-card-title>ให้ร้านเลือกปูให้</v-card-title>
        <v-card-text>
          <div class="text-caption text-medium-emphasis mb-3">ระบุจำนวนที่ต้องการ ระบบจะเลือกตัวที่ใหญ่ที่สุดให้</div>
          <v-text-field v-model.number="specForm.egg" type="number" :label="`ปูไข่ (มี ${eggAvail} ตัว)`" variant="outlined" density="comfortable" min="0" :max="eggAvail" prepend-inner-icon="mdi-egg" />
          <v-text-field v-model.number="specForm.meat" type="number" :label="`ปูเนื้อ (มี ${meatAvail} ตัว)`" variant="outlined" density="comfortable" min="0" :max="meatAvail" prepend-inner-icon="mdi-podium" />
        </v-card-text>
        <v-card-actions>
          <v-spacer />
          <v-btn @click="specDialog = false">ยกเลิก</v-btn>
          <v-btn color="primary" @click="applySpec">เลือกให้</v-btn>
        </v-card-actions>
      </v-card>
    </v-dialog>

    <!-- off-screen สำหรับ render ใบเสร็จเป็นรูป -->
    <div class="farmdoc-offscreen" aria-hidden="true">
      <div ref="captureEl" class="farmdoc" :style="{ '--fd-accent': accent }" v-html="docMarkup" />
    </div>

    <!-- dialog ใบเสร็จ -->
    <v-dialog v-model="docDialog" max-width="560" scrollable>
      <v-card>
        <v-card-title class="d-flex align-center">
          <span>ใบเสร็จ</span>
          <v-spacer />
          <v-btn icon="mdi-close" size="small" variant="text" @click="docDialog = false" />
        </v-card-title>
        <v-divider />
        <v-card-text>
          <v-text-field v-model="buyerName" label="ชื่อผู้สั่ง (ไม่บังคับ) — กรอกแล้วกด Enter" variant="outlined" density="compact" hide-details class="mb-3" prepend-inner-icon="mdi-account" @blur="openReceipt" @keyup.enter="openReceipt" />
          <div v-if="docGenerating" class="text-center py-6"><v-progress-circular indeterminate /></div>
          <img v-if="docImage" :src="docImage" class="doc-preview" alt="ใบเสร็จ" />
        </v-card-text>
        <v-card-actions class="flex-wrap">
          <v-btn variant="text" prepend-icon="mdi-download" :disabled="!docBlob" @click="downloadDoc">ดาวน์โหลด</v-btn>
          <v-btn variant="text" prepend-icon="mdi-content-copy" :disabled="!docBlob" @click="copyDoc">คัดลอกรูป</v-btn>
          <v-btn v-if="canShare" variant="text" prepend-icon="mdi-share-variant" :disabled="!docBlob" @click="shareDoc">แชร์</v-btn>
        </v-card-actions>
        <div class="text-caption text-medium-emphasis px-4 pb-3">
          คัดลอกรูปใบเสร็จนี้ไปส่งในแชทไลน์ของร้านเพื่อยืนยันการสั่งซื้อได้เลย
        </div>
      </v-card>
    </v-dialog>
  </div>
</template>

<style scoped>
.shop-wrap {
  min-height: 100vh;
  background: #eef1f0;
  padding-bottom: 96px;
}

/* ── หัวร้าน ── */
.shop-head {
  background: var(--fd-accent, #2e7d32);
  background-image: linear-gradient(135deg, rgba(255, 255, 255, 0.16), rgba(0, 0, 0, 0.22));
  color: #fff;
  box-shadow: 0 2px 14px rgba(0, 0, 0, 0.18);
}
.shop-head-inner {
  max-width: 900px;
  margin: 0 auto;
  display: flex;
  align-items: center;
  gap: 14px;
  padding: 18px 16px;
}
.shop-logo-box {
  width: 54px;
  height: 54px;
  border-radius: 14px;
  background: rgba(255, 255, 255, 0.95);
  display: flex;
  align-items: center;
  justify-content: center;
  flex: 0 0 auto;
  box-shadow: 0 2px 8px rgba(0, 0, 0, 0.2);
}
.shop-logo {
  width: 48px;
  height: 48px;
  object-fit: contain;
  border-radius: 10px;
}
.shop-logo-emoji {
  font-size: 34px;
  line-height: 1;
}
.shop-titles {
  flex: 1 1 auto;
  min-width: 0;
}
.shop-name {
  font-size: 1.3rem;
  font-weight: 800;
  line-height: 1.15;
}
.shop-sub {
  font-size: 0.8rem;
  opacity: 0.92;
  margin-top: 2px;
}
.shop-avail {
  flex: 0 0 auto;
  text-align: center;
  background: rgba(255, 255, 255, 0.18);
  border-radius: 12px;
  padding: 6px 12px;
}
.shop-avail-n {
  font-size: 1.4rem;
  font-weight: 800;
  line-height: 1;
}
.shop-avail-l {
  font-size: 0.65rem;
  opacity: 0.9;
}

/* ── แถบกรอง ── */
.filter-bar {
  position: sticky;
  top: 0;
  z-index: 5;
  background: rgba(255, 255, 255, 0.92);
  backdrop-filter: blur(8px);
  border-bottom: 1px solid rgba(0, 0, 0, 0.07);
}
.filter-bar-inner {
  max-width: 900px;
  margin: 0 auto;
  display: flex;
  align-items: center;
  gap: 8px;
  padding: 10px 12px;
}
.type-chips {
  display: flex;
  gap: 6px;
  overflow-x: auto;
  flex: 1 1 auto;
  scrollbar-width: none;
}
.type-chips::-webkit-scrollbar {
  display: none;
}
.type-chip {
  flex: 0 0 auto;
  border: 1.5px solid rgba(0, 0, 0, 0.12);
  background: #fff;
  border-radius: 999px;
  padding: 6px 12px;
  font-size: 0.82rem;
  font-weight: 600;
  color: #444;
  cursor: pointer;
  transition: all 0.12s ease;
  white-space: nowrap;
}
.type-chip .cnt {
  opacity: 0.55;
  font-weight: 700;
  margin-left: 2px;
}
.type-chip.on {
  border-color: var(--fd-accent, #2e7d32);
  background: var(--fd-accent, #2e7d32);
  color: #fff;
}
.type-chip.on .cnt {
  opacity: 0.85;
}
.filter-tools {
  display: flex;
  gap: 6px;
  flex: 0 0 auto;
}
.tool-btn {
  position: relative;
  display: inline-flex;
  align-items: center;
  gap: 5px;
  border: 1.5px solid rgba(0, 0, 0, 0.12);
  background: #fff;
  border-radius: 10px;
  padding: 7px 10px;
  font-size: 0.8rem;
  font-weight: 600;
  color: #444;
  cursor: pointer;
  transition: all 0.12s ease;
}
.tool-btn.on {
  border-color: var(--fd-accent, #2e7d32);
  color: var(--fd-accent, #2e7d32);
}
.adv-badge {
  position: absolute;
  top: -6px;
  right: -6px;
  background: var(--fd-accent, #2e7d32);
  color: #fff;
  font-size: 0.65rem;
  font-weight: 700;
  min-width: 16px;
  height: 16px;
  border-radius: 999px;
  display: flex;
  align-items: center;
  justify-content: center;
  padding: 0 4px;
}
.adv-panel {
  max-width: 900px;
  margin: 0 auto;
  padding: 4px 16px 12px;
  border-top: 1px dashed rgba(0, 0, 0, 0.08);
}
.adv-row {
  margin-top: 6px;
}
.adv-label {
  display: flex;
  align-items: center;
  justify-content: space-between;
  font-size: 0.8rem;
  font-weight: 600;
  color: #555;
}
.adv-val {
  font-weight: 700;
  color: var(--fd-accent, #2e7d32);
}
.adv-foot {
  display: flex;
  align-items: center;
  margin-top: 2px;
}

/* ── เนื้อหา ── */
.shop-body {
  max-width: 900px;
  margin: 0 auto;
  padding: 14px 16px;
}
.result-row {
  display: flex;
  align-items: center;
  gap: 8px;
  margin-bottom: 12px;
}
.result-count {
  font-size: 0.85rem;
  font-weight: 700;
  color: #555;
  flex: 1 1 auto;
}
.empty-state {
  text-align: center;
  color: #888;
  padding: 48px 0;
}
.empty-emoji {
  font-size: 44px;
  margin-bottom: 8px;
}

/* ── กริด/การ์ดปู (ข้อ 6) ── */
.crab-grid {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(150px, 1fr));
  gap: 12px;
}
@media (min-width: 600px) {
  .crab-grid {
    grid-template-columns: repeat(auto-fill, minmax(170px, 1fr));
  }
}
.crab-card {
  display: flex;
  flex-direction: column;
  text-align: left;
  border: 2px solid transparent;
  border-radius: 16px;
  background: #fff;
  cursor: pointer;
  overflow: hidden;
  box-shadow: 0 1px 3px rgba(0, 0, 0, 0.08);
  transition: transform 0.12s ease, box-shadow 0.14s ease, border-color 0.12s ease;
}
.crab-card:hover {
  transform: translateY(-2px);
  box-shadow: 0 8px 20px rgba(0, 0, 0, 0.13);
}
.crab-card.picked {
  border-color: var(--fd-accent, #2e7d32);
  box-shadow: 0 6px 18px color-mix(in srgb, var(--fd-accent, #2e7d32) 35%, transparent);
}
.crab-photo {
  position: relative;
  aspect-ratio: 4 / 3;
  background: #f1f3f2;
  overflow: hidden;
}
.crab-photo img {
  width: 100%;
  height: 100%;
  object-fit: cover;
  display: block;
}
.crab-noimg {
  width: 100%;
  height: 100%;
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: 4px;
  color: #b0b7b4;
  font-size: 0.72rem;
  background: repeating-linear-gradient(45deg, #f3f5f4, #f3f5f4 10px, #eceeed 10px, #eceeed 20px);
}
.crab-badge {
  position: absolute;
  top: 8px;
  left: 8px;
  font-size: 0.7rem;
  font-weight: 700;
  color: #fff;
  padding: 3px 8px;
  border-radius: 999px;
  backdrop-filter: blur(2px);
}
.crab-badge.egg {
  background: rgba(245, 124, 0, 0.92);
}
.crab-badge.meat {
  background: rgba(56, 142, 60, 0.92);
}
.crab-dot {
  position: absolute;
  top: 8px;
  right: 8px;
  width: 16px;
  height: 16px;
  border-radius: 50%;
  border: 2px solid #fff;
  box-shadow: 0 1px 3px rgba(0, 0, 0, 0.35);
}
.crab-check {
  position: absolute;
  inset: 0;
  background: color-mix(in srgb, var(--fd-accent, #2e7d32) 32%, transparent);
  display: flex;
  align-items: center;
  justify-content: center;
}
.crab-check :deep(.v-icon) {
  background: var(--fd-accent, #2e7d32);
  color: #fff;
  border-radius: 50%;
  padding: 6px;
  box-shadow: 0 2px 8px rgba(0, 0, 0, 0.3);
}
.pick-enter-active,
.pick-leave-active {
  transition: opacity 0.14s ease;
}
.pick-enter-from,
.pick-leave-to {
  opacity: 0;
}
.crab-body {
  padding: 10px 12px 12px;
}
.crab-khit {
  font-size: 1.35rem;
  font-weight: 800;
  line-height: 1;
  color: #263238;
}
.crab-meta {
  display: flex;
  flex-wrap: wrap;
  gap: 4px;
  margin-top: 7px;
}
.meta-pill {
  display: inline-flex;
  align-items: center;
  gap: 3px;
  font-size: 0.68rem;
  font-weight: 700;
  padding: 2px 7px;
  border-radius: 999px;
  background: color-mix(in srgb, var(--fd-accent, #2e7d32) 14%, #fff);
  color: color-mix(in srgb, var(--fd-accent, #2e7d32) 78%, #000);
}
.meta-pill.soft {
  background: #eef1f0;
  color: #667;
}
.crab-price {
  margin-top: 8px;
  font-size: 1.02rem;
  font-weight: 800;
  color: var(--fd-accent, #2e7d32);
}

/* ── ตะกร้า ── */
.cart-bar {
  position: fixed;
  left: 0;
  right: 0;
  bottom: 0;
  z-index: 10;
  display: flex;
  align-items: center;
  gap: 10px;
  max-width: 900px;
  margin: 0 auto;
  padding: 12px 16px;
  background: #fff;
  border-radius: 18px 18px 0 0;
  box-shadow: 0 -4px 20px rgba(0, 0, 0, 0.16);
}
.cart-info {
  flex: 1 1 auto;
}
.cart-count {
  display: flex;
  align-items: center;
  gap: 4px;
  font-size: 0.8rem;
  color: #666;
}
.cart-total {
  font-size: 1.2rem;
  font-weight: 800;
  color: #263238;
}
.cart-cta {
  background: var(--fd-accent, #2e7d32) !important;
  color: #fff !important;
}
.cart-enter-active,
.cart-leave-active {
  transition: transform 0.2s ease, opacity 0.2s ease;
}
.cart-enter-from,
.cart-leave-to {
  transform: translateY(100%);
  opacity: 0;
}
.doc-preview {
  width: 100%;
  border-radius: 8px;
  box-shadow: 0 1px 8px rgba(0, 0, 0, 0.2);
}
</style>
