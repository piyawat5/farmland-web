<script setup lang="ts">
import { computed, onMounted, ref, watch } from 'vue'
import { api, ApiError, errorMessage } from '@/api'
import type { CrabType, EggEstimate, UploadedImage } from '@/api/types'
import { weightProblem, type CheckDraft } from '@/lib/checkDraft'
import { CONFIDENCE_LABEL, eggAiEnabled } from '@/lib/eggAi'
import { pctLabel } from '@/lib/farm'
import { fmtDayLong } from '@/lib/date'
import EggCompare from './EggCompare.vue'
import PhotoPicker from './PhotoPicker.vue'
import WeightInput from './WeightInput.vue'
import { useAuthStore } from '@/stores/auth'

// ════════════════════════════════════════════════════════════════════
//  ช่องกรอกการเช็คปู 1 รอบ — รูป · น้ำหนัก · % · วันที่ · โน้ต
//  - วันที่: "เช็ควันนี้" ลงวันนี้ให้เอง (มีลิงก์เล็ก "ไม่ใช่วันนี้?") — แก้ปัญหาลืมเปลี่ยนวันใน v1
//  - มีรูปใหม่ → ช่อง % กะพริบจนกว่าจะใส่ · ปูไข่ให้ AI ดูรูปแล้วเติม % ให้
//  - AI เติมเฉพาะตอนผู้ใช้ยังไม่ได้พิมพ์ % เอง (พิมพ์แล้ว = แค่เสนอปุ่ม "ใช้ X%")
//  - ปูไข่: ลิงก์ "📷 เทียบรูป" (L2 · สวิตช์ egg_compare) เปิดแถบรูปตัวอย่าง · ปิดไว้จนกว่าจะแตะ = จอไม่รก
// ════════════════════════════════════════════════════════════════════

const draft = defineModel<CheckDraft>({ required: true })
/** true = กำลังอัปรูป หรือ AI กำลังดูรูปอยู่และผู้ใช้ยังไม่ได้พิมพ์ % เอง → ห้ามบันทึก */
const busy = defineModel<boolean>('busy', { default: false })
const props = defineProps<{
  crabType: CrabType
  crabId?: number
  /** 'today' = ลงวันนี้ (มีลิงก์เปลี่ยน) · 'pick' = โชว์ตัวเลือกวัน (แก้รอบเก่า) */
  dateMode: 'today' | 'pick'
  requireWeight?: boolean
  viewerTitle?: string
  /** ซ่อนแถววันที่ (รับปูเข้า: วันที่ = วันรับล็อต) */
  hideDate?: boolean
}>()

const label = computed(() => pctLabel(props.crabType))
const auth = useAuthStore()
const canCompare = computed(() => props.crabType === 'EGG' && auth.has('egg_compare'))
const comparing = ref(false)
const uploading = ref(false)
const aiPending = ref(false)
const ai = ref<EggEstimate | null>(null)
const aiError = ref('')
const aiOn = ref(false)
const showDate = ref(props.dateMode === 'pick')
const showNote = ref(!!draft.value.note)

// % ตอนเปิดฟอร์ม / ค่าที่ AI เติมล่าสุด — ใช้รู้ว่าผู้ใช้พิมพ์เองแล้วหรือยัง
const pctOriginal = draft.value.pct
let pctBaseline = draft.value.pct
const userTyped = computed(() => draft.value.pct !== pctBaseline)

onMounted(async () => {
  aiOn.value = await eggAiEnabled()
})

watch([uploading, aiPending, userTyped], () => {
  busy.value = uploading.value || (aiPending.value && !userTyped.value)
}, { immediate: true })

const needPct = computed(() => !!draft.value.photo && !!label.value && draft.value.pct == null)

const photo = computed<UploadedImage | null>({
  get: () => draft.value.photo,
  set: (v) => {
    draft.value = { ...draft.value, photo: v }
    if (!v) {
      // ลบรูป → คืน % เดิม และลืมผล AI
      ai.value = null
      aiError.value = ''
      draft.value = { ...draft.value, pct: pctOriginal, aiPct: null }
      pctBaseline = pctOriginal
    }
  },
})

async function runAi(img: UploadedImage) {
  if (props.crabType !== 'EGG' || !aiOn.value) return
  aiPending.value = true
  aiError.value = ''
  ai.value = null
  try {
    const est = await api.eggAi.estimate({ imageUrl: img.url, crabId: props.crabId })
    if (draft.value.photo?.url !== img.url) return // ผู้ใช้เปลี่ยนรูประหว่างรอ
    ai.value = est
    if (est.usable && est.pct != null) {
      const patch: Partial<CheckDraft> = { aiPct: est.pct }
      if (!userTyped.value) {
        patch.pct = est.pct
        pctBaseline = est.pct
      }
      draft.value = { ...draft.value, ...patch }
    }
  } catch (e) {
    // 503 = ยังไม่เปิดฟีเจอร์ → เงียบ · อื่นๆ บอกผู้ใช้ (เช่น key ผิด = 502)
    if (!(e instanceof ApiError && e.status === 503)) aiError.value = errorMessage(e)
  } finally {
    aiPending.value = false
  }
}

function useAi() {
  if (ai.value?.pct == null) return
  draft.value = { ...draft.value, pct: ai.value.pct }
  pctBaseline = ai.value.pct
}

const pct = computed<number | null>({
  get: () => draft.value.pct,
  set: (v) => (draft.value = { ...draft.value, pct: v }),
})
const weight = computed<number | null>({
  get: () => draft.value.weightG,
  set: (v) => (draft.value = { ...draft.value, weightG: v }),
})
const note = computed({
  get: () => draft.value.note,
  set: (v: string) => (draft.value = { ...draft.value, note: v }),
})
const date = computed<Date | null>({
  get: () => draft.value.checkedAt,
  set: (v) => (draft.value = { ...draft.value, checkedAt: v }),
})
const today = new Date()
</script>

<template>
  <div class="flex flex-col gap-4">
    <!-- วันที่ -->
    <div v-if="!hideDate" class="fd-row">
      <i class="pi pi-calendar fd-row-icon" />
      <div class="flex-1 min-w-0">
        <template v-if="!showDate">
          <span class="font-medium">วันนี้</span>
          <span class="text-muted-color"> · {{ fmtDayLong(today) }}</span>
          <button type="button" class="fd-link" @click="showDate = true">ไม่ใช่วันนี้?</button>
        </template>
        <div v-else class="flex flex-col gap-1">
          <DatePicker v-model="date" :max-date="today" date-format="d/m/yy" show-icon placeholder="วันนี้" class="w-full" :show-button-bar="true" />
          <span class="text-sm text-muted-color">{{ date ? fmtDayLong(date) : 'วันนี้' }}</span>
        </div>
      </div>
    </div>

    <!-- รูป -->
    <div class="flex flex-col gap-1">
      <span class="fd-label">รูป{{ crabType === 'EGG' ? 'ส่องไข่' : 'ปู' }}</span>
      <PhotoPicker v-model="photo" v-model:busy="uploading" :viewer-title="viewerTitle" @uploaded="runAi" />
    </div>

    <!-- น้ำหนัก -->
    <div class="flex flex-col gap-1">
      <span class="fd-label">น้ำหนัก<span v-if="requireWeight" class="text-red-500"> *</span></span>
      <WeightInput v-model="weight" :invalid="(requireWeight && weight == null) || !!weightProblem(weight)" />
    </div>

    <!-- % ไข่ / % เนื้อ -->
    <div v-if="label" class="flex flex-col gap-1">
      <div class="flex items-center justify-between gap-2">
        <span class="fd-label">% {{ label }}</span>
        <button v-if="canCompare" type="button" class="fd-link ml-0" :aria-expanded="comparing" @click="comparing = !comparing">
          {{ comparing ? 'ซ่อนรูปตัวอย่าง' : '📷 เทียบรูป' }}
        </button>
      </div>
      <div :class="{ 'fd-need': needPct }">
        <InputNumber
          v-model="pct"
          :min="0"
          :max="100"
          :step="5"
          show-buttons
          button-layout="horizontal"
          suffix=" %"
          inputmode="numeric"
          :invalid="needPct"
          input-class="w-full text-center fd-pct-input"
          class="w-full"
          :placeholder="`% ${label}`"
        >
          <template #incrementbuttonicon><i class="pi pi-plus" /></template>
          <template #decrementbuttonicon><i class="pi pi-minus" /></template>
        </InputNumber>
      </div>
      <span v-if="needPct" class="fd-need-text"><i class="pi pi-exclamation-triangle" /> มีรูปใหม่แล้ว ใส่ % {{ label }}ด้วย</span>
      <EggCompare v-if="canCompare && comparing" v-model="pct" :photo-url="draft.photo?.url ?? null" />

      <!-- AI -->
      <div v-if="aiPending" class="fd-ai"><ProgressSpinner style="width: 1.2rem; height: 1.2rem" /> AI กำลังดูรูป…</div>
      <div v-else-if="ai" class="fd-ai">
        <template v-if="ai.usable && ai.pct != null">
          <span>🤖 AI ว่า <b>{{ ai.pct }}%</b> ({{ CONFIDENCE_LABEL[ai.confidence] }}) {{ ai.reason }}</span>
          <Button v-if="pct !== ai.pct" :label="`ใช้ ${ai.pct}%`" size="small" severity="secondary" @click="useAi" />
        </template>
        <span v-else>🤖 AI ดูรูปนี้ไม่ออก {{ ai.reason }}</span>
        <span v-if="ai.referenceCount < 5" class="text-sm text-muted-color w-full">
          AI ยังไม่ค่อยรู้จักฟาร์มคุณ (มีรูปตัวอย่าง {{ ai.referenceCount }} รูป) ตรวจตัวเลขก่อนบันทึกนะครับ
        </span>
      </div>
      <div v-else-if="aiError" class="text-sm text-red-500">AI ประเมินไม่ได้: {{ aiError }}</div>
    </div>

    <!-- โน้ต -->
    <div>
      <button v-if="!showNote" type="button" class="fd-link ml-0" @click="showNote = true"><i class="pi pi-plus text-xs" /> เพิ่มโน้ต</button>
      <Textarea v-else v-model="note" rows="2" auto-resize placeholder="โน้ต (ไม่ใส่ก็ได้)" class="w-full" />
    </div>
  </div>
</template>

<style scoped lang="scss">
.fd-label {
  font-weight: 500;
}

.fd-row {
  display: flex;
  align-items: flex-start;
  gap: 0.6rem;
  padding: 0.7rem 0.85rem;
  border-radius: 0.75rem;
  background: var(--surface-hover);
}
.fd-row-icon {
  color: var(--p-primary-color);
  margin-top: 0.2rem;
}

.fd-link {
  margin-left: 0.5rem;
  border: 0;
  background: none;
  padding: 0;
  color: var(--p-primary-color);
  font: inherit;
  text-decoration: underline;
  cursor: pointer;
}

:deep(.fd-pct-input) {
  font-size: 1.2rem;
  font-weight: 600;
}

.fd-need {
  border-radius: var(--p-inputtext-border-radius, 0.5rem);
  animation: fd-need-glow 1.4s ease-in-out infinite;
}
@keyframes fd-need-glow {
  0%,
  100% {
    box-shadow: 0 0 0 0 rgba(245, 158, 11, 0);
  }
  50% {
    box-shadow: 0 0 0 4px rgba(245, 158, 11, 0.55);
  }
}
.fd-need-text {
  color: #d97706;
  font-weight: 500;
}

.fd-ai {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 0.5rem;
  padding: 0.55rem 0.75rem;
  border-radius: 0.6rem;
  background: color-mix(in srgb, var(--p-primary-500) 10%, transparent);
  font-size: 0.95rem;
}
</style>
