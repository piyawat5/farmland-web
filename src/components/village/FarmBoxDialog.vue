<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { useDisplay } from 'vuetify'
import { crabApi, uploadApi, villageApi } from '@/services'
import { useUiStore } from '@/stores/ui'
import { useImageZoom } from '@/lib/imageZoom'
import { toKhit } from '@/lib/format'
import type { CrabHistory, FarmBox, FarmCrab, FarmCrabDetail } from '@/types/api'

// ════════════════════════════════════════════════════════════════════
//  กล่องปูในหมู่บ้านฟาร์ม (ข้อ 1 ฟีดแบ็ค 2026-08-13)
//
//  แนวคิด: "กดกล่องในฟาร์มแล้วได้เหมือนหน้าปู" แต่แยกสิทธิ์ชัดเจน
//   - เจ้าของฟาร์ม → แก้ + บันทึกได้ (ยิง PATCH /crabs/:id ของเดิม ซึ่ง assert เจ้าของอยู่แล้ว)
//   - ผู้มาเยือน   → อ่านอย่างเดียว และ backend ตัดต้นทุน/ผู้ขาย/คนจองออกให้ตั้งแต่ต้นทาง
//
//  ⚠️ ตั้งใจไม่ทำ "เพิ่มปูตัวใหม่" ที่นี่ — การรับปูเข้าล็อตมีขั้นตอนของมันในหน้าปู
//     (ล็อต/ราคา/แบ่งต้นทุน) ถ้าทำครึ่ง ๆ กลาง ๆ ตรงนี้จะได้ข้อมูลต้นทุนเพี้ยน
// ════════════════════════════════════════════════════════════════════
const model = defineModel<boolean>({ required: true })

const props = defineProps<{
  systemId: number
  box: (FarmBox & { tx?: number; ty?: number }) | null
  canEdit: boolean
}>()

const emit = defineEmits<{ saved: [] }>()

const ui = useUiStore()
const { mobile } = useDisplay()
const { openZoom } = useImageZoom()

const FEEDING_TAGS = ['ไม่กินปลา', 'ไม่กินหอย', 'กินปลาปกติ', 'กินหอยปกติ', 'กินน้อย']
const TYPE_TH: Record<string, string> = { MEAT: 'ปูเนื้อ', EGG: 'ปูไข่', UNKNOWN: 'ยังไม่ระบุ' }
const SEX_TH: Record<string, string> = { MALE: 'ผู้', FEMALE: 'เมีย', INTERSEX: 'กะเทย', UNKNOWN: '-' }
const STATUS_TH: Record<string, string> = { FATTENING: 'กำลังขุน', READY: 'พร้อมขาย', SOLD: 'ขายแล้ว', DEAD: 'ตาย' }
const typeOptions = [
  { title: 'ปูเนื้อ', value: 'MEAT' },
  { title: 'ปูไข่', value: 'EGG' },
  { title: 'ยังไม่ระบุ', value: 'UNKNOWN' },
]
const statusOptions = [
  { title: 'กำลังขุน', value: 'FATTENING' },
  { title: 'พร้อมขาย', value: 'READY' },
]

type Form = {
  id: number
  code: string | null
  weightG: number | null
  currentFirmnessPct: number | null
  lastCheckedAt: string | null
  type: string
  status: string
  cableTieColor: string | null
  feedingNote: string
  todayFeeding: string[]
  measureImageUrl: string | null
  measureImagePublicId: string | null
}

const loading = ref(false)
const saving = ref(false)
const imgUploading = ref(false)
const tab = ref(0)
const forms = ref<Form[]>([])
const details = ref<Record<number, FarmCrabDetail>>({})

const crabs = computed<FarmCrab[]>(() => props.box?.crabs ?? [])
const boxName = computed(() => props.box?.label || props.box?.code || 'กล่อง')

function formFrom(c: FarmCrab): Form {
  return {
    id: c.id,
    code: c.code,
    weightG: c.weightG,
    currentFirmnessPct: c.currentFirmnessPct,
    lastCheckedAt: c.lastCheckedAt ? c.lastCheckedAt.slice(0, 10) : null,
    type: c.type,
    status: c.status,
    cableTieColor: c.cableTieColor,
    feedingNote: c.feedingNote ?? '',
    todayFeeding: [], // เริ่มว่างเสมอ (เหมือนหน้าปู — chip = "การกินของวันนี้")
    measureImageUrl: null,
    measureImagePublicId: null,
  }
}

watch(model, (open) => {
  if (!open) return
  forms.value = crabs.value.map(formFrom)
  tab.value = 0
  details.value = {}
  void loadDetail(crabs.value[0]?.id)
})
watch(tab, () => void loadDetail(forms.value[tab.value]?.id))

async function loadDetail(crabId?: number) {
  if (crabId == null || details.value[crabId]) return
  loading.value = true
  try {
    details.value = { ...details.value, [crabId]: await villageApi.crab(props.systemId, crabId) }
  } catch (e) {
    ui.error(e)
  } finally {
    loading.value = false
  }
}

const activeForm = computed<Form | null>(() => forms.value[tab.value] ?? null)
const activeDetail = computed<FarmCrabDetail | null>(() =>
  activeForm.value ? (details.value[activeForm.value.id] ?? null) : null,
)

/** ประวัติแยกโซน (เหมือนหน้าปู) */
function zoneHistory(zone: string): CrabHistory[] {
  return (activeDetail.value?.history ?? []).filter((h) => h.zone === zone)
}
const snapImage = (h: CrabHistory) => (h.snapshot?.imageUrl as string | undefined) || null
/** รูปล่าสุดจากรอบวัด */
const latestImage = computed(() => zoneHistory('MEASURE').map(snapImage).find(Boolean) ?? null)

const shortDate = (iso: string) =>
  new Date(iso).toLocaleDateString('th-TH', { day: '2-digit', month: 'short', year: '2-digit' })
const khit = (g: number | null) => {
  const k = toKhit(g)
  return k != null ? `${k} ขีด` : '—'
}

function toggleTag(f: Form, tag: string) {
  const i = f.todayFeeding.indexOf(tag)
  if (i >= 0) f.todayFeeding.splice(i, 1)
  else f.todayFeeding.push(tag)
}

async function onPickImage(f: Form, files: File | File[] | null) {
  const file = Array.isArray(files) ? files[0] : files
  if (!file) return
  imgUploading.value = true
  try {
    const up = await uploadApi.crabImage(file)
    f.measureImageUrl = up.url
    f.measureImagePublicId = up.publicId
  } catch (e) {
    ui.error(e)
  } finally {
    imgUploading.value = false
  }
}

const numOrNull = (v: unknown) => (v === '' || v == null || Number.isNaN(Number(v)) ? null : Number(v))

async function saveAll() {
  if (!props.canEdit) return
  saving.value = true
  try {
    for (const f of forms.value) {
      const body: Record<string, unknown> = {
        code: f.code || null,
        cableTieColor: f.cableTieColor,
        feedingNote: f.todayFeeding.length ? f.todayFeeding.join(', ') : f.feedingNote.trim() || null,
        lastCheckedAt: f.lastCheckedAt ? new Date(f.lastCheckedAt).toISOString() : null,
        type: f.type,
        status: f.status,
        weightG: numOrNull(f.weightG),
        currentFirmnessPct: numOrNull(f.currentFirmnessPct),
      }
      // แนบรูปเฉพาะเมื่ออัปใหม่ (ไม่งั้น backend จะสร้างรอบวัดซ้ำทุกครั้งที่กดบันทึก)
      if (f.measureImageUrl) {
        body.measureImageUrl = f.measureImageUrl
        body.measureImagePublicId = f.measureImagePublicId
      }
      await crabApi.update(f.id, body)
      f.todayFeeding = []
      f.measureImageUrl = null
      f.measureImagePublicId = null
    }
    details.value = {} // ประวัติเปลี่ยนแล้ว → โหลดใหม่รอบหน้า
    ui.success('บันทึกแล้ว')
    emit('saved')
    model.value = false
  } catch (e) {
    ui.error(e)
  } finally {
    saving.value = false
  }
}

const CABLE_COLORS = [
  '#e53935', '#fb8c00', '#fdd835', '#43a047', '#1e88e5', '#3949ab',
  '#8e24aa', '#d81b60', '#212121', '#fafafa', '#6d4c41', '#9e9e9e',
]
</script>

<template>
  <v-dialog v-model="model" :max-width="880" :fullscreen="mobile" scrollable>
    <v-card class="d-flex flex-column">
      <v-card-title class="d-flex align-center ga-2">
        <v-icon icon="mdi-package-variant-closed" color="primary" />
        <span class="text-truncate">กล่อง {{ boxName }}</span>
        <v-chip v-if="!canEdit" size="x-small" color="grey" variant="tonal" prepend-icon="mdi-eye">
          ดูอย่างเดียว
        </v-chip>
        <v-spacer />
        <v-btn icon="mdi-close" variant="text" density="comfortable" @click="model = false" />
      </v-card-title>
      <v-divider />

      <div v-if="!crabs.length" class="pa-8 text-center text-medium-emphasis">
        <v-icon icon="mdi-inbox-outline" size="48" class="mb-2" />
        <div>กล่องนี้ยังว่างอยู่</div>
      </div>

      <template v-else>
        <v-tabs v-model="tab" density="compact" show-arrows>
          <v-tab v-for="(f, i) in forms" :key="f.id" :value="i">
            <span class="crab-dot me-2" :style="{ background: f.cableTieColor || '#90a4ae' }" />
            {{ f.code || `ปู #${f.id}` }}
          </v-tab>
        </v-tabs>
        <v-divider />

        <v-card-text class="flex-grow-1">
          <v-progress-linear v-if="loading" indeterminate color="primary" class="mb-2" />

          <template v-if="activeForm">
            <!-- ── โซน 1: ข้อมูลวัด ── -->
            <div class="zone-head">
              <span class="zone-label">ข้อมูลวัด</span>
              <v-spacer />
              <v-menu v-if="zoneHistory('MEASURE').length" location="bottom end" :close-on-content-click="false">
                <template #activator="{ props: p }">
                  <v-btn v-bind="p" size="x-small" variant="tonal" color="primary" prepend-icon="mdi-history">
                    ประวัติ ({{ zoneHistory('MEASURE').length }})
                  </v-btn>
                </template>
                <v-card class="pa-2 hist-card">
                  <div v-for="h in zoneHistory('MEASURE')" :key="h.id" class="hist-row">
                    <img v-if="snapImage(h)" :src="snapImage(h)!" class="hist-thumb" @click="openZoom(snapImage(h))" />
                    <div>
                      <div class="text-caption text-medium-emphasis">{{ shortDate(h.recordedAt) }}</div>
                      <div class="text-body-2">
                        <span class="me-3">น้ำหนัก: <strong>{{ khit(h.snapshot.weightG as number ?? null) }}</strong></span>
                        <span>%: <strong>{{ h.snapshot.currentFirmnessPct ?? '—' }}</strong></span>
                      </div>
                    </div>
                  </div>
                </v-card>
              </v-menu>
            </div>

            <v-row v-if="canEdit" dense>
              <v-col cols="6" sm="4">
                <v-text-field v-model.number="activeForm.weightG" type="number" label="น้ำหนัก (กรัม)" suffix="ก." variant="outlined" density="comfortable" prepend-inner-icon="mdi-scale" />
              </v-col>
              <v-col cols="6" sm="4">
                <v-text-field v-model.number="activeForm.currentFirmnessPct" type="number" :label="activeForm.type === 'EGG' ? 'ไข่ %' : 'ความแน่นเนื้อ %'" suffix="%" variant="outlined" density="comfortable" :prepend-inner-icon="activeForm.type === 'EGG' ? 'mdi-egg' : 'mdi-podium'" />
              </v-col>
              <v-col cols="12" sm="4">
                <v-text-field v-model="activeForm.lastCheckedAt" type="date" label="วันที่เช็คไข่/เนื้อ" variant="outlined" density="comfortable" clearable prepend-inner-icon="mdi-calendar-check" />
              </v-col>
            </v-row>
            <div v-else class="read-grid mb-3">
              <div><span class="rl">น้ำหนัก</span><strong>{{ khit(activeForm.weightG) }}</strong></div>
              <div>
                <span class="rl">{{ activeForm.type === 'EGG' ? 'ไข่' : 'ความแน่นเนื้อ' }}</span>
                <strong>{{ activeForm.currentFirmnessPct != null ? activeForm.currentFirmnessPct + '%' : '—' }}</strong>
              </div>
              <div>
                <span class="rl">อายุการเลี้ยง</span>
                <strong>{{ activeDetail?.crab.ageDays != null ? activeDetail.crab.ageDays + ' วัน' : '—' }}</strong>
              </div>
            </div>

            <!-- รูปรอบวัด -->
            <div class="d-flex align-center ga-3 flex-wrap mb-3">
              <div v-if="activeForm.measureImageUrl || latestImage" class="img-wrap">
                <img
                  :src="activeForm.measureImageUrl || latestImage!"
                  class="measure-img"
                  @click="openZoom(activeForm.measureImageUrl || latestImage)"
                />
                <span class="img-tag">{{ activeForm.measureImageUrl ? 'รูปใหม่' : 'รูปล่าสุด' }}</span>
              </div>
              <div v-else class="img-wrap img-empty"><v-icon icon="mdi-image-outline" color="grey" /></div>
              <v-file-input
                v-if="canEdit"
                accept="image/*"
                label="แนบรูปรอบนี้"
                variant="outlined"
                density="compact"
                hide-details
                prepend-icon="mdi-camera"
                style="min-width: 220px"
                :loading="imgUploading"
                :disabled="imgUploading"
                @update:model-value="onPickImage(activeForm, $event)"
              />
            </div>

            <!-- ── โซน 2: ชนิด & สถานะ ── -->
            <div class="zone-label">ชนิด & สถานะ</div>
            <v-row v-if="canEdit" dense>
              <v-col cols="6" sm="4">
                <v-select v-model="activeForm.type" :items="typeOptions" label="ชนิด" variant="outlined" density="comfortable" prepend-inner-icon="mdi-tag" />
              </v-col>
              <v-col cols="6" sm="4">
                <v-select v-model="activeForm.status" :items="statusOptions" label="สถานะ" variant="outlined" density="comfortable" prepend-inner-icon="mdi-flag-outline" />
              </v-col>
              <v-col cols="12" sm="4">
                <div class="text-caption mb-1">สีเคเบิ้ลไทล์</div>
                <div class="d-flex flex-wrap ga-1">
                  <button
                    v-for="c in CABLE_COLORS"
                    :key="c"
                    type="button"
                    class="swatch"
                    :class="{ on: activeForm.cableTieColor === c }"
                    :style="{ background: c }"
                    @click="activeForm.cableTieColor = activeForm.cableTieColor === c ? null : c"
                  />
                </div>
              </v-col>
            </v-row>
            <div v-else class="read-grid mb-3">
              <div><span class="rl">ชนิด</span><strong>{{ TYPE_TH[activeForm.type] }}</strong></div>
              <div><span class="rl">เพศ</span><strong>{{ SEX_TH[activeDetail?.crab.sex ?? 'UNKNOWN'] }}</strong></div>
              <div><span class="rl">สถานะ</span><strong>{{ STATUS_TH[activeForm.status] }}</strong></div>
            </div>

            <!-- ── โซน 3: การกิน ── -->
            <div class="zone-head">
              <span class="zone-label">การกิน</span>
              <v-spacer />
              <v-menu v-if="zoneHistory('FEEDING').length" location="bottom end" :close-on-content-click="false">
                <template #activator="{ props: p }">
                  <v-btn v-bind="p" size="x-small" variant="tonal" prepend-icon="mdi-history">
                    ประวัติ ({{ zoneHistory('FEEDING').length }})
                  </v-btn>
                </template>
                <v-card class="pa-2 hist-card">
                  <div v-for="h in zoneHistory('FEEDING')" :key="h.id" class="hist-row">
                    <div>
                      <div class="text-caption text-medium-emphasis">{{ shortDate(h.recordedAt) }}</div>
                      <div class="text-body-2"><strong>{{ h.snapshot.feedingNote || '—' }}</strong></div>
                    </div>
                  </div>
                </v-card>
              </v-menu>
            </div>
            <div class="text-caption text-medium-emphasis mb-1">
              การกินล่าสุด: <strong>{{ activeForm.feedingNote || '— ยังไม่เคยบันทึก' }}</strong>
            </div>
            <div v-if="canEdit" class="d-flex flex-wrap ga-2 mb-2">
              <v-chip
                v-for="tag in FEEDING_TAGS"
                :key="tag"
                size="small"
                :color="activeForm.todayFeeding.includes(tag) ? 'primary' : undefined"
                :variant="activeForm.todayFeeding.includes(tag) ? 'flat' : 'tonal'"
                @click="toggleTag(activeForm, tag)"
              >
                {{ tag }}
              </v-chip>
            </div>

            <v-alert
              v-if="!canEdit"
              type="info"
              variant="tonal"
              density="compact"
              class="mt-3"
              text="คุณกำลังเยี่ยมชมฟาร์มของคนอื่น — ดูข้อมูลการเลี้ยงได้ แต่แก้ไขไม่ได้ (และไม่เห็นต้นทุน/ราคา)"
            />
          </template>
        </v-card-text>

        <v-divider />
        <v-card-actions>
          <v-btn variant="text" @click="model = false">ปิด</v-btn>
          <v-spacer />
          <v-btn
            v-if="canEdit"
            color="primary"
            variant="flat"
            prepend-icon="mdi-content-save"
            :loading="saving"
            :disabled="imgUploading"
            @click="saveAll"
          >
            บันทึกทั้งหมด ({{ forms.length }})
          </v-btn>
        </v-card-actions>
      </template>
    </v-card>
  </v-dialog>
</template>

<style scoped>
.crab-dot {
  width: 10px;
  height: 10px;
  border-radius: 50%;
  display: inline-block;
  box-shadow: 0 0 0 1px rgba(0, 0, 0, 0.2);
}
.zone-head {
  display: flex;
  align-items: center;
  gap: 6px;
  margin: 14px 0 6px;
}
.zone-label {
  font-size: 12px;
  font-weight: 700;
  color: rgb(var(--v-theme-primary));
}
.read-grid {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(140px, 1fr));
  gap: 8px;
}
.read-grid > div {
  display: flex;
  flex-direction: column;
  padding: 6px 10px;
  border-radius: 8px;
  background: rgba(var(--v-theme-on-surface), 0.04);
}
.rl {
  font-size: 11px;
  opacity: 0.7;
}
.img-wrap {
  position: relative;
  width: 108px;
  height: 108px;
  border-radius: 10px;
  overflow: hidden;
  background: rgba(var(--v-theme-on-surface), 0.06);
}
.img-empty {
  display: flex;
  align-items: center;
  justify-content: center;
}
.measure-img {
  width: 100%;
  height: 100%;
  object-fit: cover;
  cursor: zoom-in;
}
.img-tag {
  position: absolute;
  left: 0;
  bottom: 0;
  padding: 1px 6px;
  background: rgba(20, 24, 32, 0.7);
  color: #fff;
  font-size: 10px;
}
.hist-card {
  max-height: 320px;
  overflow-y: auto;
  min-width: 260px;
}
.hist-row {
  display: flex;
  align-items: center;
  gap: 8px;
  padding: 4px 2px;
  border-bottom: 1px solid rgba(var(--v-theme-on-surface), 0.08);
}
.hist-thumb {
  width: 40px;
  height: 40px;
  object-fit: cover;
  border-radius: 6px;
  cursor: zoom-in;
}
.swatch {
  width: 22px;
  height: 22px;
  border-radius: 50%;
  border: 2px solid transparent;
  box-shadow: 0 0 0 1px rgba(0, 0, 0, 0.2);
  cursor: pointer;
}
.swatch.on {
  border-color: rgb(var(--v-theme-primary));
  transform: scale(1.15);
}
</style>
