<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { useDisplay } from 'vuetify'
import FarmAvatar from './FarmAvatar.vue'
import { useVillageStore } from '@/stores/village'
import { useUiStore } from '@/stores/ui'
import {
  ACCESSORIES,
  DEFAULT_AVATAR,
  FACES,
  HAIRS,
  HATS,
  PALETTE,
  PANTS,
  SHIRTS,
  SKINS,
  avatarFromUserId,
  normalizeAvatar,
} from '@/lib/village/avatarParts'
import { MOUNTS } from '@/lib/village/mounts'
import { PETS } from '@/lib/village/pets'
import { useAuthStore } from '@/stores/auth'
import type { Facing, FarmAvatarConfig } from '@/types/api'

// ════════════════════════════════════════════════════════════════════
//  แต่งตัวละคร (ข้อ 1.5.5) — เปลี่ยนหน้า ผม เสื้อ กางเกง หมวก
//  พรีวิวสดหมุนดูได้ 4 ทิศ เพื่อเช็คว่าหันข้าง/หันหลังแล้วยังดูดีอยู่
// ════════════════════════════════════════════════════════════════════
const model = defineModel<boolean>({ required: true })
const village = useVillageStore()
const auth = useAuthStore()
const ui = useUiStore()
const { mobile } = useDisplay()

const form = ref<FarmAvatarConfig>({ ...DEFAULT_AVATAR })
const tab = ref('body')
const facing = ref<Facing>('d')
const saving = ref(false)

// เปิด dialog → โหลดค่าปัจจุบัน (ยังไม่เคยตั้ง = สุ่มให้ตามไอดี จะได้ไม่เหมือนกันหมด)
watch(model, (open) => {
  if (!open) return
  form.value = village.myAvatar
    ? normalizeAvatar(village.myAvatar)
    : normalizeAvatar(avatarFromUserId(auth.user?.id ?? 1))
  facing.value = 'd'
})

const TABS = [
  { key: 'body', label: 'ตัว & หน้า', icon: 'mdi-face-man' },
  { key: 'hair', label: 'ผม', icon: 'mdi-hair-dryer' },
  { key: 'clothes', label: 'เสื้อผ้า', icon: 'mdi-tshirt-crew' },
  { key: 'extra', label: 'หมวก & ของ', icon: 'mdi-hat-fedora' },
  { key: 'mount', label: 'สัตว์ขี่', icon: 'mdi-horse-variant' },
  { key: 'pet', label: 'สัตว์เลี้ยง', icon: 'mdi-paw' },
]

/** เลือกสัตว์ขี่ → ขึ้นหลังให้เลย (ผู้ใช้คาดหวังแบบนั้น) ; กด 'none' = ลงจากหลัง */
function pickMount(key: string) {
  form.value.mount = key
  form.value.riding = key !== 'none'
}

const FACING_BTNS: { key: Facing; icon: string; label: string }[] = [
  { key: 'd', icon: 'mdi-arrow-down', label: 'หันหน้า' },
  { key: 'l', icon: 'mdi-arrow-left', label: 'หันซ้าย' },
  { key: 'r', icon: 'mdi-arrow-right', label: 'หันขวา' },
  { key: 'u', icon: 'mdi-arrow-up', label: 'หันหลัง' },
]

const previewSize = computed(() => (mobile.value ? 150 : 190))

function randomize() {
  form.value = normalizeAvatar(avatarFromUserId(Math.floor(Math.random() * 9999)))
}

async function save() {
  saving.value = true
  try {
    await village.saveAvatar(form.value)
    ui.success('บันทึกหน้าตาตัวละครแล้ว')
    model.value = false
  } catch (e) {
    ui.error(e)
  } finally {
    saving.value = false
  }
}
</script>

<template>
  <v-dialog v-model="model" :fullscreen="mobile" :max-width="mobile ? undefined : 640" scrollable>
    <v-card class="d-flex flex-column" :class="{ 'h-100': mobile }">
      <v-card-title class="d-flex align-center ga-2">
        <v-icon icon="mdi-account-edit" color="primary" />
        <span>แต่งตัวละครของฉัน</span>
        <v-spacer />
        <v-btn icon="mdi-close" variant="text" density="comfortable" @click="model = false" />
      </v-card-title>
      <v-divider />

      <!-- พรีวิว: ยึดบนสุด ไม่เลื่อนตามเนื้อหา จะได้เห็นผลทันทีตอนกดเลือก -->
      <div class="preview-bar">
        <FarmAvatar :config="form" :facing="facing" :size="previewSize" walking />
        <div class="d-flex ga-1 mt-2">
          <v-btn
            v-for="f in FACING_BTNS"
            :key="f.key"
            :icon="f.icon"
            size="x-small"
            :variant="facing === f.key ? 'flat' : 'tonal'"
            :color="facing === f.key ? 'primary' : undefined"
            :title="f.label"
            @click="facing = f.key"
          />
          <v-btn icon="mdi-dice-5" size="x-small" variant="tonal" title="สุ่มหน้าตา" @click="randomize" />
        </div>
      </div>

      <v-tabs v-model="tab" density="compact" show-arrows>
        <v-tab v-for="t in TABS" :key="t.key" :value="t.key" :prepend-icon="t.icon">{{ t.label }}</v-tab>
      </v-tabs>
      <v-divider />

      <v-card-text class="flex-grow-1">
        <v-window v-model="tab">
          <!-- ── ตัว & หน้า ── -->
          <v-window-item value="body">
            <div class="opt-label">สีผิว</div>
            <div class="opt-row">
              <button
                v-for="s in SKINS"
                :key="s.key"
                type="button"
                class="swatch"
                :class="{ 'swatch-on': form.skin === s.key }"
                :style="{ background: s.hex }"
                :title="s.label"
                @click="form.skin = s.key"
              />
            </div>
            <div class="opt-label">สีหน้า / แว่น</div>
            <div class="opt-row">
              <v-chip
                v-for="f in FACES"
                :key="f.key"
                size="small"
                :variant="form.face === f.key ? 'flat' : 'tonal'"
                :color="form.face === f.key ? 'primary' : undefined"
                @click="form.face = f.key"
              >
                {{ f.label }}
              </v-chip>
            </div>
          </v-window-item>

          <!-- ── ผม ── -->
          <v-window-item value="hair">
            <div class="opt-label">ทรงผม</div>
            <div class="opt-row">
              <v-chip
                v-for="h in HAIRS"
                :key="h.key"
                size="small"
                :variant="form.hair === h.key ? 'flat' : 'tonal'"
                :color="form.hair === h.key ? 'primary' : undefined"
                @click="form.hair = h.key"
              >
                {{ h.label }}
              </v-chip>
            </div>
            <div class="opt-label">สีผม</div>
            <div class="opt-row">
              <button
                v-for="c in PALETTE"
                :key="c"
                type="button"
                class="swatch"
                :class="{ 'swatch-on': form.hairColor === c }"
                :style="{ background: c }"
                @click="form.hairColor = c"
              />
            </div>
          </v-window-item>

          <!-- ── เสื้อผ้า ── -->
          <v-window-item value="clothes">
            <div class="opt-label">เสื้อ</div>
            <div class="opt-row">
              <v-chip
                v-for="s in SHIRTS"
                :key="s.key"
                size="small"
                :variant="form.shirt === s.key ? 'flat' : 'tonal'"
                :color="form.shirt === s.key ? 'primary' : undefined"
                @click="form.shirt = s.key"
              >
                {{ s.label }}
              </v-chip>
            </div>
            <div class="opt-label">สีเสื้อ</div>
            <div class="opt-row">
              <button
                v-for="c in PALETTE"
                :key="c"
                type="button"
                class="swatch"
                :class="{ 'swatch-on': form.shirtColor === c }"
                :style="{ background: c }"
                @click="form.shirtColor = c"
              />
            </div>
            <div class="opt-label">กางเกง / กระโปรง</div>
            <div class="opt-row">
              <v-chip
                v-for="p in PANTS"
                :key="p.key"
                size="small"
                :variant="form.pants === p.key ? 'flat' : 'tonal'"
                :color="form.pants === p.key ? 'primary' : undefined"
                @click="form.pants = p.key"
              >
                {{ p.label }}
              </v-chip>
            </div>
            <div class="opt-label">สีกางเกง</div>
            <div class="opt-row">
              <button
                v-for="c in PALETTE"
                :key="c"
                type="button"
                class="swatch"
                :class="{ 'swatch-on': form.pantsColor === c }"
                :style="{ background: c }"
                @click="form.pantsColor = c"
              />
            </div>
          </v-window-item>

          <!-- ── หมวก & ของประดับ ── -->
          <v-window-item value="extra">
            <div class="opt-label">หมวก</div>
            <div class="opt-row">
              <v-chip
                v-for="h in HATS"
                :key="h.key"
                size="small"
                :variant="form.hat === h.key ? 'flat' : 'tonal'"
                :color="form.hat === h.key ? 'primary' : undefined"
                @click="form.hat = h.key"
              >
                {{ h.label }}
              </v-chip>
            </div>
            <div v-if="form.hat !== 'none'">
              <div class="opt-label">สีหมวก</div>
              <div class="opt-row">
                <button
                  v-for="c in PALETTE"
                  :key="c"
                  type="button"
                  class="swatch"
                  :class="{ 'swatch-on': form.hatColor === c }"
                  :style="{ background: c }"
                  @click="form.hatColor = c"
                />
              </div>
            </div>
            <div class="opt-label">ของประดับ</div>
            <div class="opt-row">
              <v-chip
                v-for="a in ACCESSORIES"
                :key="a.key"
                size="small"
                :variant="form.accessory === a.key ? 'flat' : 'tonal'"
                :color="form.accessory === a.key ? 'primary' : undefined"
                @click="form.accessory = a.key"
              >
                {{ a.label }}
              </v-chip>
            </div>
          </v-window-item>

          <!-- ── สัตว์ขี่ (ข้อ 8) ── -->
          <v-window-item value="mount">
            <div class="text-caption text-medium-emphasis mb-2">
              <v-icon icon="mdi-run-fast" size="14" /> ขี่แล้ว<strong>เดินเร็วขึ้น 2 เท่า</strong> ·
              เรียกออกมาได้ทุกที่ แม้อยู่ในฟาร์มคนอื่น
            </div>
            <div class="pick-grid">
              <button
                type="button"
                class="pick-item"
                :class="{ 'pick-on': !form.mount || form.mount === 'none' }"
                @click="pickMount('none')"
              >
                <v-icon icon="mdi-walk" size="26" class="my-2" />
                <span class="pick-label">เดินเอง</span>
              </button>
              <button
                v-for="m in MOUNTS"
                :key="m.key"
                type="button"
                class="pick-item"
                :class="{ 'pick-on': form.mount === m.key }"
                :title="m.note"
                @click="pickMount(m.key)"
              >
                <svg class="pick-svg" viewBox="0 0 32 40" v-html="m.render(form.mountColor || m.color)" />
                <span class="pick-label">{{ m.label }}</span>
                <v-icon v-if="m.premium" icon="mdi-star-circle" size="13" color="amber" class="pick-star" />
              </button>
            </div>
            <template v-if="form.mount && form.mount !== 'none'">
              <div class="opt-label">สีตัวสัตว์</div>
              <div class="opt-row">
                <button
                  v-for="c in PALETTE"
                  :key="c"
                  type="button"
                  class="swatch"
                  :class="{ 'swatch-on': form.mountColor === c }"
                  :style="{ background: c }"
                  @click="form.mountColor = c"
                />
              </div>
              <v-switch
                v-model="form.riding"
                color="primary"
                density="compact"
                hide-details
                class="mt-2"
                label="ขึ้นหลังตอนนี้"
              />
            </template>
          </v-window-item>

          <!-- ── สัตว์เลี้ยง (ข้อ 10) ── -->
          <v-window-item value="pet">
            <div class="text-caption text-medium-emphasis mb-2">
              <v-icon icon="mdi-paw" size="14" /> น้องเดินตามเราไปทุกที่ เดินเล่นเอง และร้องเป็นระยะ
            </div>
            <div class="pick-grid">
              <button
                type="button"
                class="pick-item"
                :class="{ 'pick-on': !form.pet || form.pet === 'none' }"
                @click="form.pet = 'none'"
              >
                <v-icon icon="mdi-close" size="26" class="my-2" />
                <span class="pick-label">ไม่เลี้ยง</span>
              </button>
              <button
                v-for="p in PETS"
                :key="p.key"
                type="button"
                class="pick-item"
                :class="{ 'pick-on': form.pet === p.key }"
                :title="p.says.join(' · ')"
                @click="form.pet = p.key"
              >
                <svg class="pick-svg pet-svg" viewBox="0 0 24 20" v-html="p.render(form.petColor || p.color)" />
                <span class="pick-label">{{ p.label }}</span>
                <v-icon v-if="p.premium" icon="mdi-star-circle" size="13" color="amber" class="pick-star" />
              </button>
            </div>
            <template v-if="form.pet && form.pet !== 'none'">
              <div class="opt-label">สีขน</div>
              <div class="opt-row">
                <button
                  v-for="c in PALETTE"
                  :key="c"
                  type="button"
                  class="swatch"
                  :class="{ 'swatch-on': form.petColor === c }"
                  :style="{ background: c }"
                  @click="form.petColor = c"
                />
              </div>
            </template>
          </v-window-item>
        </v-window>
      </v-card-text>

      <v-divider />
      <v-card-actions>
        <v-btn variant="text" @click="model = false">ยกเลิก</v-btn>
        <v-spacer />
        <v-btn color="primary" variant="flat" prepend-icon="mdi-content-save" :loading="saving" @click="save">
          บันทึก
        </v-btn>
      </v-card-actions>
    </v-card>
  </v-dialog>
</template>

<style scoped>
.preview-bar {
  display: flex;
  flex-direction: column;
  align-items: center;
  padding: 12px 8px 8px;
  background: linear-gradient(180deg, rgba(var(--v-theme-primary), 0.1), transparent);
  flex: 0 0 auto;
}
.opt-label {
  font-size: 0.8rem;
  font-weight: 600;
  opacity: 0.75;
  margin: 12px 0 6px;
}
.opt-label:first-child {
  margin-top: 0;
}
.opt-row {
  display: flex;
  flex-wrap: wrap;
  gap: 6px;
}
.swatch {
  width: 30px;
  height: 30px;
  border-radius: 8px;
  border: 2px solid rgba(var(--v-theme-on-surface), 0.18);
  cursor: pointer;
  transition: transform 0.12s ease;
}
.swatch:hover {
  transform: scale(1.1);
}
.swatch-on {
  border-color: rgb(var(--v-theme-primary));
  box-shadow: 0 0 0 2px rgba(var(--v-theme-primary), 0.35);
}

/* ตารางเลือกสัตว์ขี่/สัตว์เลี้ยง */
.pick-grid {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(84px, 1fr));
  gap: 6px;
}
.pick-item {
  position: relative;
  display: flex;
  flex-direction: column;
  align-items: center;
  padding: 4px 2px 6px;
  border: 1px solid rgba(var(--v-theme-on-surface), 0.14);
  border-radius: 10px;
  background: rgba(var(--v-theme-on-surface), 0.03);
  cursor: pointer;
}
.pick-on {
  border-color: rgb(var(--v-theme-primary));
  background: rgba(var(--v-theme-primary), 0.12);
}
.pick-svg {
  width: 100%;
  height: 54px;
  overflow: visible;
}
.pick-svg.pet-svg {
  height: 42px;
}
.pick-label {
  font-size: 10px;
  line-height: 1.2;
  text-align: center;
  opacity: 0.85;
}
.pick-star {
  position: absolute;
  top: 3px;
  right: 3px;
}
@media (prefers-reduced-motion: reduce) {
  .swatch {
    transition: none;
  }
}
</style>
