<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { useRouter } from 'vue-router'
import { useToast } from 'primevue/usetoast'
import { api, errorMessage } from '@/api'
import type { FeedItem, FeedPattern, FeedingPlan } from '@/api/types'
import { fmtDayShort } from '@/lib/date'
import { CYCLES, DEFAULT_PLAN, fmtPieces, pickDefaultItems } from '@/lib/feed'
import { addDays, dayPlan, startOfDay, ymd } from '@/lib/feedCycle'
import { TIME_CHIPS } from '@/lib/reminders'
import { canReadArticle, loadLearn } from '@/lib/learn'
import { FEED_ARTICLE, PLAN_HELP } from '@/content/starter'
import { useAuthStore } from '@/stores/auth'

// ════════════════════════════════════════════════════════════════════
//  ตั้งแผนให้อาหาร (ข้อ 4.6.8.4) — ปุ่มชิปทั้งหมด
//  วงรอบ (ทุกวัน / วันเว้นวัน / 2 เว้น 1 …) · วันแรก · เวลา · อาหาร (อย่างเดียว / สลับ 2 อย่าง) · กี่ชิ้นต่อตัว
//  L4 (สวิตช์ starter): ยังไม่มีแผน = เติมแผนเริ่มต้นให้ · แผนที่ระบบตั้งให้ (confirmNeeded) = โหมด "ตรวจแผน"
//  มีคำอธิบายทีละช่อง + ปุ่ม "ใช้แผนนี้" (= บันทึกแผน → backend จดว่าตรวจแล้ว)
// ════════════════════════════════════════════════════════════════════

const visible = defineModel<boolean>('visible', { required: true })
const props = defineProps<{ systemId: number; plan: FeedingPlan | null; items: FeedItem[]; crabs: number }>()
const emit = defineEmits<{ saved: [] }>()
const toast = useToast()
const auth = useAuthStore()
const router = useRouter()

const onDays = ref(1)
const offDays = ref(1)
const custom = ref(false)
/** วันแรกที่ให้ (วงรอบนับจากวันนี้) · keep = ใช้ของเดิม (แก้แผน) · pick = เลือกจากปฏิทิน (เริ่มไปตั้งแต่หลายวันก่อนก็ได้) */
const start = ref<'keep' | 'yesterday' | 'today' | 'tomorrow' | 'pick'>('today')
const pickDate = ref<Date | null>(null)
const MIN_PICK = addDays(startOfDay(new Date()), -60)
const MAX_PICK = addDays(startOfDay(new Date()), 30)
const timeOfDay = ref('18:00')
const pattern = ref<FeedPattern>('SINGLE')
const itemId = ref<number | null>(null)
const altItemId = ref<number | null>(null)
const pieces = ref(1)
const saving = ref(false)

const active = computed(() => props.items.filter((i) => i.active))
const starter = computed(() => auth.has('starter'))
/** ตรวจแผนที่ระบบตั้งไว้ให้ */
const confirming = computed(() => starter.value && !!props.plan?.confirmNeeded)
/** คำอธิบายทีละช่อง: ตอนตรวจแผนที่ตั้งให้ หรือตั้งแผนครั้งแรก */
const help = computed(() => starter.value && (confirming.value || !props.plan))
const article = computed(() => help.value && canReadArticle(FEED_ARTICLE, auth.isAdmin))

watch(visible, (v) => {
  if (!v) return
  if (starter.value) void loadLearn()
  const p = props.plan
  onDays.value = p?.onDays ?? 1
  offDays.value = p?.offDays ?? 1
  custom.value = !!p && !CYCLES.some((c) => c.onDays === p.onDays && c.offDays === p.offDays)
  start.value = p ? 'keep' : 'today'
  pickDate.value = null
  timeOfDay.value = p?.timeOfDay ?? '18:00'
  pattern.value = p?.pattern ?? 'SINGLE'
  itemId.value = p?.itemId ?? active.value[0]?.id ?? null
  altItemId.value = p?.altItemId ?? active.value.find((i) => i.id !== itemId.value)?.id ?? null
  pieces.value = p?.piecesPerCrab ?? 1
  // ยังไม่มีแผน (ระบบเดิม) = เติมแผนเริ่มต้นเดียวกับที่ระบบใหม่ได้
  if (!p && starter.value) {
    const pick = pickDefaultItems(active.value)
    onDays.value = DEFAULT_PLAN.onDays
    offDays.value = DEFAULT_PLAN.offDays
    timeOfDay.value = DEFAULT_PLAN.timeOfDay
    pieces.value = DEFAULT_PLAN.piecesPerCrab
    if (pick) {
      pattern.value = pick.altItemId ? 'ALTERNATE' : 'SINGLE'
      itemId.value = pick.itemId
      altItemId.value = pick.altItemId ?? altItemId.value
    }
  }
})

function goArticle() {
  visible.value = false
  void router.push(`/learn/${FEED_ARTICLE}`)
}

function pickCycle(c: { onDays: number; offDays: number }) {
  onDays.value = c.onDays
  offDays.value = c.offDays
  custom.value = false
}
const stepOn = (n: number) => (onDays.value = Math.min(14, Math.max(1, onDays.value + n)))
const stepOff = (n: number) => (offDays.value = Math.min(14, Math.max(0, offDays.value + n)))
const stepPieces = (n: number) => (pieces.value = Math.min(20, Math.max(0.5, Math.round((pieces.value + n) * 2) / 2)))

const oldAnchor = computed(() => (props.plan?.anchorDate ? startOfDay(new Date(props.plan.anchorDate)) : null))
const anchor = computed(() => {
  const today = startOfDay(new Date())
  switch (start.value) {
    case 'keep':
      return oldAnchor.value ? ymd(oldAnchor.value) : ymd(today)
    case 'yesterday':
      return ymd(addDays(today, -1))
    case 'tomorrow':
      return ymd(addDays(today, 1))
    case 'pick':
      return ymd(pickDate.value ?? today)
    default:
      return ymd(today)
  }
})
const preview = computed(() => {
  const p = { onDays: onDays.value, offDays: offDays.value, anchorDate: anchor.value, timeOfDay: timeOfDay.value, pattern: pattern.value, itemId: itemId.value, altItemId: altItemId.value }
  const today = startOfDay(new Date())
  return Array.from({ length: 7 }, (_, i) => {
    const day = addDays(today, i)
    const d = dayPlan(p, new Map(), day)
    return { day, feed: d.feed, item: props.items.find((x) => x.id === d.itemId) ?? null }
  })
})

const problem = computed(() => {
  if (!itemId.value) return 'เลือกอาหาร'
  if (pattern.value === 'ALTERNATE' && (!altItemId.value || altItemId.value === itemId.value)) return 'เลือกอาหารอย่างที่ 2'
  if (start.value === 'pick' && !pickDate.value) return 'เลือกวันเริ่ม'
  return null
})

async function save() {
  if (problem.value || saving.value) return
  saving.value = true
  try {
    // "ตามเดิม" = คง anchor เดิม (วันให้อาหารไม่เลื่อน)
    const keepAnchor = !!props.plan && start.value === 'keep'
    await api.feed.savePlan({
      systemId: props.systemId,
      onDays: onDays.value,
      offDays: offDays.value,
      anchorDate: keepAnchor ? undefined : anchor.value,
      timeOfDay: timeOfDay.value,
      pattern: pattern.value,
      itemId: itemId.value!,
      altItemId: pattern.value === 'ALTERNATE' ? altItemId.value : null,
      piecesPerCrab: pieces.value,
    })
    toast.add({ severity: 'success', summary: confirming.value ? 'ใช้แผนนี้แล้ว' : 'บันทึกแผนให้อาหารแล้ว', life: 2500 })
    visible.value = false
    emit('saved')
  } catch (e) {
    toast.add({ severity: 'error', summary: errorMessage(e), life: 4000 })
  } finally {
    saving.value = false
  }
}
</script>

<template>
  <Dialog v-model:visible="visible" modal :header="confirming ? 'ตรวจแผนให้อาหาร' : plan ? 'แก้แผนให้อาหาร' : 'ตั้งแผนให้อาหาร'" :style="{ width: '36rem' }" :breakpoints="{ '640px': '100vw' }" position="bottom" :dismissable-mask="!saving">
    <div class="flex flex-col gap-5">
      <div v-if="confirming" class="fd-intro"><i class="pi pi-info-circle" /> {{ PLAN_HELP.intro }}</div>
      <section class="flex flex-col gap-2">
        <div class="fd-label">ให้อาหารบ่อยแค่ไหน</div>
        <div v-if="help" class="fd-help">{{ PLAN_HELP.cycle }}</div>
        <div class="fd-chips">
          <button v-for="c in CYCLES" :key="c.label" type="button" class="fd-chip" :class="{ 'is-on': !custom && onDays === c.onDays && offDays === c.offDays }" @click="pickCycle(c)">
            {{ c.label }}
          </button>
          <button type="button" class="fd-chip" :class="{ 'is-on': custom }" @click="custom = true">กำหนดเอง</button>
        </div>
        <div v-if="custom" class="flex flex-wrap gap-4">
          <div class="fd-stepper">
            <span>ให้</span>
            <Button icon="pi pi-minus" severity="secondary" aria-label="ลดวันให้" @click="stepOn(-1)" />
            <b>{{ onDays }}</b>
            <Button icon="pi pi-plus" severity="secondary" aria-label="เพิ่มวันให้" @click="stepOn(1)" />
            <span>วัน</span>
          </div>
          <div class="fd-stepper">
            <span>เว้น</span>
            <Button icon="pi pi-minus" severity="secondary" aria-label="ลดวันเว้น" @click="stepOff(-1)" />
            <b>{{ offDays }}</b>
            <Button icon="pi pi-plus" severity="secondary" aria-label="เพิ่มวันเว้น" @click="stepOff(1)" />
            <span>วัน</span>
          </div>
        </div>
      </section>

      <section class="flex flex-col gap-2">
        <div class="fd-label">เริ่มให้วันไหน</div>
        <div class="fd-chips">
          <button v-if="plan" type="button" class="fd-chip" :class="{ 'is-on': start === 'keep' }" @click="start = 'keep'">
            ตามเดิม<template v-if="oldAnchor"> ({{ fmtDayShort(oldAnchor).split(' ').slice(0, 2).join(' ') }})</template>
          </button>
          <button type="button" class="fd-chip" :class="{ 'is-on': start === 'yesterday' }" @click="start = 'yesterday'">เมื่อวาน</button>
          <button type="button" class="fd-chip" :class="{ 'is-on': start === 'today' }" @click="start = 'today'">วันนี้</button>
          <button type="button" class="fd-chip" :class="{ 'is-on': start === 'tomorrow' }" @click="start = 'tomorrow'">พรุ่งนี้</button>
          <button type="button" class="fd-chip" :class="{ 'is-on': start === 'pick' }" @click="start = 'pick'"><i class="pi pi-calendar" /> เลือกวัน</button>
        </div>
        <DatePicker
          v-if="start === 'pick'"
          v-model="pickDate"
          :min-date="MIN_PICK"
          :max-date="MAX_PICK"
          date-format="d/m/yy"
          show-icon
          :manual-input="false"
          placeholder="แตะเพื่อเลือกวันที่เริ่มให้"
          class="w-full"
        />
        <div class="text-sm text-muted-color">เริ่มไปแล้วหลายวัน เลือกวันแรกที่ให้จริง ระบบจะนับรอบต่อให้ถูก</div>
      </section>

      <section class="flex flex-col gap-2">
        <div class="fd-label">เวลาให้อาหาร</div>
        <div v-if="help" class="fd-help">{{ PLAN_HELP.time }}</div>
        <div class="fd-chips">
          <button v-for="t in TIME_CHIPS" :key="t" type="button" class="fd-chip" :class="{ 'is-on': timeOfDay === t }" @click="timeOfDay = t">{{ t }}</button>
          <input v-model="timeOfDay" type="time" class="p-inputtext fd-time" aria-label="เวลาอื่น" />
        </div>
      </section>

      <section class="flex flex-col gap-2">
        <div class="fd-label">ให้อาหารอะไร</div>
        <div v-if="help" class="fd-help">{{ PLAN_HELP.food }}</div>
        <SelectButton
          v-model="pattern"
          :options="[
            { label: 'อย่างเดียว', value: 'SINGLE' },
            { label: 'สลับ 2 อย่าง', value: 'ALTERNATE' },
          ]"
          option-label="label"
          option-value="value"
          :allow-empty="false"
          class="fd-select-full"
        />
        <div class="text-sm text-muted-color">{{ pattern === 'ALTERNATE' ? 'รอบแรก' : 'ทุกรอบ' }}</div>
        <div class="fd-chips">
          <button v-for="it in active" :key="it.id" type="button" class="fd-chip" :class="{ 'is-on': itemId === it.id }" @click="itemId = it.id">{{ it.emoji }} {{ it.name }}</button>
        </div>
        <template v-if="pattern === 'ALTERNATE'">
          <div class="text-sm text-muted-color">รอบถัดไปสลับเป็น</div>
          <div class="fd-chips">
            <button
              v-for="it in active"
              :key="it.id"
              type="button"
              class="fd-chip"
              :class="{ 'is-on': altItemId === it.id }"
              :disabled="it.id === itemId"
              @click="altItemId = it.id"
            >
              {{ it.emoji }} {{ it.name }}
            </button>
          </div>
        </template>
        <div class="text-sm text-muted-color">อยากเปลี่ยนเฉพาะบางวัน แตะวันนั้นในแผน 14 วันได้ทีหลัง</div>
      </section>

      <section class="flex flex-col gap-2">
        <div class="fd-label">ตัวละกี่ชิ้น</div>
        <div v-if="help" class="fd-help">{{ PLAN_HELP.pieces }}</div>
        <div class="fd-stepper">
          <Button icon="pi pi-minus" severity="secondary" aria-label="ลด" @click="stepPieces(-0.5)" />
          <b class="fd-big">{{ fmtPieces(pieces) }}</b>
          <Button icon="pi pi-plus" severity="secondary" aria-label="เพิ่ม" @click="stepPieces(0.5)" />
        </div>
        <div class="text-sm text-muted-color">ปู {{ crabs }} ตัว · ใช้รอบละ {{ crabs * pieces }} ชิ้น</div>
      </section>

      <section class="flex flex-col gap-2">
        <div class="fd-label">7 วันข้างหน้า</div>
        <div class="fd-week">
          <div v-for="d in preview" :key="+d.day" class="fd-week-day" :class="{ 'is-off': !d.feed }">
            <span>{{ fmtDayShort(d.day).split(' ').slice(0, 2).join(' ') }}</span>
            <b>{{ d.feed ? (d.item?.emoji ?? '🍤') : '-' }}</b>
          </div>
        </div>
      </section>
      <button v-if="article" type="button" class="fd-article" @click="goArticle"><i class="pi pi-book" /> อ่านต่อ: ให้อาหารขุนเนื้อขุนไข่</button>
    </div>
    <template #footer>
      <Button label="ยกเลิก" severity="secondary" text :disabled="saving" @click="visible = false" />
      <Button :label="problem ?? (confirming ? 'ใช้แผนนี้' : 'บันทึกแผน')" icon="pi pi-check" :disabled="!!problem" :loading="saving" @click="save" />
    </template>
  </Dialog>
</template>

<style scoped lang="scss">
.fd-label {
  font-weight: 600;
  font-size: 1.05rem;
}
.fd-intro {
  padding: 0.7rem 0.9rem;
  border-radius: 0.9rem;
  border-left: 4px solid var(--p-primary-color);
  background: color-mix(in srgb, var(--p-primary-500) 10%, transparent);
}
.fd-help {
  margin-top: -0.2rem;
  font-size: 0.9rem;
  color: var(--text-color-secondary);
}
.fd-article {
  align-self: flex-start;
  min-height: 2.75rem;
  padding: 0;
  border: 0;
  background: transparent;
  color: var(--p-primary-color);
  font: inherit;
  font-weight: 600;
  cursor: pointer;
}
.fd-chips {
  display: flex;
  flex-wrap: wrap;
  gap: 0.45rem;
}
.fd-chip {
  min-height: 2.75rem;
  padding: 0 0.9rem;
  border-radius: 999px;
  border: 2px solid var(--surface-border);
  background: transparent;
  color: inherit;
  font: inherit;
  cursor: pointer;

  &.is-on {
    border-color: var(--p-primary-color);
    background: color-mix(in srgb, var(--p-primary-500) 16%, transparent);
    font-weight: 600;
  }
  &:disabled {
    opacity: 0.4;
    cursor: not-allowed;
  }
}
.fd-time {
  width: 8rem;
  min-height: 2.75rem;
}
.fd-stepper {
  display: flex;
  align-items: center;
  gap: 0.6rem;

  :deep(.p-button) {
    width: 3rem;
    height: 3rem;
  }
  b {
    min-width: 2rem;
    text-align: center;
    font-size: 1.3rem;
  }
  .fd-big {
    min-width: 6rem;
  }
}
.fd-select-full {
  display: flex;
  :deep(.p-togglebutton) {
    flex: 1;
    min-height: 2.75rem;
  }
}
.fd-week {
  display: grid;
  grid-template-columns: repeat(7, 1fr);
  gap: 0.3rem;
}
.fd-week-day {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 0.15rem;
  padding: 0.4rem 0.1rem;
  border-radius: 0.6rem;
  background: color-mix(in srgb, var(--p-primary-500) 12%, transparent);
  font-size: 0.8rem;

  b {
    font-size: 1.25rem;
  }
  &.is-off {
    background: transparent;
    color: var(--text-color-secondary);
  }
}
</style>
