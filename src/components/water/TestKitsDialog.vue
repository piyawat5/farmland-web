<script setup lang="ts">
import { TEST_KITS, kitSearchUrl } from '@/lib/water'

// ════════════════════════════════════════════════════════════════════
//  ชุดตรวจน้ำที่แนะนำ — ลูกค้าใหม่ไม่รู้จะเริ่มยังไง (ผู้ใช้ขอ 2026-11-28)
//  รายการอยู่ที่ lib/water.ts TEST_KITS · ลิงก์ = ค้นหาใน Shopee (ไม่ผูกร้านไหน)
// ════════════════════════════════════════════════════════════════════

const visible = defineModel<boolean>('visible', { required: true })
</script>

<template>
  <Dialog v-model:visible="visible" modal header="ชุดตรวจน้ำที่แนะนำ" :style="{ width: '34rem' }" :breakpoints="{ '640px': '100vw' }">
    <div class="flex flex-col gap-3">
      <p class="m-0 text-muted-color">เริ่มต้นควรมีครบ {{ TEST_KITS.length }} อย่างนี้ วัดตามรอบที่ระบบเตือน แล้วกรอกค่าที่ได้ ระบบบอกเองว่าต้องใส่อะไรเท่าไร</p>
      <ul class="fd-kits">
        <li v-for="k in TEST_KITS" :key="k.what">
          <div class="min-w-0 flex-1">
            <div class="font-semibold">{{ k.what }}</div>
            <div class="text-sm text-muted-color">{{ k.kit }}</div>
          </div>
          <a :href="kitSearchUrl(k.q)" target="_blank" rel="noopener" class="fd-kit-link">
            ค้นหา <i class="pi pi-external-link" />
          </a>
        </li>
      </ul>
      <Message severity="info" size="small" :closable="false">
        เกณฑ์ในระบบใช้หน่วย mg/L · ชุดตรวจที่นับเป็นหยด ให้ดูในคู่มือว่า 1 หยดเท่ากับกี่ mg/L แล้วคูณก่อนกรอก หรือจะแก้เกณฑ์เป็นหยดเลยก็ได้ ที่ "ตั้งเกณฑ์ทั้งหมด"
      </Message>
    </div>
    <template #footer>
      <Button label="ปิด" @click="visible = false" />
    </template>
  </Dialog>
</template>

<style scoped lang="scss">
.fd-kits {
  list-style: none;
  margin: 0;
  padding: 0;
  display: flex;
  flex-direction: column;
  gap: 0.5rem;

  li {
    display: flex;
    align-items: center;
    gap: 0.75rem;
    padding: 0.65rem 0.85rem;
    border-radius: 0.9rem;
    border: 1px solid var(--surface-border);
  }
}
.fd-kit-link {
  flex: none;
  display: inline-flex;
  align-items: center;
  gap: 0.35rem;
  min-height: 2.5rem;
  padding: 0 0.85rem;
  border-radius: 0.7rem;
  background: #ee4d2d;
  color: #fff;
  font-weight: 600;
  font-size: 0.95rem;

  .pi {
    font-size: 0.8rem;
  }
}
</style>
