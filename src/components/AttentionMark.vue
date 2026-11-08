<script setup lang="ts">
import { computed } from 'vue'
import { useAttentionStore } from '@/stores/attention'

// ════════════════════════════════════════════════════════════════════
//  ครอบปุ่มที่อยากให้ผู้ใช้กด → ถ้ามีเรื่องค้าง (จาก /api/attention ที่ target ตรงกัน)
//  ขึ้น ⚠ กะพริบเบาๆ ที่มุมปุ่ม + กล่องข้อความชี้ปุ่ม (กดปิดได้ ⚠ ยังอยู่จนกว่าจะทำจริง)
//  ใช้: <AttentionMark k="profile-notify-email" bubble><Button .../></AttentionMark>
// ════════════════════════════════════════════════════════════════════

const props = defineProps<{ k: string; bubble?: boolean; block?: boolean }>()
const attention = useAttentionStore()

const item = computed(() => attention.byTarget.get(props.k))
const showBubble = computed(() => !!item.value && props.bubble && attention.bubbleVisible(item.value.key))
</script>

<template>
  <span class="fd-attention-wrap" :class="{ 'is-block': block }" :data-attention="k">
    <slot />
    <i
      v-if="item"
      class="pi pi-exclamation-triangle fd-attention-dot"
      :class="{ 'is-urgent': item.level === 'urgent' }"
      aria-hidden="true"
    />
    <span v-if="showBubble && item" class="fd-attention-bubble" role="status">
      <span>👆 {{ item.title }}</span>
      <button type="button" aria-label="ปิดข้อความ" @click.stop="attention.dismissBubble(item.key)">
        <i class="pi pi-times" />
      </button>
    </span>
  </span>
</template>

<style scoped lang="scss">
.fd-attention-wrap {
  position: relative;
  display: inline-flex;

  &.is-block {
    display: flex;
  }
}

.fd-attention-bubble {
  position: absolute;
  top: calc(100% + 0.6rem);
  left: 50%;
  transform: translateX(-50%);
  z-index: 5;
  display: flex;
  align-items: center;
  gap: 0.5rem;
  width: max-content;
  max-width: min(18rem, 80vw);
  padding: 0.55rem 0.6rem 0.55rem 0.85rem;
  border-radius: 0.75rem;
  background: #f59e0b;
  color: #1f1300;
  font-size: 0.95rem;
  line-height: 1.35;
  box-shadow: 0 6px 18px rgba(0, 0, 0, 0.25);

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
