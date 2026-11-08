<script setup lang="ts">
import { computed, ref } from 'vue'
import { DECOR_CATEGORIES, decorByCategory, decorDef, type DecorCategory } from '@/lib/village/catalog'
import type { FarmDecorItem } from '@/types/api'

// ════════════════════════════════════════════════════════════════════
//  แผงตกแต่งฟาร์ม (ข้อ 1.6) — เลือกของ → แตะพื้นเพื่อวาง → แก้/ลบชิ้นที่เลือก
//  บันทึกทีเดียวทั้งผัง (PUT .../decor แทนที่ทั้งชุด) → ไม่มี reconcile ให้พลาด
//
//  ⚠️ ห้ามใช้ <v-navigation-drawer temporary> — มันมีฉากหลัง (scrim) คลุมทั้งหน้า
//     → คลิกแรกที่แผนที่ไปโดน scrim (แผงปิดตัวเอง) แทนที่จะวางของ แล้วเปิดแผงกลับไม่ได้
//     เลยเป็นแผงลอยในหน้าเลย (ไม่มี scrim) แผนที่จึงคลิกวางของได้ตลอด
// ════════════════════════════════════════════════════════════════════
const open = defineModel<boolean>('open', { required: true })
const placingKind = defineModel<string | null>('placingKind', { default: null })

const props = defineProps<{
  draft: FarmDecorItem[]
  selected: number | null
  saving?: boolean
  dirty?: boolean
}>()

const emit = defineEmits<{
  update: [index: number, patch: Partial<FarmDecorItem>]
  remove: [index: number]
  save: []
  reset: []
}>()

const cat = ref<DecorCategory>('equipment')
const items = computed(() => decorByCategory(cat.value))

const sel = computed(() => (props.selected != null ? props.draft[props.selected] : null))
const selDef = computed(() => (sel.value ? decorDef(sel.value.kind) : undefined))

const svgOf = (kind: string) => decorDef(kind)?.svg ?? ''
const boxOf = (kind: string) => {
  const d = decorDef(kind)
  return `0 0 ${(d?.w ?? 1) * 100} ${(d?.h ?? 1) * 100}`
}

function patch(p: Partial<FarmDecorItem>) {
  if (props.selected == null) return
  emit('update', props.selected, p)
}
function rotate() {
  const cur = sel.value?.rot ?? 0
  patch({ rot: (((cur + 90) % 360) as 0 | 90 | 180 | 270) })
}
function scaleBy(delta: number) {
  const cur = sel.value?.scale ?? 100
  patch({ scale: Math.min(200, Math.max(50, cur + delta)) })
}
</script>

<template>
  <v-sheet v-show="open" class="decor-panel" elevation="10" rounded="lg">
    <div class="dp-head">
      <v-icon icon="mdi-shape-plus" color="primary" size="18" />
      <span class="text-body-2 font-weight-medium">คลังของตกแต่ง</span>
      <v-spacer />
      <span v-if="placingKind" class="text-caption text-primary dp-tip">
        <v-icon icon="mdi-gesture-tap" size="13" /> แตะพื้นเพื่อวาง
      </span>
      <v-btn
        v-if="placingKind"
        size="x-small"
        variant="text"
        density="comfortable"
        @click="placingKind = null"
      >
        ยกเลิก
      </v-btn>
      <v-btn icon="mdi-close" size="x-small" variant="text" @click="open = false" />
    </div>
    <v-divider />

    <!-- ── แถบแก้ไขชิ้นที่เลือก ── -->
    <div v-if="sel" class="sel-bar">
      <svg class="sel-thumb" :viewBox="boxOf(sel.kind)" preserveAspectRatio="xMidYMax meet" v-html="svgOf(sel.kind)" />
      <div class="sel-info">
        <div class="text-body-2 font-weight-medium text-truncate">
          {{ selDef?.label ?? sel.kind }}
        </div>
        <div class="text-caption text-medium-emphasis">
          ช่อง ({{ sel.x }}, {{ sel.y }}) · {{ sel.scale }}%
        </div>
      </div>
      <div class="sel-acts">
        <v-btn size="small" variant="tonal" icon="mdi-rotate-right" title="หมุน" @click="rotate" />
        <v-btn
          size="small"
          variant="tonal"
          icon="mdi-flip-horizontal"
          title="พลิก"
          @click="patch({ flip: !sel!.flip })"
        />
        <v-btn size="small" variant="tonal" icon="mdi-magnify-plus-outline" title="ขยาย" @click="scaleBy(10)" />
        <v-btn size="small" variant="tonal" icon="mdi-magnify-minus-outline" title="ย่อ" @click="scaleBy(-10)" />
        <v-btn
          size="small"
          variant="tonal"
          color="error"
          icon="mdi-delete"
          title="ลบชิ้นนี้"
          @click="emit('remove', selected!)"
        />
      </div>
    </div>
    <v-divider v-if="sel" />

    <!-- ── แคตตาล็อก ── -->
    <div class="dp-cats">
      <v-chip-group v-model="cat" mandatory class="flex-nowrap">
        <v-chip
          v-for="c in DECOR_CATEGORIES"
          :key="c.key"
          :value="c.key"
          size="small"
          :prepend-icon="c.icon"
          variant="tonal"
        >
          {{ c.label }}
        </v-chip>
      </v-chip-group>
    </div>

    <div class="dp-grid">
      <button
        v-for="d in items"
        :key="d.key"
        type="button"
        class="cat-item"
        :class="{ 'cat-on': placingKind === d.key }"
        :title="`${d.label} (${d.w}×${d.h} ช่อง)`"
        @click="placingKind = placingKind === d.key ? null : d.key"
      >
        <svg class="cat-svg" :viewBox="boxOf(d.key)" preserveAspectRatio="xMidYMax meet" v-html="d.svg" />
        <span class="cat-label">{{ d.label }}</span>
      </button>
    </div>

    <v-divider />
    <div class="dp-foot">
      <span class="text-caption text-medium-emphasis">วางไว้ {{ draft.length }} ชิ้น</span>
      <v-spacer />
      <v-btn size="small" variant="text" :disabled="!dirty || saving" @click="emit('reset')">
        ย้อนกลับ
      </v-btn>
      <v-btn
        size="small"
        color="primary"
        variant="flat"
        prepend-icon="mdi-content-save"
        :loading="saving"
        :disabled="!dirty"
        @click="emit('save')"
      >
        บันทึก
      </v-btn>
    </div>
  </v-sheet>
</template>

<style scoped>
/* แผงลอยในหน้า (ไม่ใช่ drawer) → แผนที่ข้างหลังยังคลิกวางของได้
   วางไว้ใต้ปุ่มซูมมุมขวาบน เพื่อไม่ทับกัน */
.decor-panel {
  position: absolute;
  z-index: 6;
  right: 12px;
  top: 128px;
  bottom: 12px;
  width: 322px;
  display: flex;
  flex-direction: column;
  overflow: hidden;
}
.dp-head {
  display: flex;
  align-items: center;
  gap: 6px;
  padding: 6px 6px 6px 12px;
  flex: 0 0 auto;
}
.dp-tip {
  white-space: nowrap;
}
.sel-bar {
  display: flex;
  align-items: center;
  gap: 8px;
  padding: 8px 10px;
  background: rgba(var(--v-theme-primary), 0.07);
  flex: 0 0 auto;
}
.sel-thumb {
  width: 40px;
  height: 40px;
  flex: 0 0 auto;
}
.sel-info {
  min-width: 0;
  flex: 1 1 auto;
}
.sel-acts {
  display: flex;
  gap: 4px;
  flex: 0 0 auto;
}
.dp-cats {
  padding: 2px 8px 0;
  flex: 0 0 auto;
  overflow-x: auto;
}
.dp-grid {
  flex: 1 1 auto;
  min-height: 0;
  overflow-y: auto;
  -webkit-overflow-scrolling: touch;
  display: grid;
  grid-template-columns: repeat(3, 1fr);
  gap: 6px;
  padding: 8px;
}
.dp-foot {
  display: flex;
  align-items: center;
  gap: 6px;
  padding: 8px 10px;
  flex: 0 0 auto;
}

.cat-item {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 2px;
  padding: 6px 2px 4px;
  border: 1px solid rgba(var(--v-theme-on-surface), 0.14);
  border-radius: 10px;
  background: rgba(var(--v-theme-on-surface), 0.03);
  cursor: pointer;
  transition: border-color 0.12s ease, transform 0.12s ease;
}
.cat-item:hover {
  transform: translateY(-2px);
}
.cat-on {
  border-color: rgb(var(--v-theme-primary));
  background: rgba(var(--v-theme-primary), 0.12);
}
.cat-svg {
  width: 100%;
  height: 46px;
}
.cat-label {
  font-size: 10px;
  line-height: 1.2;
  text-align: center;
  opacity: 0.8;
}

/* มือถือ: เป็นแถบเตี้ยที่ขอบล่าง + ของเลื่อนแนวนอน → เห็นแผนที่ส่วนใหญ่ตลอด */
@media (max-width: 959px) {
  .decor-panel {
    left: 8px;
    right: 8px;
    bottom: 8px;
    top: auto;
    width: auto;
    /* ความสูงคงที่ — ปุ่มเดินถูกยกขึ้นเหนือแผงด้วยค่าคงที่ใน FarmCanvas (ต้องตรงกัน) */
    max-height: 236px;
  }
  .dp-grid {
    grid-template-columns: none;
    grid-auto-flow: column;
    grid-auto-columns: 72px;
    grid-template-rows: 1fr;
    overflow-x: auto;
    overflow-y: hidden;
    padding: 6px 8px;
  }
  .cat-svg {
    height: 40px;
  }
  .sel-acts {
    gap: 2px;
  }
}
@media (prefers-reduced-motion: reduce) {
  .cat-item {
    transition: none;
  }
  .cat-item:hover {
    transform: none;
  }
}
</style>
