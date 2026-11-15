<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { api, errorMessage } from '@/api'
import type { CompareCheck, CrabCompare, CrabType, SystemLayout } from '@/api/types'
import { fmtDayShort } from '@/lib/date'
import { CRAB_TYPES, boxLabel, crabTypeOf, pctLabel } from '@/lib/farm'
import { fmtWeight } from '@/lib/format'
import { openPhotos, type ViewerPhoto } from '@/lib/photoViewer'
import { useAuthStore } from '@/stores/auth'

// ════════════════════════════════════════════════════════════════════
//  ประวัติปู แท็บ "ก่อน-หลัง" (ข้อ 4.7) — เทียบรอบเช็คก่อนกับรอบล่าสุด (หรือตอนรับเข้า) ของปูที่ยังเลี้ยงอยู่
//  แตะรูป = ตัวดูรูปกลาง (ก่อน ↔ หลัง) · แตะชื่อ = ป๊อปอัปปู
// ════════════════════════════════════════════════════════════════════

const props = defineProps<{ systemId: number; layout: SystemLayout }>()
const emit = defineEmits<{ openCrab: [id: number] }>()
const auth = useAuthStore()

const list = ref<CrabCompare[]>([])
const loading = ref(false)
const error = ref<string | null>(null)
const base = ref<'prev' | 'first'>('prev')
const type = ref<CrabType | null>(null)
const sort = ref<'box' | 'gain'>('box')
const limit = ref(24)

async function load() {
  loading.value = true
  error.value = null
  try {
    list.value = await api.crabs.compare(props.systemId)
  } catch (e) {
    error.value = errorMessage(e)
  } finally {
    loading.value = false
  }
}
watch(() => props.systemId, load, { immediate: true })
defineExpose({ reload: load })

const before = (c: CrabCompare) => (base.value === 'first' ? c.first : c.prev)
const place = (c: CrabCompare) => (c.box ? boxLabel(props.layout, c.box.side, c.box.code) : c.name)
const pctGain = (c: CrabCompare) => (c.last.pct != null && before(c).pct != null ? c.last.pct - before(c).pct! : null)
const days = (c: CrabCompare) => Math.max(0, Math.round((+new Date(c.last.checkedAt) - +new Date(before(c).checkedAt)) / 86_400_000))

const types = computed(() => CRAB_TYPES.filter((t) => list.value.some((c) => c.type === t.value)))
const filtered = computed(() => {
  const rows = list.value.filter((c) => !type.value || c.type === type.value)
  return sort.value === 'gain' ? [...rows].sort((a, b) => (pctGain(b) ?? -999) - (pctGain(a) ?? -999)) : rows
})
const shown = computed(() => filtered.value.slice(0, limit.value))
watch([type, sort, base], () => (limit.value = 24))

function values(c: CrabCompare, k: CompareCheck) {
  const parts: string[] = []
  if (k.weightG != null) parts.push(fmtWeight(k.weightG, auth.weightUnit))
  const l = pctLabel(c.type)
  if (k.pct != null && l) parts.push(`${l} ${k.pct}%`)
  return parts.join(' · ') || '-'
}
function delta(c: CrabCompare) {
  const b = before(c)
  const parts: string[] = []
  if (c.last.weightG != null && b.weightG != null) {
    const d = c.last.weightG - b.weightG
    parts.push(`${d >= 0 ? '+' : '−'}${fmtWeight(Math.abs(d), auth.weightUnit)}`)
  }
  const g = pctGain(c)
  const l = pctLabel(c.type)
  if (g != null && l) parts.push(`${l} ${g >= 0 ? '+' : '−'}${Math.abs(g)}%`)
  return parts.length ? `${parts.join(' · ')} ใน ${days(c)} วัน` : `ห่างกัน ${days(c)} วัน`
}
/** ไม่มีรูปทั้ง 2 รอบ (เช่น ปูเนื้อที่ชั่งอย่างเดียว) → ไม่ต้องมีกรอบรูปว่าง */
const hasPhoto = (c: CrabCompare) => !!(before(c).photoUrl || c.last.photoUrl)
function photo(c: CrabCompare, k: CompareCheck, which: string): ViewerPhoto | null {
  if (!k.photoUrl) return null
  const name = c.name !== place(c) ? ` · ${c.name}` : ''
  return { url: k.photoUrl, title: `กล่อง ${place(c)}${name} · ${which}`, subtitle: `เช็ค${fmtDayShort(k.checkedAt)} · ${values(c, k)}` }
}
function view(c: CrabCompare, index: number) {
  const items = [photo(c, before(c), base.value === 'first' ? 'ตอนรับเข้า' : 'รอบก่อน'), photo(c, c.last, 'ล่าสุด')]
  const ok = items.filter((x): x is ViewerPhoto => !!x)
  if (!ok.length) return
  openPhotos(ok, items[index] ? ok.indexOf(items[index]!) : 0)
}
</script>

<template>
  <div class="flex flex-col gap-3">
    <div class="fd-cmp-tools">
      <div class="fd-chips" role="group" aria-label="เทียบกับ">
        <span class="text-muted-color">เทียบกับ</span>
        <button type="button" class="fd-chip" :class="{ 'is-on': base === 'prev' }" @click="base = 'prev'">รอบก่อน</button>
        <button type="button" class="fd-chip" :class="{ 'is-on': base === 'first' }" @click="base = 'first'">ตอนรับเข้า</button>
      </div>
      <div class="fd-chips" role="group" aria-label="ชนิดปู">
        <button type="button" class="fd-chip" :class="{ 'is-on': !type }" @click="type = null">ทุกชนิด</button>
        <button v-for="t in types" :key="t.value" type="button" class="fd-chip" :class="{ 'is-on': type === t.value }" @click="type = t.value">{{ t.label }}</button>
      </div>
      <div class="fd-chips" role="group" aria-label="เรียง">
        <button type="button" class="fd-chip" :class="{ 'is-on': sort === 'box' }" @click="sort = 'box'">ตามกล่อง</button>
        <button type="button" class="fd-chip" :class="{ 'is-on': sort === 'gain' }" @click="sort = 'gain'">% ขึ้นมากสุด</button>
      </div>
    </div>

    <div v-if="loading && !list.length" class="flex justify-center py-10"><ProgressSpinner style="width: 2.5rem; height: 2.5rem" /></div>
    <Message v-else-if="error" severity="error">{{ error }}</Message>
    <div v-else-if="!filtered.length" class="card text-center text-muted-color">
      ยังไม่มีปูที่เช็คแล้ว 2 ครั้ง — กด "📷 เช็ควันนี้" ที่ป๊อปอัปปูตามรอบ แล้วจะเทียบให้ดูที่นี่
    </div>

    <div v-else class="fd-cmp-grid">
      <article v-for="c in shown" :key="c.id" class="card fd-cmp">
        <button type="button" class="fd-cmp-head" @click="emit('openCrab', c.id)">
          <b>{{ place(c) }}</b>
          <span v-if="c.name !== place(c)" class="text-muted-color">· {{ c.name }}</span>
          <Tag :value="crabTypeOf(c.type).label" severity="secondary" class="ml-auto" />
          <i class="pi pi-angle-right" />
        </button>
        <div class="fd-cmp-pair">
          <figure v-for="(k, i) in [before(c), c.last]" :key="i" class="fd-cmp-side">
            <button v-if="hasPhoto(c)" type="button" class="fd-cmp-img" :disabled="!k.photoUrl" :aria-label="k.photoUrl ? 'ดูรูป' : 'ไม่มีรูป'" @click="view(c, i)">
              <img v-if="k.photoUrl" :src="k.photoUrl" alt="" loading="lazy" />
              <span v-else class="fd-cmp-noimg">ไม่มีรูป</span>
            </button>
            <figcaption>
              <span class="block text-sm text-muted-color">{{ i === 0 ? (base === 'first' ? 'ตอนรับเข้า' : 'รอบก่อน') : 'ล่าสุด' }} · {{ fmtDayShort(k.checkedAt) }}</span>
              <span class="font-medium">{{ values(c, k) }}</span>
            </figcaption>
          </figure>
        </div>
        <p class="fd-cmp-delta" :class="{ 'is-up': (pctGain(c) ?? 0) > 0 }">{{ delta(c) }}</p>
      </article>
    </div>
    <Button v-if="filtered.length > shown.length" :label="`ดูเพิ่ม (อีก ${filtered.length - shown.length} ตัว)`" severity="secondary" outlined @click="limit += 24" />
  </div>
</template>

<style scoped lang="scss">
.fd-cmp-tools {
  display: flex;
  flex-wrap: wrap;
  gap: 0.5rem 1.25rem;
}
.fd-chips {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 0.35rem;
}
.fd-chip {
  min-height: 2.5rem;
  padding: 0 0.85rem;
  border-radius: 999px;
  border: 1px solid var(--surface-border);
  background: var(--surface-card);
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
.fd-cmp-grid {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(min(100%, 22rem), 1fr));
  gap: 1rem;
}
.fd-cmp {
  margin: 0;
  padding: 1rem;
}
.fd-cmp-head {
  display: flex;
  align-items: center;
  gap: 0.4rem;
  width: 100%;
  min-height: 2.75rem;
  margin-bottom: 0.5rem;
  border: 0;
  background: transparent;
  color: inherit;
  font: inherit;
  font-size: 1.1rem;
  text-align: left;
  cursor: pointer;
}
.fd-cmp-pair {
  display: grid;
  grid-template-columns: 1fr 1fr;
  gap: 0.6rem;
}
.fd-cmp-side {
  margin: 0;
  min-width: 0;
}
.fd-cmp-img {
  display: block;
  width: 100%;
  aspect-ratio: 4 / 3;
  padding: 0;
  border: 0;
  border-radius: 0.6rem;
  overflow: hidden;
  background: var(--surface-ground);
  cursor: zoom-in;
  &:disabled {
    cursor: default;
  }
  img {
    width: 100%;
    height: 100%;
    object-fit: cover;
    display: block;
  }
}
.fd-cmp-noimg {
  display: flex;
  height: 100%;
  align-items: center;
  justify-content: center;
  color: var(--text-color-secondary);
  font-size: 0.9rem;
}
figcaption {
  margin-top: 0.35rem;
  line-height: 1.35;
}
.fd-cmp-delta {
  margin: 0.6rem 0 0;
  padding: 0.45rem 0.7rem;
  border-radius: 0.6rem;
  background: var(--surface-ground);
  font-weight: 600;
  &.is-up {
    background: color-mix(in srgb, #22c55e 14%, var(--surface-card));
  }
}
</style>
