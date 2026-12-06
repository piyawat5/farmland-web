<script setup lang="ts">
import { computed, onMounted, ref, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { useAuthStore } from '@/stores/auth'
import { useToast } from 'primevue/usetoast'
import { api, errorMessage } from '@/api'
import type { FeedItem, FeedRoundRow, PlanData, PlanPreviewDay } from '@/api/types'
import AttentionMark from '@/components/AttentionMark.vue'
import PlanDialog from '@/components/feed/PlanDialog.vue'
import RoundEditDialog from '@/components/feed/RoundEditDialog.vue'
import StockDialog, { type StockAction } from '@/components/feed/StockDialog.vue'
import { fmtDayLong, fmtDayShort, fmtTime, relDay } from '@/lib/date'
import { approxKg, cycleLabel, fmtPieces, itemName, planFoodLabel } from '@/lib/feed'
import { useAttentionStore } from '@/stores/attention'
import { useFarmStore } from '@/stores/farm'
import { useFeedingStore } from '@/stores/feeding'
import { useRemindersStore } from '@/stores/reminders'

// ════════════════════════════════════════════════════════════════════
//  อาหารปู (P4 · ข้อ 4.6.8, 4.12.2) — แทนคลังสาร/คลังของของ v1
//  1) แผนให้อาหาร (ระบบที่เลือกบนแถบบน) + 14 วันข้างหน้า แตะวันไหนก็เปลี่ยนอาหาร/ไม่ให้วันนั้นได้
//  2) สต็อก (ใช้ร่วมทุกระบบ) "พออีก N รอบ" แทนตัวเลขเกณฑ์ที่ต้องตั้งเอง
//  3) รอบที่ผ่านมา — แตะเพื่อแก้ผลการกินย้อนหลัง
// ════════════════════════════════════════════════════════════════════

const farm = useFarmStore()
const feeding = useFeedingStore()
const attention = useAttentionStore()
const reminders = useRemindersStore()
const route = useRoute()
const router = useRouter()
const toast = useToast()

const plan = ref<PlanData | null>(null)
const auth = useAuthStore()
/** L4: แผนที่ระบบตั้งให้ตอนสร้างระบบ ยังไม่ได้ตรวจ */
const confirmPlan = computed(() => auth.has('starter') && !!plan.value?.plan?.confirmNeeded)
const items = ref<FeedItem[]>([])
const rounds = ref<FeedRoundRow[]>([])
const loading = ref(false)
const planOpen = ref(false)
const stock = ref<{ item: FeedItem | null; action: StockAction | null }>({ item: null, action: null })
const editRoundId = ref<number | null>(null)
const day = ref<PlanPreviewDay | null>(null)

async function load() {
  const id = farm.current?.id
  loading.value = true
  try {
    const [p, its, rs] = await Promise.all([id ? api.feed.plan(id) : Promise.resolve(null), api.feed.items(), id ? api.feed.rounds(id, 10) : Promise.resolve([])])
    plan.value = p
    items.value = its
    rounds.value = rs
  } catch (e) {
    toast.add({ severity: 'error', summary: errorMessage(e), life: 4000 })
  } finally {
    loading.value = false
  }
}

onMounted(async () => {
  await farm.ensureLoaded()
  await load()
  if (route.query.action === 'plan' && farm.current) planOpen.value = true
  // มาจากการ์ด "อาหารพออีกกี่รอบ" บนหน้าแรก → เปิดหน้าต่างซื้ออาหารชนิดนั้นเลย
  if (route.query.action === 'buy') {
    const it = items.value.find((i) => i.id === Number(route.query.item))
    if (it) stock.value = { item: it, action: 'buy' }
  }
  if (route.query.action) router.replace({ query: {} })
})
watch(() => farm.current?.id, load)

async function afterChange() {
  await load()
  void feeding.load()
  void attention.load()
  void reminders.load(true)
}

const name = (id: number | null | undefined) => itemName(items.value, id)

function forecastText(it: FeedItem): { text: string; tone: 'ok' | 'low' | 'muted' } {
  if (!it.stockSet) return { text: 'ยังไม่ได้ใส่จำนวน', tone: 'muted' }
  const f = it.forecast
  if (!f?.used) return { text: 'ยังไม่อยู่ในแผนให้อาหาร', tone: 'muted' }
  if (!f.runsOutOn) return { text: `พอเกิน 30 วัน (${f.rounds} รอบ)`, tone: 'ok' }
  const until = `หมด${relDay(f.runsOutOn) === 'วันนี้' ? 'วันนี้' : fmtDayLong(f.runsOutOn)}`
  return { text: f.rounds ? `พออีก ${f.rounds} รอบ · ${until}` : `ไม่พอรอบถัดไป · ${until}`, tone: f.low ? 'low' : 'ok' }
}

// ── วันเดียว ──
async function setDay(skip: boolean, itemId: number | null) {
  const d = day.value
  if (!d || !farm.current) return
  try {
    plan.value = await api.feed.setPlanDay({ systemId: farm.current.id, date: d.date, skip, itemId })
    day.value = null
    toast.add({ severity: 'success', summary: skip ? `${fmtDayLong(d.date)} ไม่ให้อาหาร` : itemId ? `${fmtDayLong(d.date)} ให้${name(itemId)?.name}` : 'กลับไปตามแผนแล้ว', life: 2500 })
    await afterChange()
  } catch (e) {
    toast.add({ severity: 'error', summary: errorMessage(e), life: 4000 })
  }
}

const statusTag = (r: FeedRoundRow) =>
  r.status === 'OPEN'
    ? { value: 'กำลังให้', severity: 'info' }
    : r.status === 'SKIPPED'
      ? { value: 'ไม่ได้ให้', severity: 'secondary' }
      : r.reviewPending
        ? { value: 'รอยืนยัน', severity: 'warn' }
        : r.autoClosed
          ? { value: 'ระบบปิดให้', severity: 'secondary' }
          : null
const canEdit = (r: FeedRoundRow) => r.status === 'DONE' && !!r.closedAt && Date.now() - +new Date(r.closedAt) < 30 * 86_400_000
const activeItems = computed(() => items.value.filter((i) => i.active))

// ⚠ สต็อก: ไปอยู่ที่ปุ่ม "ซื้อ" ของอาหารที่ต้องใส่จำนวน (อยู่ในแผน) / ใกล้หมด · ไม่ใช่ปุ่มเพิ่มอาหาร (ปลา/หอยมีให้แล้ว)
// กล่องข้อความชี้แค่การ์ดแรก (ไม่ให้ขึ้นหลายกล่อง) · ยังไม่มีแผน = ชี้ปุ่มตั้งแผนก่อน
const stockMarkFor = (it: FeedItem) => (it.stockSet ? 'feed-low' : 'feed-stock-set')
const firstMarked = computed(() => {
  const ids = (k: string) => attention.byTarget.get(k)?.itemIds ?? []
  const low = ids('feed-low')
  const unset = plan.value?.plan ? ids('feed-stock-set') : []
  return activeItems.value.find((i) => (i.stockSet ? low : unset).includes(i.id))?.id ?? null
})
</script>

<template>
  <div class="flex flex-col gap-4">
    <div class="card fd-section">
      <h1 class="page-title">อาหารปู</h1>
      <p class="page-sub">แผนให้อาหาร + สต็อก · ปิดรอบให้อาหารแล้วระบบตัดสต็อกให้เอง</p>
    </div>

    <!-- ถึงเวลาให้อาหาร → การให้อาหารทำที่หน้ากล่องปู (คนที่ไม่เคยใช้เข้าเมนูนี้มาหาปุ่มให้อาหาร แล้วไม่เจอ) -->
    <div v-if="farm.current && feeding.phase !== 'idle'" class="fd-goto">
      <span class="text-2xl" aria-hidden="true">{{ feeding.phase === 'feed' ? '🍤' : '📝' }}</span>
      <div class="flex-1 min-w-0">
        <div class="font-semibold">{{ feeding.phase === 'feed' ? 'ถึงเวลาให้อาหารแล้ว' : 'ให้อาหารแล้ว รอบันทึกการกิน' }}</div>
        <div class="text-sm">ให้อาหารที่หน้ากล่องปู มีโหมดเสียงบอกทีละกล่อง</div>
      </div>
      <Button label="ไปให้อาหาร" icon="pi pi-arrow-right" icon-pos="right" @click="router.push('/crabs?action=feed')" />
    </div>

    <!-- ยังไม่มีระบบ -->
    <div v-if="farm.loaded && !farm.current" class="card fd-section fd-empty">
      <p class="text-lg m-0">สร้างระบบปูก่อน แล้วค่อยตั้งแผนให้อาหาร</p>
      <Button label="สร้างระบบปู" icon="pi pi-plus" @click="farm.openSystemDialog()" />
    </div>

    <!-- 1) แผน -->
    <div v-else class="card fd-section" data-tour="feed-plan">
      <div class="fd-sec-head">
        <h2 class="fd-h"><span aria-hidden="true">🗓️</span> แผนให้อาหาร</h2>
        <span v-if="farm.systems.length > 1" class="text-sm text-muted-color">{{ farm.current?.name }}</span>
      </div>

      <div v-if="loading && !plan" class="flex flex-col gap-2"><Skeleton height="5rem" border-radius="1rem" /></div>
      <div v-else-if="!plan?.plan" class="fd-empty-plan">
        <p class="m-0">ตั้งครั้งเดียว ระบบเตือนเวลาให้อาหาร บอกว่าวันนี้ให้อะไร และตัดสต็อกให้เอง</p>
        <AttentionMark k="feed-plan" bubble>
          <Button label="ตั้งแผนให้อาหาร" icon="pi pi-plus" size="large" @click="planOpen = true" />
        </AttentionMark>
      </div>
      <template v-else>
        <div class="fd-plan">
          <div class="fd-plan-line"><i class="pi pi-calendar" /> {{ cycleLabel(plan.plan) }} · {{ plan.plan.timeOfDay }} น.</div>
          <div class="fd-plan-line"><span aria-hidden="true">{{ name(plan.plan.itemId)?.emoji ?? '🍤' }}</span> {{ planFoodLabel(items, plan.plan) }}</div>
          <div class="fd-plan-line text-muted-color"><i class="pi pi-info-circle" /> ปู {{ plan.crabs ?? 0 }} ตัว · ใช้รอบละ {{ (plan.crabs ?? 0) * plan.plan.piecesPerCrab }} ชิ้น</div>
          <div v-if="confirmPlan" class="fd-plan-line fd-plan-confirm"><i class="pi pi-star" /> ระบบตั้งแผนนี้ไว้ให้ ตรวจแล้วกด "ใช้แผนนี้"</div>
          <div>
            <AttentionMark k="feed-plan" :bubble="confirmPlan">
              <Button v-if="confirmPlan" label="ตรวจแผน" icon="pi pi-check-square" @click="planOpen = true" />
              <Button v-else label="แก้แผน" icon="pi pi-pencil" severity="secondary" outlined @click="planOpen = true" />
            </AttentionMark>
          </div>
        </div>

        <div class="fd-label">14 วันข้างหน้า <small class="text-muted-color">แตะวันเพื่อเปลี่ยนอาหาร หรือไม่ให้วันนั้น</small></div>
        <div class="fd-days">
          <button
            v-for="d in plan.preview"
            :key="d.date"
            type="button"
            class="fd-day"
            :class="{ 'is-off': !d.feed, 'is-skip': d.skip, 'is-override': d.override, 'is-today': relDay(d.date) === 'วันนี้' }"
            :disabled="!d.feed"
            @click="day = d"
          >
            <span class="fd-day-name">{{ relDay(d.date) === 'วันนี้' ? 'วันนี้' : fmtDayShort(d.date).split(' ').slice(0, 2).join(' ') }}</span>
            <span class="fd-day-food">{{ !d.feed ? '-' : d.skip ? '🚫' : (name(d.itemId)?.emoji ?? '🍤') }}</span>
            <span class="fd-day-sub">{{ !d.feed ? 'เว้น' : d.skip ? 'ไม่ให้' : name(d.itemId)?.name }}</span>
          </button>
        </div>
      </template>
    </div>

    <!-- 2) สต็อก -->
    <div class="card fd-section" data-tour="feed-stock">
      <div class="fd-sec-head">
        <h2 class="fd-h"><span aria-hidden="true">📦</span> สต็อกอาหาร</h2>
        <Button label="เพิ่มอาหาร" icon="pi pi-plus" severity="secondary" text @click="stock = { item: null, action: 'new' }" />
      </div>
      <p class="m-0 text-muted-color text-sm">ใช้ร่วมทุกระบบ · ไม่ใส่จำนวนก็ได้ แต่ใส่แล้วระบบเตือนก่อนหมด</p>
      <div class="fd-stock">
        <div v-for="it in activeItems" :key="it.id" class="fd-item" :class="`is-${forecastText(it).tone}`">
          <div class="flex items-center gap-3">
            <span class="fd-item-emoji" aria-hidden="true">{{ it.emoji ?? '🍤' }}</span>
            <div class="min-w-0 flex-1">
              <div class="fd-item-name">{{ it.name }}</div>
              <div class="fd-item-qty">
                <template v-if="it.stockSet"><b>{{ it.qty }}</b> {{ it.unit }} <span v-if="approxKg(it)" class="text-muted-color">{{ approxKg(it) }}</span></template>
                <template v-else>-</template>
              </div>
            </div>
            <Button icon="pi pi-pencil" size="small" severity="secondary" text rounded :aria-label="`แก้หรือลบ${it.name}`" v-tooltip.top="'แก้ / ลบ'" @click="stock = { item: it, action: 'edit' }" />
          </div>
          <div class="fd-item-fc">
            <i v-if="forecastText(it).tone === 'low'" class="pi pi-exclamation-triangle" />
            {{ forecastText(it).text }}
          </div>
          <div class="fd-item-actions">
            <AttentionMark :k="!it.stockSet && !plan?.plan ? '-' : stockMarkFor(it)" :item="it.id" :bubble="firstMarked === it.id" align="start">
              <Button label="ซื้อ" icon="pi pi-plus" size="small" @click="stock = { item: it, action: 'buy' }" />
            </AttentionMark>
            <Button label="นับใหม่" size="small" severity="secondary" outlined @click="stock = { item: it, action: 'count' }" />
            <Button icon="pi pi-history" size="small" severity="secondary" text aria-label="ประวัติ" @click="stock = { item: it, action: 'history' }" />
          </div>
        </div>
      </div>
    </div>

    <!-- 3) รอบที่ผ่านมา -->
    <div v-if="rounds.length" class="card fd-section">
      <h2 class="fd-h"><span aria-hidden="true">📝</span> รอบที่ผ่านมา</h2>
      <ul class="fd-rounds">
        <li v-for="r in rounds" :key="r.id">
          <button type="button" class="fd-round" :disabled="!canEdit(r)" @click="editRoundId = r.id">
            <div class="min-w-0 flex-1">
              <div class="font-semibold">{{ fmtDayLong(r.feedDate) }} <span class="text-muted-color font-normal">{{ fmtTime(r.dueAt) }}</span></div>
              <div class="text-sm text-muted-color">
                <template v-if="r.status === 'SKIPPED'">วันนั้นไม่ได้ให้อาหาร</template>
                <template v-else>
                  <span v-for="f in r.food" :key="f.itemId" class="mr-2">{{ name(f.itemId)?.emoji }} {{ name(f.itemId)?.name }} {{ fmtPieces(f.qty, name(f.itemId)?.unit) }}</span>
                  <span v-if="r.none" class="text-red-500 mr-2">ไม่กิน {{ r.none }}</span>
                  <span v-if="r.little" class="text-amber-500">กินน้อย {{ r.little }}</span>
                  <span v-if="!r.none && !r.little && r.status === 'DONE'">กินหมดทุกตัว</span>
                </template>
              </div>
            </div>
            <Tag v-if="statusTag(r)" :value="statusTag(r)!.value" :severity="statusTag(r)!.severity" />
            <i v-if="canEdit(r)" class="pi pi-angle-right text-muted-color" />
          </button>
        </li>
      </ul>
    </div>

    <PlanDialog v-if="farm.current" v-model:visible="planOpen" :system-id="farm.current.id" :plan="plan?.plan ?? null" :items="items" :crabs="plan?.crabs ?? farm.current.aliveCrabs" @saved="afterChange" />
    <StockDialog :item="stock.item" :action="stock.action" @close="stock = { item: null, action: null }" @saved="afterChange" />
    <RoundEditDialog v-model:round-id="editRoundId" :items="items" @saved="afterChange" />

    <!-- วันเดียว -->
    <Dialog :visible="!!day" modal :header="day ? fmtDayLong(day.date) : ''" :style="{ width: '26rem' }" :breakpoints="{ '480px': '100vw' }" position="bottom" :dismissable-mask="true" @update:visible="day = null">
      <div v-if="day" class="flex flex-col gap-3">
        <div class="fd-label">วันนี้ให้อะไร</div>
        <div class="flex flex-wrap gap-2">
          <Button
            v-for="it in activeItems"
            :key="it.id"
            :label="`${it.emoji ?? ''} ${it.name}`"
            :severity="!day.skip && day.itemId === it.id ? undefined : 'secondary'"
            :outlined="day.skip || day.itemId !== it.id"
            @click="setDay(false, it.id)"
          />
        </div>
        <Button label="วันนี้ไม่ให้อาหาร" icon="pi pi-ban" severity="danger" outlined :disabled="day.skip" @click="setDay(true, null)" />
        <Button v-if="day.override" label="กลับไปตามแผน" icon="pi pi-undo" severity="secondary" text @click="setDay(false, null)" />
      </div>
    </Dialog>
  </div>
</template>

<style scoped lang="scss">
.fd-goto {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 0.75rem;
  padding: 0.9rem 1rem;
  border-radius: 1rem;
  border: 2px solid var(--p-primary-color);
  background: color-mix(in srgb, var(--p-primary-500) 12%, var(--surface-card));

  > .flex-1 {
    flex: 1 1 12rem;
  }
}
.fd-section {
  margin-bottom: 0;
  display: flex;
  flex-direction: column;
  gap: 0.9rem;
}
.fd-sec-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 0.75rem;
}
.fd-h {
  display: flex;
  align-items: center;
  gap: 0.5rem;
  font-size: 1.25rem;
  font-weight: 600;
  margin: 0;
}
.fd-label {
  font-weight: 600;
}
.fd-empty,
.fd-empty-plan {
  display: flex;
  flex-direction: column;
  align-items: flex-start;
  gap: 0.9rem;
}
.fd-plan {
  display: flex;
  flex-direction: column;
  gap: 0.5rem;
  padding: 1rem;
  border-radius: 1rem;
  background: color-mix(in srgb, var(--p-primary-500) 8%, transparent);
}
.fd-plan-confirm {
  font-size: 1rem !important;
  font-weight: 600;
  color: var(--p-primary-color);
}
.fd-plan-line {
  display: flex;
  align-items: center;
  gap: 0.5rem;
  font-size: 1.1rem;

  .pi {
    color: var(--p-primary-color);
  }
}
.fd-days {
  display: grid;
  grid-template-columns: repeat(7, minmax(0, 1fr));
  gap: 0.35rem;
}
.fd-day {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 0.1rem;
  min-height: 4.6rem;
  padding: 0.4rem 0.15rem;
  border-radius: 0.75rem;
  border: 2px solid transparent;
  background: color-mix(in srgb, var(--p-primary-500) 12%, var(--surface-card));
  color: inherit;
  font: inherit;
  cursor: pointer;

  &.is-today {
    border-color: var(--p-primary-color);
  }
  &.is-off {
    background: transparent;
    color: var(--text-color-secondary);
    cursor: default;
  }
  &.is-skip {
    background: color-mix(in srgb, #ef4444 12%, var(--surface-card));
  }
  &.is-override:not(.is-skip) {
    background: color-mix(in srgb, #f59e0b 16%, var(--surface-card));
  }
}
.fd-day-name {
  font-size: 0.78rem;
  white-space: nowrap;
}
.fd-day-food {
  font-size: 1.35rem;
  line-height: 1.2;
}
.fd-day-sub {
  font-size: 0.72rem;
  color: var(--text-color-secondary);
  max-width: 100%;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.fd-stock {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(15rem, 1fr));
  gap: 0.75rem;
}
.fd-item {
  display: flex;
  flex-direction: column;
  gap: 0.6rem;
  padding: 1rem;
  border-radius: 1rem;
  border: 1px solid var(--surface-border);
  border-left: 6px solid #22c55e;
  background: var(--surface-card);

  &.is-low {
    border-left-color: #f59e0b;
  }
  &.is-muted {
    border-left-color: var(--surface-border);
  }
}
.fd-item-emoji {
  font-size: 2.2rem;
}
.fd-item-name {
  font-size: 1.1rem;
  font-weight: 600;
}
.fd-item-qty b {
  font-size: 1.6rem;
}
.fd-item-fc {
  font-size: 0.95rem;
  color: var(--text-color-secondary);

  .is-low & {
    color: #d97706;
    font-weight: 600;
  }
}
.fd-item-actions {
  display: flex;
  gap: 0.4rem;
  flex-wrap: wrap;
}
.fd-rounds {
  list-style: none;
  margin: 0;
  padding: 0;
  display: flex;
  flex-direction: column;
  gap: 0.4rem;
}
.fd-round {
  display: flex;
  align-items: center;
  gap: 0.75rem;
  width: 100%;
  padding: 0.7rem 0.9rem;
  border-radius: 0.8rem;
  border: 1px solid var(--surface-border);
  background: var(--surface-card);
  color: inherit;
  font: inherit;
  text-align: left;
  cursor: pointer;

  &:disabled {
    cursor: default;
  }
}
</style>
