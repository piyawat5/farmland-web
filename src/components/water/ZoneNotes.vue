<script setup lang="ts">
import { computed, onMounted } from 'vue'
import type { WaterState } from '@/api/types'
import { DANGER_POPUP_KEYS, DANGER_STEPS, WATCH_TEXT, ammoniaNote, fmtNum, shortName } from '@/lib/water'
import { canReadArticle, loadLearn } from '@/lib/learn'
import { useAuthStore } from '@/stores/auth'

// ════════════════════════════════════════════════════════════════════
//  ค่าน้ำแบบใหม่ (L2 · ข้อ 3.2): โซน "อันตราย" ของแอมโมเนีย/ไนไตรท์ = กล่องแดงบอกสิ่งที่ต้องทำทันที
//  โซน "เฝ้าดู" = บรรทัดเดียว ไม่เป็นงานค้าง · ใช้ที่หน้าผลหลังบันทึก (testId = เฉพาะครั้งนั้น) และหน้าน้ำ "ตอนนี้"
// ════════════════════════════════════════════════════════════════════

const props = defineProps<{ state: WaterState; testId?: number | null }>()
const auth = useAuthStore()
onMounted(() => void loadLearn())

const rows = computed(() =>
  props.state.latest
    .filter((l) => props.testId == null || l.testId === props.testId)
    .map((l) => ({ l, p: props.state.params.find((x) => x.id === l.paramId)! }))
    .filter((x) => !!x.p),
)
const danger = computed(() => rows.value.filter(({ l, p }) => l.zone === 'danger' && !!p.key && DANGER_POPUP_KEYS.includes(p.key)))
const watch = computed(() => rows.value.filter(({ l }) => l.zone === 'watch'))
const article = computed(() => canReadArticle('ammonia-ph', auth.isAdmin))
const valueText = (r: (typeof rows.value)[number]) => (r.l.ammonia ? ammoniaNote(r.l.ammonia) : `อ่านได้ ${fmtNum(r.l.value)} ${r.p.unit}`.trim())
</script>

<template>
  <div v-if="danger.length || watch.length" class="flex flex-col gap-2">
    <div v-if="danger.length" class="fd-danger" role="alert">
      <div class="fd-danger-head">
        <i class="pi pi-exclamation-circle" />
        {{ danger.map((d) => shortName(d.p)).join(' · ') }} อันตราย ทำทันที
      </div>
      <div v-for="d in danger" :key="d.p.id" class="text-sm">{{ shortName(d.p) }}: {{ valueText(d) }}</div>
      <ol class="fd-danger-steps">
        <li v-for="s in DANGER_STEPS" :key="s">{{ s }}</li>
      </ol>
      <RouterLink v-if="article" to="/learn/ammonia-ph" class="fd-link">อ่านเพิ่ม: แอมโมเนีย ไนไตรท์ กับ pH</RouterLink>
    </div>
    <div v-for="w in watch" :key="w.p.id" class="fd-watch">
      <span aria-hidden="true">👀</span>
      <div class="min-w-0">
        <b>{{ shortName(w.p) }} เฝ้าดู</b> · {{ WATCH_TEXT }}
        <div class="text-sm text-muted-color">{{ valueText(w) }}</div>
      </div>
    </div>
  </div>
</template>

<style scoped lang="scss">
.fd-danger {
  display: flex;
  flex-direction: column;
  gap: 0.45rem;
  padding: 0.9rem 1rem;
  border-radius: 1rem;
  border: 2px solid #dc2626;
  background: color-mix(in srgb, #dc2626 12%, var(--surface-card));
}
.fd-danger-head {
  font-weight: 700;
  font-size: 1.15rem;
  color: #dc2626;
  .pi {
    margin-right: 0.25rem;
  }
}
:global(.app-dark .fd-danger-head) {
  color: #f87171;
}
.fd-danger-steps {
  margin: 0;
  padding-left: 1.3rem;
  list-style: decimal;
  font-weight: 600;
  li + li {
    margin-top: 0.15rem;
  }
}
.fd-watch {
  display: flex;
  align-items: flex-start;
  gap: 0.5rem;
  padding: 0.6rem 0.85rem;
  border-radius: 0.9rem;
  border-left: 5px solid #eab308;
  background: color-mix(in srgb, #eab308 9%, var(--surface-card));
}
.fd-link {
  color: var(--p-primary-color);
  text-decoration: underline;
}
</style>
