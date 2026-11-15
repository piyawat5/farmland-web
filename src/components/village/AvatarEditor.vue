<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { useToast } from 'primevue/usetoast'
import FarmAvatar from './FarmAvatar.vue'
import { errorMessage } from '@/api'
import type { Facing, FarmAvatarConfig } from '@/api/types'
import { ACCESSORIES, FACES, HAIRS, HATS, PALETTE, PANTS, SHIRTS, SKINS, avatarFromUserId, normalizeAvatar, type AvatarConfigFull, type PartOption } from '@/lib/village/avatarParts'
import { MOUNTS } from '@/lib/village/mounts'
import { PETS } from '@/lib/village/pets'
import { useVillageStore } from '@/stores/village'

// ════════════════════════════════════════════════════════════════════
//  แต่งตัวละคร (ย้ายจาก v1) — หน้า ผม เสื้อผ้า หมวก สัตว์ขี่ สัตว์เลี้ยง
//  พรีวิวหมุนดูได้ 4 ทิศ · เพื่อนบ้านที่อยู่ในฟาร์มเดียวกันเห็นชุดใหม่ทันที
// ════════════════════════════════════════════════════════════════════
const open = defineModel<boolean>('open', { required: true })
const village = useVillageStore()
const toast = useToast()

const form = ref<AvatarConfigFull>(normalizeAvatar(null))
const tab = ref('body')
const facing = ref<Facing>('d')
const saving = ref(false)

watch(open, (v) => {
  if (!v) return
  form.value = normalizeAvatar(village.myAvatar)
  facing.value = 'd'
})

const TABS = [
  { key: 'body', label: 'หน้า', emoji: '🙂' },
  { key: 'hair', label: 'ผม', emoji: '💇' },
  { key: 'clothes', label: 'เสื้อผ้า', emoji: '👕' },
  { key: 'extra', label: 'หมวก & ของ', emoji: '🎩' },
  { key: 'mount', label: 'สัตว์ขี่', emoji: '🐴' },
  { key: 'pet', label: 'สัตว์เลี้ยง', emoji: '🐾' },
]

type Group = { label: string; field: keyof AvatarConfigFull; options?: PartOption[]; colors?: string[] }
const GROUPS: Record<string, Group[]> = {
  body: [
    { label: 'สีผิว', field: 'skin', options: SKINS },
    { label: 'หน้าตา', field: 'face', options: FACES },
  ],
  hair: [
    { label: 'ทรงผม', field: 'hair', options: HAIRS },
    { label: 'สีผม', field: 'hairColor', colors: ['#1a1a1a', '#3b2a1a', '#6d4c41', '#a1887f', '#e0a458', '#fafafa', ...PALETTE.slice(0, 8)] },
  ],
  clothes: [
    { label: 'เสื้อ', field: 'shirt', options: SHIRTS },
    { label: 'สีเสื้อ', field: 'shirtColor', colors: PALETTE },
    { label: 'กางเกง', field: 'pants', options: PANTS },
    { label: 'สีกางเกง', field: 'pantsColor', colors: PALETTE },
  ],
  extra: [
    { label: 'หมวก', field: 'hat', options: HATS },
    { label: 'สีหมวก', field: 'hatColor', colors: PALETTE },
    { label: 'ของติดตัว', field: 'accessory', options: ACCESSORIES },
  ],
}
const groups = computed(() => GROUPS[tab.value] ?? [])
const skinHex = (k: string) => SKINS.find((s) => s.key === k)?.hex

function set(field: keyof AvatarConfigFull, v: string) {
  ;(form.value as Record<string, unknown>)[field] = v
}
/** เลือกสัตว์ขี่ = ขึ้นหลังให้เลย · 'none' = ลงเดินเอง */
function pickMount(key: string) {
  form.value.mount = key
  form.value.riding = key !== 'none'
}

const FACING: { key: Facing; icon: string; label: string }[] = [
  { key: 'l', icon: 'pi-arrow-left', label: 'หันซ้าย' },
  { key: 'd', icon: 'pi-arrow-down', label: 'หันหน้า' },
  { key: 'u', icon: 'pi-arrow-up', label: 'หันหลัง' },
  { key: 'r', icon: 'pi-arrow-right', label: 'หันขวา' },
]

function randomize() {
  form.value = normalizeAvatar({ ...avatarFromUserId(Math.floor(Math.random() * 9999)), mount: form.value.mount, riding: form.value.riding, pet: form.value.pet })
}

async function save() {
  saving.value = true
  try {
    const cfg: FarmAvatarConfig = { ...form.value, hat: form.value.hat === 'none' ? null : form.value.hat, accessory: form.value.accessory === 'none' ? null : form.value.accessory, mount: form.value.mount === 'none' ? null : form.value.mount, pet: form.value.pet === 'none' ? null : form.value.pet }
    await village.saveAvatar(cfg)
    toast.add({ severity: 'success', summary: 'บันทึกหน้าตาตัวละครแล้ว', life: 2500 })
    open.value = false
  } catch (e) {
    toast.add({ severity: 'error', summary: errorMessage(e), life: 5000 })
  } finally {
    saving.value = false
  }
}
</script>

<template>
  <Dialog v-model:visible="open" modal header="แต่งตัวละคร" :style="{ width: '40rem' }" :breakpoints="{ '640px': '100vw' }" :draggable="false" class="fd-avatar-dialog">
    <div class="ae-preview">
      <FarmAvatar :config="form" :facing="facing" :size="150" />
      <div class="flex items-center gap-1 mt-2">
        <Button v-for="f in FACING" :key="f.key" :icon="`pi ${f.icon}`" size="small" :severity="facing === f.key ? undefined : 'secondary'" :aria-label="f.label" :title="f.label" @click="facing = f.key" />
        <Button icon="pi pi-sync" size="small" severity="secondary" label="สุ่ม" class="ml-2" @click="randomize" />
      </div>
    </div>

    <div class="ae-tabs">
      <button v-for="t in TABS" :key="t.key" type="button" class="ae-tab" :class="{ on: tab === t.key }" @click="tab = t.key">
        <span aria-hidden="true">{{ t.emoji }}</span> {{ t.label }}
      </button>
    </div>

    <!-- ส่วนตัว / ผม / เสื้อผ้า / หมวก -->
    <div v-for="g in groups" :key="g.field" class="ae-group">
      <div class="ae-label">{{ g.label }}</div>
      <div v-if="g.options" class="ae-row">
        <button
          v-for="o in g.options"
          :key="o.key"
          type="button"
          class="ae-chip"
          :class="{ on: form[g.field] === o.key }"
          @click="set(g.field, o.key)"
        >
          <span v-if="g.field === 'skin'" class="ae-dot" :style="{ background: skinHex(o.key) }" />{{ o.label }}
        </button>
      </div>
      <div v-else class="ae-row">
        <button
          v-for="c in g.colors"
          :key="c"
          type="button"
          class="ae-swatch"
          :class="{ on: form[g.field] === c }"
          :style="{ background: c }"
          :aria-label="`สี ${c}`"
          @click="set(g.field, c)"
        />
      </div>
    </div>

    <!-- สัตว์ขี่ -->
    <template v-if="tab === 'mount'">
      <p class="m-0 mb-2 text-sm text-muted-color">ขี่แล้ว<b>เดินเร็วขึ้น 2 เท่า</b> · เรียกออกมาได้ทุกที่ แม้อยู่ในฟาร์มคนอื่น</p>
      <div class="ae-grid">
        <button type="button" class="ae-pick" :class="{ on: form.mount === 'none' }" @click="pickMount('none')">
          <span class="ae-pick-emoji">🚶</span><span class="ae-pick-label">เดินเอง</span>
        </button>
        <button v-for="m in MOUNTS" :key="m.key" type="button" class="ae-pick" :class="{ on: form.mount === m.key }" :title="m.note" @click="pickMount(m.key)">
          <svg class="ae-pick-svg" viewBox="0 0 32 40" v-html="m.render(form.mountColor || m.color)" />
          <span class="ae-pick-label">{{ m.label }}</span>
        </button>
      </div>
      <template v-if="form.mount !== 'none'">
        <div class="ae-label mt-3">สีตัวสัตว์</div>
        <div class="ae-row">
          <button v-for="c in PALETTE" :key="c" type="button" class="ae-swatch" :class="{ on: form.mountColor === c }" :style="{ background: c }" :aria-label="`สี ${c}`" @click="form.mountColor = c" />
        </div>
        <label class="flex items-center gap-2 mt-3">
          <ToggleSwitch v-model="form.riding" />
          <span>ขึ้นหลังตอนนี้</span>
        </label>
      </template>
    </template>

    <!-- สัตว์เลี้ยง -->
    <template v-if="tab === 'pet'">
      <p class="m-0 mb-2 text-sm text-muted-color">น้องเดินตามเราไปทุกที่ เดินเล่นเอง และร้องเป็นระยะ</p>
      <div class="ae-grid">
        <button type="button" class="ae-pick" :class="{ on: form.pet === 'none' }" @click="form.pet = 'none'">
          <span class="ae-pick-emoji">✖️</span><span class="ae-pick-label">ไม่เลี้ยง</span>
        </button>
        <button v-for="p in PETS" :key="p.key" type="button" class="ae-pick" :class="{ on: form.pet === p.key }" :title="p.says.join(' · ')" @click="form.pet = p.key">
          <svg class="ae-pick-svg ae-pet" viewBox="0 0 24 20" v-html="p.render(form.petColor || p.color)" />
          <span class="ae-pick-label">{{ p.label }}</span>
        </button>
      </div>
      <template v-if="form.pet !== 'none'">
        <div class="ae-label mt-3">สีขน</div>
        <div class="ae-row">
          <button v-for="c in PALETTE" :key="c" type="button" class="ae-swatch" :class="{ on: form.petColor === c }" :style="{ background: c }" :aria-label="`สี ${c}`" @click="form.petColor = c" />
        </div>
      </template>
    </template>

    <template #footer>
      <Button label="ยกเลิก" severity="secondary" text @click="open = false" />
      <Button label="บันทึก" icon="pi pi-check" :loading="saving" class="fd-avatar-save" @click="save" />
    </template>
  </Dialog>
</template>

<style scoped>
.ae-preview {
  display: flex;
  flex-direction: column;
  align-items: center;
  padding: 0.75rem 0 1rem;
  border-radius: 14px;
  background: linear-gradient(180deg, #cfe8c8 0%, #a8d3a0 100%);
}
.ae-tabs {
  display: flex;
  gap: 6px;
  margin: 0.85rem 0;
  overflow-x: auto;
}
.ae-tab {
  flex: 0 0 auto;
  min-height: 2.5rem;
  padding: 0 0.9rem;
  border: 1px solid var(--p-content-border-color);
  border-radius: 999px;
  background: transparent;
  color: var(--p-text-color);
  font: inherit;
  white-space: nowrap;
  cursor: pointer;
}
.ae-tab.on,
.ae-chip.on {
  border-color: var(--p-primary-color);
  background: color-mix(in srgb, var(--p-primary-color) 18%, transparent);
  font-weight: 600;
}
.ae-group + .ae-group {
  margin-top: 0.85rem;
}
.ae-label {
  margin-bottom: 0.4rem;
  font-weight: 600;
}
.ae-row {
  display: flex;
  flex-wrap: wrap;
  gap: 6px;
}
.ae-chip {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  min-height: 2.5rem;
  padding: 0 0.8rem;
  border: 1px solid var(--p-content-border-color);
  border-radius: 10px;
  background: transparent;
  color: var(--p-text-color);
  font: inherit;
  cursor: pointer;
}
.ae-dot {
  width: 14px;
  height: 14px;
  border-radius: 50%;
  border: 1px solid rgba(0, 0, 0, 0.2);
}
.ae-swatch {
  width: 2.25rem;
  height: 2.25rem;
  border: 2px solid rgba(0, 0, 0, 0.15);
  border-radius: 50%;
  cursor: pointer;
}
.ae-swatch.on {
  outline: 3px solid var(--p-primary-color);
  outline-offset: 2px;
}
.ae-grid {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(84px, 1fr));
  gap: 6px;
}
.ae-pick {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 2px;
  padding: 6px 2px;
  border: 1px solid var(--p-content-border-color);
  border-radius: 10px;
  background: transparent;
  color: var(--p-text-color);
  cursor: pointer;
}
.ae-pick.on {
  border-color: var(--p-primary-color);
  background: color-mix(in srgb, var(--p-primary-color) 15%, transparent);
}
.ae-pick-svg {
  width: 48px;
  height: 52px;
  overflow: visible;
}
.ae-pet {
  height: 40px;
}
.ae-pick-emoji {
  font-size: 1.8rem;
  line-height: 52px;
}
.ae-pick-label {
  font-size: 12px;
  text-align: center;
}
</style>
