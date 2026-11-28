<script setup lang="ts">
import { onMounted, ref } from 'vue'
import { useRouter } from 'vue-router'
import { api } from '@/api'
import type { WaterSummary } from '@/api/types'
import { waterView, type WaterView } from '@/lib/water'
import { useFarmStore } from '@/stores/farm'
import HomeCard from './HomeCard.vue'

// สถานะน้ำทุกระบบ — แถวละระบบ "✓ น้ำปกติ" / "⚠ Mg ต่ำ" (ข้อความชุดเดียวกับแถบบนหน้ากล่องปู) · แตะ = ไปหน้าน้ำของระบบนั้น
const farm = useFarmStore()
const router = useRouter()
const rows = ref<{ id: number; name: string; view: WaterView | null; pending: number }[]>([])
const loading = ref(true)

onMounted(async () => {
  await farm.ensureLoaded()
  const sums = await Promise.all(farm.systems.map((s) => api.water.summary(s.id).catch(() => null as WaterSummary | null)))
  rows.value = farm.systems.map((s, i) => ({ id: s.id, name: s.name, view: waterView(sums[i]), pending: sums[i]?.pending ?? 0 }))
  loading.value = false
})

function go(r: { id: number; view: WaterView | null }) {
  if (farm.current?.id !== r.id) farm.select(r.id)
  router.push(r.view?.to ?? '/water')
}
</script>

<template>
  <HomeCard v-if="farm.systems.length" icon="💧" title="สถานะน้ำ" to="/water" more="หน้าน้ำ" :loading="loading">
    <div class="flex flex-col gap-2">
      <button v-for="r in rows" :key="r.id" type="button" class="fd-wrow" :class="`is-${r.view?.tone ?? 'muted'}`" @click="go(r)">
        <i v-if="r.view?.icon === '⚠'" class="pi pi-exclamation-triangle fd-wrow-icon" aria-hidden="true" />
        <span v-else class="fd-wrow-icon" aria-hidden="true">{{ r.view?.icon ?? '💧' }}</span>
        <span class="fd-wrow-main">
          <span v-if="rows.length > 1" class="fd-wrow-sys">{{ r.name }}</span>
          <span class="fd-wrow-text">{{ r.view?.text ?? 'ยังไม่ได้วัดค่าไหนเลย' }}</span>
          <span v-if="r.pending" class="fd-wrow-todo">ต้องใส่/ทำ {{ r.pending }} อย่าง</span>
        </span>
        <span v-if="r.view?.sub" class="fd-wrow-sub">{{ r.view.sub }}</span>
        <i class="pi pi-angle-right" />
      </button>
    </div>
  </HomeCard>
</template>

<style scoped lang="scss">
.fd-wrow {
  display: flex;
  align-items: center;
  gap: 0.6rem;
  width: 100%;
  min-height: 3.2rem;
  padding: 0.6rem 0.8rem;
  border: 0;
  border-radius: 0.8rem;
  color: inherit;
  font: inherit;
  text-align: left;
  cursor: pointer;
  background: color-mix(in srgb, #22c55e 12%, var(--surface-card));
  &.is-warn {
    background: color-mix(in srgb, #f59e0b 16%, var(--surface-card));
    .fd-wrow-icon {
      color: #d97706;
    }
  }
  &.is-muted {
    background: color-mix(in srgb, #0ea5e9 10%, var(--surface-card));
  }
  &.is-setup {
    background: color-mix(in srgb, #f59e0b 14%, var(--surface-card));
    .fd-wrow-icon {
      color: #f59e0b;
    }
  }
  &.is-warn .pi {
    color: #f59e0b;
  }
  &.is-ok .fd-wrow-icon {
    color: #16a34a;
  }
}
.fd-wrow-icon {
  font-size: 1.25rem;
  font-weight: 700;
  width: 1.5rem;
  text-align: center;
}
.fd-wrow-main {
  flex: 1;
  min-width: 0;
  display: flex;
  flex-direction: column;
}
.fd-wrow-sys {
  font-size: 0.85rem;
  color: var(--text-color-secondary);
}
.fd-wrow-text {
  font-weight: 600;
  font-size: 1.05rem;
}
.fd-wrow-todo {
  font-size: 0.9rem;
  color: var(--text-color-secondary);
}
.fd-wrow-sub {
  font-size: 0.85rem;
  color: var(--text-color-secondary);
  white-space: nowrap;
}
</style>
