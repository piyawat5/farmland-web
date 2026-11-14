<script setup lang="ts">
import { computed, onMounted, ref, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import type { BoxSide, CrabBox, GridCrab } from '@/api/types'
import AttentionMark from '@/components/AttentionMark.vue'
import AddCrabDialog from '@/components/farm/AddCrabDialog.vue'
import CrabDialog from '@/components/farm/CrabDialog.vue'
import CrabGrid from '@/components/farm/CrabGrid.vue'
import IntakeDialog from '@/components/farm/IntakeDialog.vue'
import LayoutIcon from '@/components/farm/LayoutIcon.vue'
import LotsDialog from '@/components/farm/LotsDialog.vue'
import { useAttentionStore } from '@/stores/attention'
import { useAuthStore } from '@/stores/auth'
import { useFarmStore } from '@/stores/farm'
import { CRAB_TYPES, SIDE_OPTIONS, boxLabel, crabTypeOf, isCheckDue, layoutOf } from '@/lib/farm'
import { fmtWeight } from '@/lib/format'

// ════════════════════════════════════════════════════════════════════
//  หน้ากล่องปู (ข้อ 4.6) — หน้าที่ผู้ใช้เปิดบ่อยที่สุด
//  ปุ่มหลัก: ➕ รับปูเข้า · 📦 ล็อตปู (⚠ ถ้ามีล็อตยังไม่ใส่ราคา)
//  แตะกล่อง: ว่าง → เพิ่มปู · 1 ตัว → ป๊อปอัปปู · หลายตัว → เลือกตัว
//  (ให้อาหาร = P4, ขายปู = P6, สถานะน้ำ = P5 จะมาวางในหน้านี้)
// ════════════════════════════════════════════════════════════════════

const farm = useFarmStore()
const auth = useAuthStore()
const attention = useAttentionStore()
const route = useRoute()
const router = useRouter()

const side = ref<BoxSide>('FRONT')
const intakeOpen = ref(false)
const lotsOpen = ref(false)
const focusLotId = ref<number | null>(null)
const addBox = ref<CrabBox | null>(null)
const crabId = ref<number | null>(null)
const chooser = ref<{ box: CrabBox; crabs: GridCrab[] } | null>(null)

onMounted(async () => {
  await farm.ensureLoaded()
  if (!farm.grid || farm.grid.system.id !== farm.current?.id) await farm.loadGrid()
  // มาจากหน้าแรก "ทำเลย"
  const action = route.query.action
  if (action === 'system') farm.openSystemDialog()
  else if (action === 'intake' && farm.current) intakeOpen.value = true
  else if (action === 'lots' && farm.current) {
    // มาจากงานแจ้งเตือน "ใส่ราคาล็อต" → กางล็อตนั้นให้เลย
    focusLotId.value = route.query.lot ? Number(route.query.lot) : null
    lotsOpen.value = true
  }
  if (action) router.replace({ query: {} })
})

watch(
  () => farm.current?.id,
  () => (side.value = 'FRONT'),
)

const grid = computed(() => farm.grid)
const isDouble = computed(() => grid.value?.system.layout === 'CONDO_DOUBLE')
const sideBoxes = computed(() => (grid.value?.boxes ?? []).filter((b) => b.side === side.value))

const summary = computed(() => {
  const crabs = grid.value?.crabs ?? []
  return {
    total: crabs.length,
    byType: CRAB_TYPES.map((t) => ({ ...t, n: crabs.filter((c) => c.type === t.value).length })).filter((t) => t.n),
    due: crabs.filter((c) => isCheckDue(c, grid.value?.checkEveryDays ?? null)).length,
    weight: crabs.reduce((s, c) => s + (c.lastWeightG ?? 0), 0),
  }
})
const lotsMissing = computed(() => attention.items.find((i) => i.key === 'lot_cost_missing')?.count ?? 0)

function onPick(box: CrabBox) {
  const crabs = (grid.value?.crabs ?? []).filter((c) => c.boxId === box.id)
  if (!crabs.length) addBox.value = box
  else if (crabs.length === 1) crabId.value = crabs[0].id
  else chooser.value = { box, crabs }
}

function openLots(lotId: number | null = null) {
  focusLotId.value = lotId
  crabId.value = null
  lotsOpen.value = true
}

const place = (b: CrabBox) => (grid.value ? boxLabel(grid.value.system.layout, b.side, b.code) : b.code)
</script>

<template>
  <!-- ยังไม่มีระบบปู -->
  <div v-if="farm.loaded && !farm.current" class="card fd-empty">
    <div class="flex gap-3 justify-center flex-wrap">
      <LayoutIcon layout="CONDO_SINGLE" />
      <LayoutIcon layout="CONDO_DOUBLE" />
      <LayoutIcon layout="BASKET" />
    </div>
    <h1 class="page-title">เริ่มจากสร้างระบบปูก่อน</h1>
    <p class="text-muted-color text-lg m-0">บอกระบบว่าเลี้ยงแบบไหน มีกี่ชั้น กี่ช่อง แล้วจะได้ผังกล่องไว้ใส่ปู</p>
    <AttentionMark k="crabs-add-system" bubble>
      <Button label="สร้างระบบปู" icon="pi pi-plus" size="large" @click="farm.openSystemDialog()" />
    </AttentionMark>
  </div>

  <div v-else-if="farm.current" class="flex flex-col gap-3">
    <!-- หัว: ชื่อระบบ + สรุป -->
    <div class="card fd-head">
      <div class="flex items-start gap-3">
        <div class="flex-1 min-w-0">
          <h1 class="page-title truncate">{{ farm.current.name }}</h1>
          <p class="page-sub">{{ layoutOf(farm.current.layout).label }}</p>
        </div>
        <Button icon="pi pi-cog" severity="secondary" text rounded aria-label="ตั้งค่าผังกล่อง" v-tooltip.left="'ผังกล่อง'" @click="farm.openSystemDialog(farm.current)" />
      </div>
      <div class="fd-chips">
        <span class="fd-chip"><b>{{ summary.total }}</b> ตัว</span>
        <span v-for="t in summary.byType" :key="t.value" class="fd-chip" :style="{ '--c': t.color }">
          <i class="fd-chip-dot" />{{ t.label }} {{ t.n }}
        </span>
        <span v-if="summary.weight" class="fd-chip">{{ fmtWeight(summary.weight, auth.weightUnit) }}</span>
        <span v-if="summary.due" class="fd-chip is-warn"><i class="pi pi-exclamation-triangle" /> ถึงรอบเช็ค {{ summary.due }}</span>
      </div>
    </div>

    <!-- ปุ่มหลัก (มือถือ: ติดขอบล่างจอ) -->
    <div class="fd-actionbar">
      <AttentionMark k="crabs-intake" bubble class="flex-1">
        <Button label="รับปูเข้า" icon="pi pi-plus" size="large" class="w-full" @click="intakeOpen = true" />
      </AttentionMark>
      <AttentionMark k="crabs-lots" bubble class="flex-1">
        <Button label="ล็อตปู" icon="pi pi-box" size="large" severity="secondary" class="w-full" :badge="lotsMissing ? String(lotsMissing) : undefined" badge-severity="warn" @click="openLots()" />
      </AttentionMark>
    </div>

    <!-- ผังกล่อง -->
    <div class="card fd-grid-card">
      <div v-if="isDouble" class="flex flex-wrap items-center gap-3 mb-3">
        <SelectButton v-model="side" :options="SIDE_OPTIONS" option-label="label" option-value="value" :allow-empty="false" class="fd-side" />
        <span class="text-sm text-muted-color">ดูกล่องแบบที่ยืนมองอยู่ด้าน{{ side === 'FRONT' ? 'หน้า' : 'หลัง' }}</span>
      </div>
      <div v-if="farm.gridLoading && !grid" class="flex justify-center py-8"><ProgressSpinner style="width: 2.5rem; height: 2.5rem" /></div>
      <CrabGrid v-else-if="grid" :layout="grid.system.layout" :boxes="sideBoxes" :crabs="grid.crabs" :check-days="grid.checkEveryDays" @pick="onPick" />

      <div class="fd-legend">
        <span v-for="t in CRAB_TYPES" :key="t.value"><i :style="{ background: t.color }" />{{ t.label }}</span>
        <span><i class="pi pi-exclamation-triangle text-amber-500" /> ถึงรอบเช็ค</span>
        <span>แตะกล่องว่างเพื่อเพิ่มปู</span>
      </div>
    </div>
  </div>

  <div v-else class="flex justify-center py-10"><ProgressSpinner style="width: 3rem; height: 3rem" /></div>

  <IntakeDialog v-model:visible="intakeOpen" />
  <LotsDialog v-model:visible="lotsOpen" :focus-lot-id="focusLotId" />
  <AddCrabDialog v-model:box="addBox" @added="(id) => { farm.refresh(); crabId = id }" />
  <CrabDialog v-model:crab-id="crabId" @changed="farm.refresh()" @open-lots="openLots" />

  <!-- กล่องที่มีปูหลายตัว -->
  <Dialog :visible="!!chooser" modal header="เลือกปู" :style="{ width: '26rem' }" :breakpoints="{ '480px': '94vw' }" :dismissable-mask="true" @update:visible="chooser = null">
    <div v-if="chooser" class="flex flex-col gap-2">
      <div class="text-muted-color mb-1">กล่อง {{ place(chooser.box) }} มีปู {{ chooser.crabs.length }} ตัว</div>
      <button
        v-for="c in chooser.crabs"
        :key="c.id"
        type="button"
        class="fd-pick"
        @click="
          crabId = c.id;
          chooser = null
        "
      >
        <span class="fd-pick-tie" :style="{ background: c.cableTieColor ?? 'transparent' }" />
        <span class="flex-1 text-left">
          <span class="font-medium">{{ c.name }}</span>
          <span class="text-sm text-muted-color"> · {{ crabTypeOf(c.type).label }}</span>
        </span>
        <span>{{ c.lastWeightG != null ? fmtWeight(c.lastWeightG, auth.weightUnit) : '–' }}</span>
      </button>
      <Button
        label="เพิ่มปูอีกตัวในกล่องนี้"
        icon="pi pi-plus"
        severity="secondary"
        outlined
        class="mt-2"
        @click="
          addBox = chooser.box;
          chooser = null
        "
      />
    </div>
  </Dialog>
</template>

<style scoped lang="scss">
.card {
  margin-bottom: 0;
}

.fd-empty {
  display: flex;
  flex-direction: column;
  align-items: center;
  text-align: center;
  gap: 1rem;
  padding-block: 2.5rem;

  :deep(svg) {
    width: 7rem;
  }
}

.fd-head {
  padding: 1.25rem 1.25rem 1rem;
}

.fd-chips {
  display: flex;
  flex-wrap: wrap;
  gap: 0.4rem;
  margin-top: 0.75rem;
}

.fd-chip {
  display: inline-flex;
  align-items: center;
  gap: 0.35rem;
  padding: 0.3rem 0.75rem;
  border-radius: 999px;
  background: var(--surface-hover);
  font-size: 0.95rem;

  &.is-warn {
    background: rgba(245, 158, 11, 0.16);
    color: #b45309;
  }
}
:global(.app-dark .fd-chip.is-warn) {
  color: #fcd34d;
}

.fd-chip-dot {
  width: 0.6rem;
  height: 0.6rem;
  border-radius: 999px;
  background: var(--c);
}

.fd-actionbar {
  display: flex;
  align-items: flex-start;
  gap: 0.6rem;

  @media (max-width: 991px) {
    position: sticky;
    bottom: 0;
    z-index: 5;
    padding: 0.6rem 0 calc(0.6rem + env(safe-area-inset-bottom, 0px));
    background: var(--fd-ground);
  }
}

.fd-grid-card {
  padding: 1rem;
}

.fd-side :deep(.p-togglebutton) {
  min-height: 2.75rem;
  min-width: 7rem;
}

.fd-legend {
  display: flex;
  flex-wrap: wrap;
  gap: 0.4rem 1rem;
  margin-top: 0.9rem;
  font-size: 0.85rem;
  color: var(--text-color-secondary);

  span {
    display: inline-flex;
    align-items: center;
    gap: 0.35rem;
  }
  i:not(.pi) {
    width: 0.7rem;
    height: 0.7rem;
    border-radius: 0.2rem;
    display: inline-block;
  }
}

.fd-pick {
  display: flex;
  align-items: center;
  gap: 0.75rem;
  min-height: 3.25rem;
  padding: 0.5rem 0.75rem;
  border-radius: 0.75rem;
  border: 1px solid var(--surface-border);
  background: var(--surface-card);
  color: inherit;
  font: inherit;
  cursor: pointer;

  &:hover {
    background: var(--surface-hover);
  }
}

.fd-pick-tie {
  width: 1rem;
  height: 1rem;
  border-radius: 999px;
  border: 1px solid var(--surface-border);
}
</style>
