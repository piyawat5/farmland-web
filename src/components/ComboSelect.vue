<script setup lang="ts">
import { ref } from 'vue'

// ════════════════════════════════════════════════════════════════════
//  ช่องเลือกที่พิมพ์เองได้ (หน่วย / ชื่อสาร) — แตะตรงช่องแล้วรายการเด้งขึ้นเลย
//  Select แบบ editable ของ PrimeVue เปิดรายการเฉพาะตอนแตะลูกศร แตะช่องพิมพ์ = แค่พิมพ์
//  (เจอจริง: ผู้ใช้แตะช่องหน่วยแล้วไม่มีอะไรเกิดขึ้น ต้องหาลูกศรเล็กๆ ข้างขวา)
// ════════════════════════════════════════════════════════════════════

const model = defineModel<string>({ required: true })
defineProps<{ options: string[]; placeholder?: string }>()

const sel = ref<{ show: (isFocus?: boolean) => void; overlayVisible?: boolean } | null>(null)

function onClick(e: MouseEvent) {
  // แตะลูกศร/ปุ่มอื่น Select จัดการเอง · แตะช่องพิมพ์ = เปิดรายการให้
  if ((e.target as HTMLElement | null)?.tagName === 'INPUT' && !sel.value?.overlayVisible) sel.value?.show(true)
}
</script>

<template>
  <Select ref="sel" v-model="model" :options="options" editable :placeholder="placeholder" @click="onClick" />
</template>
