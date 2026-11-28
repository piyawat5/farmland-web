<script setup lang="ts">
import { onMounted, ref, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import CrabDialog from '@/components/farm/CrabDialog.vue'
import AllCrabsTab from '@/components/history/AllCrabsTab.vue'
import CompareTab from '@/components/history/CompareTab.vue'
import SaleDialog from '@/components/sale/SaleDialog.vue'
import type { SaleDetail } from '@/api/types'
import { useFarmStore } from '@/stores/farm'

// ════════════════════════════════════════════════════════════════════
//  ประวัติปู (P7 · ข้อ 4.7, 4.9) — เมนูเดียว 2 แท็บ ของระบบที่เลือกบนแถบบน
//    ก่อน-หลัง : เทียบรอบเช็คก่อนกับรอบล่าสุด (แทนพัฒนาการปู + แกลเลอรีรูปของ v1)
//    ปูทั้งหมด  : แบ่งหน้า 15/30/50 รวมขาย/ตาย/ลบ
// ════════════════════════════════════════════════════════════════════

const farm = useFarmStore()
const route = useRoute()
const router = useRouter()

type Tab = 'compare' | 'all'
const tab = ref<Tab>(route.query.tab === 'all' ? 'all' : 'compare')
watch(tab, (t) => router.replace({ query: t === 'compare' ? {} : { tab: t } }))

const crabId = ref<number | null>(null)
const saleOpen = ref(false)
const saleId = ref<number | null>(null)
const compareRef = ref<InstanceType<typeof CompareTab> | null>(null)
const allRef = ref<InstanceType<typeof AllCrabsTab> | null>(null)

onMounted(async () => {
  await farm.ensureLoaded()
  // ป๊อปอัปปูใช้ผังกล่องตอน "ย้ายกล่อง" + รอบเช็ค → โหลดไว้เบื้องหลัง
  if (farm.current && farm.grid?.system.id !== farm.current.id) void farm.loadGrid()
})

/** แก้ปูในป๊อปอัป (เช็ควันนี้ / ตาย / ลบ) → โหลดแท็บที่เปิดอยู่ใหม่ */
function changed() {
  void farm.refresh()
  compareRef.value?.reload()
  allRef.value?.reload()
}
function openLots(lotId: number, edit = false) {
  router.push(`/crabs?action=lots&lot=${lotId}${edit ? '&edit=1' : ''}`)
}
function openSale(id: number) {
  crabId.value = null
  saleId.value = id
  saleOpen.value = true
}
function onRepick(s: SaleDetail) {
  router.push({ path: '/crabs', query: { sale: s.id } })
}
</script>

<template>
  <div class="flex flex-col gap-4">
    <div class="card fd-head">
      <h1 class="page-title">ประวัติปู</h1>
      <p v-if="farm.current" class="page-sub">{{ farm.current.name }}</p>
    </div>

    <div v-if="farm.loaded && !farm.current" class="card text-center">
      <p class="m-0 mb-3">ยังไม่มีระบบปู</p>
      <Button label="สร้างระบบปู" icon="pi pi-plus" @click="farm.openSystemDialog()" />
    </div>

    <template v-else-if="farm.current">
      <SelectButton
        v-model="tab"
        :options="[
          { v: 'compare', l: 'ก่อน-หลัง' },
          { v: 'all', l: 'ปูทั้งหมด' },
        ]"
        option-label="l"
        option-value="v"
        :allow-empty="false"
        class="fd-tabs"
        data-tour="history-tabs"
      />
      <CompareTab v-if="tab === 'compare'" ref="compareRef" :system-id="farm.current.id" :layout="farm.current.layout" @open-crab="(id) => (crabId = id)" />
      <AllCrabsTab v-else ref="allRef" :system-id="farm.current.id" :layout="farm.current.layout" @open-crab="(id) => (crabId = id)" />
    </template>

    <CrabDialog v-model:crab-id="crabId" @changed="changed" @open-lots="openLots" @open-sale="openSale" />
    <SaleDialog v-model:visible="saleOpen" :sale-id="saleId" @changed="changed" @repick="onRepick" />
  </div>
</template>

<style scoped lang="scss">
.card {
  margin-bottom: 0;
}
.fd-tabs {
  align-self: flex-start;
}
</style>
