<script setup lang="ts">
import type { BugDetail, BugPhoto } from '@/api/types'
import { BUG_STATUS, deviceLabel } from '@/lib/community'
import { fmtDayShort, fmtTime, relDay } from '@/lib/date'
import { openPhotos } from '@/lib/photoViewer'

// เธรดของเรื่องที่แจ้ง (ผู้ใช้ + หลังบ้านใช้ตัวเดียวกัน)
// side = ฝั่งที่กำลังดู → ข้อความของฝั่งตัวเองชิดขวา · ทีมงานแสดงเป็น "ทีมงาน" เสมอ
const props = defineProps<{ bug: BugDetail; side: 'user' | 'admin' }>()

const when = (iso: string) => `${fmtDayShort(iso)} ${fmtTime(iso)} (${relDay(iso)})`
const view = (photos: BugPhoto[], i: number) => openPhotos(photos.map((p, k) => ({ url: p.url, title: `รูปที่ ${k + 1}` })), i)
const mineSide = (fromAdmin: boolean) => (props.side === 'admin' ? fromAdmin : !fromAdmin)
const who = (fromAdmin: boolean) => (fromAdmin ? 'ทีมงาน' : props.side === 'admin' ? props.bug.user?.name || props.bug.user?.email || 'ผู้ใช้' : 'คุณ')
</script>

<template>
  <div class="fd-thread">
    <!-- เรื่องที่แจ้ง -->
    <div class="fd-msg" :class="{ 'is-mine': mineSide(false) }">
      <div class="fd-msg-head">
        <b>{{ who(false) }}</b>
        <span>{{ when(bug.createdAt) }}</span>
      </div>
      <p class="fd-msg-body">{{ bug.body }}</p>
      <div v-if="bug.photos.length" class="fd-msg-photos">
        <button v-for="(p, i) in bug.photos" :key="p.url" type="button" :aria-label="`ดูรูปที่ ${i + 1}`" @click="view(bug.photos, i)">
          <img :src="p.url" alt="" />
        </button>
      </div>
      <div class="fd-msg-meta">
        <span v-if="bug.pageTitle || bug.page"><i class="pi pi-window-maximize" /> {{ bug.pageTitle || bug.page }}<template v-if="side === 'admin' && bug.page && bug.pageTitle"> ({{ bug.page }})</template></span>
        <span><i class="pi pi-mobile" /> {{ deviceLabel(bug.device) }}</span>
      </div>
      <div v-if="side === 'admin' && bug.device?.ua" class="fd-msg-ua">{{ bug.device.ua }}</div>
    </div>

    <template v-for="c in bug.comments" :key="c.id">
      <div v-if="c.status" class="fd-status-line">
        <Tag :value="BUG_STATUS[c.status].label" :severity="BUG_STATUS[c.status].severity" :icon="BUG_STATUS[c.status].icon" />
        <span>ทีมงานเปลี่ยนสถานะ · {{ when(c.createdAt) }}</span>
      </div>
      <div v-if="c.body || c.photos.length" class="fd-msg" :class="{ 'is-mine': mineSide(c.fromAdmin), 'is-team': c.fromAdmin }">
        <div class="fd-msg-head">
          <b>{{ who(c.fromAdmin) }}</b>
          <span>{{ when(c.createdAt) }}</span>
        </div>
        <p v-if="c.body" class="fd-msg-body">{{ c.body }}</p>
        <div v-if="c.photos.length" class="fd-msg-photos">
          <button v-for="(p, i) in c.photos" :key="p.url" type="button" :aria-label="`ดูรูปที่ ${i + 1}`" @click="view(c.photos, i)">
            <img :src="p.url" alt="" />
          </button>
        </div>
      </div>
    </template>
  </div>
</template>

<style scoped lang="scss">
.fd-thread {
  display: flex;
  flex-direction: column;
  gap: 0.75rem;
}
.fd-msg {
  align-self: flex-start;
  max-width: 92%;
  padding: 0.75rem 0.9rem;
  border-radius: 1rem;
  border-top-left-radius: 0.25rem;
  background: var(--surface-ground);
  &.is-mine {
    align-self: flex-end;
    border-top-left-radius: 1rem;
    border-top-right-radius: 0.25rem;
    background: color-mix(in srgb, var(--p-primary-color) 14%, var(--surface-card));
  }
  &.is-team:not(.is-mine) {
    border: 1px solid color-mix(in srgb, var(--p-primary-color) 35%, transparent);
  }
}
.fd-msg-head {
  display: flex;
  flex-wrap: wrap;
  gap: 0.25rem 0.6rem;
  align-items: baseline;
  font-size: 0.85rem;
  color: var(--text-color-secondary);
  b {
    color: var(--text-color);
    font-size: 0.95rem;
  }
}
.fd-msg-body {
  margin: 0.35rem 0 0;
  white-space: pre-line;
  overflow-wrap: anywhere;
  line-height: 1.6;
}
.fd-msg-photos {
  display: flex;
  flex-wrap: wrap;
  gap: 0.5rem;
  margin-top: 0.6rem;
  button {
    width: 5rem;
    height: 5rem;
    padding: 0;
    border: 0;
    border-radius: 0.6rem;
    overflow: hidden;
    cursor: zoom-in;
    background: var(--surface-card);
  }
  img {
    width: 100%;
    height: 100%;
    object-fit: cover;
  }
}
.fd-msg-meta {
  display: flex;
  flex-wrap: wrap;
  gap: 0.25rem 0.9rem;
  margin-top: 0.6rem;
  font-size: 0.85rem;
  color: var(--text-color-secondary);
  i {
    font-size: 0.8rem;
  }
}
.fd-msg-ua {
  margin-top: 0.3rem;
  font-size: 0.75rem;
  color: var(--text-color-secondary);
  overflow-wrap: anywhere;
}
.fd-status-line {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: center;
  gap: 0.5rem;
  font-size: 0.85rem;
  color: var(--text-color-secondary);
}
</style>
