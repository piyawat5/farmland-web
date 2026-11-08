<script setup lang="ts">
import { computed } from 'vue'
import { toKhit, khitLabel, shortDate } from '@/lib/format'
import { useImageZoom } from '@/lib/imageZoom'
import type { MeasureRound, CrabType } from '@/types/api'

// ซูมรูป — ใช้ overlay กลาง (ข้อ 1)
const { openZoom } = useImageZoom()

// เปรียบเทียบ before/after ของปู 1 ตัว (รูป · น้ำหนัก · %ไข่/แน่น · วันที่ · จำนวนวัน) ข้อ 2
const props = defineProps<{
  before: MeasureRound | null
  after: MeasureRound | null
  type?: CrabType
}>()

const pctWord = computed(() => (props.type === 'EGG' ? 'ไข่' : props.type === 'MEAT' ? 'แน่น' : '%'))

function roundDate(r: MeasureRound | null): string {
  if (!r) return '—'
  return shortDate(r.measuredAt ?? r.recordedAt)
}

// จำนวนวัน before → after (คิดจากวันวัด ถ้าไม่มีใช้วันบันทึก) — ตรงกับ backend
const deltaDays = computed<number | null>(() => {
  if (!props.before || !props.after) return null
  const a = new Date(props.after.measuredAt ?? props.after.recordedAt).getTime()
  const b = new Date(props.before.measuredAt ?? props.before.recordedAt).getTime()
  return Math.round((a - b) / 86400000)
})
const deltaWeight = computed<number | null>(() => {
  const a = toKhit(props.after?.weightG)
  const b = toKhit(props.before?.weightG)
  if (a == null || b == null) return null
  return Math.round((a - b) * 10) / 10
})
const deltaPct = computed<number | null>(() => {
  if (props.after?.firmnessPct == null || props.before?.firmnessPct == null) return null
  return props.after.firmnessPct - props.before.firmnessPct
})
const signed = (n: number | null, suffix = '') =>
  n == null ? '—' : `${n > 0 ? '+' : ''}${n}${suffix}`
</script>

<template>
  <div class="cc-root">
    <div class="cc-grid">
      <!-- ก่อนหน้า -->
      <div class="cc-col">
        <div class="cc-head">ก่อนหน้า</div>
        <button type="button" class="cc-img" :class="{ 'cc-img-empty': !before?.imageUrl }" @click="openZoom(before?.imageUrl)">
          <img v-if="before?.imageUrl" :src="before.imageUrl" alt="ก่อนหน้า" />
          <v-icon v-else icon="mdi-image-off-outline" color="grey" />
        </button>
        <div class="cc-meta">
          <div class="cc-weight">{{ before ? khitLabel(before.weightG) : '—' }}</div>
          <div class="cc-pct" v-if="before?.firmnessPct != null">{{ pctWord }} {{ before.firmnessPct }}%</div>
          <div class="cc-date">{{ roundDate(before) }}</div>
        </div>
      </div>

      <v-icon icon="mdi-arrow-right-bold" class="cc-arrow" color="primary" />

      <!-- ล่าสุด -->
      <div class="cc-col">
        <div class="cc-head cc-head-after">ล่าสุด</div>
        <button type="button" class="cc-img" :class="{ 'cc-img-empty': !after?.imageUrl }" @click="openZoom(after?.imageUrl)">
          <img v-if="after?.imageUrl" :src="after.imageUrl" alt="ล่าสุด" />
          <v-icon v-else icon="mdi-image-off-outline" color="grey" />
        </button>
        <div class="cc-meta">
          <div class="cc-weight">{{ after ? khitLabel(after.weightG) : '—' }}</div>
          <div class="cc-pct" v-if="after?.firmnessPct != null">{{ pctWord }} {{ after.firmnessPct }}%</div>
          <div class="cc-date">{{ roundDate(after) }}</div>
        </div>
      </div>
    </div>

    <!-- แถบสรุปการเปลี่ยนแปลง -->
    <div v-if="before && after" class="cc-delta">
      <v-chip size="small" :color="deltaWeight != null && deltaWeight >= 0 ? 'success' : 'error'" variant="tonal">
        <v-icon start icon="mdi-scale" size="x-small" /> {{ signed(deltaWeight, ' ขีด') }}
      </v-chip>
      <v-chip size="small" :color="deltaPct != null && deltaPct >= 0 ? 'success' : 'error'" variant="tonal">
        <v-icon start icon="mdi-percent" size="x-small" /> {{ pctWord }} {{ signed(deltaPct, '%') }}
      </v-chip>
      <v-chip size="small" color="primary" variant="tonal">
        <v-icon start icon="mdi-calendar-range" size="x-small" /> {{ deltaDays != null ? deltaDays + ' วัน' : '—' }}
      </v-chip>
    </div>
    <div v-else class="cc-single text-caption text-medium-emphasis">
      ยังมีแค่รอบเดียว — วัด/ถ่ายรูปอีกครั้งเพื่อเปรียบเทียบพัฒนาการ
    </div>
  </div>
</template>

<style scoped>
.cc-root {
  display: flex;
  flex-direction: column;
  gap: 10px;
}
.cc-grid {
  display: flex;
  align-items: center;
  justify-content: center;
  gap: 8px;
}
.cc-col {
  flex: 1 1 0;
  min-width: 0;
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 4px;
}
.cc-head {
  font-size: 0.72rem;
  font-weight: 700;
  text-transform: uppercase;
  letter-spacing: 0.4px;
  opacity: 0.65;
}
.cc-head-after {
  color: rgb(var(--v-theme-primary));
  opacity: 1;
}
.cc-img {
  width: 100%;
  max-width: 150px;
  aspect-ratio: 1;
  border-radius: 12px;
  overflow: hidden;
  display: flex;
  align-items: center;
  justify-content: center;
  background: rgba(128, 128, 128, 0.12);
  border: 1px solid rgba(128, 128, 128, 0.2);
  cursor: pointer;
  padding: 0;
}
.cc-img img {
  width: 100%;
  height: 100%;
  object-fit: cover;
}
.cc-img-empty {
  cursor: default;
}
.cc-meta {
  text-align: center;
  line-height: 1.3;
}
.cc-weight {
  font-weight: 700;
  font-size: 0.95rem;
}
.cc-pct {
  font-size: 0.8rem;
}
.cc-date {
  font-size: 0.72rem;
  opacity: 0.7;
}
.cc-arrow {
  flex: 0 0 auto;
}
.cc-delta {
  display: flex;
  flex-wrap: wrap;
  gap: 6px;
  justify-content: center;
}
.cc-single {
  text-align: center;
}
</style>
