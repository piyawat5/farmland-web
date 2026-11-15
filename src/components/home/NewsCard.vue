<script setup lang="ts">
import { onMounted } from 'vue'
import { useNewsStore } from '@/stores/news'
import { relDay } from '@/lib/date'
import HomeCard from './HomeCard.vue'

// การ์ด "ประกาศ" (P8): ประกาศทั่วไปที่ยังไม่ได้ปิด ใหม่สุดก่อน · ✕ = ไม่โชว์อีก · ไม่มีประกาศ = การ์ดซ่อนตัวเอง
const news = useNewsStore()
onMounted(() => news.load())
</script>

<template>
  <HomeCard v-if="news.general.length" icon="📢" title="ประกาศ" :sub="news.general.length > 1 ? `${news.general.length} เรื่อง` : null">
    <ul class="fd-news">
      <li v-for="a in news.general.slice(0, 3)" :key="a.id" :data-news="a.id">
        <div class="flex-1 min-w-0">
          <div class="font-semibold text-lg fd-news-title">{{ a.title }}</div>
          <p class="fd-news-body">{{ a.body }}</p>
          <div class="flex flex-wrap items-center gap-3 text-sm text-muted-color">
            <span>{{ relDay(a.startsAt) }}</span>
            <a v-if="a.linkUrl" :href="a.linkUrl" target="_blank" rel="noopener noreferrer" class="fd-news-link"><i class="pi pi-external-link" /> เปิดลิงก์</a>
          </div>
        </div>
        <Button icon="pi pi-times" severity="secondary" text rounded aria-label="ปิดประกาศนี้" class="fd-news-x" @click="news.ack(a.id)" />
      </li>
    </ul>
  </HomeCard>
</template>

<style scoped lang="scss">
.fd-news {
  list-style: none;
  margin: 0;
  padding: 0;
  display: flex;
  flex-direction: column;
  gap: 0.75rem;
  li {
    display: flex;
    align-items: flex-start;
    gap: 0.5rem;
    padding: 0.8rem 0.9rem;
    border-radius: 0.9rem;
    background: var(--surface-ground);
    border-left: 4px solid var(--p-primary-color);
  }
}
.fd-news-title {
  overflow-wrap: anywhere;
}
.fd-news-body {
  margin: 0.25rem 0 0.4rem;
  white-space: pre-line;
  overflow-wrap: anywhere;
}
.fd-news-link {
  display: inline-flex;
  align-items: center;
  gap: 0.3rem;
  color: var(--p-primary-color);
}
.fd-news-x {
  flex: 0 0 auto;
  width: 2.75rem;
  height: 2.75rem;
}
</style>
