<script setup lang="ts">
import { computed, onMounted, ref, watch } from 'vue'
import { useConfirm } from 'primevue/useconfirm'
import { useToast } from 'primevue/usetoast'
import { api, errorMessage } from '@/api'
import type { Idea, IdeaPage, IdeaSort, IdeaStatus } from '@/api/types'
import { IDEA_STATUS, IDEA_STATUS_ORDER } from '@/lib/community'
import { relDay } from '@/lib/date'
import { useAdminStore } from '@/stores/admin'

// ════════════════════════════════════════════════════════════════════
//  หลังบ้าน: ไอเดีย (P8) — ตั้งสถานะ + ตอบ (ทุกคนเห็นใต้ไอเดีย) · ลบ · ข้อความ "ตอนนี้กำลังพัฒนา"
//  ตัวเลขแดงที่เมนู = ไอเดียที่ยัง "รอพิจารณา"
// ════════════════════════════════════════════════════════════════════

const toast = useToast()
const confirm = useConfirm()
const adminStore = useAdminStore()

const status = ref<IdeaStatus | null>('PENDING')
const sort = ref<IdeaSort>('top')
const page = ref<IdeaPage | null>(null)
const loading = ref(false)

async function load() {
  loading.value = true
  try {
    page.value = await api.admin.ideas({ status: status.value ?? undefined, sort: sort.value, take: 100 })
  } catch (e) {
    toast.add({ severity: 'error', summary: errorMessage(e), life: 4000 })
  } finally {
    loading.value = false
  }
}
watch([status, sort], load)

// ── ตอนนี้กำลังพัฒนา ──
const nowBuilding = ref('')
const savedNow = ref('')
const savingNow = ref(false)
onMounted(async () => {
  void load()
  try {
    const c = await api.admin.content()
    nowBuilding.value = savedNow.value = c.nowBuilding ?? ''
  } catch (e) {
    toast.add({ severity: 'error', summary: errorMessage(e), life: 4000 })
  }
})
async function saveNow() {
  savingNow.value = true
  try {
    const c = await api.admin.saveContent({ nowBuilding: nowBuilding.value.trim() || null })
    nowBuilding.value = savedNow.value = c.nowBuilding ?? ''
    toast.add({ severity: 'success', summary: c.nowBuilding ? 'ตั้งแล้ว ผู้ใช้เห็นบนสุดของแท็บไอเดีย' : 'ซ่อนแถบแล้ว', life: 2500 })
  } catch (e) {
    toast.add({ severity: 'error', summary: errorMessage(e), life: 4000 })
  } finally {
    savingNow.value = false
  }
}

const filters = computed(() => {
  const c = page.value?.counts
  return [
    ...IDEA_STATUS_ORDER.map((s) => ({ key: s as IdeaStatus | null, label: IDEA_STATUS[s].label, n: c?.[s] ?? null })),
    { key: null as IdeaStatus | null, label: 'ทั้งหมด', n: c ? Object.values(c).reduce((a, b) => a + b, 0) : null },
  ]
})
const sorts = [
  { value: 'top', label: '❤ มากสุด' },
  { value: 'new', label: 'ใหม่สุด' },
]

// ── จัดการไอเดีย ──
const editing = ref<Idea | null>(null)
const dialogOpen = ref(false)
const form = ref({ status: 'PENDING' as IdeaStatus, reply: '', title: '', body: '' })
const saving = ref(false)

function openIdea(i: Idea) {
  editing.value = i
  form.value = { status: i.status, reply: i.reply ?? '', title: i.title, body: i.body ?? '' }
  dialogOpen.value = true
}

const REPLIES: Partial<Record<IdeaStatus, string>> = {
  IN_PROGRESS: 'กำลังทำอยู่ครับ เสร็จแล้วจะประกาศให้ทราบ',
  DONE: 'ทำแล้วครับ ลองใช้ได้เลย',
  DECLINED: 'ยังไม่ทำตอนนี้ครับ เพราะ…',
}

async function save() {
  const i = editing.value
  if (!i || form.value.title.trim().length < 3) return
  saving.value = true
  try {
    const next = await api.admin.updateIdea(i.id, {
      status: form.value.status,
      reply: form.value.reply.trim() || null,
      title: form.value.title.trim(),
      body: form.value.body.trim() || null,
    })
    dialogOpen.value = false
    toast.add({ severity: 'success', summary: 'บันทึกแล้ว', life: 2000 })
    if (page.value) page.value.items = page.value.items.map((x) => (x.id === next.id ? next : x))
    void load()
    void adminStore.refreshCounts()
  } catch (e) {
    toast.add({ severity: 'error', summary: errorMessage(e), life: 4000 })
  } finally {
    saving.value = false
  }
}

function remove() {
  const i = editing.value
  if (!i) return
  confirm.require({
    header: 'ลบไอเดียนี้?',
    message: `"${i.title}" — ลบแล้วกู้คืนไม่ได้ (❤ ${i.likeCount} หายด้วย)`,
    acceptLabel: 'ลบ',
    rejectLabel: 'ยังก่อน',
    acceptProps: { severity: 'danger' },
    accept: async () => {
      try {
        await api.admin.removeIdea(i.id)
        dialogOpen.value = false
        void load()
        void adminStore.refreshCounts()
      } catch (e) {
        toast.add({ severity: 'error', summary: errorMessage(e), life: 4000 })
      }
    },
  })
}
</script>

<template>
  <div class="flex flex-col gap-4">
    <div class="card mb-0">
      <h1 class="page-title mb-1">ไอเดีย</h1>
      <p class="page-sub mb-4">ตั้งสถานะ + ตอบ — ผู้ใช้ทุกคนเห็นคำตอบใต้ไอเดีย</p>

      <label class="flex flex-col gap-2">
        <span class="font-medium">🚧 แถบ "ตอนนี้กำลังพัฒนา" <span class="text-muted-color font-normal">(ว่าง = ซ่อน)</span></span>
        <div class="flex flex-wrap gap-2">
          <InputText v-model="nowBuilding" maxlength="200" placeholder="เช่น แจ้งเตือนผ่าน LINE" class="flex-1 min-w-0 fd-now-input" />
          <Button label="บันทึก" icon="pi pi-check" :loading="savingNow" :disabled="nowBuilding.trim() === savedNow.trim()" class="fd-now-save" @click="saveNow" />
        </div>
      </label>
    </div>

    <div class="card mb-0">
      <div class="flex flex-wrap gap-3 items-center mb-4">
        <div class="fd-chips">
          <button v-for="f in filters" :key="f.label" type="button" class="fd-chip" :class="{ 'is-on': status === f.key }" @click="status = f.key">
            {{ f.label }} <b v-if="f.n != null">{{ f.n }}</b>
          </button>
        </div>
        <SelectButton v-model="sort" :options="sorts" option-label="label" option-value="value" :allow-empty="false" class="ml-auto" />
      </div>

      <div v-if="loading && !page" class="flex justify-center py-6"><ProgressSpinner style="width: 2.5rem; height: 2.5rem" /></div>
      <div v-else-if="!page?.items.length" class="fd-empty">
        <i class="pi pi-lightbulb text-4xl" />
        <span>ไม่มีไอเดียในหมวดนี้</span>
      </div>
      <div v-else class="flex flex-col gap-2">
        <button v-for="i in page.items" :key="i.id" type="button" class="fd-row" :data-idea="i.id" @click="openIdea(i)">
          <span class="fd-likes"><i class="pi pi-heart-fill" /> {{ i.likeCount }}</span>
          <div class="flex flex-col gap-1 min-w-0 flex-1 text-left">
            <span class="font-semibold fd-wrap">{{ i.title }}</span>
            <span v-if="i.body" class="text-sm text-muted-color fd-clamp">{{ i.body }}</span>
            <div class="flex flex-wrap items-center gap-2 text-sm text-muted-color">
              <Tag :value="IDEA_STATUS[i.status].label" :severity="IDEA_STATUS[i.status].severity" :icon="IDEA_STATUS[i.status].icon" />
              <span>{{ i.authorName }}<template v-if="i.authorEmail"> ({{ i.authorEmail }})</template> · {{ relDay(i.createdAt) }}</span>
              <span v-if="i.reply">· 💬 ตอบแล้ว</span>
            </div>
          </div>
          <i class="pi pi-angle-right text-muted-color" />
        </button>
      </div>
    </div>

    <Dialog v-model:visible="dialogOpen" modal header="จัดการไอเดีย" :style="{ width: '36rem' }" :breakpoints="{ '640px': '100vw' }" :draggable="false">
      <div v-if="editing" class="flex flex-col gap-4">
        <div class="text-sm text-muted-color">❤ {{ editing.likeCount }} · {{ editing.authorName }}<template v-if="editing.authorEmail"> ({{ editing.authorEmail }})</template> · {{ relDay(editing.createdAt) }}</div>
        <label class="flex flex-col gap-2">
          <span class="font-medium">ชื่อไอเดีย</span>
          <InputText v-model="form.title" maxlength="120" />
        </label>
        <label class="flex flex-col gap-2">
          <span class="font-medium">รายละเอียด</span>
          <Textarea v-model="form.body" rows="3" auto-resize maxlength="3000" />
        </label>
        <div class="flex flex-col gap-2">
          <span class="font-medium">สถานะ</span>
          <div class="fd-chips">
            <button v-for="s in IDEA_STATUS_ORDER" :key="s" type="button" class="fd-chip" :class="{ 'is-on': form.status === s }" :data-status="s" @click="form.status = s">
              <i :class="IDEA_STATUS[s].icon" /> {{ IDEA_STATUS[s].label }}
            </button>
          </div>
        </div>
        <div class="flex flex-col gap-2">
          <span class="font-medium">ตอบ <span class="text-muted-color font-normal">(ทุกคนเห็น · ว่าง = ไม่มีคำตอบ)</span></span>
          <button v-if="REPLIES[form.status] && !form.reply" type="button" class="fd-quick" @click="form.reply = REPLIES[form.status]!">{{ REPLIES[form.status] }}</button>
          <Textarea v-model="form.reply" rows="3" auto-resize maxlength="2000" class="fd-idea-reply-input" />
        </div>
      </div>
      <template #footer>
        <Button label="ลบ" icon="pi pi-trash" severity="danger" text class="mr-auto" @click="remove" />
        <Button label="ยกเลิก" severity="secondary" text @click="dialogOpen = false" />
        <Button label="บันทึก" icon="pi pi-check" :loading="saving" :disabled="form.title.trim().length < 3" class="fd-idea-admin-save" @click="save" />
      </template>
    </Dialog>
  </div>
</template>

<style scoped lang="scss">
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
.fd-row {
  display: flex;
  align-items: center;
  gap: 0.9rem;
  width: 100%;
  padding: 0.85rem 1rem;
  border-radius: 0.9rem;
  border: 0;
  background: var(--surface-ground);
  color: var(--text-color);
  font: inherit;
  cursor: pointer;
  &:hover {
    background: var(--surface-hover);
  }
}
.fd-likes {
  flex: 0 0 auto;
  display: inline-flex;
  align-items: center;
  gap: 0.3rem;
  min-width: 3.5rem;
  font-weight: 600;
  i {
    color: #e11d48;
  }
}
.fd-wrap {
  overflow-wrap: anywhere;
}
.fd-clamp {
  display: -webkit-box;
  -webkit-line-clamp: 2;
  -webkit-box-orient: vertical;
  overflow: hidden;
}
.fd-quick {
  align-self: flex-start;
  padding: 0.4rem 0.75rem;
  border-radius: 0.6rem;
  border: 1px dashed var(--surface-border);
  background: transparent;
  color: var(--text-color-secondary);
  font: inherit;
  font-size: 0.9rem;
  cursor: pointer;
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
