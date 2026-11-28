<script setup lang="ts">
import { computed } from 'vue'
import { useAttentionStore } from '@/stores/attention'
import { useFarmStore } from '@/stores/farm'

// ════════════════════════════════════════════════════════════════════
//  ครอบปุ่มที่อยากให้ผู้ใช้กด → ถ้ามีเรื่องค้าง (จาก /api/attention ที่ target ตรงกัน)
//  ขึ้น ⚠ กะพริบเบาๆ ที่มุมปุ่ม + กล่องข้อความชี้ปุ่ม (กดปิดได้ ⚠ ยังอยู่จนกว่าจะทำจริง)
//  ⚠️ กล่องข้อความ "แทรก" อยู่ใต้ปุ่ม ไม่ลอยทับ — ตอนทดสอบเคยลอยทับปุ่มสลับด้านหน้า/หลังจนกดไม่ได้
//  ใช้: <AttentionMark k="profile-notify-email" bubble><Button .../></AttentionMark>
// ════════════════════════════════════════════════════════════════════

/**
 * align: ปุ่มแคบ (เช่น 3 ปุ่มเรียงกันบนมือถือ) → กล่องข้อความกว้างเกินปุ่มได้ ชิดซ้าย (start) / ชิดขวา (end) ไม่ล้นจอ
 * item: ปุ่มของอาหารชิ้นไหน (⚠ ขึ้นเฉพาะอาหารที่อยู่ใน itemIds)
 * anySystem: ไม่กรองตามระบบที่เลือก (หน้าแรก) — ปกติเรื่องที่มี systemIds ขึ้น ⚠ เฉพาะตอนเลือกระบบนั้นอยู่
 *   (เจอจริง: ระบบที่ 2 ยังไม่ตั้งแผน แต่ ⚠ ไปค้างที่ปุ่ม "แก้แผน" ของระบบที่ตั้งแล้ว)
 */
const props = defineProps<{ k: string; bubble?: boolean; block?: boolean; align?: 'start' | 'end'; item?: number; anySystem?: boolean }>()
const attention = useAttentionStore()
const farm = useFarmStore()

const item = computed(() => {
  const it = attention.byTarget.get(props.k)
  if (!it) return undefined
  if (props.item != null && it.itemIds && !it.itemIds.includes(props.item)) return undefined
  if (!props.anySystem && it.systemIds && farm.current && !it.systemIds.includes(farm.current.id)) return undefined
  return it
})
const showBubble = computed(() => !!item.value && props.bubble && attention.bubbleVisible(item.value.key))
</script>

<template>
  <span class="fd-attention-wrap" :class="{ 'is-block': block, 'has-align': !!align }" :data-attention="k">
    <span class="fd-attention-target">
      <slot />
      <i
        v-if="item"
        class="pi pi-exclamation-triangle fd-attention-dot"
        :class="{ 'is-urgent': item.level === 'urgent' }"
        aria-hidden="true"
      />
    </span>
    <span v-if="showBubble && item" class="fd-attention-bubble" :class="align ? `is-${align}` : undefined" role="status">
      <span>👆 {{ item.title }}</span>
      <button type="button" aria-label="ปิดข้อความ" @click.stop="attention.dismissBubble(item.key)">
        <i class="pi pi-times" />
      </button>
    </span>
  </span>
</template>

<style scoped lang="scss">
.fd-attention-wrap {
  display: inline-flex;
  flex-direction: column;
  align-items: stretch;
  gap: 0.6rem;

  &.is-block {
    display: flex;
  }
  // กล่องข้อความกว้างกว่าปุ่ม: ห้ามดันให้ปุ่มนี้กว้างตาม (ปุ่มข้างๆ จะโดนบีบ) → ล้นออกไปด้านข้างแทน
  &.has-align {
    min-width: 0;
  }
}

.fd-attention-target {
  position: relative;
  display: flex;
  flex-direction: column;
}

.fd-attention-bubble {
  position: relative;
  align-self: center;
  display: flex;
  align-items: center;
  gap: 0.5rem;
  max-width: min(22rem, 100%);
  padding: 0.55rem 0.6rem 0.55rem 0.85rem;
  border-radius: 0.75rem;
  background: #f59e0b;
  color: #1f1300;
  font-size: 0.95rem;
  line-height: 1.35;

  // หางชี้ขึ้นหาปุ่ม
  &::before {
    content: '';
    position: absolute;
    top: -0.45rem;
    left: 50%;
    transform: translateX(-50%);
    border: 0.5rem solid transparent;
    border-top: 0;
    border-bottom-color: #f59e0b;
  }

  &.is-start,
  &.is-end {
    width: max-content;
    max-width: min(18rem, 80vw);
  }
  &.is-start {
    align-self: flex-start;
    &::before {
      left: 2rem;
    }
  }
  &.is-end {
    align-self: flex-end;
    &::before {
      left: auto;
      right: 2rem;
      transform: translateX(50%);
    }
  }

  button {
    border: 0;
    background: rgba(0, 0, 0, 0.12);
    color: inherit;
    width: 1.8rem;
    height: 1.8rem;
    border-radius: 999px;
    cursor: pointer;
    flex: 0 0 auto;
  }
}
</style>
