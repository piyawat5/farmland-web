<script setup lang="ts">
import { computed, onMounted, ref, watch } from 'vue'
import { useConfirm } from 'primevue/useconfirm'
import { useToast } from 'primevue/usetoast'
import { api, errorMessage } from '@/api'
import type { Idea, IdeaPage, IdeaSort, IdeaStatus } from '@/api/types'
import { IDEA_STATUS, IDEA_STATUS_ORDER } from '@/lib/community'
import { relDay } from '@/lib/date'
import IdeaDialog from './IdeaDialog.vue'

// ════════════════════════════════════════════════════════════════════
//  แท็บไอเดีย: แถบ "ตอนนี้กำลังพัฒนา" · เสนอไอเดีย · ❤ (คนละครั้ง) · กรองสถานะ/ของฉัน · เรียง ❤ มากสุด/ใหม่สุด
//  ❤ เปลี่ยนบนจอทันที แล้วส่ง "สถานะสุดท้าย" (แตะรัวๆ ระหว่างรอ = ส่งซ้ำแค่ค่าล่าสุด ไม่ใช่ทุกครั้งที่แตะ)
// ════════════════════════════════════════════════════════════════════

const PAGE = 20
const toast = useToast()
const confirm = useConfirm()

const status = ref<IdeaStatus | null>(null)
const mine = ref(false)
const sort = ref<IdeaSort>('top')
const page = ref<IdeaPage | null>(null)
const items = ref<Idea[]>([])
const loading = ref(false)
const more = ref(false)
const expanded = ref(new Set<number>())
let seq = 0

async function load(append = false) {
  const my = ++seq
  if (append) more.value = true
  else loading.value = true
  try {
    const p = await api.ideas.list({ status: status.value ?? undefined, mine: mine.value || undefined, sort: sort.value, skip: append ? items.value.length : 0, take: PAGE })
    if (my !== seq) return
    page.value = p
    items.value = append ? [...items.value, ...p.items] : p.items
  } catch (e) {
    toast.add({ severity: 'error', summary: errorMessage(e), life: 4000 })
  } finally {
    if (my === seq) {
      loading.value = false
      more.value = false
    }
  }
}
onMounted(() => load())
watch([status, mine, sort], () => load())

const allCount = computed(() => (page.value ? Object.values(page.value.counts).reduce((a, b) => a + b, 0) : 0))
const chips = computed(() => [
  { key: null as IdeaStatus | null, label: 'ทั้งหมด', count: allCount.value },
  ...IDEA_STATUS_ORDER.map((s) => ({ key: s as IdeaStatus | null, label: IDEA_STATUS[s].label, count: page.value?.counts[s] ?? 0 })),
])
function pickStatus(s: IdeaStatus | null) {
  status.value = s
  mine.value = false
}
function toggleMine() {
  mine.value = !mine.value
  status.value = null
}
const sorts = [
  { value: 'top', label: '❤ มากสุด' },
  { value: 'new', label: 'ใหม่สุด' },
]

// ── ❤ ──
const inflight = new Set<number>()
async function toggleLike(i: Idea) {
  i.liked = !i.liked
  i.likeCount += i.liked ? 1 : -1
  if (inflight.has(i.id)) return
  inflight.add(i.id)
  try {
    let want = i.liked
    for (;;) {
      const r = await api.ideas.like(i.id, want)
      if (i.liked === want) {
        i.likeCount = r.likeCount
        break
      }
      want = i.liked
    }
  } catch (e) {
    toast.add({ severity: 'error', summary: errorMessage(e), life: 4000 })
    void load()
  } finally {
    inflight.delete(i.id)
  }
}

// ── เสนอ / แก้ / ลบ ──
const dialogOpen = ref(false)
const editing = ref<Idea | null>(null)
function openNew() {
  editing.value = null
  dialogOpen.value = true
}
function openEdit(i: Idea) {
  editing.value = i
  dialogOpen.value = true
}
function onSaved(i: Idea) {
  const k = items.value.findIndex((x) => x.id === i.id)
  if (k >= 0) items.value[k] = i
  else {
    // ไอเดียใหม่: โชว์บนสุดทันที (ไม่ต้องรอเรียงใหม่)
    items.value = [i, ...items.value]
    if (page.value) page.value.counts.PENDING++
  }
}
function remove(i: Idea) {
  confirm.require({
    header: 'ลบไอเดียนี้?',
    message: `"${i.title}" — ❤ ที่คนอื่นกดไว้จะหายด้วย`,
    acceptLabel: 'ลบ',
    rejectLabel: 'ยังก่อน',
    acceptProps: { severity: 'danger' },
    accept: async () => {
      try {
        await api.ideas.remove(i.id)
        items.value = items.value.filter((x) => x.id !== i.id)
        if (page.value) page.value.counts[i.status]--
      } catch (e) {
        toast.add({ severity: 'error', summary: errorMessage(e), life: 4000 })
      }
    },
  })
}

const toggleExpand = (id: number) => {
  const s = new Set(expanded.value)
  if (s.has(id)) s.delete(id)
  else s.add(id)
  expanded.value = s
}
const longBody = (b: string | null) => !!b && (b.length > 160 || b.split('\n').length > 3)
</script>

<template>
  <div class="flex flex-col gap-4">
    <div v-if="page?.nowBuilding" class="fd-building">
      <span aria-hidden="true">🚧</span>
      <span><b>ตอนนี้กำลังพัฒนา:</b> {{ page.nowBuilding }}</span>
    </div>

    <div class="flex flex-wrap gap-3 items-center">
      <Button label="เสนอไอเดีย" icon="pi pi-plus" class="fd-idea-new" data-tour="idea-new" @click="openNew" />
      <SelectButton v-model="sort" :options="sorts" option-label="label" option-value="value" :allow-empty="false" class="ml-auto" />
    </div>

    <div class="fd-chips" role="group" aria-label="กรองสถานะ">
      <button v-for="c in chips" :key="c.label" type="button" class="fd-chip" :class="{ 'is-on': status === c.key && !mine }" @click="pickStatus(c.key)">
        {{ c.label }} <b>{{ c.count }}</b>
      </button>
      <button type="button" class="fd-chip" :class="{ 'is-on': mine }" @click="toggleMine">ของฉัน</button>
    </div>

    <div v-if="loading" class="flex justify-center py-6"><ProgressSpinner style="width: 2.5rem; height: 2.5rem" /></div>
    <div v-else-if="!items.length" class="fd-empty">
      <i class="pi pi-lightbulb text-4xl" />
      <span>{{ mine ? 'ยังไม่ได้เสนอไอเดีย' : 'ยังไม่มีไอเดียในหมวดนี้' }}</span>
    </div>

    <div v-else class="flex flex-col gap-3" data-tour="idea-list">
      <article v-for="i in items" :key="i.id" class="fd-idea" :data-idea="i.id">
        <button type="button" class="fd-like" :class="{ 'is-on': i.liked }" :aria-pressed="i.liked" :aria-label="i.liked ? `เลิกถูกใจ (${i.likeCount})` : `ถูกใจ (${i.likeCount})`" @click="toggleLike(i)">
          <i class="pi" :class="i.liked ? 'pi-heart-fill' : 'pi-heart'" />
          <b>{{ i.likeCount }}</b>
        </button>
        <div class="flex flex-col gap-2 min-w-0 flex-1">
          <h3 class="fd-idea-title">{{ i.title }}</h3>
          <p v-if="i.body" class="fd-idea-body" :class="{ 'is-clamped': longBody(i.body) && !expanded.has(i.id) }">{{ i.body }}</p>
          <button v-if="longBody(i.body)" type="button" class="fd-link" @click="toggleExpand(i.id)">{{ expanded.has(i.id) ? 'ย่อ' : 'อ่านต่อ' }}</button>
          <div class="fd-idea-meta">
            <Tag :value="IDEA_STATUS[i.status].label" :severity="IDEA_STATUS[i.status].severity" :icon="IDEA_STATUS[i.status].icon" />
            <span>{{ i.mine ? 'ไอเดียของคุณ' : i.authorName }} · {{ relDay(i.createdAt) }}</span>
          </div>
          <div v-if="i.reply" class="fd-idea-reply">
            <b>💬 ทีมงาน:</b>
            <span>{{ i.reply }}</span>
          </div>
          <div v-if="i.mine && i.status === 'PENDING'" class="flex gap-2">
            <Button label="แก้" icon="pi pi-pencil" size="small" severity="secondary" text @click="openEdit(i)" />
            <Button label="ลบ" icon="pi pi-trash" size="small" severity="danger" text @click="remove(i)" />
          </div>
        </div>
      </article>
      <Button v-if="page && items.length < page.total" label="ดูเพิ่ม" severity="secondary" outlined :loading="more" class="self-center" @click="load(true)" />
    </div>

    <IdeaDialog v-model:open="dialogOpen" :edit="editing" @saved="onSaved" />
  </div>
</template>

<style scoped lang="scss">
.fd-building {
  display: flex;
  gap: 0.6rem;
  align-items: flex-start;
  padding: 0.85rem 1rem;
  border-radius: 0.9rem;
  background: color-mix(in srgb, var(--p-primary-color) 12%, var(--surface-card));
  border: 1px solid color-mix(in srgb, var(--p-primary-color) 35%, transparent);
}
.fd-chips {
  display: flex;
  flex-wrap: wrap;
  gap: 0.5rem;
}
.fd-chip {
  display: inline-flex;
  align-items: center;
  gap: 0.4rem;
  min-height: 2.5rem;
  padding: 0 0.9rem;
  border-radius: 999px;
  border: 1px solid var(--surface-border);
  background: var(--surface-card);
  color: var(--text-color);
  font: inherit;
  cursor: pointer;
  b {
    font-weight: 600;
    color: var(--text-color-secondary);
  }
  &.is-on {
    background: var(--p-primary-color);
    border-color: var(--p-primary-color);
    color: var(--p-primary-contrast-color);
    b {
      color: inherit;
    }
  }
}
.fd-idea {
  display: flex;
  gap: 0.9rem;
  padding: 1rem;
  border-radius: 1rem;
  background: var(--surface-ground);
}
.fd-like {
  flex: 0 0 auto;
  align-self: flex-start;
  display: inline-flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: 0.15rem;
  width: 3.5rem;
  min-height: 3.5rem;
  border-radius: 0.9rem;
  border: 1px solid var(--surface-border);
  background: var(--surface-card);
  color: var(--text-color-secondary);
  font: inherit;
  cursor: pointer;
  i {
    font-size: 1.25rem;
  }
  &.is-on {
    color: #e11d48;
    border-color: color-mix(in srgb, #e11d48 45%, transparent);
    background: color-mix(in srgb, #e11d48 10%, var(--surface-card));
  }
}
.fd-idea-title {
  margin: 0;
  font-size: 1.1rem;
  font-weight: 600;
  overflow-wrap: anywhere;
}
.fd-idea-body {
  margin: 0;
  white-space: pre-line;
  overflow-wrap: anywhere;
  color: var(--text-color-secondary);
  &.is-clamped {
    display: -webkit-box;
    -webkit-line-clamp: 3;
    -webkit-box-orient: vertical;
    overflow: hidden;
  }
}
.fd-link {
  align-self: flex-start;
  padding: 0;
  border: 0;
  background: none;
  color: var(--p-primary-color);
  font: inherit;
  cursor: pointer;
}
.fd-idea-meta {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 0.5rem;
  font-size: 0.9rem;
  color: var(--text-color-secondary);
}
.fd-idea-reply {
  display: flex;
  flex-wrap: wrap;
  gap: 0.35rem;
  padding: 0.6rem 0.75rem;
  border-radius: 0.75rem;
  background: var(--surface-card);
  border-left: 3px solid var(--p-primary-color);
  white-space: pre-line;
  overflow-wrap: anywhere;
}
.fd-empty {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 0.75rem;
  padding: 2rem 0;
  color: var(--text-color-secondary);
}
</style>
