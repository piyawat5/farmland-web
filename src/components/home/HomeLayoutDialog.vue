<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { HOME_CARDS, HOME_PRESETS, activeCards, cardsPrefs, matchPreset, type HomeCardKey, type HomePrefs } from '@/lib/home'
import { useAuthStore } from '@/stores/auth'

// ════════════════════════════════════════════════════════════════════
//  จัดหน้าแรก (ข้อ 4.3): แบบสำเร็จรูป 3 แบบ (แตะทีเดียว) หรือเปิด/ปิด/เรียงการ์ดเอง
//  แก้ในหน้าต่างก่อน แล้วบันทึกครั้งเดียวตอนปิด (แตะรัวๆ แล้วยิงทีละครั้ง = ค่าที่ไปถึงเซิร์ฟเวอร์สลับลำดับได้)
// ════════════════════════════════════════════════════════════════════

const open = defineModel<boolean>('open', { required: true })
const auth = useAuthStore()
const prefs = computed(() => ((auth.me?.uiPrefs ?? {}) as { home?: HomePrefs }).home ?? {})

const cards = ref<HomeCardKey[]>([])
watch(open, (v) => {
  if (v) cards.value = activeCards(prefs.value)
  else save()
})

function save() {
  const before = activeCards(prefs.value)
  if (before.length === cards.value.length && before.every((k, i) => cards.value[i] === k)) return
  auth.savePrefs({ home: { ...prefs.value, ...cardsPrefs([...cards.value]) } })
}

const preset = computed(() => matchPreset(cards.value))
const enabled = computed(() => cards.value.map((k) => HOME_CARDS.find((c) => c.key === k)!))
const disabled = computed(() => HOME_CARDS.filter((c) => !cards.value.includes(c.key)))

function toggle(k: HomeCardKey, on: boolean) {
  cards.value = on ? [...cards.value.filter((x) => x !== k), k] : cards.value.filter((x) => x !== k)
}
function move(i: number, d: -1 | 1) {
  const j = i + d
  if (j < 0 || j >= cards.value.length) return
  const next = [...cards.value]
  ;[next[i], next[j]] = [next[j], next[i]]
  cards.value = next
}
</script>

<template>
  <Dialog v-model:visible="open" modal header="จัดหน้าแรก" :style="{ width: '34rem' }" :breakpoints="{ '640px': '100vw' }">
    <div class="flex flex-col gap-4">
      <div>
        <p class="m-0 mb-2 font-semibold">เลือกแบบสำเร็จรูป</p>
        <div class="fd-presets">
          <button
            v-for="p in HOME_PRESETS"
            :key="p.key"
            type="button"
            class="fd-preset"
            :class="{ 'is-on': preset === p.key }"
            :aria-pressed="preset === p.key"
            @click="cards = [...p.cards]"
          >
            <span class="fd-preset-icon" aria-hidden="true">{{ p.icon }}</span>
            <span class="fd-preset-text">
              <b>{{ p.label }}</b>
              <span class="block text-sm text-muted-color">{{ p.hint }}</span>
            </span>
            <i v-if="preset === p.key" class="pi pi-check-circle fd-preset-check" />
          </button>
        </div>
      </div>

      <div>
        <p class="m-0 mb-2 font-semibold">หรือเลือกการ์ดเอง <span v-if="!preset" class="font-normal text-muted-color">(จัดเองอยู่)</span></p>
        <ul class="fd-cards">
          <li v-for="(c, i) in enabled" :key="c.key" class="fd-crow">
            <ToggleSwitch :model-value="true" :aria-label="`แสดง ${c.label}`" @update:model-value="(v: boolean) => toggle(c.key, v)" />
            <span class="fd-crow-icon" aria-hidden="true">{{ c.icon }}</span>
            <span class="fd-crow-text">
              <b>{{ c.label }}</b>
              <span class="block text-sm text-muted-color">{{ c.hint }}</span>
            </span>
            <Button icon="pi pi-arrow-up" severity="secondary" text rounded :disabled="i === 0" :aria-label="`เลื่อน ${c.label} ขึ้น`" @click="move(i, -1)" />
            <Button
              icon="pi pi-arrow-down"
              severity="secondary"
              text
              rounded
              :disabled="i === enabled.length - 1"
              :aria-label="`เลื่อน ${c.label} ลง`"
              @click="move(i, 1)"
            />
          </li>
          <li v-for="c in disabled" :key="c.key" class="fd-crow is-off">
            <ToggleSwitch :model-value="false" :aria-label="`แสดง ${c.label}`" @update:model-value="(v: boolean) => toggle(c.key, v)" />
            <span class="fd-crow-icon" aria-hidden="true">{{ c.icon }}</span>
            <span class="fd-crow-text">
              <b>{{ c.label }}</b>
              <span class="block text-sm text-muted-color">{{ c.hint }}</span>
            </span>
          </li>
        </ul>
      </div>
    </div>
    <template #footer>
      <Button label="เสร็จ" icon="pi pi-check" @click="open = false" />
    </template>
  </Dialog>
</template>

<style scoped lang="scss">
.fd-presets {
  display: flex;
  flex-direction: column;
  gap: 0.5rem;
}
.fd-preset {
  display: flex;
  align-items: center;
  gap: 0.75rem;
  min-height: 3.6rem;
  padding: 0.6rem 0.9rem;
  border: 2px solid var(--surface-border);
  border-radius: 0.8rem;
  background: transparent;
  color: inherit;
  font: inherit;
  text-align: left;
  cursor: pointer;
  &.is-on {
    border-color: var(--p-primary-color);
    background: color-mix(in srgb, var(--p-primary-color) 10%, var(--surface-card));
  }
}
.fd-preset-icon {
  font-size: 1.6rem;
}
.fd-preset-text {
  flex: 1;
  min-width: 0;
}
.fd-preset-check {
  color: var(--p-primary-color);
  font-size: 1.3rem;
}
.fd-cards {
  list-style: none;
  margin: 0;
  padding: 0;
  display: flex;
  flex-direction: column;
}
.fd-crow {
  display: flex;
  align-items: center;
  gap: 0.6rem;
  min-height: 3.4rem;
  padding: 0.3rem 0;
  border-bottom: 1px solid var(--surface-border);
  &.is-off {
    opacity: 0.65;
  }
}
.fd-crow-icon {
  font-size: 1.3rem;
}
.fd-crow-text {
  flex: 1;
  min-width: 0;
}
</style>
