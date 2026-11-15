<script setup lang="ts">
import { computed, ref } from 'vue'
import { DECOR_CATEGORIES, decorByCategory, decorDef, type DecorCategory } from '@/lib/village/catalog'
import type { FarmDecorItem } from '@/api/types'

// ════════════════════════════════════════════════════════════════════
//  คลังของตกแต่ง (ย้ายจาก v1) — เลือกของ → แตะพื้นเพื่อวาง → แก้/ลบชิ้นที่เลือก → บันทึกทีเดียวทั้งผัง
//  ⚠️ เป็นแผงลอยในหน้า ไม่มีฉากมืด (บทเรียน v1: drawer มี scrim กินคลิกแรกบนแผนที่ → วางของไม่ได้)
// ════════════════════════════════════════════════════════════════════
const open = defineModel<boolean>('open', { required: true })
const placingKind = defineModel<string | null>('placingKind', { default: null })
const props = defineProps<{ draft: FarmDecorItem[]; selected: number | null; saving?: boolean; dirty?: boolean }>()
const emit = defineEmits<{ update: [index: number, patch: Partial<FarmDecorItem>]; remove: [index: number]; save: []; reset: [] }>()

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
  if (props.selected != null) emit('update', props.selected, p)
}
const rotate = () => patch({ rot: ((((sel.value?.rot ?? 0) + 90) % 360) as 0 | 90 | 180 | 270) })
const scaleBy = (d: number) => patch({ scale: Math.min(200, Math.max(50, (sel.value?.scale ?? 100) + d)) })
</script>

<template>
  <div v-show="open" class="decor-panel" data-tour="village-palette">
    <div class="dp-head">
      <span class="font-semibold whitespace-nowrap">🎨 ของแต่ง</span>
      <span v-if="placingKind" class="dp-tip">👆 แตะพื้นเพื่อวาง</span>
      <span class="flex-1" />
      <Button v-if="placingKind" label="ยกเลิก" size="small" text @click="placingKind = null" />
      <Button icon="pi pi-times" size="small" text rounded severity="secondary" aria-label="ปิดคลังของ" @click="open = false" />
    </div>

    <!-- ชิ้นที่เลือก -->
    <div v-if="sel" class="sel-bar">
      <svg class="sel-thumb" :viewBox="boxOf(sel.kind)" preserveAspectRatio="xMidYMax meet" v-html="svgOf(sel.kind)" />
      <div class="min-w-0 flex-1">
        <div class="font-medium truncate">{{ selDef?.label ?? sel.kind }}</div>
        <div class="text-sm text-muted-color">{{ sel.scale }}%</div>
      </div>
      <div class="sel-acts">
        <Button icon="pi pi-refresh" size="small" severity="secondary" title="หมุน" aria-label="หมุน" @click="rotate" />
        <Button icon="pi pi-arrows-h" size="small" severity="secondary" title="พลิก" aria-label="พลิก" @click="patch({ flip: !sel!.flip })" />
        <Button icon="pi pi-search-plus" size="small" severity="secondary" title="ขยาย" aria-label="ขยาย" @click="scaleBy(10)" />
        <Button icon="pi pi-search-minus" size="small" severity="secondary" title="ย่อ" aria-label="ย่อ" @click="scaleBy(-10)" />
        <Button icon="pi pi-trash" size="small" severity="danger" title="ลบชิ้นนี้" aria-label="ลบชิ้นนี้" class="fd-decor-remove" @click="emit('remove', selected!)" />
      </div>
    </div>

    <div class="dp-cats">
      <button v-for="c in DECOR_CATEGORIES" :key="c.key" type="button" class="dp-cat" :class="{ on: cat === c.key }" @click="cat = c.key">
        <span aria-hidden="true">{{ c.icon }}</span> {{ c.label }}
      </button>
    </div>

    <div class="dp-grid">
      <button
        v-for="d in items"
        :key="d.key"
        type="button"
        class="cat-item"
        :class="{ 'cat-on': placingKind === d.key }"
        :title="`${d.label} (${d.w}×${d.h} ช่อง)`"
        :data-kind="d.key"
        @click="placingKind = placingKind === d.key ? null : d.key"
      >
        <svg class="cat-svg" :viewBox="boxOf(d.key)" preserveAspectRatio="xMidYMax meet" v-html="d.svg" />
        <span class="cat-label">{{ d.label }}</span>
      </button>
    </div>

    <div class="dp-foot">
      <span class="text-sm text-muted-color">วางไว้ {{ draft.length }} ชิ้น</span>
      <span class="flex-1" />
      <Button label="ย้อนกลับ" size="small" text :disabled="!dirty || saving" @click="emit('reset')" />
      <Button label="บันทึก" icon="pi pi-save" size="small" :loading="saving" :disabled="!dirty" class="fd-decor-save" @click="emit('save')" />
    </div>
  </div>
</template>

<style scoped>
/* แผงลอย (ไม่ใช่ drawer) → แผนที่ข้างหลังยังแตะวางของได้ */
.decor-panel {
  position: absolute;
  z-index: 6;
  right: 12px;
  top: 132px;
  bottom: 12px;
  width: 330px;
  display: flex;
  flex-direction: column;
  overflow: hidden;
  border: 1px solid var(--p-content-border-color);
  border-radius: 14px;
  background: var(--p-content-background);
  box-shadow: 0 10px 30px rgba(0, 0, 0, 0.3);
}
.dp-head {
  display: flex;
  align-items: center;
  gap: 6px;
  padding: 6px 6px 6px 12px;
  border-bottom: 1px solid var(--p-content-border-color);
}
.dp-tip {
  color: var(--p-primary-color);
  font-size: 0.85rem;
  white-space: nowrap;
}
.sel-bar {
  display: flex;
  align-items: center;
  gap: 8px;
  padding: 8px 10px;
  border-bottom: 1px solid var(--p-content-border-color);
  background: color-mix(in srgb, var(--p-primary-color) 8%, transparent);
}
.sel-thumb {
  width: 40px;
  height: 40px;
  flex: 0 0 auto;
}
.sel-acts {
  display: flex;
  gap: 4px;
  flex: 0 0 auto;
}
.dp-cats {
  display: flex;
  gap: 6px;
  padding: 8px;
  overflow-x: auto;
  flex: 0 0 auto;
}
.dp-cat {
  flex: 0 0 auto;
  min-height: 2.25rem;
  padding: 0 0.75rem;
  border: 1px solid var(--p-content-border-color);
  border-radius: 999px;
  background: transparent;
  color: var(--p-text-color);
  font: inherit;
  font-size: 0.9rem;
  white-space: nowrap;
  cursor: pointer;
}
.dp-cat.on {
  border-color: var(--p-primary-color);
  background: color-mix(in srgb, var(--p-primary-color) 18%, transparent);
  font-weight: 600;
}
.dp-grid {
  flex: 1 1 auto;
  min-height: 0;
  overflow-y: auto;
  display: grid;
  grid-template-columns: repeat(3, 1fr);
  gap: 6px;
  padding: 0 8px 8px;
}
.dp-foot {
  display: flex;
  align-items: center;
  gap: 6px;
  padding: 8px 10px;
  border-top: 1px solid var(--p-content-border-color);
}
.cat-item {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 2px;
  padding: 6px 2px 4px;
  border: 1px solid var(--p-content-border-color);
  border-radius: 10px;
  background: color-mix(in srgb, var(--p-text-color) 3%, transparent);
  color: var(--p-text-color);
  cursor: pointer;
}
.cat-on {
  border-color: var(--p-primary-color);
  background: color-mix(in srgb, var(--p-primary-color) 15%, transparent);
}
.cat-svg {
  width: 100%;
  height: 46px;
}
.cat-label {
  font-size: 11px;
  line-height: 1.2;
  text-align: center;
  opacity: 0.85;
}
/* มือถือ: แถบเตี้ยขอบล่าง + ของเลื่อนแนวนอน → เห็นแผนที่ส่วนใหญ่ตลอด */
@media (max-width: 959px) {
  .decor-panel {
    left: 8px;
    right: 8px;
    bottom: 8px;
    top: auto;
    width: auto;
    /* ⚠️ ต้องตรงกับค่าที่ FarmCanvas ยกปุ่มเดินขึ้น (.lift-controls) */
    max-height: 250px;
  }
  .dp-grid {
    grid-template-columns: none;
    grid-auto-flow: column;
    grid-auto-columns: 74px;
    grid-template-rows: 1fr;
    overflow-x: auto;
    overflow-y: hidden;
  }
  .cat-svg {
    height: 40px;
  }
  .sel-acts {
    gap: 2px;
  }
}
</style>
