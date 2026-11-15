<script setup lang="ts">
import { computed, onMounted, ref } from 'vue'
import { api } from '@/api'
import { startTour, toursSeen } from '@/lib/tour'
import { TOURS } from '@/lib/tours'

// ════════════════════════════════════════════════════════════════════
//  สอนใช้งาน (P8 · ข้อ 4.18 / 5.11) — การ์ดใหญ่ทีละเรื่อง
//  ▶ สอนทีละขั้น = พาไปชี้ปุ่มจริง (TourOverlay) · 🎬 ดูคลิป = ลิงก์ที่แอดมินใส่ในหลังบ้าน (ยังไม่มี = ไม่โชว์ปุ่ม)
// ════════════════════════════════════════════════════════════════════

const videos = ref<Record<string, string>>({})
onMounted(async () => {
  try {
    videos.value = await api.learn.videos()
  } catch {
    /* ไม่มีคลิปก็ยังสอนทีละขั้นได้ */
  }
})
const seen = computed(() => toursSeen())
</script>

<template>
  <div class="flex flex-col gap-4">
    <div class="card fd-head">
      <h1 class="page-title">สอนใช้งาน</h1>
      <p class="page-sub">แตะ ▶ แล้วระบบพาไปชี้ที่ปุ่มจริงทีละขั้น · ดูซ้ำได้เรื่อยๆ</p>
    </div>

    <div class="fd-learn-grid">
      <article v-for="t in TOURS" :key="t.key" class="card fd-learn" :data-topic="t.key">
        <div class="flex items-start gap-3">
          <span class="fd-learn-icon" aria-hidden="true">{{ t.icon }}</span>
          <div class="flex-1 min-w-0">
            <h2 class="fd-learn-title">{{ t.title }}</h2>
            <p class="fd-learn-desc">{{ t.desc }}</p>
            <div class="flex flex-wrap items-center gap-2 text-sm text-muted-color">
              <span>{{ t.steps.length }} ขั้น</span>
              <Tag v-if="seen[t.key]" value="ดูแล้ว" severity="success" icon="pi pi-check" />
            </div>
          </div>
        </div>
        <div class="fd-learn-actions">
          <Button label="สอนทีละขั้น" icon="pi pi-play" class="flex-1 fd-learn-play" @click="startTour(t.key)" />
          <a v-if="videos[t.key]" :href="videos[t.key]" target="_blank" rel="noopener noreferrer" class="p-button p-button-secondary p-button-outlined flex-1 fd-learn-clip">
            <i class="pi pi-video" />
            <span>ดูคลิป</span>
          </a>
        </div>
      </article>
    </div>

    <div class="card fd-ask">
      <span class="text-2xl" aria-hidden="true">🙋</span>
      <div class="flex-1 min-w-0">
        <div class="font-semibold">ยังสงสัย หรือใช้แล้วไม่เป็นอย่างที่คิด?</div>
        <div class="text-muted-color text-sm">บอกทีมงานได้เลย ตอบในเรื่องที่แจ้ง</div>
      </div>
      <router-link to="/community?tab=bugs" class="p-button p-button-secondary p-button-outlined">ถามทีมงาน</router-link>
    </div>
  </div>
</template>

<style scoped lang="scss">
.card {
  margin-bottom: 0;
}
.fd-learn-grid {
  display: grid;
  grid-template-columns: minmax(0, 1fr);
  gap: 1rem;
}
@media (min-width: 900px) {
  .fd-learn-grid {
    grid-template-columns: repeat(2, minmax(0, 1fr));
  }
}
.fd-learn {
  display: flex;
  flex-direction: column;
  justify-content: space-between;
  gap: 1rem;
}
.fd-learn-icon {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  flex: 0 0 auto;
  width: 3.25rem;
  height: 3.25rem;
  border-radius: 1rem;
  background: color-mix(in srgb, var(--p-primary-color) 14%, transparent);
  font-size: 1.7rem;
}
.fd-learn-title {
  margin: 0;
  font-size: 1.2rem;
  font-weight: 600;
}
.fd-learn-desc {
  margin: 0.2rem 0 0.4rem;
  color: var(--text-color-secondary);
}
.fd-learn-actions {
  display: flex;
  flex-wrap: wrap;
  gap: 0.6rem;
  :deep(.p-button),
  .p-button {
    min-height: 2.9rem;
    justify-content: center;
    gap: 0.5rem;
    text-decoration: none;
  }
}
.fd-ask {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 0.9rem;
  .p-button {
    text-decoration: none;
  }
}
</style>
