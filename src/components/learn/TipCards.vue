<script setup lang="ts">
import { computed, onMounted } from 'vue'
import { TIP_CARDS } from '@/content/tips'
import { canReadArticle, loadLearn } from '@/lib/learn'
import { useAuthStore } from '@/stores/auth'
import { useTipsStore } from '@/stores/tips'

// ════════════════════════════════════════════════════════════════════
//  การ์ดแนะนำ (L3): ระบบแรก / ล็อตแรก · ข้อความสั้น + "อ่านต่อ" ไปบทความ + "ซ่อน" (จำใน uiPrefs.tips)
//  ไม่ใช่ ⚠ (ไม่ต้องทำอะไร) · ปิดแล้วไม่ขึ้นอีก ล็อตใหม่ = การ์ดใหม่
// ════════════════════════════════════════════════════════════════════

const props = defineProps<{ systemId: number | null }>()
const auth = useAuthStore()
const tips = useTipsStore()
onMounted(() => void loadLearn())

const cards = computed(() =>
  tips.cardsFor(props.systemId).map((t) => {
    const c = TIP_CARDS[t.key]
    return { id: t.id, icon: c.icon, title: c.title, text: c.text(t), article: canReadArticle(c.article, auth.isAdmin) ? c.article : null }
  }),
)
</script>

<template>
  <div v-if="cards.length" class="flex flex-col gap-2">
    <div v-for="c in cards" :key="c.id" class="fd-tip">
      <span class="fd-tip-icon" aria-hidden="true">{{ c.icon }}</span>
      <div class="flex-1 min-w-0">
        <div class="font-semibold">{{ c.title }}</div>
        <div class="text-sm mt-1">{{ c.text }}</div>
        <div class="flex flex-wrap items-center gap-2 mt-2">
          <RouterLink v-if="c.article" :to="`/learn/${c.article}`" class="fd-tip-more">อ่านต่อ <i class="pi pi-arrow-right" /></RouterLink>
          <Button label="รู้แล้ว ซ่อน" size="small" severity="secondary" text class="ml-auto" @click="tips.dismiss(c.id)" />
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
</style>
