<script setup lang="ts">
import { computed, ref } from 'vue'
import { useRouter } from 'vue-router'
import { useToast } from 'primevue/usetoast'
import { errorMessage } from '@/api'
import AttentionMark from '@/components/AttentionMark.vue'
import { fmtDayLong, fmtTime, relDay } from '@/lib/date'
import { cycleLabel, fmtPieces, itemName, planFoodLabel, type TapMode } from '@/lib/feed'
import { ymd } from '@/lib/schedule'
import { useFeedingStore } from '@/stores/feeding'
import { useAuthStore } from '@/stores/auth'

// ════════════════════════════════════════════════════════════════════
//  แถบให้อาหารบนหน้ากล่องปู (ข้อ 4.6.8) — ปุ่มหลักทีละปุ่มตามช่วงของรอบ
//   ยังไม่มีแผน → "ตั้งแผน" · ยังไม่ถึงเวลา → "ครั้งถัดไป..." (+ เริ่มก่อนได้)
//   ถึงเวลา → "ให้อาหารแล้ว ✓" · ให้แล้ว → แตะกล่องที่ไม่กิน/กินน้อย → "เสร็จแล้ว ✓"
//   ลืมปิดรอบ → การ์ดถามยืนยันครั้งเดียว (ถูกต้อง / แก้ย้อนหลัง / วันนั้นไม่ได้ให้อาหาร)
//  ไม่มีปุ่ม "ข้ามรอบ" (ย้ายไปอยู่ในแผน: "วันนี้ไม่ให้อาหาร")
// ════════════════════════════════════════════════════════════════════

const mode = defineModel<TapMode>('mode', { required: true })
const props = defineProps<{ pickedCount: number; rows: string[] }>()
const emit = defineEmits<{ voice: ['feed' | 'collect']; pickRow: [string]; applyFood: [number]; clearPicked: []; editRound: [number] }>()

const feeding = useFeedingStore()
const router = useRouter()
const toast = useToast()
const busy = ref<string | null>(null)

const data = computed(() => feeding.data)
const items = computed(() => feeding.items)
const activeItems = computed(() => items.value.filter((i) => i.active))
const name = (id: number | null | undefined) => itemName(items.value, id)

/** "🐟 ปลา 17 ชิ้น" หรือ "🐟 ปลา 10 · 🐚 หอย 7" */
const foodLine = computed(() =>
  feeding.roundFoods.map((f) => `${name(f.itemId)?.emoji ?? ''} ${name(f.itemId)?.name ?? '?'} ${f.qty} ${name(f.itemId)?.unit ?? 'ชิ้น'}`).join(' · '),
)
const perCrab = computed(() => {
  const e = feeding.round?.entries[0]
  return e ? fmtPieces(e.pieces, name(e.itemId)?.unit) : ''
})

/** อาหารที่ใช้แทนได้ (มีพอ) ตอนของไม่พอ */
function substitute(itemId: number, need: number) {
  return activeItems.value.find((i) => i.id !== itemId && (!i.stockSet || i.qty >= need)) ?? null
}

async function run(key: string, fn: () => Promise<unknown>, ok?: string) {
  busy.value = key
  try {
    await fn()
    if (ok) toast.add({ severity: 'success', summary: ok, life: 2500 })
  } catch (e) {
    toast.add({ severity: 'error', summary: errorMessage(e), life: 4000 })
  } finally {
    busy.value = null
  }
}

async function onFed() {
  await run('fed', () => feeding.fed(), 'บันทึกว่าให้อาหารแล้ว ต่อไปแตะกล่องที่ไม่กิน/กินน้อย')
  mode.value = 'record'
}
async function onClose() {
  const c = feeding.counts
  await run('close', () => feeding.close(), `ปิดรอบแล้ว · ไม่กิน ${c.none} · กินน้อย ${c.little}`)
  mode.value = 'crab'
}
async function onStart() {
  await run('start', () => feeding.start(), 'เริ่มรอบให้อาหารแล้ว')
}
async function onSwap(fromItemId: number, toItemId: number) {
  await run('swap', () => feeding.swapFood(fromItemId, toItemId), `เปลี่ยนเป็น${name(toItemId)?.name}แล้ว`)
}

/** วันนี้ยังไม่มีรอบ (ไม่ได้ปิดรอบวันนี้ไปแล้ว) → ให้กด "เริ่มให้อาหารวันนี้" ได้เสมอ */
const canStartToday = computed(() => !feeding.round && data.value?.last?.feedDate !== ymd(new Date()))
const auth = useAuthStore()
/** L4: สรุปแผนบนแถบ "วันเว้นวัน · 18:00 · สลับ หอย/ปลา 1 ชิ้น/ตัว · แก้แผน" (ตัวเลขแตะแล้วไปที่แก้) */
const planLine = computed(() => {
  const p = data.value?.plan
  if (!auth.has('starter') || !p) return null
  return { text: `${cycleLabel(p)} · ${p.timeOfDay} น. · ${planFoodLabel(items.value, p)}`, confirm: !!p.confirmNeeded }
})

/** ขั้นบันทึกการกิน: แตะกล่องแล้วได้อะไร (แบ่งอาหารแยกไปอยู่หลังลิงก์ — 3 ตัวเลือกเดิมงง) */
const modeOptions = [
  { label: 'บันทึกการกิน', value: 'record' },
  { label: 'เปิดดูปู', value: 'crab' },
]
function toggleSplit() {
  if (mode.value === 'food') {
    mode.value = feeding.phase === 'record' ? 'record' : 'crab'
    emit('clearPicked')
  } else mode.value = 'food'
}
</script>

<template>
  <div v-if="data" class="flex flex-col gap-3">
    <!-- ลืมปิดรอบ → ระบบปิดให้ ถามยืนยันครั้งเดียว -->
    <AttentionMark v-for="(r, i) in data.review" :key="r.id" :k="i === 0 ? 'crabs-feed-review' : `crabs-feed-review-${r.id}`" block>
      <div class="fd-feed fd-review">
        <div class="fd-feed-head">
          <span class="fd-feed-icon" aria-hidden="true">🕗</span>
          <div class="min-w-0">
            <div class="fd-feed-title">รอบ{{ fmtDayLong(r.feedDate) }} ระบบปิดให้แล้ว</div>
            <div class="fd-feed-sub">
              ลืมกด "เสร็จแล้ว" ระบบนับว่า<template v-if="r.none || r.little">กินหมด ยกเว้นที่แตะไว้ (ไม่กิน {{ r.none }} · กินน้อย {{ r.little }})</template><template v-else>กินหมดทุกตัว</template>
            </div>
          </div>
        </div>
        <div class="fd-feed-actions">
          <Button label="ถูกต้อง" icon="pi pi-check" :loading="busy === `ok${r.id}`" @click="run(`ok${r.id}`, () => feeding.review(r.id, 'ok'), 'ยืนยันแล้ว')" />
          <Button label="แก้ย้อนหลัง" icon="pi pi-pencil" severity="secondary" outlined @click="emit('editRound', r.id)" />
          <Button
            label="วันนั้นไม่ได้ให้อาหาร"
            severity="secondary"
            text
            :loading="busy === `nf${r.id}`"
            @click="run(`nf${r.id}`, () => feeding.review(r.id, 'not_fed'), 'บันทึกว่าวันนั้นไม่ได้ให้อาหาร (คืนสต็อกแล้ว)')"
          />
        </div>
      </div>
    </AttentionMark>

    <!-- ยังไม่มีแผน -->
    <div v-if="!data.plan && !data.round" class="fd-feed is-quiet">
      <div class="fd-feed-head">
        <span class="fd-feed-icon" aria-hidden="true">🍤</span>
        <div class="min-w-0">
          <div class="fd-feed-title">ยังไม่ได้ตั้งแผนให้อาหาร</div>
          <div class="fd-feed-sub">ตั้งครั้งเดียว ระบบเตือนให้อาหาร + ตัดสต็อกให้เอง</div>
        </div>
      </div>
      <div class="fd-feed-actions">
        <Button label="ตั้งแผนให้อาหาร" icon="pi pi-arrow-right" icon-pos="right" @click="router.push('/feed?action=plan')" />
        <Button label="ให้อาหารวันนี้เลย" severity="secondary" text :loading="busy === 'start'" @click="onStart" />
      </div>
    </div>

    <!-- รอบที่เปิดอยู่: 2 ขั้น ① ให้อาหาร → ② บันทึกการกิน
         (ผู้ใช้ 2026-11-22: คนที่ไม่เคยใช้ลองแล้วงง + มองไม่เห็นปุ่มเสียง → บอกขั้นชัดๆ · ขั้นให้อาหารมี 2 ทางเลือกใหญ่ เสียงขึ้นก่อน) -->
    <div v-else-if="feeding.round" class="fd-feed" :class="feeding.phase === 'feed' ? 'is-feed' : 'is-record'">
      <ol class="fd-steps" aria-label="ขั้นตอนให้อาหาร">
        <li :class="feeding.phase === 'feed' ? 'is-now' : 'is-done'" :aria-current="feeding.phase === 'feed' ? 'step' : undefined">
          <b>{{ feeding.phase === 'feed' ? '1' : '✓' }}</b>ให้อาหาร
        </li>
        <li class="fd-steps-sep" aria-hidden="true"><i class="pi pi-angle-right" /></li>
        <li :class="{ 'is-now': feeding.phase === 'record' }" :aria-current="feeding.phase === 'record' ? 'step' : undefined"><b>2</b>บันทึกการกิน</li>
      </ol>

      <div class="fd-feed-head">
        <span class="fd-feed-icon" aria-hidden="true">{{ feeding.phase === 'feed' ? '🍤' : '📝' }}</span>
        <div class="min-w-0 flex-1">
          <template v-if="feeding.phase === 'feed'">
            <div class="fd-feed-title">ถึงเวลาให้อาหาร<span v-if="relDay(feeding.round.feedDate) !== 'วันนี้'"> ({{ fmtDayLong(feeding.round.feedDate) }})</span></div>
            <div class="fd-feed-sub">ให้ตัวละ {{ perCrab }} · ปู {{ feeding.counts.total }} ตัว · ใช้ {{ foodLine }}</div>
          </template>
          <template v-else>
            <div class="fd-feed-title">ดูว่ากล่องไหนกินไม่หมด</div>
            <div class="fd-feed-sub">แตะกล่องบนผังที่ยังมีเศษเหลือ · กล่องที่ไม่แตะ = กินหมด</div>
          </template>
        </div>
      </div>

      <!-- ของไม่พอ -->
      <div v-for="s in data.shortages" :key="s.itemId" class="fd-short">
        <i class="pi pi-exclamation-triangle" />
        <span class="flex-1">{{ name(s.itemId)?.name }}มี {{ s.have }} ต้องใช้ {{ s.need }}</span>
        <Button
          v-if="substitute(s.itemId, s.need)"
          :label="`ให้${substitute(s.itemId, s.need)!.name}แทน`"
          size="small"
          severity="warn"
          :loading="busy === 'swap'"
          @click="onSwap(s.itemId, substitute(s.itemId, s.need)!.id)"
        />
      </div>

      <!-- ขั้น 1: ให้อาหาร · 2 ทางเลือกใหญ่ (เสียงก่อน = แนะนำ) -->
      <div v-if="feeding.phase === 'feed'" class="fd-choices">
        <button type="button" class="fd-choice is-voice" data-tour="feed-voice" @click="emit('voice', 'feed')">
          <span class="fd-choice-icon" aria-hidden="true"><i class="pi pi-volume-up" /></span>
          <span class="fd-choice-text">
            <b>เดินให้อาหารแบบเสียง <span class="fd-choice-tag">แนะนำ</span></b>
            <small>มือถือพูดบอกทีละกล่องว่าให้อะไร กี่ชิ้น ไม่ต้องจ้องจอ</small>
          </span>
        </button>
        <button type="button" class="fd-choice" :disabled="busy === 'fed'" @click="onFed">
          <span class="fd-choice-icon" aria-hidden="true"><i class="pi" :class="busy === 'fed' ? 'pi-spin pi-spinner' : 'pi-check'" /></span>
          <span class="fd-choice-text">
            <b>ให้อาหารครบแล้ว</b>
            <small>ให้เองครบทุกกล่องแล้ว กดตรงนี้ แล้วไปขั้นที่ 2</small>
          </span>
        </button>
      </div>

      <!-- ขั้น 2: บันทึกการกิน -->
      <template v-else>
        <div v-if="mode !== 'food'" class="flex flex-col gap-1">
          <span class="text-sm text-muted-color">แตะกล่องบนผังเพื่อ</span>
          <SelectButton v-model="mode" :options="modeOptions" option-label="label" option-value="value" :allow-empty="false" class="fd-mode" aria-label="แตะกล่องบนผังเพื่อ" />
        </div>
        <div v-if="mode === 'record'" class="fd-taps">
          <span>แตะกล่อง 1 ครั้ง <b class="is-none">❌ ไม่กิน</b></span>
          <span>2 ครั้ง <b class="is-little">🟠 กินน้อย</b></span>
          <span>3 ครั้ง <b>✅ กินหมด</b></span>
        </div>
        <div class="fd-counts" aria-live="polite">
          <span class="fd-count is-none">ไม่กิน <b>{{ feeding.counts.none }}</b></span>
          <span class="fd-count is-little">กินน้อย <b>{{ feeding.counts.little }}</b></span>
          <span class="fd-count">ทั้งหมด {{ feeding.counts.total }} ตัว</span>
        </div>
        <div class="fd-choices">
          <button type="button" class="fd-choice" data-tour="feed-voice" @click="emit('voice', 'collect')">
            <span class="fd-choice-icon" aria-hidden="true"><i class="pi pi-volume-up" /></span>
            <span class="fd-choice-text">
              <b>เก็บเศษแบบเสียง</b>
              <small>มือถือพูดทีละกล่อง แตะ ไม่กิน / กินน้อย บนจอ</small>
            </span>
          </button>
          <button type="button" class="fd-choice is-main" :disabled="busy === 'close'" @click="onClose">
            <span class="fd-choice-icon" aria-hidden="true"><i class="pi" :class="busy === 'close' ? 'pi-spin pi-spinner' : 'pi-check'" /></span>
            <span class="fd-choice-text">
              <b>เสร็จแล้ว ปิดรอบ</b>
              <small>ไม่กิน {{ feeding.counts.none }} · กินน้อย {{ feeding.counts.little }} · ที่เหลือกินหมด</small>
            </span>
          </button>
        </div>
      </template>

      <!-- บางกล่องให้อาหารคนละอย่าง (ใช้ไม่บ่อย → ซ่อนไว้หลังลิงก์) -->
      <button v-if="activeItems.length > 1" type="button" class="fd-link" @click="toggleSplit">
        <i class="pi" :class="mode === 'food' ? 'pi-times' : 'pi-th-large'" />
        {{ mode === 'food' ? 'ปิดการแบ่งอาหาร' : 'บางกล่องให้อาหารคนละอย่าง' }}
      </button>
      <div v-if="mode === 'food'" class="fd-split">
        <div class="text-sm">แตะเลือกกล่อง หรือเลือกทั้งแถว แล้วเลือกอาหาร · เลือกอยู่ <b>{{ props.pickedCount }}</b> กล่อง</div>
        <div class="fd-row-chips">
          <button v-for="r in rows" :key="r" type="button" class="fd-row-chip" @click="emit('pickRow', r)">ทั้งแถว {{ r }}</button>
          <button v-if="props.pickedCount" type="button" class="fd-row-chip" @click="emit('clearPicked')">ล้าง</button>
        </div>
        <div class="flex flex-wrap gap-2">
          <Button
            v-for="it in activeItems"
            :key="it.id"
            :label="`ให้${it.name}`"
            :disabled="!props.pickedCount"
            severity="secondary"
            outlined
            @click="emit('applyFood', it.id)"
          >
            <template #icon><span class="mr-1">{{ it.emoji }}</span></template>
          </Button>
        </div>
      </div>
    </div>

    <!-- ระบบยังไม่มีปู: มีแผนแล้วแต่ยังไม่เปิดรอบ (backend ไม่เปิดรอบให้ระบบที่ไม่มีปู) -->
    <div v-else-if="data.next && data.next.crabs === 0" class="fd-feed is-quiet">
      <div class="fd-feed-head">
        <span class="fd-feed-icon" aria-hidden="true">🍤</span>
        <div class="min-w-0 flex-1">
          <div class="fd-feed-title">แผนให้อาหารพร้อมแล้ว</div>
          <div class="fd-feed-sub">เริ่มเตือนให้อาหารเมื่อมีปูในระบบ</div>
        </div>
      </div>
      <div v-if="planLine" class="fd-plan-sum">
        <span class="flex-1 min-w-0">{{ planLine.text }}</span>
        <Button :label="planLine.confirm ? 'ตรวจแผน' : 'แก้แผน'" size="small" severity="secondary" text @click="router.push('/feed?action=plan')" />
      </div>
    </div>

    <!-- ยังไม่ถึงเวลา -->
    <div v-else-if="data.next" class="fd-feed is-quiet">
      <div class="fd-feed-head">
        <span class="fd-feed-icon" aria-hidden="true">🍤</span>
        <div class="min-w-0 flex-1">
          <div class="fd-feed-title">ให้อาหารครั้งถัดไป {{ relDay(data.next.date) === 'วันนี้' ? 'วันนี้' : fmtDayLong(data.next.date) }} {{ fmtTime(data.next.dueAt) }}</div>
          <div class="fd-feed-sub">
            {{ name(data.next.itemId)?.emoji }} {{ name(data.next.itemId)?.name ?? 'ยังไม่เลือกอาหาร' }} {{ fmtPieces(data.next.pieces, name(data.next.itemId)?.unit) }}/ตัว · ใช้
            {{ data.next.need }} {{ name(data.next.itemId)?.unit ?? 'ชิ้น' }}
          </div>
        </div>
      </div>
      <div v-if="planLine" class="fd-plan-sum">
        <span class="flex-1 min-w-0">{{ planLine.text }}</span>
        <Button :label="planLine.confirm ? 'ตรวจแผน' : 'แก้แผน'" size="small" severity="secondary" text @click="router.push('/feed?action=plan')" />
      </div>
      <div v-for="s in data.shortages" :key="s.itemId" class="fd-short">
        <i class="pi pi-exclamation-triangle" />
        <span class="flex-1">{{ name(s.itemId)?.name }}มี {{ s.have }} ต้องใช้ {{ s.need }} ซื้อเพิ่มหรือเปลี่ยนอาหารในแผน</span>
        <Button label="ไปหน้าอาหาร" size="small" severity="warn" @click="router.push('/feed')" />
      </div>
      <div class="fd-feed-actions">
        <Button
          v-if="canStartToday"
          :label="relDay(data.next.date) === 'วันนี้' ? 'เริ่มให้อาหารเลย' : 'ให้อาหารวันนี้'"
          icon="pi pi-play"
          severity="secondary"
          :loading="busy === 'start'"
          @click="onStart"
        />
      </div>
    </div>
  </div>
</template>

<style scoped lang="scss">
.fd-plan-sum {
  display: flex;
  align-items: center;
  gap: 0.5rem;
  font-size: 0.9rem;
  color: var(--text-color-secondary);
}
.fd-feed {
  display: flex;
  flex-direction: column;
  gap: 0.75rem;
  padding: 1rem;
  border-radius: 1rem;
  background: var(--surface-card);
  border: 1px solid var(--surface-border);
  border-left: 6px solid var(--p-primary-color);

  &.is-quiet {
    border-left-color: var(--surface-border);
  }
  &.is-record {
    border-left-color: #f59e0b;
  }
}
.fd-review {
  border-left-color: #f59e0b;
  background: color-mix(in srgb, #f59e0b 8%, var(--surface-card));
}
.fd-feed-head {
  display: flex;
  align-items: center;
  gap: 0.75rem;
}
.fd-feed-icon {
  font-size: 1.9rem;
  line-height: 1;
}
.fd-feed-title {
  font-size: 1.15rem;
  font-weight: 600;
}
.fd-feed-sub {
  color: var(--text-color-secondary);
  font-size: 0.95rem;
}
.fd-feed-actions {
  display: flex;
  flex-wrap: wrap;
  gap: 0.5rem;

  :deep(.p-button) {
    min-height: 3rem;
  }
}
// ── 2 ขั้น ① ให้อาหาร → ② บันทึกการกิน ──
.fd-steps {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 0.35rem;
  margin: 0;
  padding: 0;
  list-style: none;
  font-size: 0.92rem;
  color: var(--text-color-secondary);

  li {
    display: inline-flex;
    align-items: center;
    gap: 0.4rem;
  }
  b {
    display: inline-flex;
    align-items: center;
    justify-content: center;
    width: 1.5rem;
    height: 1.5rem;
    border-radius: 999px;
    border: 2px solid var(--fd-line);
    font-size: 0.8rem;
  }
  .is-now {
    color: var(--text-color);
    font-weight: 600;
    b {
      border-color: var(--p-primary-color);
      background: var(--p-primary-color);
      color: var(--p-primary-contrast-color);
    }
  }
  .is-done b {
    border-color: #16a34a;
    background: #16a34a;
    color: #fff;
  }
}
.is-record .fd-steps .is-now b {
  border-color: #f59e0b;
  background: #f59e0b;
  color: #1f1300;
}

// ทางเลือกใหญ่ (การ์ดกดได้ทั้งใบ) · จอกว้าง = 2 ใบเรียงข้างกัน
.fd-choices {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(15rem, 1fr));
  gap: 0.6rem;
}
.fd-choice {
  display: flex;
  align-items: center;
  gap: 0.8rem;
  min-height: 4rem;
  padding: 0.75rem 0.9rem;
  border-radius: 0.9rem;
  border: 2px solid var(--fd-line);
  background: var(--surface-card);
  color: var(--text-color);
  font: inherit;
  text-align: left;
  cursor: pointer;

  &:hover:not(:disabled) {
    background: var(--surface-hover);
  }
  &:disabled {
    opacity: 0.6;
    cursor: wait;
  }

  // ทางที่แนะนำ / ปุ่มหลักของขั้น = พื้นสีหลัก
  &.is-voice,
  &.is-main {
    border-color: var(--p-primary-color);
    background: var(--p-primary-color);
    color: var(--p-primary-contrast-color);
    small {
      color: inherit;
      opacity: 0.9;
    }
    &:hover:not(:disabled) {
      background: var(--p-primary-hover-color, var(--p-primary-color));
    }
    .fd-choice-icon {
      background: rgba(255, 255, 255, 0.22);
      color: inherit;
    }
  }
}
.fd-choice-icon {
  flex: 0 0 auto;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 2.6rem;
  height: 2.6rem;
  border-radius: 999px;
  background: color-mix(in srgb, var(--p-primary-500) 16%, transparent);
  color: var(--p-primary-color);
  font-size: 1.2rem;
}
.fd-choice-text {
  display: flex;
  flex-direction: column;
  gap: 0.15rem;
  min-width: 0;

  b {
    font-size: 1.1rem;
    line-height: 1.3;
  }
  small {
    font-size: 0.88rem;
    line-height: 1.35;
    color: var(--text-color-secondary);
  }
}
.fd-choice-tag {
  display: inline-block;
  margin-left: 0.3rem;
  padding: 0 0.45rem;
  border-radius: 999px;
  background: #fbbf24;
  color: #1f1300;
  font-size: 0.75rem;
  font-weight: 700;
  line-height: 1.5;
  vertical-align: 0.15em;
}

.fd-taps {
  display: flex;
  flex-wrap: wrap;
  gap: 0.25rem 0.9rem;
  font-size: 0.92rem;
  color: var(--text-color-secondary);

  b {
    color: var(--text-color);
    font-weight: 600;
  }
  .is-none {
    color: #dc2626;
  }
  .is-little {
    color: #d97706;
  }
}

.fd-link {
  align-self: flex-start;
  display: inline-flex;
  align-items: center;
  gap: 0.4rem;
  min-height: 2.5rem;
  padding: 0;
  border: 0;
  background: none;
  color: var(--p-primary-color);
  font: inherit;
  font-size: 0.95rem;
  text-decoration: underline;
  cursor: pointer;
}
.fd-short {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 0.5rem;
  padding: 0.6rem 0.8rem;
  border-radius: 0.75rem;
  background: color-mix(in srgb, #f59e0b 14%, transparent);
  color: var(--text-color);

  .pi {
    color: #f59e0b;
  }
}
.fd-counts {
  display: flex;
  flex-wrap: wrap;
  gap: 0.5rem;
}
.fd-count {
  padding: 0.3rem 0.75rem;
  border-radius: 999px;
  background: var(--surface-ground, rgba(127, 127, 127, 0.08));
  font-size: 0.95rem;

  &.is-none b {
    color: #ef4444;
  }
  &.is-little b {
    color: #f59e0b;
  }
}
.fd-mode {
  display: flex;
  :deep(.p-togglebutton) {
    flex: 1;
    min-height: 2.75rem;
    white-space: nowrap;
  }
  // มือถือแคบ: "บันทึกการกิน" ต้องอยู่บรรทัดเดียว
  @media (max-width: 420px) {
    :deep(.p-togglebutton) {
      padding-inline: 0.35rem;
      font-size: 0.92rem;
    }
  }
}
.fd-split {
  display: flex;
  flex-direction: column;
  gap: 0.6rem;
  padding: 0.75rem;
  border-radius: 0.75rem;
  background: var(--surface-ground, rgba(127, 127, 127, 0.06));
}
.fd-row-chips {
  display: flex;
  flex-wrap: wrap;
  gap: 0.4rem;
}
.fd-row-chip {
  min-height: 2.5rem;
  padding: 0 0.8rem;
  border-radius: 999px;
  border: 1px solid var(--surface-border);
  background: var(--surface-card);
  color: inherit;
  font: inherit;
  cursor: pointer;
}
</style>
