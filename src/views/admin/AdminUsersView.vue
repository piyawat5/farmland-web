<script setup lang="ts">
import { onMounted, ref, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { useToast } from 'primevue/usetoast'
import { api, errorMessage } from '@/api'
import type { AdminUserRow, UserAccessFilter } from '@/api/types'
import AccessTag from '@/components/admin/AccessTag.vue'
import AdminUserDialog from '@/components/admin/AdminUserDialog.vue'
import { fmtDayShort } from '@/lib/date'

const route = useRoute()
const router = useRouter()
const toast = useToast()

const filters: { label: string; value: UserAccessFilter | 'all' }[] = [
  { label: 'ทั้งหมด', value: 'all' },
  { label: 'ใช้งานอยู่', value: 'active' },
  { label: 'ยังไม่จ่าย', value: 'none' },
  { label: 'หมดอายุ', value: 'expired' },
  { label: 'มีสลิปรอ', value: 'pending' },
]
const isFilter = (v: unknown): v is UserAccessFilter => ['active', 'none', 'expired', 'pending'].includes(v as string)

const access = ref<UserAccessFilter | 'all'>(isFilter(route.query.access) ? route.query.access : 'all')
const q = ref('')
const rows = ref<AdminUserRow[]>([])
const total = ref(0)
const first = ref(0)
const pageSize = ref(15)
const loading = ref(false)
const openId = ref<number | null>(null)

async function load() {
  loading.value = true
  try {
    const res = await api.admin.users({
      q: q.value.trim() || undefined,
      access: access.value === 'all' ? undefined : access.value,
      skip: first.value,
      take: pageSize.value,
    })
    rows.value = res.items
    total.value = res.total
  } catch (e) {
    toast.add({ severity: 'error', summary: errorMessage(e), life: 4000 })
  } finally {
    loading.value = false
  }
}

watch(access, (v) => {
  first.value = 0
  router.replace({ query: v === 'all' ? {} : { access: v } })
  load()
})

let searchTimer: ReturnType<typeof setTimeout> | null = null
watch(q, () => {
  if (searchTimer) clearTimeout(searchTimer)
  searchTimer = setTimeout(() => {
    first.value = 0
    load()
  }, 350)
})

function onPage(e: { first: number; rows: number }) {
  first.value = e.first
  pageSize.value = e.rows
  load()
}

onMounted(load)
</script>

<template>
  <div class="card">
    <h1 class="page-title mb-4">ผู้ใช้ & สิทธิ์</h1>

    <div class="flex flex-col gap-3 mb-4">
      <IconField>
        <InputIcon class="pi pi-search" />
        <InputText v-model="q" placeholder="ค้นหาชื่อ หรืออีเมล" class="w-full" />
      </IconField>
      <div class="overflow-x-auto">
        <SelectButton v-model="access" :options="filters" option-label="label" option-value="value" :allow-empty="false" class="whitespace-nowrap" />
      </div>
    </div>

    <DataTable
      :value="rows"
      :loading="loading"
      lazy
      paginator
      :rows="pageSize"
      :first="first"
      :total-records="total"
      :rows-per-page-options="[15, 30, 50]"
      data-key="id"
      row-hover
      class="cursor-pointer"
      scrollable
      @page="onPage"
      @row-click="openId = $event.data.id"
    >
      <template #empty>ไม่พบผู้ใช้</template>
      <Column header="ผู้ใช้" style="min-width: 16rem">
        <template #body="{ data }">
          <div class="flex items-center gap-2">
            <Avatar
              :image="data.avatarUrl ?? undefined"
              :label="data.avatarUrl ? undefined : (data.name || data.email).charAt(0).toUpperCase()"
              shape="circle"
            />
            <div class="min-w-0">
              <div class="font-medium truncate">{{ data.name || '(ไม่มีชื่อ)' }}</div>
              <div class="text-sm text-muted-color truncate">{{ data.email }}</div>
            </div>
          </div>
        </template>
      </Column>
      <Column header="สถานะ" style="min-width: 10rem">
        <template #body="{ data }"><AccessTag :access="data.access" /></template>
      </Column>
      <Column header="หมดอายุ" style="min-width: 9rem">
        <template #body="{ data }">{{ data.access.lifetime ? 'ตลอดไป' : data.access.expiresAt ? fmtDayShort(data.access.expiresAt) : '-' }}</template>
      </Column>
      <Column header="เข้าล่าสุด" style="min-width: 9rem">
        <template #body="{ data }">{{ data.lastLoginAt ? fmtDayShort(data.lastLoginAt) : '-' }}</template>
      </Column>
    </DataTable>

    <AdminUserDialog :user-id="openId" @close="openId = null" @changed="load" />
  </div>
</template>
