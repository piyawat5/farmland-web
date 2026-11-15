<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { fmtDayShort } from '@/lib/date'
import type { HomePrefs, WeatherPlace } from '@/lib/home'
import { DEFAULT_PLACE, currentPosition, decodeWeather, fetchWeather, searchPlace, weatherHint, type Weather } from '@/lib/weather'
import { useAuthStore } from '@/stores/auth'
import HomeCard from './HomeCard.vue'

// อากาศที่ฟาร์ม (Open-Meteo) — วันนี้ + 3 วันข้างหน้า · ตั้งตำแหน่งด้วย GPS หรือค้นชื่ออำเภอ/จังหวัด
const auth = useAuthStore()
const prefs = computed(() => ((auth.me?.uiPrefs ?? {}) as { home?: HomePrefs }).home ?? {})
const place = computed<WeatherPlace>(() => prefs.value.weather ?? DEFAULT_PLACE)
const isDefault = computed(() => !prefs.value.weather)

const w = ref<Weather | null>(null)
const failed = ref(false)
watch(
  place,
  async (p) => {
    failed.value = false
    try {
      w.value = await fetchWeather(p)
    } catch {
      failed.value = true
    }
  },
  { immediate: true },
)
const now = computed(() => (w.value ? decodeWeather(w.value.code) : null))
const today = computed(() => w.value?.days[0] ?? null)
const next = computed(() => w.value?.days.slice(1, 4) ?? [])
const hint = computed(() => (w.value ? weatherHint(w.value) : null))

// ── ตั้งตำแหน่งฟาร์ม ──
const placeOpen = ref(false)
const q = ref('')
const results = ref<WeatherPlace[]>([])
const busy = ref(false)
const err = ref<string | null>(null)

function savePlace(p: WeatherPlace) {
  auth.savePrefs({ home: { ...prefs.value, weather: p } })
  placeOpen.value = false
}
async function useGps() {
  busy.value = true
  err.value = null
  try {
    const pos = await currentPosition()
    savePlace({ ...pos, name: 'ตำแหน่งฟาร์ม' })
  } catch (e) {
    err.value = e instanceof Error ? e.message : 'หาตำแหน่งไม่สำเร็จ'
  } finally {
    busy.value = false
  }
}
async function search() {
  if (!q.value.trim()) return
  busy.value = true
  err.value = null
  try {
    results.value = await searchPlace(q.value.trim())
    if (!results.value.length) err.value = 'ไม่เจอชื่อนี้ — ลองพิมพ์ชื่ออำเภอหรือจังหวัด'
  } catch {
    err.value = 'ค้นหาไม่สำเร็จ ลองใหม่อีกครั้ง'
  } finally {
    busy.value = false
  }
}
</script>

<template>
  <HomeCard icon="⛅" title="อากาศ" :sub="isDefault ? `${place.name} (ยังไม่ได้ตั้งตำแหน่งฟาร์ม)` : place.name" :loading="!w && !failed">
    <template #action>
      <Button icon="pi pi-map-marker" severity="secondary" text rounded aria-label="ตั้งตำแหน่งฟาร์ม" @click="placeOpen = true" />
    </template>
    <p v-if="failed" class="m-0 text-muted-color">โหลดสภาพอากาศไม่สำเร็จ (ต้องต่ออินเทอร์เน็ต)</p>
    <template v-else-if="w && now">
      <div class="fd-wx-now">
        <span class="fd-wx-icon" aria-hidden="true">{{ now.icon }}</span>
        <span class="fd-wx-temp">{{ w.temp }}°</span>
        <span class="fd-wx-text">
          <b>{{ now.text }}</b>
          <span class="block text-muted-color">ความชื้น {{ w.humidity }}% · รู้สึก {{ w.feels }}°</span>
          <span v-if="today" class="block text-muted-color">
            วันนี้ {{ today.tmin }}°–{{ today.tmax }}°<template v-if="today.rain != null"> · ฝน {{ today.rain }}%</template>
          </span>
        </span>
      </div>
      <p v-if="hint" class="fd-wx-hint">{{ hint }}</p>
      <div class="fd-wx-days">
        <div v-for="d in next" :key="d.date" class="fd-wx-day">
          <span class="text-sm text-muted-color">{{ fmtDayShort(d.date).split(' ').slice(0, 2).join(' ') }}</span>
          <span class="text-2xl" aria-hidden="true">{{ decodeWeather(d.code).icon }}</span>
          <span class="text-sm">{{ d.tmax }}° / {{ d.tmin }}°</span>
          <span v-if="d.rain != null" class="text-xs text-muted-color">ฝน {{ d.rain }}%</span>
        </div>
      </div>
    </template>

    <Dialog v-model:visible="placeOpen" modal header="📍 ตำแหน่งฟาร์ม" :style="{ width: '28rem' }" :breakpoints="{ '640px': '100vw' }">
      <div class="flex flex-col gap-3">
        <Button label="ใช้ตำแหน่งตอนนี้ (อยู่ที่ฟาร์ม)" icon="pi pi-map-marker" :loading="busy" @click="useGps" />
        <div class="text-center text-muted-color">หรือค้นชื่ออำเภอ / จังหวัด</div>
        <form class="flex gap-2" @submit.prevent="search">
          <InputText v-model="q" placeholder="เช่น มหาชัย, สมุทรสาคร" class="flex-1" />
          <Button type="submit" icon="pi pi-search" aria-label="ค้นหา" :disabled="!q.trim()" />
        </form>
        <Message v-if="err" severity="warn">{{ err }}</Message>
        <button v-for="r in results" :key="`${r.lat},${r.lng}`" type="button" class="fd-place" @click="savePlace(r)">
          <i class="pi pi-map-marker" /> {{ r.name }}
        </button>
      </div>
    </Dialog>
  </HomeCard>
</template>

<style scoped lang="scss">
.fd-wx-now {
  display: flex;
  align-items: center;
  gap: 0.75rem;
}
.fd-wx-icon {
  font-size: 2.6rem;
  line-height: 1;
}
.fd-wx-temp {
  font-size: 2.4rem;
  font-weight: 600;
  line-height: 1;
}
.fd-wx-text {
  flex: 1;
  min-width: 0;
  font-size: 0.95rem;
}
.fd-wx-hint {
  margin: 0.75rem 0 0;
  padding: 0.5rem 0.75rem;
  border-radius: 0.6rem;
  background: color-mix(in srgb, #f59e0b 14%, var(--surface-card));
}
.fd-wx-days {
  display: grid;
  grid-template-columns: repeat(3, 1fr);
  gap: 0.5rem;
  margin-top: 0.9rem;
  padding-top: 0.75rem;
  border-top: 1px solid var(--surface-border);
}
.fd-wx-day {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 0.1rem;
}
.fd-place {
  display: flex;
  align-items: center;
  gap: 0.5rem;
  min-height: 2.75rem;
  padding: 0 0.8rem;
  border: 1px solid var(--surface-border);
  border-radius: 0.6rem;
  background: transparent;
  color: inherit;
  font: inherit;
  text-align: left;
  cursor: pointer;
  &:hover {
    background: var(--surface-hover);
  }
}
</style>
