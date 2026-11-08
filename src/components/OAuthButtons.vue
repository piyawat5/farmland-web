<script setup lang="ts">
import { computed, onMounted, ref } from 'vue'
import { api, type SocialProvider } from '@/api'

// ปุ่มล็อกอินด้วยบัญชีโซเชียล — ลูกค้ารอบนี้มาจาก Facebook เยอะ (ข้อ 5.2) จึงวาง Facebook ไว้บนสุด
// โชว์เฉพาะตัวที่ backend ตั้งค่าแล้ว (กดแล้วต้องใช้ได้จริง)
const ALL: { key: SocialProvider; label: string; icon: string; cls: string }[] = [
  { key: 'facebook', label: 'เข้าด้วย Facebook', icon: 'pi pi-facebook', cls: 'is-facebook' },
  { key: 'google', label: 'เข้าด้วย Google', icon: 'pi pi-google', cls: 'is-google' },
  { key: 'line', label: 'เข้าด้วย LINE', icon: '', cls: 'is-line' },
]

defineProps<{ dividerText: string }>()

const enabled = ref<SocialProvider[]>([])
onMounted(async () => {
  enabled.value = await api.auth.providers().catch(() => [])
})
const shown = computed(() => ALL.filter((p) => enabled.value.includes(p.key)))

function start(p: SocialProvider) {
  const url = api.auth.oauthStartUrl(p)
  if (url) window.location.href = url
}
</script>

<template>
  <template v-if="shown.length">
    <div class="flex flex-col gap-3">
      <button v-for="p in shown" :key="p.key" type="button" class="fd-oauth" :class="p.cls" @click="start(p.key)">
        <i v-if="p.icon" :class="p.icon" />
        <span v-else class="fd-line-mark">LINE</span>
        <span>{{ p.label }}</span>
      </button>
    </div>
    <Divider align="center" class="my-5"><span class="text-muted-color">{{ dividerText }}</span></Divider>
  </template>
</template>

<style scoped lang="scss">
.fd-oauth {
  display: flex;
  align-items: center;
  justify-content: center;
  gap: 0.75rem;
  min-height: 3rem;
  border-radius: 0.75rem;
  border: 1px solid transparent;
  font: inherit;
  font-size: 1.05rem;
  font-weight: 500;
  cursor: pointer;

  i {
    font-size: 1.25rem;
  }

  &.is-facebook {
    background: #1877f2;
    color: #fff;
  }
  &.is-google {
    background: #fff;
    color: #1f2937;
    border-color: #d1d5db;
  }
  &.is-line {
    background: #06c755;
    color: #fff;
  }
}

.fd-line-mark {
  font-size: 0.75rem;
  font-weight: 800;
  background: #fff;
  color: #06c755;
  border-radius: 0.35rem;
  padding: 0.1rem 0.3rem;
}
</style>
