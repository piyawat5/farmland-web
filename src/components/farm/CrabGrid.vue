<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import type { CrabBox, EatResult, GridCrab, SystemLayout } from '@/api/types'
import { useAuthStore } from '@/stores/auth'
import { crabTypeOf, daysInFarm, isCheckDue, pctLabel, rowLetter, rowOfCode } from '@/lib/farm'
import { fmtWeight } from '@/lib/format'
import { resultOf } from '@/lib/feed'
import { holdTag } from '@/lib/sale'

export type FeedMark = { result?: EatResult; food?: string; picked?: boolean }
/** โหมดขาย (P6): เลือกแล้ว · จาง (ไม่ตรงชิปกรอง / จองในใบอื่นแล้ว) · label = เลือกบางตัวในกล่อง เช่น "1/2" */
export type SellMark = { picked: boolean; dim: boolean; label?: string }

// ════════════════════════════════════════════════════════════════════
//  ผังกล่องปู 1 ด้าน (ข้อ 4.6.1–4.6.2, 4.6.9)
//  พื้นทึบ ไม่มีแอนิเมชัน ตัวหนังสือน้อย: น้ำหนัก · แถบ % · อยู่มากี่วัน · ⚠ ถึงรอบเช็ค
//  แถบสีซ้ายกล่อง = ชนิดปู (ไข่ส้ม / เนื้อฟ้า / นิ่มม่วง) · ตะกร้าดำ = ช่องกลม
//  compact = ใช้ตอนรับปูเข้า (โชว์แค่รหัส + ✓ กล่องที่เพิ่งรับ)
// ════════════════════════════════════════════════════════════════════

const props = defineProps<{
  layout: SystemLayout
  boxes: CrabBox[]
  crabs: GridCrab[]
  compact?: boolean
  /** รอบเช็คปู (วัน) — null/ไม่ส่ง = ไม่วาด ⚠ ถึงรอบ */
  checkDays?: number | null
  selectedBoxId?: number | null
  /** กล่องที่เพิ่งรับปูเข้าในรอบนี้ (ติ๊กถูก) */
  markedBoxIds?: Set<number>
  /** โหมดให้อาหาร (P4) ต่อกล่อง: ผลการกิน · อาหาร (ตอนแบ่งกล่องคนละอาหาร) · กล่องที่เลือกอยู่ */
  feedMarks?: Map<number, FeedMark>
  /** โหมดขาย (P6) ต่อกล่อง */
  sellMarks?: Map<number, SellMark>
}>()
/** el = ปุ่มกล่องที่แตะ (ใช้วางป๊อปโอเวอร์ชี้กล่องนั้น เช่น เลือกปูทีละตัวตอนขาย) */
const emit = defineEmits<{ pick: [CrabBox, HTMLElement] }>()

const auth = useAuthStore()

const rows = computed(() => Math.max(0, ...props.boxes.map((b) => b.row)) + 1)
const cols = computed(() => Math.max(0, ...props.boxes.map((b) => b.col)) + 1)
const byPos = computed(() => new Map(props.boxes.map((b) => [`${b.row}:${b.col}`, b])))
const crabsByBox = computed(() => {
  const m = new Map<number, GridCrab[]>()
  for (const c of props.crabs) {
    if (c.boxId == null) continue
    m.set(c.boxId, [...(m.get(c.boxId) ?? []), c])
  }
  return m
})

type Cell = {
  box: CrabBox
  crabs: GridCrab[]
  first: GridCrab | null
  due: boolean
  /** ใบจองที่ถือปูในกล่องนี้ (P6) */
  hold: string | null
}
const grid = computed<(Cell | null)[][]>(() =>
  Array.from({ length: rows.value }, (_, r) =>
    Array.from({ length: cols.value }, (_, c) => {
      const box = byPos.value.get(`${r}:${c}`)
      if (!box) return null
      const crabs = crabsByBox.value.get(box.id) ?? []
      const held = crabs.find((c) => c.sale)
      return {
        box,
        crabs,
        first: crabs[0] ?? null,
        due: crabs.some((c) => isCheckDue(c, props.checkDays ?? null)),
        hold: held?.sale ? holdTag(held.sale.customer) : null,
      }
    }),
  ),
)

/** ตัวอักษรแถวจากรหัสกล่องจริง (คอนโดหน้า-หลัง: ด้านหลังเป็น E, F, … ไม่ใช่ A อีกรอบ) */
const rowLabels = computed(() => {
  const m = new Map<number, string>()
  for (const b of props.boxes) if (!m.has(b.row)) m.set(b.row, rowOfCode(b.code))
  return m
})
const rowLabel = (r: number) => rowLabels.value.get(r) ?? rowLetter(r)

// ── มือถือ: บอกว่าผังเลื่อนไปทางขวาได้ (เจอจริง: ผู้ใช้ไม่รู้ว่ามีกล่องต่อทางขวา) ──
// ขอบจางด้านที่ยังมีกล่อง + ปุ่มลูกศรแตะเลื่อนได้ · ข้อความ "ปัดดูกล่องเพิ่ม" ขึ้นจนกว่าจะเคยเลื่อนเอง 1 ครั้ง
const HINT_KEY = 'farmland.v2.gridScrolled'
const wrap = ref<HTMLElement | null>(null)
const moreRight = ref(false)
const moreLeft = ref(false)
let seenScroll = false
try {
  seenScroll = localStorage.getItem(HINT_KEY) === '1'
} catch {
  /* ignore */
}
const showHint = ref(!seenScroll)
function measure() {
  const el = wrap.value
  if (!el) return
  moreRight.value = el.scrollLeft + el.clientWidth < el.scrollWidth - 4
  moreLeft.value = el.scrollLeft > 4
}
function onScroll() {
  measure()
  if (!seenScroll && moreLeft.value) {
    seenScroll = true
    showHint.value = false
    try {
      localStorage.setItem(HINT_KEY, '1')
    } catch {
      /* ignore */
    }
  }
}
function nudge(dir: 1 | -1) {
  const el = wrap.value
  if (el) el.scrollBy({ left: dir * el.clientWidth * 0.7, behavior: 'smooth' })
}
let ro: ResizeObserver | null = null
onMounted(() => {
  measure()
  if (typeof ResizeObserver !== 'undefined' && wrap.value) {
    ro = new ResizeObserver(measure)
    ro.observe(wrap.value)
    if (wrap.value.firstElementChild) ro.observe(wrap.value.firstElementChild)
  }
})
onBeforeUnmount(() => ro?.disconnect())
watch(
  () => [props.boxes.length, props.compact],
  () => nextTick(measure),
)

const basket = computed(() => props.layout === 'BASKET')
const tileMin = computed(() => (props.compact ? '3rem' : basket.value ? '5.25rem' : '5.75rem'))
</script>

<template>
  <div class="fd-grid-outer" :class="{ 'more-right': moreRight, 'more-left': moreLeft }">
  <div ref="wrap" class="fd-grid-wrap" @scroll.passive="onScroll">
    <div
      class="fd-grid"
      :class="{ 'is-compact': compact, 'is-basket': basket }"
      :style="{ gridTemplateColumns: `1.6rem repeat(${cols}, minmax(${tileMin}, 1fr))` }"
    >
      <!-- หัวคอลัมน์ 1..N -->
      <span />
      <span v-for="c in cols" :key="`h${c}`" class="fd-grid-head">{{ c }}</span>

      <template v-for="(row, r) in grid" :key="r">
        <span class="fd-grid-row">{{ rowLabel(r) }}</span>
        <template v-for="(cell, c) in row" :key="`${r}:${c}`">
          <span v-if="!cell" />
          <button
            v-else
            type="button"
            class="fd-box"
            :class="{
              'is-empty': !cell.first,
              'is-selected': selectedBoxId === cell.box.id,
              'is-marked': markedBoxIds?.has(cell.box.id),
              'is-picked': feedMarks?.get(cell.box.id)?.picked || sellMarks?.get(cell.box.id)?.picked,
              'is-dim': sellMarks?.get(cell.box.id)?.dim,
              'is-sell-empty': sellMarks && !cell.first,
              [`is-eat-${feedMarks?.get(cell.box.id)?.result?.toLowerCase()}`]: !!feedMarks?.get(cell.box.id)?.result,
            }"
            :style="cell.first ? { '--type': crabTypeOf(cell.first.type).color } : undefined"
            :aria-label="`กล่อง ${cell.box.code}${cell.first ? ` มีปู ${cell.crabs.length} ตัว` : ' ว่าง'}`"
            @click="(e: MouseEvent) => emit('pick', cell!.box, e.currentTarget as HTMLElement)"
          >
            <span class="fd-box-code">{{ cell.box.code }}</span>

            <template v-if="compact">
              <i v-if="markedBoxIds?.has(cell.box.id)" class="pi pi-check fd-box-mark" />
              <span v-else-if="cell.first" class="fd-box-dot" />
            </template>

            <template v-else-if="cell.first">
              <i v-if="cell.due && !feedMarks && !sellMarks" class="pi pi-exclamation-triangle fd-box-due" v-tooltip.top="'ถึงรอบเช็คแล้ว'" />
              <span v-if="cell.first.cableTieColor" class="fd-box-tie" :style="{ background: cell.first.cableTieColor }" />
              <span class="fd-box-weight">{{ cell.first.lastWeightG != null ? fmtWeight(cell.first.lastWeightG, auth.weightUnit) : '-' }}</span>
              <span v-if="pctLabel(cell.first.type) && cell.first.lastPct != null" class="fd-box-pct">
                <span class="fd-box-bar"><i :style="{ width: `${cell.first.lastPct}%` }" /></span>
                <span>{{ cell.first.lastPct }}%</span>
              </span>
              <span v-else class="fd-box-kind">{{ crabTypeOf(cell.first.type).label }}</span>
              <span v-if="cell.hold" class="fd-box-hold">{{ cell.hold }}</span>
              <span v-else class="fd-box-days">{{ daysInFarm(cell.first.lot.receivedAt) }} วัน</span>
              <span v-if="sellMarks?.get(cell.box.id)?.label" class="fd-box-count is-sell">เลือก {{ sellMarks.get(cell.box.id)!.label }}</span>
              <span v-else-if="cell.crabs.length > 1" class="fd-box-count">{{ cell.crabs.length }} ตัว</span>
              <template v-if="feedMarks?.get(cell.box.id)">
                <span v-if="feedMarks.get(cell.box.id)!.result && feedMarks.get(cell.box.id)!.result !== 'ATE'" class="fd-box-eat">
                  {{ resultOf(feedMarks.get(cell.box.id)!.result!).label }}
                </span>
                <span v-if="feedMarks.get(cell.box.id)!.food" class="fd-box-food" aria-hidden="true">{{ feedMarks.get(cell.box.id)!.food }}</span>
                <i v-if="feedMarks.get(cell.box.id)!.picked" class="pi pi-check fd-box-pickmark" />
              </template>
              <i v-if="sellMarks?.get(cell.box.id)?.picked" class="pi pi-check fd-box-pickmark" />
            </template>

            <i v-else class="pi pi-plus fd-box-plus" />
          </button>
        </template>
      </template>
    </div>
  </div>
    <!-- ตัวช่วยเลื่อน (เฉพาะตอนผังกว้างกว่าจอ) -->
    <button v-if="moreLeft" type="button" class="fd-scroll-btn is-left" aria-label="เลื่อนผังไปทางซ้าย" @click="nudge(-1)"><i class="pi pi-chevron-left" /></button>
    <button v-if="moreRight" type="button" class="fd-scroll-btn is-right" aria-label="เลื่อนผังไปทางขวา" @click="nudge(1)"><i class="pi pi-chevron-right" /></button>
    <div v-if="moreRight && showHint && !compact" class="fd-scroll-hint" aria-hidden="true">ปัดซ้ายดูกล่องเพิ่ม <i class="pi pi-arrow-right" /></div>
  </div>
</template>

<style scoped lang="scss">
.fd-grid-outer {
  position: relative;

  // ขอบจาง = ยังมีกล่องต่อด้านนั้น
  &::before,
  &::after {
    content: '';
    position: absolute;
    top: 0;
    bottom: 0.25rem;
    width: 2.25rem;
    pointer-events: none;
    opacity: 0;
    z-index: 2;
  }
  &::before {
    left: 0;
    background: linear-gradient(to right, var(--surface-card), transparent);
  }
  &::after {
    right: 0;
    background: linear-gradient(to left, var(--surface-card), transparent);
  }
  &.more-left::before,
  &.more-right::after {
    opacity: 1;
  }
}

.fd-grid-wrap {
  overflow-x: auto;
  padding-bottom: 0.25rem;
}

.fd-scroll-btn {
  position: absolute;
  top: 50%;
  z-index: 3;
  width: 2.5rem;
  height: 2.5rem;
  margin-top: -1.25rem;
  border-radius: 999px;
  border: 1px solid var(--surface-border);
  background: var(--p-primary-color);
  color: var(--p-primary-contrast-color);
  box-shadow: 0 2px 8px rgba(0, 0, 0, 0.3);
  cursor: pointer;

  &.is-right {
    right: 0.15rem;
    animation: fd-nudge 1.2s ease-in-out 3;
  }
  &.is-left {
    left: 0.15rem;
    background: var(--surface-card);
    color: var(--text-color);
  }
}
@keyframes fd-nudge {
  0%,
  100% {
    transform: translateX(0);
  }
  50% {
    transform: translateX(4px);
  }
}
@media (prefers-reduced-motion: reduce) {
  .fd-scroll-btn.is-right {
    animation: none;
  }
}
:global(.fd-still .fd-scroll-btn.is-right) {
  animation: none;
}

.fd-scroll-hint {
  position: absolute;
  right: 3rem;
  top: 50%;
  z-index: 3;
  transform: translateY(-50%);
  padding: 0.35rem 0.7rem;
  border-radius: 999px;
  background: #f59e0b;
  color: #1f1300;
  font-size: 0.85rem;
  font-weight: 600;
  white-space: nowrap;
  pointer-events: none;
  box-shadow: 0 2px 8px rgba(0, 0, 0, 0.3);
}

.fd-grid {
  display: grid;
  gap: 0.45rem;
  align-items: stretch;
  min-width: min-content;
}

.fd-grid-head,
.fd-grid-row {
  display: flex;
  align-items: center;
  justify-content: center;
  color: var(--text-color-secondary);
  font-size: 0.85rem;
  font-weight: 600;
}
// ตัวอักษรแถวติดซ้ายตอนเลื่อนผัง (รู้ตลอดว่าอยู่แถวไหน)
.fd-grid-row {
  position: sticky;
  left: 0;
  z-index: 1;
  align-self: stretch;
  background: var(--surface-card);
}

.fd-box {
  position: relative;
  display: flex;
  flex-direction: column;
  align-items: flex-start;
  justify-content: flex-end;
  gap: 0.1rem;
  min-height: 5.75rem;
  padding: 1.35rem 0.5rem 0.45rem 0.65rem;
  border-radius: 0.8rem;
  // เส้นขอบเข้ม 2px (เดิม 1px สีธีมจางจนมองไม่เห็นบนพื้นขาว · ผู้ใช้ 2026-11-22: "ใครตาไม่ดีนี่จบเลย")
  border: 2px solid var(--fd-line);
  border-left: 6px solid var(--type, var(--fd-line));
  background: var(--surface-card);
  color: var(--text-color);
  font: inherit;
  text-align: left;
  cursor: pointer;

  &:hover {
    background: var(--surface-hover);
  }

  &.is-empty {
    border-style: dashed;
    border-left-width: 2px;
    align-items: center;
    justify-content: center;
    background: transparent;
  }

  // โหมดให้อาหาร (P4)
  &.is-eat-none {
    border-color: #ef4444;
    box-shadow: inset 0 0 0 2px #ef4444;
  }
  &.is-eat-little {
    border-color: #f59e0b;
    box-shadow: inset 0 0 0 2px #f59e0b;
  }
  &.is-picked {
    outline: 3px solid var(--p-primary-color);
    outline-offset: 1px;
    background: color-mix(in srgb, var(--p-primary-500) 14%, var(--surface-card));
  }

  &.is-selected {
    outline: 3px solid var(--p-primary-color);
    outline-offset: 1px;
  }

  // โหมดขาย (P6)
  &.is-dim {
    opacity: 0.35;
  }
  &.is-sell-empty {
    opacity: 0.25;
    pointer-events: none;
  }

  &.is-marked {
    border-color: #22c55e;
    background: color-mix(in srgb, #22c55e 14%, var(--surface-card));
  }
}

.is-basket .fd-box {
  border-radius: 999px;
  border-left-width: 1px;
  border-width: 3px;
  border-color: var(--type, var(--fd-line));
  align-items: center;
  text-align: center;
  padding: 1.2rem 0.4rem 0.6rem;
  aspect-ratio: 1;
  min-height: 0;

  &.is-empty {
    border-width: 2px;
    border-color: var(--fd-line);
  }
}

.is-compact .fd-box {
  min-height: 3rem;
  padding: 0.3rem;
  align-items: center;
  justify-content: center;
  border-left-width: 2px;
}

.fd-box-code {
  position: absolute;
  top: 0.3rem;
  left: 0.55rem;
  font-size: 0.75rem;
  font-weight: 600;
  color: var(--text-color-secondary);

  .is-basket & {
    left: 50%;
    transform: translateX(-50%);
  }
  .is-compact & {
    position: static;
    font-size: 0.85rem;
  }
}

.fd-box-weight {
  font-size: 1rem;
  font-weight: 700;
  line-height: 1.2;
}

.fd-box-pct {
  display: flex;
  align-items: center;
  gap: 0.3rem;
  font-size: 0.78rem;
  font-weight: 600;
  width: 100%;

  .is-basket & {
    justify-content: center;
  }
}

.fd-box-bar {
  flex: 1;
  max-width: 3rem;
  height: 0.4rem;
  border-radius: 999px;
  background: var(--surface-border);
  overflow: hidden;

  i {
    display: block;
    height: 100%;
    background: var(--type);
  }
}

.fd-box-kind {
  font-size: 0.78rem;
  color: var(--text-color-secondary);
}

.fd-box-days {
  font-size: 0.72rem;
  color: var(--text-color-secondary);
}

.fd-box-due {
  position: absolute;
  top: 0.3rem;
  right: 0.4rem;
  color: #f59e0b;
  font-size: 0.95rem;
}

.fd-box-tie {
  position: absolute;
  top: 0.4rem;
  right: 1.6rem;
  width: 0.75rem;
  height: 0.75rem;
  border-radius: 999px;
  border: 1px solid rgba(0, 0, 0, 0.25);
}

.fd-box-count {
  position: absolute;
  bottom: 0.35rem;
  right: 0.4rem;
  font-size: 0.68rem;
  padding: 0 0.3rem;
  border-radius: 999px;
  background: var(--surface-hover);

  &.is-sell {
    background: var(--p-primary-color);
    color: var(--p-primary-contrast-color);
    font-weight: 600;
  }
}

.fd-box-plus {
  color: var(--fd-line);
}

.fd-box-mark {
  color: #16a34a;
  font-weight: 700;
}

.fd-box-dot {
  width: 0.5rem;
  height: 0.5rem;
  border-radius: 999px;
  background: var(--type, var(--text-color-secondary));
}

.fd-box-eat {
  position: absolute;
  top: 0.3rem;
  right: 0.3rem;
  padding: 0.05rem 0.4rem;
  border-radius: 999px;
  font-size: 0.75rem;
  font-weight: 600;
  line-height: 1.3;
  color: #fff;
  background: #ef4444;

  .is-eat-little & {
    background: #f59e0b;
    color: #1f1300;
  }
}
.fd-box-food {
  position: absolute;
  right: 0.3rem;
  bottom: 0.25rem;
  font-size: 1rem;
}
.fd-box-hold {
  max-width: 100%;
  padding: 0 0.35rem;
  border-radius: 999px;
  font-size: 0.7rem;
  font-weight: 600;
  line-height: 1.45;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
  color: #1e3a8a;
  background: #dbeafe;
}
:global(.app-dark .fd-box-hold) {
  color: #bfdbfe;
  background: rgba(59, 130, 246, 0.28);
}
.fd-box-pickmark {
  position: absolute;
  top: 0.3rem;
  right: 0.35rem;
  color: var(--p-primary-color);
  font-weight: 700;
}
</style>
