<script setup lang="ts">
import { onMounted, ref, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { useToast } from 'primevue/usetoast'
import { api, errorMessage } from '@/api'
import type { BugRow } from '@/api/types'
import { BUG_STATUS, bugReport, openBugReport } from '@/lib/community'
import { relDay } from '@/lib/date'
import BugDialog from './BugDialog.vue'

// แท็บแจ้งปัญหา: เรื่องที่ฉันแจ้ง (ทีมงานตอบแล้วยังไม่อ่าน = ป้าย "ใหม่") · แตะ = เปิดเธรด · ?bug=<id> เปิดเรื่องนั้น
const route = useRoute()
const router = useRouter()
const toast = useToast()

const rows = ref<BugRow[]>([])
const loading = ref(false)
const openId = ref<number | null>(null)

async function load() {
  loading.value = rows.value.length === 0
  try {
    rows.value = await api.bugs.list()
  } catch (e) {
    toast.add({ severity: 'error', summary: errorMessage(e), life: 4000 })
  } finally {
    loading.value = false
  }
}
onMounted(load)
watch(() => bugReport.sent, load)

// ?bug=<id> → เปิดเรื่องนั้น (หลังส่งเรื่องใหม่ / ลิงก์จาก ⚠)
watch(
  () => route.query.bug,
  (q) => {
    const id = Number(q)
    if (id > 0) openId.value = id
  },
  { immediate: true },
)

function close() {
  openId.value = null
  if (route.query.bug) void router.replace({ query: { ...route.query, bug: undefined } })
}

/** แจ้งเรื่องใหม่จากหน้านี้ → หน้าที่เกิดปัญหา = หน้าก่อนหน้า (ถ้ามี) */
function newReport() {
  const back = (router.options.history.state.back as string | null) ?? null
  const r = back ? router.resolve(back) : null
  openBugReport(r && r.name !== 'community' ? { path: back!, title: (r.meta.title as string) ?? null } : null)
}
</script>

<template>
  <div class="flex flex-col gap-4">
    <div class="flex flex-wrap gap-3 items-center">
      <Button label="แจ้งปัญหา" icon="pi pi-plus" class="fd-bug-new" data-tour="bug-new" @click="newReport" />
      <span class="text-sm text-muted-color">เห็นแค่คุณกับทีมงาน · แจ้งจากหน้าไหนก็ได้ที่เมนูรูปโปรไฟล์ มุมขวาบน</span>
    </div>

    <div v-if="loading" class="flex justify-center py-6"><ProgressSpinner style="width: 2.5rem; height: 2.5rem" /></div>
    <div v-else-if="!rows.length" class="fd-empty">
      <i class="pi pi-check-circle text-4xl" />
      <span>ยังไม่เคยแจ้งปัญหา — เจออะไรแปลกๆ บอกได้เลย</span>
    </div>
    <div v-else class="flex flex-col gap-3">
      <button v-for="b in rows" :key="b.id" type="button" class="fd-bug" :class="{ 'is-unread': b.userUnread }" :data-bug="b.id" @click="openId = b.id">
        <img v-if="b.photo" :src="b.photo" alt="" class="fd-bug-thumb" />
        <div class="flex flex-col gap-2 min-w-0 flex-1 text-left">
          <div class="flex flex-wrap items-center gap-2">
            <Tag :value="BUG_STATUS[b.status].label" :severity="BUG_STATUS[b.status].severity" :icon="BUG_STATUS[b.status].icon" />
            <Tag v-if="b.userUnread" value="ทีมงานตอบแล้ว" severity="danger" class="fd-new" />
          </div>
          <span class="fd-bug-text">{{ b.excerpt }}</span>
          <span class="text-sm text-muted-color">
            <template v-if="b.pageTitle">{{ b.pageTitle }} · </template>แจ้ง {{ relDay(b.createdAt) }}<template v-if="b.comments"> · 💬 {{ b.comments }}</template>
          </span>
        </div>
        <i class="pi pi-angle-right text-muted-color" />
      </button>
    </div>

    <BugDialog :bug-id="openId" @close="close" @changed="load" />
  </div>
</template>

<style scoped lang="scss">
.fd-bug {
  display: flex;
  align-items: center;
  gap: 0.9rem;
  width: 100%;
  padding: 0.9rem 1rem;
  border-radius: 1rem;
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
.fd-bug-thumb {
  flex: 0 0 auto;
  width: 3.5rem;
  height: 3.5rem;
  border-radius: 0.6rem;
  object-fit: cover;
}
.fd-bug-text {
  overflow-wrap: anywhere;
  display: -webkit-box;
  -webkit-line-clamp: 2;
  -webkit-box-orient: vertical;
  overflow: hidden;
}
.fd-empty {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 0.75rem;
  padding: 2rem 0;
  color: var(--text-color-secondary);
  text-align: center;
}
</style>
