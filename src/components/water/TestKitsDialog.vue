<script setup lang="ts">
import { TEST_KITS } from '@/lib/water'
import KitList from '@/components/learn/KitList.vue'

// ════════════════════════════════════════════════════════════════════
//  ชุดตรวจน้ำที่แนะนำ — ลูกค้าใหม่ไม่รู้จะเริ่มยังไง (ผู้ใช้ขอ 2026-11-28)
//  รายการอยู่ที่ lib/water.ts TEST_KITS (ใช้ร่วมกับบทความในศูนย์การเรียนรู้) · ลิงก์ = ค้นหาใน Shopee (ไม่ผูกร้านไหน)
// ════════════════════════════════════════════════════════════════════

const visible = defineModel<boolean>('visible', { required: true })
</script>

<template>
  <Dialog v-model:visible="visible" modal header="ชุดตรวจน้ำที่แนะนำ" :style="{ width: '34rem' }" :breakpoints="{ '640px': '100vw' }">
    <div class="flex flex-col gap-3">
      <p class="m-0 text-muted-color">เริ่มต้นควรมีครบ {{ TEST_KITS.length }} อย่างนี้ ทีมงานใช้ MONITOR ทุกค่า วัดตามรอบที่ระบบเตือน แล้วกรอกค่าที่ได้ ระบบบอกเองว่าต้องใส่อะไรเท่าไร</p>
      <KitList />
      <Message severity="info" size="small" :closable="false">
        เกณฑ์ในระบบใช้หน่วย mg/L · ชุดตรวจที่นับเป็นหยด ให้ดูในคู่มือว่า 1 หยดเท่ากับกี่ mg/L แล้วคูณก่อนกรอก หรือจะแก้เกณฑ์เป็นหยดเลยก็ได้ ที่ "ตั้งเกณฑ์ทั้งหมด"
      </Message>
    </div>
    <template #footer>
      <Button label="ปิด" @click="visible = false" />
    </template>
  </Dialog>
</template>
