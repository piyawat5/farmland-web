<script setup lang="ts">
import { computed } from 'vue'
import { useRouter } from 'vue-router'
import type { FarmBox, FarmCrab, SystemLayout } from '@/api/types'
import { boxLabel, crabTypeOf, pctLabel, tieLabel } from '@/lib/farm'
import { fmtWeight } from '@/lib/format'
import { fmtDayWithRel } from '@/lib/date'
import { openPhotos } from '@/lib/photoViewer'
import { useAuthStore } from '@/stores/auth'
import { useFarmStore } from '@/stores/farm'

// ════════════════════════════════════════════════════════════════════
//  กล่องปูในหมู่บ้าน — ดูอย่างเดียว (แขกเห็นเท่าที่ยืนดูกล่องจริงจะเห็น: รูป น้ำหนัก % เลี้ยงมากี่วัน)
//  เจ้าของ → ปุ่ม "เปิดในหน้ากล่องปู" ไปเช็ค/แก้ที่หน้าจริง (ไม่ทำทางแก้ซ้ำที่นี่)
// ════════════════════════════════════════════════════════════════════
const open = defineModel<boolean>('open', { required: true })
const props = defineProps<{ box: FarmBox | null; layout: SystemLayout; isOwner: boolean; systemId: number }>()

const router = useRouter()
const auth = useAuthStore()
const farm = useFarmStore()
const unit = computed(() => auth.me?.weightUnit ?? 'KHIT')
const title = computed(() => (props.box ? `กล่อง ${boxLabel(props.layout, props.box.side, props.box.code)}` : 'กล่อง'))

function photo(c: FarmCrab) {
  if (!c.lastPhotoUrl) return
  const pct = pctLabel(c.type)
  openPhotos([
    {
      url: c.lastPhotoUrl,
      title: `${title.value} · ${c.name}`,
      subtitle: [c.lastCheckedAt ? `เช็ค${fmtDayWithRel(c.lastCheckedAt)}` : null, c.lastWeightG != null ? fmtWeight(c.lastWeightG, unit.value) : null, pct && c.lastPct != null ? `${pct} ${c.lastPct}%` : null]
        .filter(Boolean)
        .join(' · '),
    },
  ])
}

function goCrabs() {
  farm.select(props.systemId)
  open.value = false
  void router.push('/crabs')
}
</script>

<template>
  <Dialog v-model:visible="open" modal :header="title" :style="{ width: '28rem' }" :breakpoints="{ '640px': '96vw' }" :draggable="false" class="fd-farmbox-dialog">
    <p v-if="!box?.crabs.length" class="m-0 py-4 text-center text-muted-color">กล่องนี้ว่างอยู่</p>
    <div v-else class="flex flex-col gap-3">
      <div v-for="c in box.crabs" :key="c.id" class="fb-crab">
        <button type="button" class="fb-photo" :disabled="!c.lastPhotoUrl" :aria-label="c.lastPhotoUrl ? 'ดูรูป' : 'ไม่มีรูป'" @click="photo(c)">
          <img v-if="c.lastPhotoUrl" :src="c.lastPhotoUrl" alt="" loading="lazy" />
          <span v-else aria-hidden="true">🦀</span>
        </button>
        <div class="min-w-0 flex-1">
          <div class="flex items-center gap-2">
            <span v-if="c.cableTieColor" class="fb-dot" :style="{ background: c.cableTieColor }" :title="tieLabel(c.cableTieColor) ?? ''" />
            <span class="font-semibold truncate">{{ c.name }}</span>
            <Tag :value="crabTypeOf(c.type).label" severity="secondary" class="ml-auto" />
          </div>
          <div class="fb-stats">
            <span v-if="c.lastWeightG != null">⚖️ {{ fmtWeight(c.lastWeightG, unit) }}</span>
            <span v-if="pctLabel(c.type) && c.lastPct != null">🥚 {{ pctLabel(c.type) }} {{ c.lastPct }}%</span>
            <span>📅 เลี้ยงมา {{ c.days }} วัน</span>
          </div>
          <div v-if="c.lastCheckedAt" class="text-sm text-muted-color">เช็คล่าสุด{{ fmtDayWithRel(c.lastCheckedAt) }}</div>
        </div>
      </div>
    </div>
    <template #footer>
      <Button v-if="isOwner" label="เปิดในหน้ากล่องปู" icon="pi pi-external-link" severity="secondary" class="mr-auto" @click="goCrabs" />
      <Button label="ปิด" @click="open = false" />
    </template>
  </Dialog>
</template>

<style scoped>
.fb-crab {
  display: flex;
  gap: 12px;
  align-items: flex-start;
  padding: 10px;
  border: 1px solid var(--p-content-border-color);
  border-radius: 12px;
}
.fb-photo {
  flex: 0 0 auto;
  width: 76px;
  height: 76px;
  display: flex;
  align-items: center;
  justify-content: center;
  overflow: hidden;
  padding: 0;
  border: 0;
  border-radius: 10px;
  background: color-mix(in srgb, var(--p-text-color) 8%, transparent);
  font-size: 2rem;
  cursor: pointer;
}
.fb-photo:disabled {
  cursor: default;
}
.fb-photo img {
  width: 100%;
  height: 100%;
  object-fit: cover;
}
.fb-dot {
  width: 12px;
  height: 12px;
  flex: 0 0 auto;
  border-radius: 50%;
  box-shadow: 0 0 0 1px rgba(0, 0, 0, 0.25);
}
.fb-stats {
  display: flex;
  flex-wrap: wrap;
  gap: 4px 12px;
  margin: 4px 0 2px;
}
</style>
