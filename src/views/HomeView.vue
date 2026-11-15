<script setup lang="ts">
import { computed, onMounted, ref, type Component } from 'vue'
import AnalysisCard from '@/components/home/AnalysisCard.vue'
import CheckDueCard from '@/components/home/CheckDueCard.vue'
import FeedStockCard from '@/components/home/FeedStockCard.vue'
import HomeLayoutDialog from '@/components/home/HomeLayoutDialog.vue'
import LotCostCard from '@/components/home/LotCostCard.vue'
import MenuCard from '@/components/home/MenuCard.vue'
import NewsCard from '@/components/home/NewsCard.vue'
import ProfitCard from '@/components/home/ProfitCard.vue'
import ReadyCard from '@/components/home/ReadyCard.vue'
import StartCard from '@/components/home/StartCard.vue'
import TasksCard from '@/components/home/TasksCard.vue'
import WaterCard from '@/components/home/WaterCard.vue'
import WeatherCard from '@/components/home/WeatherCard.vue'
import { fmtDayLong } from '@/lib/date'
import { HOME_PRESETS, activeCards, matchPreset, type HomeCardKey, type HomePrefs } from '@/lib/home'
import { useAuthStore } from '@/stores/auth'
import { useFarmStore } from '@/stores/farm'

// ════════════════════════════════════════════════════════════════════
//  หน้าแรก (P7 · ข้อ 4.3, 5.3) — ประกอบจากการ์ดที่ผู้ใช้เลือก (แบบสำเร็จรูป 3 แบบ หรือจัดเอง)
//  แต่ละการ์ดโหลดข้อมูลของตัวเอง → ปิดการ์ด = ไม่ยิงคำขอนั้น
//  การ์ดที่ไม่มีอะไรจะโชว์ (เช่น เริ่มต้นใช้งานที่ทำครบแล้ว) ซ่อนตัวเอง
// ════════════════════════════════════════════════════════════════════

const auth = useAuthStore()
const farm = useFarmStore()
const layoutOpen = ref(false)

onMounted(() => farm.ensureLoaded())

const CARD: Record<HomeCardKey, Component> = {
  start: StartCard,
  news: NewsCard,
  tasks: TasksCard,
  water: WaterCard,
  feed: FeedStockCard,
  ready: ReadyCard,
  checkDue: CheckDueCard,
  profit: ProfitCard,
  lotCost: LotCostCard,
  analysis: AnalysisCard,
  weather: WeatherCard,
  menu: MenuCard,
}
/** การ์ดที่กินเต็มความกว้างบนจอใหญ่ */
const WIDE = new Set<HomeCardKey>(['start', 'menu'])

const prefs = computed(() => ((auth.me?.uiPrefs ?? {}) as { home?: HomePrefs }).home)
const cards = computed(() => activeCards(prefs.value))
const presetName = computed(() => HOME_PRESETS.find((p) => p.key === matchPreset(cards.value))?.label ?? 'จัดเอง')

const hour = new Date().getHours()
const greet = hour < 12 ? 'อรุณสวัสดิ์' : hour < 17 ? 'สวัสดีตอนบ่าย' : 'สวัสดีตอนเย็น'
</script>

<template>
  <div class="flex flex-col gap-4">
    <div class="card fd-hello">
      <div class="flex-1 min-w-0">
        <h1 class="page-title">{{ greet }} {{ auth.displayName }} 👋</h1>
        <p class="page-sub">{{ fmtDayLong(new Date()) }}</p>
      </div>
      <Button icon="pi pi-sliders-h" :label="presetName" severity="secondary" outlined class="fd-layout-btn" aria-label="จัดหน้าแรก" data-tour="home-layout" @click="layoutOpen = true" />
    </div>

    <div v-if="cards.length" class="fd-home-grid">
      <div v-for="k in cards" :key="k" class="fd-home-slot" :class="{ 'is-wide': WIDE.has(k) }" :data-card="k">
        <component :is="CARD[k]" />
      </div>
    </div>
    <div v-else class="card text-center">
      <p class="m-0 mb-3 text-lg">ยังไม่ได้เลือกการ์ดบนหน้าแรก</p>
      <Button label="จัดหน้าแรก" icon="pi pi-sliders-h" @click="layoutOpen = true" />
    </div>

    <HomeLayoutDialog v-model:open="layoutOpen" />
  </div>
</template>

<style scoped lang="scss">
.card {
  margin-bottom: 0;
}
.fd-hello {
  display: flex;
  align-items: center;
  gap: 1rem;
}
.fd-layout-btn {
  flex: 0 0 auto;
  max-width: 45%;
  :deep(.p-button-label) {
    white-space: nowrap;
    overflow: hidden;
    text-overflow: ellipsis;
  }
}
// มือถือ: ปุ่มเหลือแค่ไอคอน (ชื่อแบบยาว ดันคำทักทายจนเหลือ 3 บรรทัด)
@media (max-width: 640px) {
  .fd-layout-btn :deep(.p-button-label) {
    display: none;
  }
}
.fd-home-grid {
  display: grid;
  grid-template-columns: minmax(0, 1fr);
  gap: 1rem;
  align-items: start;
}
// การ์ดที่ไม่มีอะไรโชว์ (v-if เป็นเท็จ เหลือแค่คอมเมนต์) → ไม่กินช่องในกริด
.fd-home-slot:empty {
  display: none;
}
@media (min-width: 1200px) {
  .fd-home-grid {
    grid-template-columns: repeat(2, minmax(0, 1fr));
  }
  .fd-home-slot.is-wide {
    grid-column: 1 / -1;
  }
}
</style>
