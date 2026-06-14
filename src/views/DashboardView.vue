<script setup lang="ts">
import { onMounted, ref, watch } from 'vue'
import { storeToRefs } from 'pinia'
import { dashboardApi } from '@/services'
import { apiErrorMessage } from '@/lib/api'
import { baht, num } from '@/lib/format'
import { useSystemStore } from '@/stores/system'
import type { DashboardOverview, FinanceSummary, CrabAnalytics } from '@/types/api'

const systemStore = useSystemStore()
const { activeId } = storeToRefs(systemStore)

const loading = ref(true)
const error = ref<string | null>(null)
const overview = ref<DashboardOverview | null>(null)
const finance = ref<FinanceSummary | null>(null)
const crabs = ref<CrabAnalytics | null>(null)

async function load() {
  loading.value = true
  error.value = null
  try {
    const sid = activeId.value ?? undefined
    const [o, f, c] = await Promise.all([
      dashboardApi.overview(sid),
      dashboardApi.finance({ systemId: sid }),
      dashboardApi.crabs(sid),
    ])
    overview.value = o
    finance.value = f
    crabs.value = c
  } catch (e) {
    error.value = apiErrorMessage(e)
  } finally {
    loading.value = false
  }
}

onMounted(() => systemStore.load().then(load))
watch(activeId, load)

const crabStatusLabel: Record<string, string> = {
  FATTENING: 'กำลังขุน',
  READY: 'พร้อมขาย',
  SOLD: 'ขายแล้ว',
  DEAD: 'ตาย',
}
</script>

<template>
  <div>
    <div class="d-flex align-center mb-4">
      <h1 class="text-h5 font-weight-bold">แดชบอร์ด</h1>
      <v-spacer />
      <v-btn variant="text" prepend-icon="mdi-refresh" :loading="loading" @click="load">รีเฟรช</v-btn>
    </div>

    <v-alert v-if="error" type="error" variant="tonal" class="mb-4">
      โหลดข้อมูลไม่สำเร็จ: {{ error }}
      <div class="text-caption mt-1">ตรวจว่า backend รันอยู่ที่ http://localhost:3000 และตั้ง VITE_API_BASE_URL ถูก</div>
    </v-alert>

    <template v-if="loading">
      <v-skeleton-loader type="card, card, card" />
    </template>

    <template v-else>
      <!-- การ์ดสรุปการเงิน -->
      <v-row>
        <v-col cols="12" sm="6" md="3">
          <v-card variant="tonal" color="success">
            <v-card-text>
              <div class="text-caption">รายรับรวม</div>
              <div class="text-h5 font-weight-bold">{{ baht(finance?.totalIncome) }}</div>
            </v-card-text>
          </v-card>
        </v-col>
        <v-col cols="12" sm="6" md="3">
          <v-card variant="tonal" color="error">
            <v-card-text>
              <div class="text-caption">รายจ่ายรวม</div>
              <div class="text-h5 font-weight-bold">{{ baht(finance?.totalExpense) }}</div>
            </v-card-text>
          </v-card>
        </v-col>
        <v-col cols="12" sm="6" md="3">
          <v-card variant="tonal" :color="(finance?.net ?? 0) >= 0 ? 'primary' : 'error'">
            <v-card-text>
              <div class="text-caption">กำไรสุทธิ</div>
              <div class="text-h5 font-weight-bold">{{ baht(finance?.net) }}</div>
            </v-card-text>
          </v-card>
        </v-col>
        <v-col cols="12" sm="6" md="3">
          <v-card variant="tonal" color="warning">
            <v-card-text>
              <div class="text-caption">งานค้าง</div>
              <div class="text-h5 font-weight-bold">{{ num(overview?.pendingTasks) }} รายการ</div>
            </v-card-text>
          </v-card>
        </v-col>
      </v-row>

      <v-row class="mt-1">
        <!-- ปูแยกตามสถานะ -->
        <v-col cols="12" md="6">
          <v-card>
            <v-card-title class="text-subtitle-1">ปูในระบบ</v-card-title>
            <v-divider />
            <v-list density="comfortable">
              <v-list-item v-for="(count, status) in overview?.crabs" :key="status">
                <template #prepend>
                  <v-icon icon="mdi-fishbowl-outline" />
                </template>
                <v-list-item-title>{{ crabStatusLabel[status] ?? status }}</v-list-item-title>
                <template #append>
                  <span class="font-weight-bold">{{ count }}</span>
                </template>
              </v-list-item>
              <v-list-item v-if="!overview?.crabs || Object.keys(overview.crabs).length === 0">
                <v-list-item-title class="text-medium-emphasis">ยังไม่มีข้อมูลปู</v-list-item-title>
              </v-list-item>
            </v-list>
          </v-card>
        </v-col>

        <!-- วิเคราะห์การขุน (pain point #3) -->
        <v-col cols="12" md="6">
          <v-card>
            <v-card-title class="text-subtitle-1">สรุปการขุน (ปูที่ขายแล้ว)</v-card-title>
            <v-divider />
            <v-card-text>
              <v-row dense>
                <v-col cols="6">
                  <div class="text-caption">ขายแล้ว</div>
                  <div class="text-h6">{{ num(crabs?.soldCount) }} ตัว</div>
                </v-col>
                <v-col cols="6">
                  <div class="text-caption">กำไรรวม</div>
                  <div class="text-h6">{{ baht(crabs?.totalProfit) }}</div>
                </v-col>
                <v-col cols="6">
                  <div class="text-caption">วันเลี้ยงเฉลี่ย</div>
                  <div class="text-h6">{{ num(crabs?.avgDurationDays, ' วัน') }}</div>
                </v-col>
                <v-col cols="6">
                  <div class="text-caption">กำไร/วัน เฉลี่ย</div>
                  <div class="text-h6">{{ baht(crabs?.avgProfitPerDay) }}</div>
                </v-col>
              </v-row>
            </v-card-text>
          </v-card>
        </v-col>
      </v-row>

      <!-- รายรับ-จ่ายรายเดือน -->
      <v-card class="mt-2">
        <v-card-title class="text-subtitle-1">รายรับ-รายจ่าย รายเดือน</v-card-title>
        <v-divider />
        <v-table v-if="finance?.byMonth.length">
          <thead>
            <tr>
              <th>เดือน</th>
              <th class="text-right">รายรับ</th>
              <th class="text-right">รายจ่าย</th>
              <th class="text-right">สุทธิ</th>
            </tr>
          </thead>
          <tbody>
            <tr v-for="m in finance.byMonth" :key="m.month">
              <td>{{ m.month }}</td>
              <td class="text-right text-success">{{ baht(m.income) }}</td>
              <td class="text-right text-error">{{ baht(m.expense) }}</td>
              <td class="text-right font-weight-bold">{{ baht(m.net) }}</td>
            </tr>
          </tbody>
        </v-table>
        <v-card-text v-else class="text-medium-emphasis">
          ยังไม่มีรายการบัญชี — เพิ่มได้ที่เมนู "สมุดบัญชี" หรือเมื่อปิดการขาย (Transaction → DONE)
        </v-card-text>
      </v-card>
    </template>
  </div>
</template>
