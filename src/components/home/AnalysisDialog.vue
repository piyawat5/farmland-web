<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { api, errorMessage } from '@/api'
import type { EatStat, FeedAnalysis, GrowthGroup } from '@/api/types'
import { PERIODS, eatHeadline, fmtRate, groupLabel, groupReady, growthHeadline, itemEmoji, itemName } from '@/lib/analysisText'
import { MAIN_SHARE, MAX_GAP_DAYS, MIN_GAP_DAYS, NEED_CRABS, NEED_INTERVALS, NEED_MEALS } from '@/lib/feedAnalysis'

// ════════════════════════════════════════════════════════════════════
//  วิเคราะห์อาหาร — รายละเอียด (ข้อ 4.8)
//  1. ไข่ขึ้นเร็วแค่ไหน แยกตามอาหารหลัก: แถบแนวนอนแถวละกลุ่ม (สีเดียว · กลุ่มที่เร็วสุดเป็นสีหลัก ที่เหลือสีเทา)
//  2. กินหมดแค่ไหน ต่ออาหาร: แถบแบ่งส่วนบาง (กินหมด/กินน้อย/ไม่กิน — สีสถานะ + คำ + ไอคอน ไม่ใช้สีอย่างเดียว)
// ════════════════════════════════════════════════════════════════════

const open = defineModel<boolean>('open', { required: true })
const days = ref(180)
const data = ref<FeedAnalysis | null>(null)
const loading = ref(false)
const error = ref<string | null>(null)

async function load() {
  loading.value = true
  error.value = null
  try {
    data.value = await api.feed.analysis(days.value)
  } catch (e) {
    error.value = errorMessage(e)
  } finally {
    loading.value = false
  }
}
watch(open, (v) => v && load())
watch(days, () => open.value && load())

const growth = computed(() => (data.value ? growthHeadline(data.value) : null))
const eat = computed(() => (data.value ? eatHeadline(data.value) : null))
const groups = computed(() => data.value?.growth.groups ?? [])
const maxRate = computed(() => Math.max(1, ...groups.value.map((g) => g.perWeek ?? 0)))
/** กลุ่มที่เป็นข้อสรุป (เร็วกว่า) = สีหลัก · ที่เหลือสีเทา */
const leadId = computed(() => (data.value?.growth.verdict.kind === 'faster' ? data.value.growth.verdict.fastId : null))
/** ข้อมูลพอให้เชื่อไหม (กลุ่ม "ผสม" ก็ใช้เกณฑ์เดียวกัน แต่ไม่เอามาสรุป) */
const enough = (g: GrowthGroup) => groupReady({ ...g, itemId: g.itemId ?? 0 })
const barWidth = (g: GrowthGroup) => `${Math.max(0, ((g.perWeek ?? 0) / maxRate.value) * 100)}%`

const share = (s: EatStat, n: number) => (s.meals ? (n / s.meals) * 100 : 0)
const SEGMENTS = [
  { key: 'ate', label: 'กินหมด', icon: '✅', cls: 'is-good' },
  { key: 'little', label: 'กินน้อย', icon: '🟠', cls: 'is-warn' },
  { key: 'none', label: 'ไม่กิน', icon: '❌', cls: 'is-bad' },
] as const
const segTitle = (s: EatStat) => SEGMENTS.map((g) => `${g.label} ${s[g.key]} มื้อ (${Math.round(share(s, s[g.key]))}%)`).join(' · ')
</script>

<template>
  <Dialog v-model:visible="open" modal header="🔬 วิเคราะห์อาหาร" :style="{ width: '40rem' }" :breakpoints="{ '640px': '100vw' }">
    <div class="flex flex-col gap-5">
      <div class="fd-periods" role="group" aria-label="ช่วงเวลา">
        <button v-for="p in PERIODS" :key="p.days" type="button" class="fd-chip" :class="{ 'is-on': p.days === days }" @click="days = p.days">{{ p.label }}</button>
      </div>

      <div v-if="loading && !data" class="flex justify-center py-8"><ProgressSpinner style="width: 2.5rem; height: 2.5rem" /></div>
      <Message v-else-if="error" severity="error">{{ error }}</Message>

      <template v-else-if="data && growth && eat">
        <!-- 1. ไข่ขึ้นเร็วแค่ไหน -->
        <section>
          <h3 class="fd-an-h">อาหารไหนทำให้ไข่ขึ้นเร็วกว่า</h3>
          <p class="fd-an-verdict" :class="{ 'is-wait': !growth.done }">
            <span aria-hidden="true">{{ growth.emoji }}</span> {{ growth.text }}
          </p>
          <ul v-if="growth.detail.length" class="fd-an-need">
            <li v-for="d in growth.detail" :key="d">{{ d }}</li>
          </ul>

          <ul v-if="groups.length" class="fd-bars" aria-label="% ไข่ที่ขึ้นเฉลี่ยต่อสัปดาห์ แยกตามอาหารหลัก">
            <li v-for="g in groups" :key="String(g.itemId)" class="fd-bar-row" :class="{ 'is-thin': !enough(g) }">
              <span class="fd-bar-name">
                <span aria-hidden="true">{{ g.itemId == null ? '🔀' : itemEmoji(data, g.itemId) }}</span>
                {{ groupLabel(data, g) }}
              </span>
              <span class="fd-bar-track">
                <span
                  class="fd-bar"
                  :class="{ 'is-lead': g.itemId != null && g.itemId === leadId }"
                  :style="{ width: barWidth(g) }"
                  :title="`${groupLabel(data, g)}: ${fmtRate(g.perWeek)} ต่อสัปดาห์ · ${g.intervals} ช่วง · ปู ${g.crabs} ตัว`"
                />
              </span>
              <span class="fd-bar-fig">
                <b>{{ fmtRate(g.perWeek) }}</b>/สัปดาห์
                <span class="block text-muted-color">{{ g.intervals }} ช่วง · ปู {{ g.crabs }} ตัว{{ enough(g) ? '' : ' · ข้อมูลยังน้อย' }}</span>
              </span>
            </li>
          </ul>
          <p v-else class="m-0 text-muted-color">ยังไม่มีปูไข่ที่ส่องไข่ 2 ครั้งพร้อมผลการกินในช่วงนี้</p>
        </section>

        <!-- 2. กินหมดแค่ไหน -->
        <section>
          <h3 class="fd-an-h">ปูกินอะไรหมดมากกว่า</h3>
          <p class="fd-an-verdict" :class="{ 'is-wait': !eat.done }">
            <span aria-hidden="true">{{ eat.emoji }}</span> {{ eat.text }}
          </p>
          <ul v-if="eat.detail.length" class="fd-an-need">
            <li v-for="d in eat.detail" :key="d">{{ d }}</li>
          </ul>
          <template v-if="data.eating.items.length">
            <div class="fd-legend" aria-hidden="true">
              <span v-for="g in SEGMENTS" :key="g.key"><i class="fd-swatch" :class="g.cls" />{{ g.label }}</span>
            </div>
            <ul class="fd-eat">
              <li v-for="s in data.eating.items" :key="s.itemId" class="fd-eat-row">
                <span class="fd-eat-name"><span aria-hidden="true">{{ itemEmoji(data, s.itemId) }}</span> {{ itemName(data, s.itemId) }}</span>
                <span class="fd-seg" role="img" :aria-label="`${itemName(data, s.itemId)}: ${segTitle(s)}`" :title="segTitle(s)">
                  <template v-for="g in SEGMENTS" :key="g.key">
                    <span v-if="s[g.key]" class="fd-seg-part" :class="g.cls" :style="{ flexGrow: s[g.key] }" />
                  </template>
                </span>
                <span class="fd-eat-fig"><b>{{ s.score }}%</b> · {{ s.meals.toLocaleString('th-TH') }} มื้อ</span>
              </li>
            </ul>
            <p class="m-0 mt-1 text-sm text-muted-color">% = กินหมด (กินน้อยนับครึ่ง)</p>
          </template>
        </section>

        <!-- 3. วิธีคิด + ทำให้รู้ผลเร็ว -->
        <section class="fd-an-tip">
          <p class="m-0 mb-2"><b>💡 อยากรู้ผลเร็ว</b> — แบ่งกล่องในรอบเดียวกัน เช่น แถวบนให้ปลา แถวล่างให้หอย (ตอนให้อาหาร กด "แบ่งอาหาร" บนผังกล่อง) แล้วส่องไข่ตามรอบเช็คตามปกติ</p>
          <p class="m-0 text-muted-color text-sm">
            วิธีคิด: ดู % ไข่ที่เช็ค 2 ครั้งติดกันของปูไข่แต่ละตัว (ห่างกัน {{ MIN_GAP_DAYS }}–{{ MAX_GAP_DAYS }} วัน) ว่าขึ้นกี่ % ต่อสัปดาห์
            แล้วดูว่าช่วงนั้นปูกินอะไรเป็นหลัก (เกิน {{ MAIN_SHARE * 100 }}% ของที่กิน ไม่ถึง = ผสม) · ต้องมีอย่างน้อย {{ NEED_INTERVALS }} ช่วงจากปู {{ NEED_CRABS }} ตัวต่ออาหาร
            และเรื่องกินหมดต้องมีอย่างละ {{ NEED_MEALS }} มื้อ ถึงจะสรุป · นับจากปู {{ data.totals.crabs }} ตัว · {{ data.totals.intervals }} ช่วง · {{ data.totals.meals.toLocaleString('th-TH') }} มื้อ
          </p>
        </section>
      </template>
    </div>
  </Dialog>
</template>

<style scoped lang="scss">
// สีสถานะ (กินหมด/กินน้อย/ไม่กิน) — ชุดที่ผ่านการเช็คตาบอดสี (ΔE 11.3) ใช้คู่กับคำ + ไอคอนเสมอ
.fd-an-tip,
.fd-eat,
.fd-legend {
  --st-good: #0ca30c;
  --st-warn: #fab219;
  --st-bad: #d03b3b;
}
.fd-periods {
  display: flex;
  gap: 0.4rem;
}
.fd-chip {
  min-height: 2.5rem;
  padding: 0 0.9rem;
  border-radius: 999px;
  border: 1px solid var(--surface-border);
  background: transparent;
  color: inherit;
  font: inherit;
  cursor: pointer;
  &.is-on {
    background: var(--p-primary-color);
    border-color: var(--p-primary-color);
    color: var(--p-primary-contrast-color);
    font-weight: 600;
  }
}
.fd-an-h {
  font-size: 1.1rem;
  font-weight: 600;
  margin: 0 0 0.4rem;
}
.fd-an-verdict {
  margin: 0 0 0.6rem;
  font-size: 1.1rem;
  font-weight: 600;
  &.is-wait {
    font-weight: 500;
    color: var(--text-color-secondary);
  }
}
.fd-an-need {
  margin: 0 0 0.8rem;
  padding-left: 1.2rem;
  color: var(--text-color-secondary);
}
.fd-bars,
.fd-eat {
  list-style: none;
  margin: 0;
  padding: 0;
  display: flex;
  flex-direction: column;
  gap: 0.8rem;
}
.fd-bar-row,
.fd-eat-row {
  display: grid;
  grid-template-columns: 9.5rem minmax(0, 1fr) 9rem;
  align-items: center;
  gap: 0.6rem;
}
.fd-bar-name,
.fd-eat-name {
  font-weight: 500;
}
.fd-bar-track {
  display: block;
  height: 1.25rem;
}
// แถบแนวนอน: ≤ 24px · ปลายข้อมูลมน 4px · ฐานเหลี่ยม · โตจากฐานเดียวกัน
.fd-bar {
  display: block;
  height: 100%;
  min-width: 2px;
  border-radius: 0 4px 4px 0;
  background: color-mix(in srgb, var(--text-color) 28%, var(--surface-card));
  &.is-lead {
    background: var(--p-primary-color);
  }
  .is-thin & {
    opacity: 0.55;
  }
}
.fd-bar-fig,
.fd-eat-fig {
  font-size: 0.95rem;
  line-height: 1.3;
}
// แถบแบ่งส่วนบาง 8px ไม่มีตัวหนังสือ (ตัวเลขอยู่ข้างๆ) · ช่องว่าง 2px สีพื้นระหว่างส่วน
.fd-seg {
  display: flex;
  gap: 2px;
  height: 8px;
  border-radius: 999px;
  overflow: hidden;
}
.fd-seg-part {
  display: block;
  flex-basis: 0;
  min-width: 2px;
}
.is-good {
  background: var(--st-good);
}
.is-warn {
  background: var(--st-warn);
}
.is-bad {
  background: var(--st-bad);
}
.fd-legend {
  display: flex;
  flex-wrap: wrap;
  gap: 0.4rem 1rem;
  margin-bottom: 0.6rem;
  font-size: 0.9rem;
  color: var(--text-color-secondary);
  span {
    display: inline-flex;
    align-items: center;
    gap: 0.3rem;
  }
}
.fd-swatch {
  display: inline-block;
  width: 0.7rem;
  height: 0.7rem;
  border-radius: 2px;
}
.fd-an-tip {
  padding: 0.9rem 1rem;
  border-radius: 0.8rem;
  background: var(--surface-ground);
}

@media (max-width: 640px) {
  // มือถือ: ชื่อ + ตัวเลขบรรทัดบน แถบเต็มความกว้างบรรทัดล่าง
  .fd-bar-row,
  .fd-eat-row {
    grid-template-columns: minmax(0, 1fr) auto;
    row-gap: 0.3rem;
  }
  .fd-bar-track,
  .fd-seg {
    grid-column: 1 / -1;
    grid-row: 2;
  }
  .fd-bar-fig,
  .fd-eat-fig {
    text-align: right;
  }
}
</style>
