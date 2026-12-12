<script setup lang="ts">
import { useAppTheme } from '@/lib/theme'

// กรอบหน้าของหน้าที่ยังไม่ได้เข้าแอป (เข้าสู่ระบบ / สมัคร / รอเปิดใช้งาน / กฎหมาย)
defineProps<{ wide?: boolean }>()
const theme = useAppTheme()
</script>

<template>
  <div class="fd-auth">
    <button
      type="button"
      class="fd-auth-mode"
      :aria-label="theme.isDark.value ? 'เปลี่ยนเป็นธีมสว่าง' : 'เปลี่ยนเป็นธีมมืด'"
      @click="theme.toggleMode()"
    >
      <i class="pi" :class="theme.isDark.value ? 'pi-sun' : 'pi-moon'" />
    </button>
    <div class="fd-auth-card" :class="{ 'is-wide': wide }">
      <div class="text-center mb-6">
        <div class="fd-auth-logo" aria-hidden="true">🦀</div>
        <h1 class="text-2xl font-semibold m-0">ทองหลางฟาร์ม</h1>
        <p class="text-muted-color mt-1 mb-0">เลี้ยงปูง่าย ไม่ลืมงาน รู้กำไรทุกล็อต</p>
      </div>
      <slot />
    </div>
    <div class="fd-auth-foot">
      <router-link to="/privacy">นโยบายความเป็นส่วนตัว</router-link>
      <span>·</span>
      <router-link to="/data-deletion">การลบข้อมูล</router-link>
    </div>
  </div>
</template>

<style scoped lang="scss">
.fd-auth {
  min-height: 100vh;
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  padding: 2rem 1rem;
  background: var(--fd-bar);
}

.fd-auth-mode {
  position: fixed;
  top: 1rem;
  right: 1rem;
  width: 2.75rem;
  height: 2.75rem;
  border-radius: 999px;
  border: 0;
  background: var(--fd-on-bar-soft);
  color: var(--fd-on-bar);
  cursor: pointer;
  font-size: 1.15rem;
}

.fd-auth-card {
  width: 100%;
  max-width: 26rem;
  background: var(--surface-card);
  border-radius: 1.25rem;
  padding: 2rem 1.5rem;
  box-shadow: 0 18px 50px rgba(0, 0, 0, 0.3);

  &.is-wide {
    max-width: 52rem;
  }
}

.fd-auth-logo {
  font-size: 3.25rem;
  line-height: 1;
  margin-bottom: 0.5rem;
}

.fd-auth-foot {
  margin-top: 1.25rem;
  display: flex;
  gap: 0.5rem;
  color: var(--fd-on-bar-muted);
  font-size: 0.9rem;

  a {
    color: inherit;
    text-decoration: underline;
  }
}
</style>
