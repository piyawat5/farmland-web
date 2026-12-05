<script setup lang="ts">
import { computed, onMounted } from 'vue'
import { EGG_REFS, learnImg } from '@/content/learn'
import { openPhotos } from '@/lib/photoViewer'
import { canReadArticle, loadLearn } from '@/lib/learn'
import { useAuthStore } from '@/stores/auth'

// ════════════════════════════════════════════════════════════════════
//  เทียบรูปส่องไข่ (L2 · ข้อ 5.2 · สวิตช์ egg_compare) — เปิดจากลิงก์ "📷 เทียบรูป" ข้างช่อง % ไข่
//  รูปของปูตัวนี้ (ถ้าเพิ่งถ่าย) อยู่บน · แถบรูปตัวอย่างของฟาร์มทีมงาน 0-90% · แตะรูป = ได้ % นั้น · 🔍 = ดูใหญ่
// ════════════════════════════════════════════════════════════════════

const pct = defineModel<number | null>({ required: true })
defineProps<{ photoUrl?: string | null }>()
const auth = useAuthStore()
onMounted(() => void loadLearn())

const big = EGG_REFS.map((r) => ({
  url: learnImg(r.id, 1280),
  title: `ไข่ ${r.pct}%`,
  subtitle: r.note,
}))
const article = computed(() => canReadArticle('egg-candling', auth.isAdmin))
</script>

<template>
  <div class="fd-ecmp">
    <div v-if="photoUrl" class="fd-ecmp-mine">
      <button type="button" class="fd-ecmp-mine-img" aria-label="ดูรูปของปูตัวนี้ใหญ่" @click="openPhotos([{ url: photoUrl, title: 'รูปที่เพิ่งถ่าย' }])">
        <img :src="photoUrl" alt="รูปส่องไข่ของปูตัวนี้" />
      </button>
      <span class="text-sm text-muted-color">รูปของคุณ · เทียบกับรูปตัวอย่างด้านล่าง</span>
    </div>
    <div class="fd-ecmp-strip" role="listbox" aria-label="รูปตัวอย่าง % ไข่">
      <div v-for="(r, i) in EGG_REFS" :key="r.id" class="fd-ecmp-item" :class="{ 'is-on': pct === r.pct }">
        <button type="button" class="fd-ecmp-pick" role="option" :aria-selected="pct === r.pct" :aria-label="`ใช้ ${r.pct}% ${r.note}`" @click="pct = r.pct">
          <img :src="learnImg(r.id, 240)" :alt="`ส่องไข่ ${r.pct}%`" loading="lazy" width="240" height="240" />
          <span class="fd-ecmp-pct">{{ r.pct }}%</span>
          <i v-if="pct === r.pct" class="pi pi-check fd-ecmp-check" />
        </button>
        <button type="button" class="fd-ecmp-zoom" :aria-label="`ดูรูป ${r.pct}% ใหญ่`" @click="openPhotos(big, i)">
          <i class="pi pi-search-plus" />
        </button>
        <div class="fd-ecmp-note">{{ r.note }}</div>
      </div>
    </div>
    <div class="flex flex-wrap items-center gap-x-3 gap-y-1 text-sm text-muted-color">
      <span>แตะรูปที่ใกล้ที่สุด = ใส่ % ให้ · รูปจากฟาร์มทีมงาน</span>
      <a v-if="article" href="/learn/egg-candling" target="_blank" rel="noopener" class="fd-link">วิธีส่องไข่</a>
    </div>
  </div>
</template>

<style scoped lang="scss">
.fd-ecmp {
  display: flex;
  flex-direction: column;
  gap: 0.6rem;
  padding: 0.7rem;
  border-radius: 0.9rem;
  border: 1px solid var(--surface-border);
}
.fd-ecmp-mine {
  display: flex;
  flex-direction: column;
  gap: 0.3rem;
}
.fd-ecmp-mine-img {
  padding: 0;
  border: 0;
  border-radius: 0.75rem;
  overflow: hidden;
  background: #000;
  cursor: zoom-in;
  img {
    display: block;
    width: 100%;
    max-height: 13rem;
    object-fit: contain;
  }
}
.fd-ecmp-strip {
  display: flex;
  gap: 0.55rem;
  overflow-x: auto;
  padding-bottom: 0.3rem;
  scroll-snap-type: x proximity;
}
.fd-ecmp-item {
  position: relative;
  flex: 0 0 7.5rem;
  scroll-snap-align: start;
}
.fd-ecmp-pick {
  position: relative;
  display: block;
  width: 100%;
  aspect-ratio: 1;
  padding: 0;
  border: 0;
  border-radius: 0.75rem;
  overflow: hidden;
  background: #000;
  cursor: pointer;
  img {
    width: 100%;
    height: 100%;
    object-fit: cover;
    display: block;
  }
}
.fd-ecmp-item.is-on .fd-ecmp-pick {
  box-shadow: 0 0 0 3px var(--p-primary-color);
}
.fd-ecmp-pct {
  position: absolute;
  left: 0.35rem;
  top: 0.35rem;
  padding: 0.05rem 0.45rem;
  border-radius: 999px;
  background: rgba(0, 0, 0, 0.72);
  color: #fff;
  font-weight: 700;
}
.fd-ecmp-check {
  position: absolute;
  right: 0.4rem;
  bottom: 0.4rem;
  padding: 0.3rem;
  border-radius: 999px;
  background: var(--p-primary-color);
  color: var(--p-primary-contrast-color);
  font-size: 0.8rem;
}
.fd-ecmp-zoom {
  position: absolute;
  right: 0.3rem;
  top: 0.3rem;
  width: 2rem;
  height: 2rem;
  display: grid;
  place-items: center;
  border: 0;
  border-radius: 999px;
  background: rgba(0, 0, 0, 0.6);
  color: #fff;
  cursor: zoom-in;
}
.fd-ecmp-note {
  margin-top: 0.25rem;
  font-size: 0.8rem;
  line-height: 1.35;
  color: var(--text-color-secondary);
  display: -webkit-box;
  -webkit-line-clamp: 3;
  line-clamp: 3;
  -webkit-box-orient: vertical;
  overflow: hidden;
}
.fd-link {
  color: var(--p-primary-color);
  text-decoration: underline;
}
</style>
