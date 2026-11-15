<script setup lang="ts">
import { computed, onMounted, ref, watch } from 'vue'
import { useToast } from 'primevue/usetoast'
import { api, errorMessage } from '@/api'
import type { AdminBugPage, BugDetail, BugPhoto, BugStatus } from '@/api/types'
import BugThread from '@/components/community/BugThread.vue'
import PhotoStrip from '@/components/community/PhotoStrip.vue'
import { BUG_STATUS, BUG_STATUS_ORDER } from '@/lib/community'
import { relDay } from '@/lib/date'
import { useAdminStore } from '@/stores/admin'

// ════════════════════════════════════════════════════════════════════
//  หลังบ้าน: แจ้งปัญหา (P8) — ยังไม่ได้อ่านขึ้นก่อน · เปิดอ่าน = ตัวเลขแดงที่เมนูลด
//  ตอบ + เปลี่ยนสถานะในทีเดียว (ผู้ใช้เห็น ⚠ "ทีมงานตอบแล้ว" จนกว่าจะเปิดอ่าน)
// ════════════════════════════════════════════════════════════════════

const toast = useToast()
const adminStore = useAdminStore()

type Filter = BugStatus | 'OPEN' | 'ALL'
const filter = ref<Filter>('OPEN')
const page = ref<AdminBugPage | null>(null)
const loading = ref(false)

async function load() {
  loading.value = true
  try {
    page.value = await api.admin.bugs({ status: filter.value === 'ALL' ? undefined : filter.value, take: 100 })
  } catch (e) {
    toast.add({ severity: 'error', summary: errorMessage(e), life: 4000 })
  } finally {
    loading.value = false
  }
}
onMounted(load)
watch(filter, load)

const filters = computed(() => {
  const c = page.value?.counts
  const open = c ? c.RECEIVED + c.FIXING + c.NEED_INFO : null
  const all = c ? Object.values(c).reduce((a, b) => a + b, 0) : null
  return [
    { value: 'OPEN' as Filter, label: 'ยังไม่ปิด', n: open },
    ...BUG_STATUS_ORDER.map((s) => ({ value: s as Filter, label: BUG_STATUS[s].label, n: c?.[s] ?? null })),
    { value: 'ALL' as Filter, label: 'ทั้งหมด', n: all },
  ]
})

// ── เปิดเรื่อง ──
const openBug = ref<BugDetail | null>(null)
const dialogOpen = ref(false)
const reply = ref('')
const photos = ref<BugPhoto[]>([])
const nextStatus = ref<BugStatus | null>(null)
const uploading = ref(false)
const sending = ref(false)

async function open(id: number) {
  dialogOpen.value = true
  openBug.value = null
  reply.value = ''
  photos.value = []
  nextStatus.value = null
  try {
    openBug.value = await api.admin.bug(id)
    nextStatus.value = openBug.value.status
    const row = page.value?.items.find((x) => x.id === id)
    if (row) row.adminUnread = false
    void adminStore.refreshCounts()
  } catch (e) {
    dialogOpen.value = false
    toast.add({ severity: 'error', summary: errorMessage(e), life: 4000 })
  }
}

const QUICK = ['ขอบคุณที่แจ้งครับ รับเรื่องแล้ว', 'ขอรูปหน้าจอตอนเกิดปัญหาหน่อยครับ', 'แก้แล้วครับ ลองใหม่ได้เลย']
const changed = computed(() => !!openBug.value && nextStatus.value !== openBug.value.status)
const canSend = computed(() => !!openBug.value && !uploading.value && (reply.value.trim().length > 0 || photos.value.length > 0 || changed.value))

async function send() {
  if (!openBug.value || !canSend.value) return
  sending.value = true
  try {
    openBug.value = await api.admin.replyBug(openBug.value.id, {
      body: reply.value.trim() || null,
      photos: photos.value,
      status: changed.value ? nextStatus.value! : undefined,
    })
    nextStatus.value = openBug.value.status
    reply.value = ''
    photos.value = []
    toast.add({ severity: 'success', summary: 'ส่งแล้ว ผู้ใช้จะเห็น ⚠ ที่เมนู', life: 2500 })
    void load()
  } catch (e) {
    toast.add({ severity: 'error', summary: errorMessage(e), life: 4000 })
  } finally {
    sending.value = false
  }
}
</script>

<template>
  <div class="card">
    <h1 class="page-title mb-1">แจ้งปัญหา</h1>
    <p class="page-sub mb-4">เรื่องที่ผู้ใช้แจ้ง · ยังไม่ได้อ่านขึ้นก่อน<template v-if="page?.unread"> · ยังไม่อ่าน {{ page.unread }} เรื่อง</template></p>

    <div class="fd-chips mb-4">
      <button v-for="f in filters" :key="f.value" type="button" class="fd-chip" :class="{ 'is-on': filter === f.value }" @click="filter = f.value">
        {{ f.label }} <b v-if="f.n != null">{{ f.n }}</b>
      </button>
    </div>

    <div v-if="loading && !page" class="flex justify-center py-6"><ProgressSpinner style="width: 2.5rem; height: 2.5rem" /></div>
    <div v-else-if="!page?.items.length" class="fd-empty">
      <i class="pi pi-inbox text-4xl" />
      <span>ไม่มีเรื่องในหมวดนี้ 🎉</span>
    </div>
    <div v-else class="flex flex-col gap-2">
      <button v-for="b in page.items" :key="b.id" type="button" class="fd-row" :class="{ 'is-unread': b.adminUnread }" :data-bug="b.id" @click="open(b.id)">
        <img v-if="b.photo" :src="b.photo" alt="" class="fd-row-thumb" />
        <div class="flex flex-col gap-1 min-w-0 flex-1 text-left">
          <div class="flex flex-wrap items-center gap-2">
            <Tag v-if="b.adminUnread" value="ใหม่" severity="danger" />
            <Tag :value="BUG_STATUS[b.status].label" :severity="BUG_STATUS[b.status].severity" :icon="BUG_STATUS[b.status].icon" />
            <span class="font-medium truncate">{{ b.user?.name || b.user?.email }}</span>
          </div>
          <span class="fd-row-text">{{ b.excerpt }}</span>
          <span class="text-sm text-muted-color">
            <template v-if="b.pageTitle">{{ b.pageTitle }} · </template>ล่าสุด {{ relDay(b.lastActivityAt) }}<template v-if="b.comments"> · 💬 {{ b.comments }}</template>
          </span>
        </div>
        <i class="pi pi-angle-right text-muted-color" />
      </button>
    </div>

    <Dialog v-model:visible="dialogOpen" modal :style="{ width: '44rem' }" :breakpoints="{ '720px': '100vw' }" :draggable="false">
      <template #header>
        <div class="flex flex-col min-w-0">
          <span class="text-xl font-semibold">เรื่องที่แจ้ง #{{ openBug?.id }}</span>
          <span v-if="openBug?.user" class="text-sm text-muted-color truncate">{{ openBug.user.name || '-' }} · {{ openBug.user.email }}</span>
        </div>
      </template>
      <div v-if="!openBug" class="flex justify-center py-6"><ProgressSpinner style="width: 2.5rem; height: 2.5rem" /></div>
      <div v-else class="flex flex-col gap-4">
        <BugThread :bug="openBug" side="admin" />

        <div class="fd-reply">
          <div class="flex flex-col gap-2">
            <span class="font-medium">สถานะ</span>
            <div class="fd-chips">
              <button v-for="s in BUG_STATUS_ORDER" :key="s" type="button" class="fd-chip" :class="{ 'is-on': nextStatus === s }" :data-status="s" @click="nextStatus = s">
                <i :class="BUG_STATUS[s].icon" /> {{ BUG_STATUS[s].label }}
              </button>
            </div>
          </div>
          <div class="flex flex-wrap gap-2">
            <button v-for="q in QUICK" :key="q" type="button" class="fd-quick" @click="reply = q">{{ q }}</button>
          </div>
          <Textarea v-model="reply" rows="3" auto-resize maxlength="4000" placeholder="ตอบผู้ใช้ (ไม่ใส่ก็ได้ ถ้าแค่เปลี่ยนสถานะ)" class="w-full" />
          <PhotoStrip v-model="photos" v-model:busy="uploading" />
        </div>
      </div>
      <template #footer>
        <Button label="ปิด" severity="secondary" text @click="dialogOpen = false" />
        <Button :label="changed && !reply.trim() ? 'เปลี่ยนสถานะ' : 'ส่ง'" icon="pi pi-send" :loading="sending" :disabled="!canSend" class="fd-admin-send" @click="send" />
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
  border: 1px solid transparent;
  background: var(--surface-ground);
  color: var(--text-color);
  font: inherit;
  cursor: pointer;
  &:hover {
    background: var(--surface-hover);
  }
  &.is-unread {
    border-color: color-mix(in srgb, var(--p-red-500) 55%, transparent);
  }
}
.fd-row-thumb {
  flex: 0 0 auto;
  width: 3.25rem;
  height: 3.25rem;
  border-radius: 0.6rem;
  object-fit: cover;
}
.fd-row-text {
  overflow-wrap: anywhere;
  display: -webkit-box;
  -webkit-line-clamp: 2;
  -webkit-box-orient: vertical;
  overflow: hidden;
}
.fd-reply {
  display: flex;
  flex-direction: column;
  gap: 0.75rem;
  padding-top: 0.9rem;
  border-top: 1px solid var(--surface-border);
}
.fd-quick {
  padding: 0.4rem 0.75rem;
  border-radius: 0.6rem;
  border: 1px dashed var(--surface-border);
  background: transparent;
  color: var(--text-color-secondary);
  font: inherit;
  font-size: 0.9rem;
  cursor: pointer;
  &:hover {
    color: var(--p-primary-color);
    border-color: var(--p-primary-color);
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
