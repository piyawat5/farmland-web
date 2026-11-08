<script setup lang="ts">
import { ref, watch } from 'vue'

// ── การ์ดสภาพอากาศ (ข้อ 2.2) — Open-Meteo (ฟรี ไม่ต้อง API key, รองรับ CORS) ──
const props = defineProps<{
  lat: number | null
  lng: number | null
  place: string | null
  canConfig?: boolean
}>()
const emit = defineEmits<{ (e: 'configure'): void }>()

// พิกัด default = กรุงเทพฯ ถ้ายังไม่ตั้งค่า
const DEFAULT_LAT = 13.7563
const DEFAULT_LNG = 100.5018

type Current = {
  temp: number
  feels: number
  humidity: number
  wind: number
  code: number
}
type DailyItem = { date: string; code: number; tmax: number; tmin: number }

const loading = ref(true)
const error = ref<string | null>(null)
const current = ref<Current | null>(null)
const daily = ref<DailyItem[]>([])
const usingDefault = ref(false)

// WMO weather_code → ไอคอน + ข้อความไทย
function decode(code: number): { icon: string; text: string } {
  if (code === 0) return { icon: 'mdi-weather-sunny', text: 'ท้องฟ้าแจ่มใส' }
  if (code === 1) return { icon: 'mdi-weather-sunny', text: 'ส่วนใหญ่แจ่มใส' }
  if (code === 2) return { icon: 'mdi-weather-partly-cloudy', text: 'มีเมฆบางส่วน' }
  if (code === 3) return { icon: 'mdi-weather-cloudy', text: 'เมฆมาก' }
  if (code === 45 || code === 48) return { icon: 'mdi-weather-fog', text: 'มีหมอก' }
  if (code >= 51 && code <= 57) return { icon: 'mdi-weather-partly-rainy', text: 'ฝนปรอย' }
  if (code >= 61 && code <= 67) return { icon: 'mdi-weather-rainy', text: 'มีฝน' }
  if (code >= 71 && code <= 77) return { icon: 'mdi-weather-snowy', text: 'หิมะ' }
  if (code >= 80 && code <= 82) return { icon: 'mdi-weather-pouring', text: 'ฝนตกหนัก' }
  if (code === 85 || code === 86) return { icon: 'mdi-weather-snowy-heavy', text: 'หิมะตกหนัก' }
  if (code === 95) return { icon: 'mdi-weather-lightning', text: 'ฟ้าคะนอง' }
  if (code >= 96) return { icon: 'mdi-weather-lightning-rainy', text: 'ฟ้าคะนอง มีลูกเห็บ' }
  return { icon: 'mdi-weather-cloudy', text: 'ไม่ทราบ' }
}

const dayName = (iso: string) =>
  new Date(iso).toLocaleDateString('th-TH', { weekday: 'short' })

async function load() {
  loading.value = true
  error.value = null
  const lat = props.lat ?? DEFAULT_LAT
  const lng = props.lng ?? DEFAULT_LNG
  usingDefault.value = props.lat == null || props.lng == null
  try {
    const url =
      `https://api.open-meteo.com/v1/forecast?latitude=${lat}&longitude=${lng}` +
      `&current=temperature_2m,relative_humidity_2m,apparent_temperature,weather_code,wind_speed_10m` +
      `&daily=weather_code,temperature_2m_max,temperature_2m_min&timezone=auto&forecast_days=4`
    const res = await fetch(url)
    if (!res.ok) throw new Error(`HTTP ${res.status}`)
    const j = await res.json()
    current.value = {
      temp: Math.round(j.current.temperature_2m),
      feels: Math.round(j.current.apparent_temperature),
      humidity: Math.round(j.current.relative_humidity_2m),
      wind: Math.round(j.current.wind_speed_10m),
      code: j.current.weather_code,
    }
    const d = j.daily
    daily.value = (d.time as string[]).slice(1, 4).map((date, i) => ({
      date,
      code: d.weather_code[i + 1],
      tmax: Math.round(d.temperature_2m_max[i + 1]),
      tmin: Math.round(d.temperature_2m_min[i + 1]),
    }))
  } catch (e) {
    error.value = e instanceof Error ? e.message : 'โหลดสภาพอากาศไม่สำเร็จ'
  } finally {
    loading.value = false
  }
}

watch(() => [props.lat, props.lng], load, { immediate: true })
</script>

<template>
  <v-card class="weather-card" :elevation="4">
    <v-card-text class="pa-4">
      <div class="d-flex align-center mb-1">
        <v-icon icon="mdi-map-marker" size="small" class="me-1" />
        <span class="text-subtitle-2 font-weight-bold">{{ place || (usingDefault ? 'กรุงเทพฯ (ค่าเริ่มต้น)' : 'สภาพอากาศ') }}</span>
        <v-spacer />
        <v-btn
          v-if="canConfig"
          icon="mdi-cog"
          size="x-small"
          variant="text"
          title="ตั้งค่าตำแหน่ง"
          @click="emit('configure')"
        />
      </div>

      <div v-if="loading" class="py-4 text-center">
        <v-progress-circular indeterminate size="28" />
      </div>

      <v-alert v-else-if="error" type="warning" variant="tonal" density="compact">
        {{ error }}
      </v-alert>

      <template v-else-if="current">
        <div class="d-flex align-center">
          <v-icon :icon="decode(current.code).icon" size="64" class="me-3 weather-ico" />
          <div>
            <div class="weather-temp">{{ current.temp }}°</div>
            <div class="text-body-2">{{ decode(current.code).text }}</div>
          </div>
          <v-spacer />
          <div class="text-right text-body-2">
            <div><v-icon icon="mdi-water-percent" size="small" /> ความชื้น {{ current.humidity }}%</div>
            <div><v-icon icon="mdi-thermometer" size="small" /> รู้สึก {{ current.feels }}°</div>
            <div><v-icon icon="mdi-weather-windy" size="small" /> ลม {{ current.wind }} กม./ชม.</div>
          </div>
        </div>

        <!-- พยากรณ์ 3 วันถัดไป -->
        <div v-if="daily.length" class="d-flex justify-space-around mt-3 pt-3 forecast-row">
          <div v-for="d in daily" :key="d.date" class="text-center">
            <div class="text-caption font-weight-bold">{{ dayName(d.date) }}</div>
            <v-icon :icon="decode(d.code).icon" size="28" />
            <div class="text-caption">{{ d.tmax }}° / {{ d.tmin }}°</div>
          </div>
        </div>
      </template>
    </v-card-text>
  </v-card>
</template>

<style scoped>
.weather-card {
  background: linear-gradient(135deg, #4fc3f7 0%, #0277bd 100%);
  color: #fff;
  overflow: hidden;
}
.weather-temp {
  font-size: 2.4rem;
  font-weight: 800;
  line-height: 1;
}
.weather-ico {
  filter: drop-shadow(0 2px 4px rgba(0, 0, 0, 0.25));
}
.forecast-row {
  border-top: 1px solid rgba(255, 255, 255, 0.3);
}
</style>
