<script setup lang="ts">
import { computed, onMounted, ref } from 'vue'
import { useConfirm } from 'primevue/useconfirm'
import { useToast } from 'primevue/usetoast'
import { api, errorMessage } from '@/api'
import type { AdminAnnouncement, AnnouncementKind } from '@/api/types'
import { fmtDayShort, fmtTime } from '@/lib/date'
import { useNewsStore } from '@/stores/news'

// ════════════════════════════════════════════════════════════════════
//  หลังบ้าน: ประกาศ (P8)
//    ต้องรู้ = ป๊อปอัปจนกว่าผู้ใช้จะกด "รับทราบ" · ทั่วไป = การ์ดบนหน้าแรก (ผู้ใช้กด ✕ ปิดเองได้)
//  ตั้งเวลาเริ่ม/หมดอายุได้ · นับคนรับทราบ · "ให้ทุกคนเห็นอีกรอบ" = ล้างการรับทราบ
// ════════════════════════════════════════════════════════════════════

const toast = useToast()
const confirm = useConfirm()
const news = useNewsStore()

const rows = ref<AdminAnnouncement[]>([])
const loading = ref(false)

async function load() {
  loading.value = true
  try {
    rows.value = await api.admin.announcements()
  } catch (e) {
    toast.add({ severity: 'error', summary: errorMessage(e), life: 4000 })
  } finally {
    loading.value = false
  }
}
onMounted(load)

const KINDS: { value: AnnouncementKind; label: string; hint: string; icon: string }[] = [
  { value: 'MUST_READ', label: 'ต้องรู้', hint: 'ป๊อปอัปจนกว่าจะกดรับทราบ', icon: '📢' },
  { value: 'GENERAL', label: 'ทั่วไป', hint: 'การ์ดบนหน้าแรก', icon: '📰' },
]
const STATE = {
  ACTIVE: { label: 'กำลังแสดง', severity: 'success' },
  SCHEDULED: { label: 'ตั้งเวลาไว้', severity: 'info' },
  EXPIRED: { label: 'หมดอายุแล้ว', severity: 'secondary' },
} as const

const when = (iso: string) => `${fmtDayShort(iso)} ${fmtTime(iso)}`

// ── ฟอร์ม ──
const dialogOpen = ref(false)
const editingId = ref<number | null>(null)
const form = ref({
  kind: 'GENERAL' as AnnouncementKind,
  title: '',
  body: '',
  linkUrl: '',
  startsAt: null as Date | null,
  expiresAt: null as Date | null,
})
const saving = ref(false)

function openNew() {
  editingId.value = null
  const exp = new Date()
  exp.setDate(exp.getDate() + 14)
  exp.setHours(23, 59, 0, 0)
  form.value = { kind: 'GENERAL', title: '', body: '', linkUrl: '', startsAt: null, expiresAt: exp }
  dialogOpen.value = true
}
function openEdit(a: AdminAnnouncement) {
  editingId.value = a.id
  form.value = {
    kind: a.kind,
    title: a.title,
    body: a.body,
    linkUrl: a.linkUrl ?? '',
    startsAt: new Date(a.startsAt),
    expiresAt: a.expiresAt ? new Date(a.expiresAt) : null,
  }
  dialogOpen.value = true
}

const formError = computed(() => {
  const f = form.value
  if (!f.title.trim()) return 'ใส่หัวข้อ'
  if (!f.body.trim()) return 'ใส่ข้อความ'
  if (f.linkUrl.trim() && !/^https?:\/\/\S+$/i.test(f.linkUrl.trim())) return 'ลิงก์ต้องขึ้นต้นด้วย http:// หรือ https://'
  const start = f.startsAt ?? new Date()
  if (f.expiresAt && f.expiresAt <= start) return 'วันหมดอายุต้องอยู่หลังวันเริ่มแสดง'
  return null
})

async function save() {
  if (formError.value) return
  saving.value = true
  const f = form.value
  const input = {
    kind: f.kind,
    title: f.title.trim(),
    body: f.body.trim(),
    linkUrl: f.linkUrl.trim() || null,
    startsAt: f.startsAt ? f.startsAt.toISOString() : null,
    expiresAt: f.expiresAt ? f.expiresAt.toISOString() : null,
  }
  try {
    if (editingId.value) await api.admin.updateAnnouncement(editingId.value, input)
    else await api.admin.createAnnouncement(input)
    dialogOpen.value = false
    toast.add({ severity: 'success', summary: editingId.value ? 'แก้แล้ว' : 'ประกาศแล้ว', life: 2500 })
    await load()
    void news.load(true)
  } catch (e) {
    toast.add({ severity: 'error', summary: errorMessage(e), life: 4000 })
  } finally {
    saving.value = false
  }
}

function remove(a: AdminAnnouncement) {
  confirm.require({
    header: 'ลบประกาศนี้?',
    message: `"${a.title}"`,
    acceptLabel: 'ลบ',
    rejectLabel: 'ยังก่อน',
    acceptProps: { severity: 'danger' },
    accept: async () => {
      try {
        await api.admin.removeAnnouncement(a.id)
        await load()
        void news.load(true)
      } catch (e) {
        toast.add({ severity: 'error', summary: errorMessage(e), life: 4000 })
      }
    },
  })
}

function resetAcks(a: AdminAnnouncement) {
  confirm.require({
    header: 'ให้ทุกคนเห็นอีกรอบ?',
    message: `ล้างการรับทราบ ${a.ackCount} คน — ${a.kind === 'MUST_READ' ? 'ป๊อปอัปจะเด้งใหม่' : 'การ์ดจะกลับมาบนหน้าแรก'}`,
    acceptLabel: 'ให้เห็นอีกรอบ',
    rejectLabel: 'ยังก่อน',
    accept: async () => {
      try {
        await api.admin.resetAnnouncementAcks(a.id)
        await load()
        void news.load(true)
      } catch (e) {
        toast.add({ severity: 'error', summary: errorMessage(e), life: 4000 })
      }
    },
  })
}
</script>

<template>
  <div class="card">
    <div class="flex flex-wrap items-start gap-3 mb-4">
      <div class="flex-1 min-w-0">
        <h1 class="page-title mb-1">ประกาศ</h1>
        <p class="page-sub m-0">ต้องรู้ = ป๊อปอัปจนกว่าจะกดรับทราบ · ทั่วไป = การ์ดบนหน้าแรก</p>
      </div>
      <Button label="ประกาศใหม่" icon="pi pi-plus" class="fd-news-new" @click="openNew" />
    </div>

    <div v-if="loading && !rows.length" class="flex justify-center py-6"><ProgressSpinner style="width: 2.5rem; height: 2.5rem" /></div>
    <div v-else-if="!rows.length" class="fd-empty">
      <i class="pi pi-megaphone text-4xl" />
      <span>ยังไม่มีประกาศ</span>
    </div>
    <div v-else class="flex flex-col gap-3">
      <article v-for="a in rows" :key="a.id" class="fd-news" :class="{ 'is-expired': a.state === 'EXPIRED' }" :data-news="a.id">
        <div class="flex flex-wrap items-center gap-2">
          <Tag :value="a.kind === 'MUST_READ' ? '📢 ต้องรู้' : '📰 ทั่วไป'" :severity="a.kind === 'MUST_READ' ? 'warn' : 'info'" />
          <Tag :value="STATE[a.state].label" :severity="STATE[a.state].severity" />
          <span class="text-sm text-muted-color">รับทราบแล้ว {{ a.ackCount }} คน</span>
        </div>
        <h3 class="fd-news-title">{{ a.title }}</h3>
        <p class="fd-news-body">{{ a.body }}</p>
        <a v-if="a.linkUrl" :href="a.linkUrl" target="_blank" rel="noopener noreferrer" class="text-sm fd-link">{{ a.linkUrl }}</a>
        <div class="text-sm text-muted-color">เริ่ม {{ when(a.startsAt) }} · {{ a.expiresAt ? `หมดอายุ ${when(a.expiresAt)}` : 'ไม่หมดอายุ' }}</div>
        <div class="flex flex-wrap gap-2">
          <Button label="แก้" icon="pi pi-pencil" size="small" severity="secondary" outlined @click="openEdit(a)" />
          <Button v-if="a.ackCount" label="ให้ทุกคนเห็นอีกรอบ" icon="pi pi-refresh" size="small" severity="secondary" text @click="resetAcks(a)" />
          <Button label="ลบ" icon="pi pi-trash" size="small" severity="danger" text @click="remove(a)" />
        </div>
      </article>
    </div>

    <Dialog v-model:visible="dialogOpen" modal :header="editingId ? 'แก้ประกาศ' : 'ประกาศใหม่'" :style="{ width: '36rem' }" :breakpoints="{ '640px': '100vw' }" :draggable="false">
      <div class="flex flex-col gap-4">
        <div class="fd-kinds">
          <button v-for="k in KINDS" :key="k.value" type="button" class="fd-kind" :class="{ 'is-on': form.kind === k.value }" :data-kind="k.value" @click="form.kind = k.value">
            <span class="text-2xl" aria-hidden="true">{{ k.icon }}</span>
            <b>{{ k.label }}</b>
            <span class="text-sm text-muted-color">{{ k.hint }}</span>
          </button>
        </div>
        <label class="flex flex-col gap-2">
          <span class="font-medium">หัวข้อ</span>
          <InputText v-model="form.title" maxlength="150" class="fd-news-title-input" />
        </label>
        <label class="flex flex-col gap-2">
          <span class="font-medium">ข้อความ</span>
          <Textarea v-model="form.body" rows="4" auto-resize maxlength="5000" class="fd-news-body-input" />
        </label>
        <label class="flex flex-col gap-2">
          <span class="font-medium">ลิงก์ <span class="text-muted-color font-normal">(ไม่ใส่ก็ได้ เช่น คลิป)</span></span>
          <InputText v-model="form.linkUrl" maxlength="500" placeholder="https://" />
        </label>
        <div class="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <label class="flex flex-col gap-2">
            <span class="font-medium">เริ่มแสดง <span class="text-muted-color font-normal">(ว่าง = ทันที)</span></span>
            <DatePicker v-model="form.startsAt" show-time hour-format="24" date-format="dd/mm/yy" show-button-bar />
          </label>
          <label class="flex flex-col gap-2">
            <span class="font-medium">หมดอายุ <span class="text-muted-color font-normal">(ว่าง = ไม่หมด)</span></span>
            <DatePicker v-model="form.expiresAt" show-time hour-format="24" date-format="dd/mm/yy" show-button-bar />
          </label>
        </div>
        <Message v-if="formError && (form.title || form.body)" severity="warn" size="small">{{ formError }}</Message>
      </div>
      <template #footer>
        <Button label="ยกเลิก" severity="secondary" text @click="dialogOpen = false" />
        <Button :label="editingId ? 'บันทึก' : 'ประกาศ'" icon="pi pi-megaphone" :loading="saving" :disabled="!!formError" class="fd-news-save" @click="save" />
      </template>
    </Dialog>
  </div>
</template>

<style scoped lang="scss">
.fd-news {
  display: flex;
  flex-direction: column;
  gap: 0.5rem;
  padding: 1rem;
  border-radius: 1rem;
  background: var(--surface-ground);
  &.is-expired {
    opacity: 0.7;
  }
}
.fd-news-title {
  margin: 0;
  font-size: 1.1rem;
  font-weight: 600;
  overflow-wrap: anywhere;
}
.fd-news-body {
  margin: 0;
  white-space: pre-line;
  overflow-wrap: anywhere;
}
.fd-link {
  color: var(--p-primary-color);
  overflow-wrap: anywhere;
}
.fd-kinds {
  display: grid;
  grid-template-columns: 1fr 1fr;
  gap: 0.6rem;
}
.fd-kind {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 0.2rem;
  padding: 0.8rem;
  border-radius: 0.9rem;
  border: 2px solid var(--surface-border);
  background: var(--surface-card);
  color: var(--text-color);
  font: inherit;
  cursor: pointer;
  text-align: center;
  &.is-on {
    border-color: var(--p-primary-color);
    background: color-mix(in srgb, var(--p-primary-color) 10%, var(--surface-card));
  }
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
