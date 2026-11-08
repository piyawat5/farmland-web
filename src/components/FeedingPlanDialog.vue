<script setup lang="ts">
import { computed, reactive, ref, watch } from 'vue'
import { useDisplay } from 'vuetify'
import { feedingApi } from '@/services'
import { useUiStore } from '@/stores/ui'
import type { FeedingPlan } from '@/types/api'

// ════════════════════════════════════════════════════════════════════
//  FeedingPlanDialog (ข้อ 2.2) — ตั้งแผนให้อาหารแบบ "ให้ N วัน เว้น M วัน"
//  cron ทำแบบนี้ไม่ได้ (คาบไม่หารลงตัวกับเดือน) → backend คำนวณจากวันเริ่มรอบ (anchor)
// ════════════════════════════════════════════════════════════════════
const props = defineProps<{ modelValue: boolean; systemId: number | null; plan: FeedingPlan | null }>()
const emit = defineEmits<{ 'update:modelValue': [boolean]; saved: [FeedingPlan] }>()

const { mobile } = useDisplay()
const ui = useUiStore()
const saving = ref(false)

/** รูปแบบรอบสำเร็จรูป — ตรงกับที่ผู้ใช้พูดถึง */
const PRESETS = [
  { label: 'ทุกวัน', onDays: 1, offDays: 0, icon: 'mdi-calendar-check' },
  { label: 'วันเว้นวัน', onDays: 1, offDays: 1, icon: 'mdi-calendar-week' },
  { label: '2 วัน เว้น 1', onDays: 2, offDays: 1, icon: 'mdi-calendar-range' },
  { label: '3 วัน เว้น 1', onDays: 3, offDays: 1, icon: 'mdi-calendar-range' },
  { label: '2 วัน เว้น 2', onDays: 2, offDays: 2, icon: 'mdi-calendar-multiple' },
]

const form = reactive({
  onDays: 1,
  offDays: 1,
  anchorDate: new Date().toISOString().slice(0, 10),
  timeOfDay: '20:00',
  recordLeadHours: 3,
  active: true,
})

/** preset ที่ตรงกับค่าปัจจุบัน (-1 = กำหนดเอง) */
const activePreset = computed(() =>
  PRESETS.findIndex((p) => p.onDays === form.onDays && p.offDays === form.offDays),
)

function applyPreset(p: (typeof PRESETS)[number]) {
  form.onDays = p.onDays
  form.offDays = p.offDays
}

// พรีวิว 14 วันคำนวณฝั่ง FE ให้เห็นทันทีระหว่างปรับ (ไม่ต้องรอ save/ยิง API)
// ใช้สูตรเดียวกับ backend: ((diff % cycle) + cycle) % cycle < onDays
const preview = computed(() => {
  const cycle = form.onDays + form.offDays
  const anchor = new Date(form.anchorDate + 'T00:00:00')
  const today = new Date()
  today.setHours(0, 0, 0, 0)
  return Array.from({ length: 14 }, (_, i) => {
    const d = new Date(today)
    d.setDate(d.getDate() + i)
    const diff = Math.round((d.getTime() - anchor.getTime()) / 86400000)
    const feed = form.onDays <= 0 || cycle <= 0 ? false : form.offDays <= 0 ? true : ((diff % cycle) + cycle) % cycle < form.onDays
    return {
      feed,
      day: d.getDate(),
      dow: ['อา', 'จ', 'อ', 'พ', 'พฤ', 'ศ', 'ส'][d.getDay()],
      today: i === 0,
    }
  })
})

const summary = computed(() => {
  if (form.offDays <= 0) return `ให้อาหารทุกวัน เวลา ${form.timeOfDay} น.`
  return `ให้อาหาร ${form.onDays} วัน แล้วเว้น ${form.offDays} วัน · เวลา ${form.timeOfDay} น. · เดินเก็บเศษ+บันทึกการกินหลังจากนั้น ${form.recordLeadHours} ชม.`
})

// เปิด dialog → เติมค่าจากแผนเดิม (ถ้ามี)
watch(
  () => props.modelValue,
  (open) => {
    if (!open) return
    const p = props.plan
    form.onDays = p?.onDays ?? 1
    form.offDays = p?.offDays ?? 1
    form.anchorDate = (p?.anchorDate ?? new Date().toISOString()).slice(0, 10)
    form.timeOfDay = p?.timeOfDay ?? '20:00'
    form.recordLeadHours = p?.recordLeadHours ?? 3
    form.active = p?.active ?? true
  },
)

async function save() {
  if (props.systemId == null) return
  saving.value = true
  try {
    const res = await feedingApi.savePlan(props.systemId, {
      onDays: form.onDays,
      offDays: form.offDays,
      anchorDate: new Date(form.anchorDate + 'T00:00:00').toISOString(),
      timeOfDay: form.timeOfDay,
      recordLeadHours: form.recordLeadHours,
      active: form.active,
    })
    ui.success('บันทึกแผนให้อาหารแล้ว')
    emit('saved', res.plan)
    emit('update:modelValue', false)
  } catch (e) {
    ui.error(e)
  } finally {
    saving.value = false
  }
}

async function removePlan() {
  if (props.systemId == null) return
  saving.value = true
  try {
    await feedingApi.removePlan(props.systemId)
    ui.success('ลบแผนให้อาหารแล้ว')
    emit('update:modelValue', false)
    window.location.reload()
  } catch (e) {
    ui.error(e)
  } finally {
    saving.value = false
  }
}
</script>

<template>
  <v-dialog
    :model-value="modelValue"
    :fullscreen="mobile"
    :max-width="mobile ? undefined : 620"
    @update:model-value="emit('update:modelValue', $event)"
  >
    <v-card>
      <v-card-title class="d-flex align-center ga-2">
        <v-icon icon="mdi-food-drumstick" />
        <span>แผนการให้อาหาร</span>
        <v-spacer />
        <v-btn icon="mdi-close" variant="text" size="small" @click="emit('update:modelValue', false)" />
      </v-card-title>

      <v-card-text>
        <div class="text-caption text-medium-emphasis mb-2">เลือกรูปแบบรอบ</div>
        <div class="d-flex flex-wrap ga-2 mb-4">
          <v-chip
            v-for="(p, i) in PRESETS"
            :key="p.label"
            :color="activePreset === i ? 'primary' : undefined"
            :variant="activePreset === i ? 'flat' : 'tonal'"
            :prepend-icon="p.icon"
            @click="applyPreset(p)"
          >
            {{ p.label }}
          </v-chip>
          <v-chip :color="activePreset === -1 ? 'primary' : undefined" :variant="activePreset === -1 ? 'flat' : 'tonal'" prepend-icon="mdi-tune">
            กำหนดเอง
          </v-chip>
        </div>

        <v-row dense>
          <v-col cols="6">
            <v-text-field
              v-model.number="form.onDays"
              type="number"
              min="1"
              max="30"
              label="ให้อาหารติดกัน (วัน)"
              variant="outlined"
              density="comfortable"
              prepend-inner-icon="mdi-food-drumstick"
            />
          </v-col>
          <v-col cols="6">
            <v-text-field
              v-model.number="form.offDays"
              type="number"
              min="0"
              max="30"
              label="แล้วเว้น (วัน)"
              hint="0 = ให้ทุกวัน"
              persistent-hint
              variant="outlined"
              density="comfortable"
              prepend-inner-icon="mdi-calendar-blank"
            />
          </v-col>
          <v-col cols="12" sm="4">
            <v-text-field
              v-model="form.timeOfDay"
              type="time"
              label="เวลาให้อาหาร"
              variant="outlined"
              density="comfortable"
              prepend-inner-icon="mdi-clock-outline"
            />
          </v-col>
          <v-col cols="12" sm="4">
            <v-text-field
              v-model.number="form.recordLeadHours"
              type="number"
              min="0"
              max="24"
              label="เก็บเศษหลังจาก (ชม.)"
              variant="outlined"
              density="comfortable"
              prepend-inner-icon="mdi-timer-sand"
            />
          </v-col>
          <v-col cols="12" sm="4">
            <v-text-field
              v-model="form.anchorDate"
              type="date"
              label="วันเริ่มรอบ"
              variant="outlined"
              density="comfortable"
              prepend-inner-icon="mdi-calendar-start"
            />
          </v-col>
        </v-row>

        <v-switch v-model="form.active" color="primary" density="compact" hide-details label="เปิดใช้งานแผนนี้" class="mb-2" />

        <v-alert type="info" variant="tonal" density="compact" class="mb-3">{{ summary }}</v-alert>

        <!-- พรีวิว: เห็นทันทีว่ารอบตกวันไหนบ้าง -->
        <div class="text-caption text-medium-emphasis mb-1">วันให้อาหาร 14 วันข้างหน้า</div>
        <div class="d-flex ga-1 flex-wrap">
          <div v-for="(d, i) in preview" :key="i" class="prev-day" :class="{ 'prev-feed': d.feed, 'prev-today': d.today }">
            <div class="prev-dow">{{ d.dow }}</div>
            <div class="prev-num">{{ d.day }}</div>
            <v-icon v-if="d.feed" icon="mdi-food-drumstick" size="11" />
            <span v-else class="prev-off">—</span>
          </div>
        </div>
      </v-card-text>

      <v-card-actions>
        <v-btn v-if="plan" color="error" variant="text" prepend-icon="mdi-delete" :loading="saving" @click="removePlan">
          ลบแผน
        </v-btn>
        <v-spacer />
        <v-btn @click="emit('update:modelValue', false)">ยกเลิก</v-btn>
        <v-btn color="primary" variant="flat" :loading="saving" @click="save">บันทึกแผน</v-btn>
      </v-card-actions>
    </v-card>
  </v-dialog>
</template>

<style scoped>
.prev-day {
  width: 40px;
  border-radius: 8px;
  padding: 4px 0 2px;
  text-align: center;
  border: 1px solid rgba(128, 128, 128, 0.3);
  background: rgba(128, 128, 128, 0.08);
}
.prev-feed {
  border-color: rgb(var(--v-theme-primary));
  background: rgba(var(--v-theme-primary), 0.14);
  color: rgb(var(--v-theme-primary));
}
.prev-today {
  outline: 2px solid rgb(var(--v-theme-warning));
  outline-offset: 1px;
}
.prev-dow {
  font-size: 0.6rem;
  opacity: 0.7;
}
.prev-num {
  font-size: 0.9rem;
  font-weight: 700;
  line-height: 1.1;
}
.prev-off {
  font-size: 0.7rem;
  opacity: 0.4;
}
</style>
