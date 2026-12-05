<script setup lang="ts">
import { computed, onMounted, ref } from 'vue'
import { useRoute } from 'vue-router'
import { useToast } from 'primevue/usetoast'
import { errorMessage } from '@/api'
import { learnImg, articleByKey, visibleArticles } from '@/content/learn'
import { learnState, loadLearn, setArticlePublished } from '@/lib/learn'
import { useAuthStore } from '@/stores/auth'
import ArticleBody from '@/components/learn/ArticleBody.vue'
import EggGallery from '@/components/learn/EggGallery.vue'
import KitList from '@/components/learn/KitList.vue'
import AmmoniaTable from '@/components/learn/AmmoniaTable.vue'

// ════════════════════════════════════════════════════════════════════
//  หน้าบทความ /learn/:key (L1) · เนื้อหาอยู่ที่ content/learn
//  ลูกค้าเห็นเฉพาะที่เผยแพร่แล้ว · แอดมินเห็นร่าง + ปุ่ม เผยแพร่ / เก็บเป็นร่าง ท้ายบทความ
// ════════════════════════════════════════════════════════════════════

const route = useRoute()
const toast = useToast()
const auth = useAuthStore()

onMounted(() => void loadLearn())

const article = computed(() => articleByKey(String(route.params.key)))
const published = computed(() => !!article.value && learnState.published.includes(article.value.key))
/** ลูกค้า: รอโหลดรายการเผยแพร่ก่อนค่อยตัดสินว่าเห็นได้ไหม (กันขึ้น "ไม่พบ" แวบหนึ่ง) */
const ready = computed(() => auth.isAdmin || learnState.loaded)
const canSee = computed(() => !!article.value && (auth.isAdmin || published.value))
const backTo = computed(() => `/learn?tab=${article.value?.tab ?? 'farm'}`)
const more = computed(() =>
  article.value ? visibleArticles(learnState.published, auth.isAdmin).filter((a) => a.tab === article.value!.tab && a.key !== article.value!.key) : [],
)

const saving = ref(false)
async function togglePublish() {
  if (!article.value || saving.value) return
  saving.value = true
  const on = !published.value
  try {
    await setArticlePublished(article.value.key, on)
    toast.add({ severity: 'success', summary: on ? 'เผยแพร่แล้ว ลูกค้าเห็นบทความนี้แล้ว' : 'เก็บเป็นร่างแล้ว ลูกค้าไม่เห็นแล้ว', life: 3000 })
  } catch (e) {
    toast.add({ severity: 'error', summary: errorMessage(e), life: 4000 })
  } finally {
    saving.value = false
  }
}
</script>

<template>
  <div class="flex flex-col gap-4">
    <div>
      <router-link :to="backTo" class="fd-back"><i class="pi pi-arrow-left" /> ศูนย์การเรียนรู้</router-link>
    </div>

    <div v-if="!ready" class="card"><Skeleton height="2rem" class="mb-3" /><Skeleton height="8rem" /></div>

    <div v-else-if="!canSee" class="card text-center">
      <p class="text-lg m-0 mb-3">ไม่พบบทความนี้</p>
      <router-link to="/learn" class="p-button p-button-outlined">กลับศูนย์การเรียนรู้</router-link>
    </div>

    <template v-else-if="article">
      <article class="card fd-article" :data-article="article.key">
        <div class="flex items-start gap-3 mb-2">
          <span class="fd-article-icon" aria-hidden="true">{{ article.icon }}</span>
          <div class="flex-1 min-w-0">
            <h1 class="fd-article-title">{{ article.title }}</h1>
            <div class="flex flex-wrap items-center gap-2 text-sm text-muted-color">
              <span><i class="pi pi-clock text-xs" /> อ่าน {{ article.minutes }} นาที</span>
              <Tag v-if="auth.isAdmin && !published" value="ร่าง ลูกค้ายังไม่เห็น" severity="warn" icon="pi pi-eye-slash" />
            </div>
          </div>
        </div>
        <p class="fd-article-summary">{{ article.summary }}</p>

        <section v-for="(s, i) in article.sections" :key="i" class="fd-sec">
          <h2 v-if="s.heading" class="fd-sec-title">{{ s.heading }}</h2>
          <ArticleBody v-if="s.body" :text="s.body" />
          <figure v-if="s.image" class="fd-fig">
            <img :src="learnImg(s.image, 960)" :alt="s.caption ?? s.heading ?? ''" loading="lazy" />
            <figcaption v-if="s.caption">{{ s.caption }}</figcaption>
          </figure>
          <div v-if="s.widget" class="fd-widget">
            <EggGallery v-if="s.widget === 'egg-gallery'" />
            <KitList v-else-if="s.widget === 'test-kits'" />
            <AmmoniaTable v-else-if="s.widget === 'ammonia-table'" />
          </div>
        </section>

        <footer class="fd-article-foot">
          <div v-if="article.sources.length" class="mb-3">
            <div class="font-semibold mb-1">แหล่งข้อมูล</div>
            <ul class="fd-sources">
              <li v-for="src in article.sources" :key="src.url">
                <a :href="src.url" target="_blank" rel="noopener noreferrer">{{ src.label }} <i class="pi pi-external-link text-xs" /></a>
              </li>
            </ul>
          </div>
          <p class="m-0 text-sm text-muted-color">ข้อมูลทั่วไปสำหรับเริ่มต้น ปรับใช้ตามฟาร์มของคุณ · สงสัยตรงไหน <router-link to="/community?tab=bugs">ถามทีมงาน</router-link></p>
        </footer>
      </article>

      <!-- แอดมิน: อ่านทวนแล้วกดเผยแพร่ตรงนี้ (ไม่ต้อง deploy ใหม่) -->
      <div v-if="auth.isAdmin" class="card fd-admin" :class="{ 'is-draft': !published }">
        <i class="pi text-xl" :class="published ? 'pi-eye' : 'pi-eye-slash'" />
        <div class="flex-1 min-w-0">
          <div class="font-semibold">{{ published ? 'เผยแพร่แล้ว ลูกค้าเห็นบทความนี้' : 'ร่าง ลูกค้ายังไม่เห็น' }}</div>
          <div class="text-sm text-muted-color">เห็นเฉพาะแอดมิน · อ่านทวนเนื้อหาทั้งหมดก่อนเผยแพร่</div>
        </div>
        <Button
          :label="published ? 'เก็บเป็นร่าง' : 'เผยแพร่'"
          :icon="published ? 'pi pi-eye-slash' : 'pi pi-send'"
          :severity="published ? 'secondary' : undefined"
          :outlined="published"
          :loading="saving"
          class="fd-publish"
          @click="togglePublish"
        />
      </div>

      <div v-if="more.length" class="card">
        <div class="font-semibold mb-2">อ่านต่อ</div>
        <ul class="fd-more">
          <li v-for="a in more" :key="a.key">
            <router-link :to="`/learn/${a.key}`">
              <span aria-hidden="true">{{ a.icon }}</span>
              <span class="flex-1 min-w-0">{{ a.title }}</span>
              <i class="pi pi-chevron-right text-muted-color" />
            </router-link>
          </li>
        </ul>
      </div>
    </template>
  </div>
</template>

<style scoped lang="scss">
.card {
  margin-bottom: 0;
}
.fd-back {
  display: inline-flex;
  align-items: center;
  gap: 0.45rem;
  min-height: 2.5rem;
  font-weight: 600;
  color: var(--p-primary-color);
}
.fd-article {
  max-width: 46rem;
  width: 100%;
}
.fd-article-icon {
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
.fd-article-title {
  margin: 0 0 0.2rem;
  font-size: 1.45rem;
  font-weight: 700;
  line-height: 1.35;
}
.fd-article-summary {
  margin: 0.4rem 0 0.5rem;
  padding: 0.75rem 0.9rem;
  border-radius: 0.8rem;
  background: color-mix(in srgb, var(--p-primary-color) 10%, transparent);
  font-size: 1.05rem;
  line-height: 1.65;
}
.fd-sec {
  margin-top: 1.4rem;
}
.fd-sec-title {
  margin: 0 0 0.5rem;
  font-size: 1.15rem;
  font-weight: 700;
}
.fd-widget {
  margin-top: 0.75rem;
}
.fd-fig {
  margin: 0.75rem 0 0;

  img {
    width: 100%;
    border-radius: 0.9rem;
    display: block;
  }
  figcaption {
    margin-top: 0.35rem;
    font-size: 0.95rem;
    color: var(--text-color-secondary);
  }
}
.fd-article-foot {
  margin-top: 1.75rem;
  padding-top: 1rem;
  border-top: 1px solid var(--surface-border);
}
.fd-sources {
  margin: 0;
  padding-left: 1.2rem;

  li {
    margin-bottom: 0.3rem;
  }
  a {
    color: var(--p-primary-color);
    word-break: break-word;
  }
}
.fd-admin {
  max-width: 46rem;
  width: 100%;
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 0.9rem;
  border: 2px dashed var(--surface-border);

  &.is-draft {
    border-color: var(--p-orange-400);
  }
}
.fd-publish {
  min-height: 2.75rem;
}
.fd-more {
  list-style: none;
  margin: 0;
  padding: 0;

  a {
    display: flex;
    align-items: center;
    gap: 0.6rem;
    min-height: 3rem;
    padding: 0.4rem 0.2rem;
    color: inherit;
    border-bottom: 1px solid var(--surface-border);
  }
  li:last-child a {
    border-bottom: 0;
  }
}
</style>
