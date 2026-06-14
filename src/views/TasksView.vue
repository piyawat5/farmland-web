<script setup lang="ts">
import { onMounted, ref } from 'vue'
import { taskApi } from '@/services'
import { apiErrorMessage } from '@/lib/api'
import { shortDate } from '@/lib/format'
import type { Task, TaskStatus } from '@/types/api'

const loading = ref(true)
const error = ref<string | null>(null)
const tasks = ref<Task[]>([])
const statusFilter = ref<TaskStatus | undefined>('PENDING')

const statusOptions = [
  { title: 'ค้างอยู่', value: 'PENDING' },
  { title: 'เสร็จแล้ว', value: 'DONE' },
  { title: 'ข้าม', value: 'SKIPPED' },
  { title: 'ทั้งหมด', value: undefined },
]

const statusColor: Record<string, string> = {
  PENDING: 'warning',
  DONE: 'success',
  SKIPPED: 'grey',
  CANCELLED: 'error',
}

async function load() {
  loading.value = true
  error.value = null
  try {
    tasks.value = await taskApi.list({ status: statusFilter.value })
  } catch (e) {
    error.value = apiErrorMessage(e)
  } finally {
    loading.value = false
  }
}

async function skip(t: Task) {
  await taskApi.setStatus(t.id, 'SKIPPED')
  await load()
}

async function notify(t: Task) {
  await taskApi.notify(t.id)
}

onMounted(load)
</script>

<template>
  <div>
    <div class="d-flex align-center mb-4 flex-wrap ga-2">
      <h1 class="text-h5 font-weight-bold">งานที่ต้องทำ</h1>
      <v-spacer />
      <v-select
        v-model="statusFilter"
        :items="statusOptions"
        density="compact"
        variant="outlined"
        hide-details
        style="max-width: 180px"
        @update:model-value="load"
      />
    </div>

    <v-alert v-if="error" type="error" variant="tonal" class="mb-4">{{ error }}</v-alert>

    <v-card>
      <v-list v-if="!loading && tasks.length" lines="two">
        <template v-for="(t, i) in tasks" :key="t.id">
          <v-list-item>
            <template #prepend>
              <v-icon icon="mdi-bell-ring-outline" />
            </template>
            <v-list-item-title>{{ t.title }}</v-list-item-title>
            <v-list-item-subtitle>
              ครบกำหนด {{ shortDate(t.dueAt) }} · เตือนแล้ว {{ t.notifyCount }} ครั้ง
            </v-list-item-subtitle>
            <template #append>
              <div class="d-flex align-center ga-2">
                <v-chip :color="statusColor[t.status]" size="small" label>{{ t.status }}</v-chip>
                <v-btn
                  v-if="t.status === 'PENDING'"
                  icon="mdi-email-fast-outline"
                  size="small"
                  variant="text"
                  title="ส่งเตือนทันที"
                  @click="notify(t)"
                />
                <v-btn
                  v-if="t.status === 'PENDING'"
                  icon="mdi-debug-step-over"
                  size="small"
                  variant="text"
                  title="ข้ามงานนี้"
                  @click="skip(t)"
                />
              </div>
            </template>
          </v-list-item>
          <v-divider v-if="i < tasks.length - 1" />
        </template>
      </v-list>

      <v-card-text v-else-if="loading">
        <v-skeleton-loader type="list-item-two-line@4" />
      </v-card-text>
      <v-card-text v-else class="text-medium-emphasis text-center py-8">
        ไม่มีงานในสถานะนี้ 🎉
      </v-card-text>
    </v-card>

    <v-alert type="info" variant="tonal" density="compact" class="mt-3">
      งานจะถูกปิด (DONE) อัตโนมัติเมื่อบันทึกข้อมูลจริง เช่น บันทึกผลวัดน้ำ — ปิดมือทางนี้ไม่ได้
    </v-alert>
  </div>
</template>
