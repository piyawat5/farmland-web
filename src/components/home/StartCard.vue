<script setup lang="ts">
import { computed } from 'vue'
import AttentionMark from '@/components/AttentionMark.vue'
import { useRouter } from 'vue-router'
import { useAttentionStore } from '@/stores/attention'
import { useAuthStore } from '@/stores/auth'
import { useFarmStore } from '@/stores/farm'
import HomeCard from './HomeCard.vue'

// รายการ "เริ่มต้นใช้งาน" (ข้อ 4) — หายเองเมื่อทำครบทุกขั้น · ปุ่ม "ทำเลย" โชว์เฉพาะขั้นถัดไป (ไม่ให้ตาลาย)
const attention = useAttentionStore()
const auth = useAuthStore()
const farm = useFarmStore()
const router = useRouter()

type Step = { key: string; label: string; done: boolean; to?: string; target?: string }
// เช็คด้วย key ของป้าย ⚠ (ไม่ใช่ target) — ป้ายคนละเรื่องชี้ปุ่มเดียวกันได้ เช่น "อาหารใกล้หมด" กับ "ยังไม่ใส่จำนวนอาหาร" ชี้ปุ่มสต็อกทั้งคู่
// (เคยพลาด: อาหารใกล้หมดแล้วขั้น "ใส่จำนวนอาหารที่มี" กลับเป็นยังไม่ทำ)
const has = (key: string) => attention.items.some((i) => i.key === key)
// ลำดับตามแผน v2: ระบบปู → เกณฑ์ค่าน้ำ → วัดค่าน้ำครั้งแรก → แผนให้อาหาร → สต็อกอาหาร → ล็อตแรก → อีเมล
// L4 (สวิตช์ starter): ระบบใหม่ได้เกณฑ์น้ำ + แผนอาหารตั้งไว้ให้ → ขั้นเป็น "ตรวจ…" (⚠ water_confirm / feeding_plan_confirm)
// ระบบเดิมที่ยังไม่มีแผน = ยัง "ตั้งแผนให้อาหาร" (⚠ feeding_plan_missing)
const steps = computed<Step[]>(() => {
  const noSystem = has('system_missing')
  const starter = auth.has('starter')
  return [
    { key: 'account', label: 'สมัครและเปิดใช้งาน', done: true },
    { key: 'system', label: 'สร้างระบบปู', done: !noSystem, to: '/crabs?action=system', target: 'crabs-add-system' },
    {
      key: 'water',
      label: starter && !has('water_targets_missing') ? 'ตรวจเกณฑ์ค่าน้ำ (ตั้งไว้ให้แล้ว)' : 'ตั้งเกณฑ์ค่าน้ำ',
      done: !noSystem && !has('water_targets_missing') && !has('water_confirm'),
      to: '/water?action=targets',
      target: 'water-targets',
    },
    { key: 'water-test', label: 'วัดค่าน้ำครั้งแรก', done: !noSystem && !has('water_targets_missing') && !has('water_first_test'), to: '/water?action=record', target: 'water-record' },
    {
      key: 'feed',
      label: starter && !has('feeding_plan_missing') ? 'ตรวจแผนให้อาหาร (ตั้งไว้ให้แล้ว)' : 'ตั้งแผนให้อาหาร',
      done: !noSystem && !has('feeding_plan_missing') && !has('feeding_plan_confirm'),
      to: '/feed?action=plan',
      target: 'feed-plan',
    },
    { key: 'stock', label: 'ใส่จำนวนอาหารที่มี', done: !noSystem && !has('feed_stock_missing'), to: '/feed', target: 'feed-stock-set' },
    { key: 'lot', label: 'รับปูล็อตแรก', done: !noSystem && !has('first_lot_missing'), to: '/crabs?action=intake', target: 'crabs-intake' },
    { key: 'email', label: 'ใส่อีเมลรับแจ้งเตือน', done: !has('notify_email_missing'), to: '/profile', target: 'profile-notify-email' },
  ]
})
const nextStep = computed(() => steps.value.find((s) => !s.done && (s.key === 'system' || s.key === 'email' || !has('system_missing'))))
const doneCount = computed(() => steps.value.filter((s) => s.done).length)
const progress = computed(() => Math.round((doneCount.value / steps.value.length) * 100))

/** ขั้นที่ค้างอยู่ระบบอื่น (มีหลายระบบ) → สลับไประบบนั้นก่อนพาไป ไม่งั้นไปเจอหน้าของระบบที่ทำแล้ว */
function go(s: Step) {
  const it = attention.items.find((i) => i.target === s.target)
  if (it?.systemIds?.length && farm.current && !it.systemIds.includes(farm.current.id)) farm.select(it.systemIds[0], false)
  void router.push(s.to!)
}
</script>

<template>
  <HomeCard v-if="attention.loaded && doneCount < steps.length" icon="🚀" title="เริ่มต้นใช้งาน">
    <template #action>
      <span class="text-muted-color">{{ doneCount }}/{{ steps.length }}</span>
    </template>
    <ProgressBar :value="progress" :show-value="false" style="height: 0.75rem" class="mb-4" />
    <ol class="fd-steps">
      <li v-for="(s, i) in steps" :key="s.key" :class="{ 'is-done': s.done }">
        <span class="fd-steps-num">
          <i v-if="s.done" class="pi pi-check" />
          <template v-else>{{ i + 1 }}</template>
        </span>
        <span class="flex-1 text-lg">{{ s.label }}</span>
        <AttentionMark v-if="nextStep?.key === s.key && s.target" :k="s.target" any-system>
          <Button label="ทำเลย" icon="pi pi-arrow-right" icon-pos="right" @click="go(s)" />
        </AttentionMark>
      </li>
    </ol>
    <!-- P8: ไม่รู้จะเริ่มตรงไหน → สอนทีละขั้น -->
    <router-link to="/learn" class="fd-start-learn"><i class="pi pi-graduation-cap" /> ไม่แน่ใจตรงไหน? ดูวิธีใช้ทีละขั้น</router-link>
  </HomeCard>
</template>

<style scoped lang="scss">
.fd-start-learn {
  display: inline-flex;
  align-items: center;
  gap: 0.45rem;
  margin-top: 1rem;
  min-height: 2.75rem;
  color: var(--p-primary-color);
}
.fd-steps {
  list-style: none;
  margin: 0;
  padding: 0;
  display: flex;
  flex-direction: column;
  gap: 0.6rem;

  li {
    display: flex;
    align-items: center;
    gap: 0.9rem;
    min-height: 3rem;
  }
  li.is-done .flex-1 {
    color: var(--text-color-secondary);
    text-decoration: line-through;
  }
}

.fd-steps-num {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 2.2rem;
  height: 2.2rem;
  border-radius: 999px;
  border: 2px solid var(--surface-border);
  font-weight: 600;
  flex: 0 0 auto;

  .is-done & {
    border-color: var(--p-primary-color);
    background: var(--p-primary-color);
    color: var(--p-primary-contrast-color);
  }
}
</style>
