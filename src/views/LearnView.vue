<script setup lang="ts">
import { computed, onMounted } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { startTour, toursSeen } from '@/lib/tour'
import { TOURS } from '@/lib/tours'
import { learnState, loadLearn } from '@/lib/learn'
import { visibleArticles, type ArticleTab } from '@/content/learn'
import { useAuthStore } from '@/stores/auth'

// ════════════════════════════════════════════════════════════════════
//  ศูนย์การเรียนรู้ (L1 · แทน "สอนใช้งาน" เดิม · backend docs/beginner-plan.md ข้อ 4) · ?tab=app|farm|gear
//    ใช้แอป      = ทัวร์เดิม (lib/tours.ts) ▶ สอนทีละขั้น + 🎬 คลิปที่แอดมินใส่
//    เลี้ยงปู     = บทความความรู้ (content/learn/farm.ts)
//    อุปกรณ์     = ชุดตรวจ วัสดุกรอง จุลินทรีย์ (content/learn/gear.ts)
//  บทความที่ยังไม่เผยแพร่ = ร่าง เห็นเฉพาะแอดมิน · ยังไม่มีบทความที่ลูกค้าเห็น = หน้านี้เหลือแค่ทัวร์ (ไม่มีแท็บ)
// ════════════════════════════════════════════════════════════════════

type TabKey = 'app' | ArticleTab

const route = useRoute()
const router = useRouter()
const auth = useAuthStore()

onMounted(() => void loadLearn())
const seen = computed(() => toursSeen())

const articles = computed(() => visibleArticles(learnState.published, auth.isAdmin))
const byTab = (t: ArticleTab) => articles.value.filter((a) => a.tab === t)
const isDraft = (key: string) => !learnState.published.includes(key)

const TAB_DEFS: { value: TabKey; label: string; icon: string; sub: string }[] = [
  { value: 'app', label: 'ใช้แอป', icon: 'pi pi-mobile', sub: 'แตะ ▶ แล้วระบบพาไปชี้ที่ปุ่มจริงทีละขั้น · ดูซ้ำได้เรื่อยๆ' },
  { value: 'farm', label: 'เลี้ยงปู', icon: 'pi pi-book', sub: 'ความรู้สำหรับมือใหม่ อ่านเรื่องละไม่กี่นาที' },
  { value: 'gear', label: 'อุปกรณ์', icon: 'pi pi-box', sub: 'ชุดตรวจน้ำ วัสดุกรอง และจุลินทรีย์ที่ควรมีก่อนรับปู' },
]
const tabs = computed(() => TAB_DEFS.filter((t) => t.value === 'app' || byTab(t.value).length > 0))
const tab = computed<TabKey>({
  get: () => tabs.value.find((t) => t.value === route.query.tab)?.value ?? 'app',
  set: (v) => void router.replace({ query: v === 'app' ? {} : { tab: v } }),
})
const sub = computed(() => TAB_DEFS.find((t) => t.value === tab.value)!.sub)
const list = computed(() => (tab.value === 'app' ? [] : byTab(tab.value)))
/** ร่างในแท็บที่เปิดอยู่ (แอดมินเท่านั้น) */
const drafts = computed(() => (auth.isAdmin ? list.value.filter((a) => isDraft(a.key)).length : 0))
</script>

<template>
  <div class="flex flex-col gap-4">
    <div class="card fd-head">
      <h1 class="page-title">ศูนย์การเรียนรู้</h1>
      <p class="page-sub">{{ sub }}</p>
      <SelectButton v-if="tabs.length > 1" v-model="tab" :options="tabs" option-value="value" :allow-empty="false" class="fd-tabs mt-3" data-tour="learn-tabs">
        <template #option="{ option }">
          <span class="inline-flex items-center gap-2">
            <i :class="option.icon" class="fd-tab-icon" />
            <span>{{ option.label }}</span>
          </span>
        </template>
      </SelectButton>
    </div>

    <Message v-if="drafts && tab !== 'app'" severity="warn" :closable="false" icon="pi pi-eye-slash">
      บทความที่มีป้าย "ร่าง" ลูกค้ายังไม่เห็น ({{ drafts }} เรื่อง) · เปิดอ่านทวน แล้วกด "เผยแพร่" ท้ายบทความ
    </Message>

    <!-- ใช้แอป: ทัวร์เดิม -->
    <div v-if="tab === 'app'" class="fd-learn-grid">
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
          <a v-if="learnState.videos[t.key]" :href="learnState.videos[t.key]" target="_blank" rel="noopener noreferrer" class="p-button p-button-secondary p-button-outlined flex-1 fd-learn-clip">
            <i class="pi pi-video" />
            <span>ดูคลิป</span>
          </a>
        </div>
      </article>
    </div>

    <!-- บทความ -->
    <div v-else class="fd-learn-grid">
      <router-link v-for="a in list" :key="a.key" :to="`/learn/${a.key}`" class="card fd-learn fd-article-card" :data-article="a.key">
        <div class="flex items-start gap-3">
          <span class="fd-learn-icon" aria-hidden="true">{{ a.icon }}</span>
          <div class="flex-1 min-w-0">
            <h2 class="fd-learn-title">{{ a.title }}</h2>
            <p class="fd-learn-desc">{{ a.summary }}</p>
            <div class="flex flex-wrap items-center gap-2 text-sm text-muted-color">
              <span><i class="pi pi-clock text-xs" /> อ่าน {{ a.minutes }} นาที</span>
              <Tag v-if="auth.isAdmin && isDraft(a.key)" value="ร่าง" severity="warn" icon="pi pi-eye-slash" />
            </div>
          </div>
          <i class="pi pi-chevron-right text-muted-color self-center" />
        </div>
      </router-link>
    </div>

    <div class="card fd-ask">
      <span class="text-2xl" aria-hidden="true">🙋</span>
      <div class="flex-1 min-w-0">
        <div class="font-semibold">ยังสงสัย หรืออยากให้เขียนเรื่องไหนเพิ่ม?</div>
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
.fd-head .page-sub {
  margin-bottom: 0;
}
.fd-tabs {
  display: flex;
  width: 100%;
  max-width: 34rem;
}
.fd-tabs :deep(.p-togglebutton) {
  flex: 1 1 0;
  min-width: 0;
  min-height: 2.75rem;
  white-space: nowrap;
  padding-inline: 0.5rem;
}
@media (max-width: 480px) {
  .fd-tab-icon {
    display: none;
  }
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
.fd-article-card {
  color: inherit;
  text-decoration: none;
  transition: border-color 0.15s;
  border: 1px solid transparent;

  &:hover {
    border-color: var(--p-primary-color);
  }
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
