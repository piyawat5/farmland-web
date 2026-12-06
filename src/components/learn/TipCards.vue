<script setup lang="ts">
import { computed, onMounted } from 'vue'
import type { Tip, TipKey } from '@/api/types'
import { TIP_CARDS, type TipPlace } from '@/content/tips'
import { canReadArticle, loadLearn } from '@/lib/learn'
import { useAuthStore } from '@/stores/auth'
import { useTipsStore } from '@/stores/tips'

// ════════════════════════════════════════════════════════════════════
//  การ์ดแนะนำ: ข้อความสั้น + "อ่านต่อ" ไปบทความ + "ซ่อน" (จำใน uiPrefs.tips)
//  ไม่ใช่ ⚠ (ไม่ต้องทำอะไร) · ปิดแล้วไม่ขึ้นอีก (เหตุการณ์ใหม่ = การ์ดใหม่)
//  place: crabs = หน้ากล่องปู (การ์ดปูรายตัวหลายตัวรวมเป็นใบเดียว · แตะชื่อ = เปิดปูตัวนั้น) · water = หน้าน้ำ · crab = ป๊อปอัปปู
// ════════════════════════════════════════════════════════════════════

const props = withDefaults(defineProps<{ systemId: number | null; place?: TipPlace; crabId?: number | null }>(), { place: 'crabs', crabId: null })
const emit = defineEmits<{ crab: [number] }>()
const auth = useAuthStore()
const tips = useTipsStore()
onMounted(() => void loadLearn())

interface Card {
  key: string
  ids: string[]
  icon: string
  title: string
  text: string
  article: string | null
  action: { label: string; icon: string; to: string } | null
  crabs: { id: number; name: string }[]
}

const cards = computed<Card[]>(() => {
  const rows = tips.cardsFor(props.systemId, props.place, props.crabId)
  const out: Card[] = []
  const groups = new Map<TipKey, Tip[]>()
  const make = (key: string, ts: Tip[]): Card => {
    const c = TIP_CARDS[ts[0].key]
    const many = ts.length > 1 && !!c.group
    return {
      key,
      ids: ts.map((t) => t.id),
      icon: c.icon,
      title: c.title,
      text: many ? c.group!(ts) : c.text(ts[0]),
      article: c.article && canReadArticle(c.article, auth.isAdmin) ? c.article : null,
      action: c.action && c.action.notOn !== props.place ? c.action : null,
      crabs:
        props.place === 'crabs'
          ? ts.flatMap((t) => (t.crabIds ?? []).map((id) => ({ id, name: typeof t.facts.name === 'string' ? t.facts.name : String(id) })))
          : [],
    }
  }
  for (const t of rows) {
    if (props.place === 'crabs' && TIP_CARDS[t.key].group && t.crabIds?.length) {
      groups.set(t.key, [...(groups.get(t.key) ?? []), t])
      continue
    }
    out.push(make(t.id, [t]))
  }
  for (const [key, ts] of groups) out.push(make(`group:${key}`, ts))
  return out
})
</script>

<template>
  <div v-if="cards.length" class="flex flex-col gap-2">
    <div v-for="c in cards" :key="c.key" class="fd-tip">
      <span class="fd-tip-icon" aria-hidden="true">{{ c.icon }}</span>
      <div class="flex-1 min-w-0">
        <div class="font-semibold">{{ c.title }}</div>
        <div class="text-sm mt-1">{{ c.text }}</div>
        <div v-if="c.crabs.length" class="flex flex-wrap gap-1 mt-2">
          <button v-for="k in c.crabs" :key="k.id" type="button" class="fd-tip-crab" @click="emit('crab', k.id)">🦀 {{ k.name }}</button>
        </div>
        <div class="flex flex-wrap items-center gap-2 mt-2">
          <RouterLink v-if="c.action" :to="c.action.to" class="fd-tip-action"><i :class="c.action.icon" /> {{ c.action.label }}</RouterLink>
          <RouterLink v-if="c.article" :to="`/learn/${c.article}`" class="fd-tip-more">อ่านต่อ <i class="pi pi-arrow-right" /></RouterLink>
          <Button label="รู้แล้ว ซ่อน" size="small" severity="secondary" text class="ml-auto" @click="tips.dismiss(c.ids)" />
        </div>
      </div>
    </div>
  </div>
</template>

<style scoped lang="scss">
.fd-tip {
  display: flex;
  align-items: flex-start;
  gap: 0.75rem;
  padding: 0.8rem 1rem;
  border-radius: 1rem;
  border-left: 5px solid var(--p-primary-color);
  background: color-mix(in srgb, var(--p-primary-color) 9%, var(--surface-card));
}
.fd-tip-icon {
  font-size: 1.8rem;
  line-height: 1;
}
.fd-tip-more {
  color: var(--p-primary-color);
  font-weight: 600;
  text-decoration: none;
  .pi {
    font-size: 0.8rem;
  }
}
.fd-tip-action {
  display: inline-flex;
  align-items: center;
  gap: 0.35rem;
  padding: 0.35rem 0.8rem;
  border-radius: 999px;
  font-weight: 600;
  text-decoration: none;
  color: var(--p-primary-contrast-color);
  background: var(--p-primary-color);
  .pi {
    font-size: 0.8rem;
  }
}
.fd-tip-crab {
  padding: 0.3rem 0.7rem;
  border-radius: 999px;
  border: 1px solid color-mix(in srgb, var(--p-primary-color) 45%, transparent);
  background: var(--surface-card);
  color: var(--text-color);
  font: inherit;
  font-size: 0.875rem;
  cursor: pointer;
}
</style>
