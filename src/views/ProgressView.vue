<script setup lang="ts">
import { onMounted, ref, watch, computed } from 'vue'
import { storeToRefs } from 'pinia'
import { useDisplay } from 'vuetify'
import { crabApi } from '@/services'
import { apiErrorMessage } from '@/lib/api'
import { khitLabel } from '@/lib/format'
import { useSystemStore } from '@/stores/system'
import { useUiStore } from '@/stores/ui'
import { useImageZoom } from '@/lib/imageZoom'
import {
  copyImageBlob,
  copyImageFromUrl,
  downloadBlob,
  shareBlob,
  canShareFiles,
} from '@/lib/imageShare'
import { buildMontage, type MontageItem } from '@/lib/imageMontage'
import CrabCompare from '@/components/CrabCompare.vue'
import type { CrabProgress, CrabType } from '@/types/api'

// หน้า "พัฒนาการปู" — ภาพรวม before/after ของปูทุกตัวในระบบ (ข้อ 2)
const systemStore = useSystemStore()
const { activeId } = storeToRefs(systemStore)
const ui = useUiStore()
const { openZoom } = useImageZoom()
const { mobile } = useDisplay()
// ข้อ 1.1: ย่อ/ขยายส่วน "รูปปูล่าสุดทั้งหมด" — บนมือถือเริ่มแบบย่อ (จะได้ไม่ต้อง scroll ยาว)
const galleryOpen = ref(!mobile.value)

const loading = ref(true)
const error = ref<string | null>(null)
const items = ref<CrabProgress[]>([])

async function load() {
  loading.value = true
  error.value = null
  try {
    items.value = await crabApi.progress(activeId.value ?? undefined)
  } catch (e) {
    error.value = apiErrorMessage(e)
  } finally {
    loading.value = false
  }
}
onMounted(() => systemStore.load().then(load))
watch(activeId, load)

const typeLabel: Record<CrabType, string> = { MEAT: 'ปูเนื้อ', EGG: 'ปูไข่', UNKNOWN: 'ไม่ระบุ' }
const DEFAULT_DOT = '#90a4ae'

// ── ตัวกรอง ──
type Filter = 'all' | 'egg' | 'meat' | 'ready'
const filter = ref<Filter>('all')
const onlyComparable = ref(true) // แสดงเฉพาะตัวที่มี ≥2 รอบ (เทียบได้)
const filterChips: { value: Filter; label: string; icon: string }[] = [
  { value: 'all', label: 'ทั้งหมด', icon: 'mdi-select-all' },
  { value: 'egg', label: 'ปูไข่', icon: 'mdi-egg' },
  { value: 'meat', label: 'ปูเนื้อ', icon: 'mdi-food-drumstick' },
  { value: 'ready', label: 'พร้อมขาย', icon: 'mdi-check-circle' },
]
function matchType(c: CrabProgress): boolean {
  if (filter.value === 'egg') return c.type === 'EGG'
  if (filter.value === 'meat') return c.type === 'MEAT'
  if (filter.value === 'ready') return c.status === 'READY'
  return true
}
const shown = computed(() =>
  items.value.filter((c) => matchType(c) && (!onlyComparable.value || c.before != null)),
)
const comparableCount = computed(() => items.value.filter((c) => c.before != null).length)

// ── ส่วนสรุป: รูปปูล่าสุดทั้งหมด (ข้อ 2) ──
function boxTitle(c: CrabProgress): string {
  const box = c.boxLabel || c.boxCode
  return box ? 'กล่อง ' + box : (c.code ?? '#' + c.id)
}
// รูปล่าสุด (after.imageUrl) ของปูที่ตรงตัวกรองชนิด/พร้อมขาย (ไม่สนใจ "เฉพาะที่เทียบได้")
const galleryItems = computed(() =>
  items.value.filter((c) => matchType(c) && c.after?.imageUrl),
)

async function copyOne(url: string | null | undefined) {
  if (!url) return
  // ข้อ 1.2: ใช้ copyImageFromUrl (Safari-safe) — ก๊อปได้เหมือนรูปรวม/ใบเสนอราคา
  const ok = await copyImageFromUrl(url)
  ui.notify(
    ok ? 'ก๊อปรูปแล้ว — วางในแชท Line/เฟซบุ๊กได้เลย' : 'เบราว์เซอร์นี้ก๊อปรูปไม่ได้ ลองดาวน์โหลดแทน',
    ok ? 'success' : 'warning',
  )
}

// ป้าย %ไข่/เนื้อ (ตามชนิด) สำหรับคำกำกับรูปรวม (ข้อ 2.3)
function firmnessText(type: CrabType, pct: number | null | undefined): string {
  if (pct == null) return ''
  if (type === 'EGG') return `ไข่ ${pct}%`
  if (type === 'MEAT') return `เนื้อ ${pct}%`
  return `${pct}%`
}
function montageSub(c: CrabProgress): string {
  const parts: string[] = []
  if (c.after?.weightG != null) parts.push(khitLabel(c.after.weightG))
  const f = firmnessText(c.type, c.after?.firmnessPct)
  if (f) parts.push(f)
  return parts.join(' · ')
}

// ── รูปรวม (montage) — วาดทุกรูปลง canvas เดียว (lib/imageMontage) ──
const montageDialog = ref(false)
const montageBusy = ref(false)
const montageImage = ref('')
const montageBlob = ref<Blob | null>(null)

async function makeMontage() {
  const imgs = galleryItems.value
  if (!imgs.length) {
    ui.notify('ยังไม่มีรูปปูล่าสุด', 'warning')
    return
  }
  montageDialog.value = true
  montageBusy.value = true
  montageImage.value = ''
  montageBlob.value = null
  try {
    const items: MontageItem[] = imgs.map((c) => ({
      imageUrl: c.after!.imageUrl!,
      title: boxTitle(c),
      sub: montageSub(c),
    }))
    const { dataUrl, blob } = await buildMontage(items, `🦀 รูปปูล่าสุด ${imgs.length} ตัว`)
    montageImage.value = dataUrl
    montageBlob.value = blob
  } catch {
    ui.notify('สร้างรูปรวมไม่ได้ (เบราว์เซอร์บล็อกรูปข้ามโดเมน) — ลองก๊อปทีละรูปแทน', 'warning')
    montageDialog.value = false
  } finally {
    montageBusy.value = false
  }
}
function downloadMontage() {
  if (montageBlob.value) downloadBlob(montageBlob.value, 'crabs-latest.png')
}
async function copyMontage() {
  if (!montageBlob.value) return
  const ok = await copyImageBlob(montageBlob.value)
  ui.notify(ok ? 'ก๊อปรูปรวมแล้ว' : 'เบราว์เซอร์นี้ก๊อปรูปไม่ได้ ลองดาวน์โหลดแทน', ok ? 'success' : 'warning')
}
async function shareMontage() {
  if (!montageBlob.value) return
  const ok = await shareBlob(montageBlob.value, 'รูปปูล่าสุด', 'crabs-latest.png')
  if (!ok) ui.notify('อุปกรณ์นี้แชร์ไฟล์ตรงไม่ได้ — ใช้ดาวน์โหลด/คัดลอกแทน', 'info')
}
</script>

<template>
  <div>
    <div class="d-flex align-center mb-4 flex-wrap ga-2">
      <h1 class="text-h5 font-weight-bold">พัฒนาการปู</h1>
      <v-chip v-if="items.length" variant="tonal" size="small">
        เทียบได้ {{ comparableCount }} / {{ items.length }} ตัว
      </v-chip>
      <v-spacer />
      <v-btn variant="text" prepend-icon="mdi-refresh" :loading="loading" @click="load">รีเฟรช</v-btn>
    </div>

    <v-alert v-if="error" type="error" variant="tonal" class="mb-4">{{ error }}</v-alert>

    <!-- ตัวกรอง -->
    <div class="d-flex align-center ga-2 mb-3 chip-scroll">
      <v-chip
        v-for="f in filterChips"
        :key="f.value"
        :color="filter === f.value ? 'primary' : undefined"
        :variant="filter === f.value ? 'flat' : 'tonal'"
        size="small"
        :prepend-icon="f.icon"
        @click="filter = f.value"
      >
        {{ f.label }}
      </v-chip>
      <v-divider vertical class="mx-1" />
      <v-chip
        :color="onlyComparable ? 'primary' : undefined"
        :variant="onlyComparable ? 'flat' : 'tonal'"
        size="small"
        prepend-icon="mdi-compare"
        @click="onlyComparable = !onlyComparable"
      >
        เฉพาะที่เทียบได้
      </v-chip>
    </div>

    <!-- ส่วนสรุป: รูปปูล่าสุดทั้งหมด (ข้อ 2) — ย่อ/ขยายได้ (ข้อ 1.1) -->
    <v-card v-if="!loading && galleryItems.length" class="pa-3 mb-4">
      <div class="d-flex align-center flex-wrap ga-2" :class="{ 'mb-3': galleryOpen }">
        <v-btn
          variant="text"
          size="small"
          :icon="galleryOpen ? 'mdi-chevron-down' : 'mdi-chevron-right'"
          :title="galleryOpen ? 'ย่อ' : 'ขยาย'"
          @click="galleryOpen = !galleryOpen"
        />
        <v-icon icon="mdi-image-multiple" color="primary" />
        <strong class="cursor-pointer" @click="galleryOpen = !galleryOpen">รูปปูล่าสุดทั้งหมด</strong>
        <v-chip size="x-small" variant="tonal">{{ galleryItems.length }} รูป</v-chip>
        <v-spacer />
        <v-btn color="primary" variant="tonal" size="small" prepend-icon="mdi-image-multiple-outline" @click="makeMontage">
          สร้างรูปรวม
        </v-btn>
      </div>
      <v-expand-transition>
        <div v-show="galleryOpen" class="gallery-grid">
          <div v-for="c in galleryItems" :key="c.id" class="gallery-cell">
            <img :src="c.after!.imageUrl!" class="gallery-img" @click="openZoom(c.after!.imageUrl)" />
            <v-btn
              icon="mdi-content-copy"
              size="x-small"
              variant="flat"
              color="white"
              class="gallery-copy"
              title="ก๊อปรูปนี้"
              @click.stop="copyOne(c.after!.imageUrl)"
            />
            <div class="gallery-cap">
              <span class="text-truncate">{{ boxTitle(c) }}</span>
              <span v-if="c.after?.weightG != null" class="gallery-khit">{{ khitLabel(c.after.weightG) }}</span>
            </div>
          </div>
        </div>
      </v-expand-transition>
    </v-card>

    <template v-if="loading">
      <v-skeleton-loader type="card, card" />
    </template>

    <template v-else>
      <v-card v-if="!shown.length" class="pa-8 text-center">
        <v-icon icon="mdi-chart-timeline-variant" size="64" color="grey" />
        <div class="text-h6 mt-2">ยังไม่มีข้อมูลพัฒนาการ</div>
        <div class="text-medium-emphasis">
          บันทึกน้ำหนัก/%ไข่ (และแนบรูป) ในหน้ากล่องปูอย่างน้อย 2 รอบ แล้วกลับมาดูที่นี่
        </div>
      </v-card>

      <v-row v-else>
        <v-col v-for="c in shown" :key="c.id" cols="12" sm="6" lg="4">
          <v-card class="pa-3 h-100">
            <div class="d-flex align-center ga-2 mb-2">
              <span class="crab-dot" :style="{ background: c.cableTieColor || DEFAULT_DOT }" />
              <strong>{{ (c.boxLabel || c.boxCode) ? 'กล่อง ' + (c.boxLabel || c.boxCode) : (c.code ?? '#' + c.id) }}</strong>
              <span class="text-caption text-medium-emphasis">{{ typeLabel[c.type] }}</span>
              <v-spacer />
              <v-chip v-if="c.status === 'READY'" color="success" size="x-small" variant="flat">พร้อมขาย</v-chip>
            </div>
            <v-divider class="mb-2" />
            <CrabCompare :before="c.before" :after="c.after" :type="c.type" />
          </v-card>
        </v-col>
      </v-row>
    </template>

    <!-- dialog รูปรวม (montage) — ดาวน์โหลด/ก๊อป/แชร์ -->
    <v-dialog v-model="montageDialog" max-width="620" scrollable>
      <v-card>
        <v-card-title class="d-flex align-center">
          <v-icon icon="mdi-image-multiple" class="me-2" />
          <span>รูปปูล่าสุด (รวม)</span>
          <v-spacer />
          <v-btn icon="mdi-close" size="small" variant="text" @click="montageDialog = false" />
        </v-card-title>
        <v-divider />
        <v-card-text class="montage-area">
          <div v-if="montageBusy" class="text-center py-10">
            <v-progress-circular indeterminate color="primary" />
            <div class="text-caption mt-2">กำลังสร้างรูปรวม…</div>
          </div>
          <img v-else-if="montageImage" :src="montageImage" class="montage-img" alt="รูปรวม" />
        </v-card-text>
        <v-divider />
        <v-card-actions class="flex-wrap ga-1">
          <v-btn variant="text" prepend-icon="mdi-download" :disabled="!montageBlob" @click="downloadMontage">ดาวน์โหลด</v-btn>
          <v-btn variant="text" prepend-icon="mdi-content-copy" :disabled="!montageBlob" @click="copyMontage">คัดลอกรูป</v-btn>
          <v-spacer />
          <v-btn v-if="canShareFiles" color="primary" variant="flat" prepend-icon="mdi-share-variant" :disabled="!montageBlob" @click="shareMontage">แชร์</v-btn>
        </v-card-actions>
      </v-card>
    </v-dialog>
  </div>
</template>

<style scoped>
.cursor-pointer {
  cursor: pointer;
}
.crab-dot {
  display: inline-block;
  width: 12px;
  height: 12px;
  border-radius: 50%;
  border: 1px solid rgba(255, 255, 255, 0.6);
  box-shadow: 0 0 0 0.5px rgba(0, 0, 0, 0.25);
  flex: 0 0 auto;
}
/* chip กรองเลื่อนแนวนอนได้บนมือถือ (ข้อ 3 แนวเดียวกัน) */
.chip-scroll {
  flex-wrap: nowrap;
  overflow-x: auto;
  -webkit-overflow-scrolling: touch;
  scrollbar-width: none;
}
.chip-scroll::-webkit-scrollbar {
  display: none;
}
.chip-scroll > * {
  flex: 0 0 auto;
}
/* แกลเลอรีรูปล่าสุด (ข้อ 2) */
.gallery-grid {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(110px, 1fr));
  gap: 8px;
}
.gallery-cell {
  position: relative;
  border-radius: 10px;
  overflow: hidden;
  background: rgba(128, 128, 128, 0.12);
  border: 1px solid rgba(128, 128, 128, 0.2);
}
.gallery-img {
  width: 100%;
  aspect-ratio: 1;
  object-fit: cover;
  display: block;
  cursor: zoom-in;
}
.gallery-copy {
  position: absolute;
  top: 4px;
  right: 4px;
  opacity: 0.85;
}
.gallery-cap {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 4px;
  padding: 3px 6px;
  font-size: 0.72rem;
  font-weight: 600;
}
.gallery-khit {
  flex: 0 0 auto;
  opacity: 0.75;
}
.montage-area {
  background: #ececec;
  text-align: center;
  padding: 14px;
}
.montage-img {
  max-width: 100%;
  border-radius: 4px;
  box-shadow: 0 2px 14px rgba(0, 0, 0, 0.28);
}
</style>
