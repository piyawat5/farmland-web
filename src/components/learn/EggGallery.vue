<script setup lang="ts">
import { EGG_REFS, learnImg } from '@/content/learn'
import { openPhotos } from '@/lib/photoViewer'

// รูปส่องไข่อ้างอิง 0-90% (บทความ "ส่องไข่") · แตะ = ดูใหญ่ในตัวดูรูปกลาง เลื่อนซ้าย-ขวาเทียบได้

const items = EGG_REFS.map((r) => ({ url: learnImg(r.id, 1280), title: `ไข่ ${r.pct}%`, subtitle: r.note }))
</script>

<template>
  <ul class="fd-egg-grid">
    <li v-for="(r, i) in EGG_REFS" :key="r.id">
      <button type="button" class="fd-egg" :aria-label="`ไข่ ${r.pct}% ${r.note}`" @click="openPhotos(items, i)">
        <img :src="learnImg(r.id, 360)" :alt="`ส่องไข่ ${r.pct}%`" loading="lazy" width="360" height="360" />
        <span class="fd-egg-pct">{{ r.pct }}%</span>
      </button>
      <div class="fd-egg-note">{{ r.note }}</div>
    </li>
  </ul>
</template>

<style scoped lang="scss">
.fd-egg-grid {
  list-style: none;
  margin: 0;
  padding: 0;
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 0.9rem 0.75rem;
}
@media (min-width: 640px) {
  .fd-egg-grid {
    grid-template-columns: repeat(3, minmax(0, 1fr));
  }
}
@media (min-width: 1100px) {
  .fd-egg-grid {
    grid-template-columns: repeat(4, minmax(0, 1fr));
  }
}
.fd-egg {
  position: relative;
  display: block;
  width: 100%;
  padding: 0;
  border: 0;
  border-radius: 0.9rem;
  overflow: hidden;
  background: #000;
  cursor: zoom-in;
  aspect-ratio: 1;

  img {
    width: 100%;
    height: 100%;
    object-fit: cover;
    display: block;
  }
}
.fd-egg-pct {
  position: absolute;
  left: 0.5rem;
  top: 0.5rem;
  padding: 0.15rem 0.6rem;
  border-radius: 999px;
  background: rgba(0, 0, 0, 0.72);
  color: #fff;
  font-weight: 700;
  font-size: 1.05rem;
}
.fd-egg-note {
  margin-top: 0.35rem;
  font-size: 0.95rem;
  line-height: 1.4;
  color: var(--text-color-secondary);
}
</style>
