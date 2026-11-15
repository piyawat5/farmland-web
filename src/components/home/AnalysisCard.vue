<script setup lang="ts">
import { computed, onMounted, ref } from 'vue'
import { api } from '@/api'
import type { FeedAnalysis } from '@/api/types'
import { eatHeadline, growthHeadline } from '@/lib/analysisText'
import AnalysisDialog from './AnalysisDialog.vue'
import HomeCard from './HomeCard.vue'

// วิเคราะห์อาหาร v2 (ข้อ 4.8) — ทั้งฟาร์ม 180 วันล่าสุด · การ์ดโชว์แค่ข้อสรุป แตะดูรายละเอียดในหน้าต่าง
const data = ref<FeedAnalysis | null>(null)
const failed = ref(false)
const open = ref(false)

onMounted(async () => {
  try {
    data.value = await api.feed.analysis(180)
  } catch {
    failed.value = true
  }
})

const growth = computed(() => (data.value ? growthHeadline(data.value) : null))
const eat = computed(() => (data.value ? eatHeadline(data.value) : null))
</script>

<template>
  <HomeCard icon="🔬" title="วิเคราะห์อาหาร" sub="ทั้งฟาร์ม · 180 วันล่าสุด" :loading="!data && !failed">
    <p v-if="failed" class="m-0 text-muted-color">โหลดผลวิเคราะห์ไม่สำเร็จ</p>
    <template v-else-if="data && growth && eat">
      <div class="fd-an-line" :class="{ 'is-wait': !growth.done }">
        <span class="fd-an-emoji" aria-hidden="true">{{ growth.emoji }}</span>
        <span>
          <b>{{ growth.text }}</b>
          <span v-for="d in growth.detail" :key="d" class="block text-muted-color">{{ d }}</span>
        </span>
      </div>
      <div class="fd-an-line" :class="{ 'is-wait': !eat.done }">
        <span class="fd-an-emoji" aria-hidden="true">{{ eat.emoji }}</span>
        <span>
          {{ eat.text }}
          <span v-for="d in eat.detail" :key="d" class="block text-muted-color">{{ d }}</span>
        </span>
      </div>
      <Button label="ดูรายละเอียด" icon="pi pi-chart-bar" severity="secondary" outlined class="mt-2" @click="open = true" />
    </template>
    <AnalysisDialog v-model:open="open" />
  </HomeCard>
</template>

<style scoped lang="scss">
.fd-an-line {
  display: flex;
  gap: 0.6rem;
  align-items: flex-start;
  padding: 0.35rem 0;
  font-size: 1.05rem;
  line-height: 1.45;
}
.fd-an-emoji {
  font-size: 1.4rem;
  line-height: 1.1;
}
</style>
