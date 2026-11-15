<script setup lang="ts">
import { computed } from 'vue'
import { useAuthStore } from '@/stores/auth'
import { useAttentionStore } from '@/stores/attention'
import { useAdminStore } from '@/stores/admin'
import { useRemindersStore } from '@/stores/reminders'
import { fmtDayShort } from '@/lib/date'
import { api } from '@/api'
import { realSignupUrl } from '@/lib/demo'
import AppMenuItem from './AppMenuItem.vue'
import { MENU, type BadgeKey } from './menu'

const auth = useAuthStore()
const attention = useAttentionStore()
const admin = useAdminStore()
const reminders = useRemindersStore()

/** เดโม: ปุ่มไปสมัครระบบตัวจริง (ตั้ง VITE_APP_URL ตอน build เดโม) */
const signupUrl = api.isDemo ? realSignupUrl : null
const groups = computed(() => MENU.filter((g) => !g.adminOnly || auth.isAdmin))
const badgeOf = (key?: BadgeKey) =>
  key === 'pendingSlips'
    ? admin.pendingSlips
    : key === 'tasksDue'
      ? reminders.dueCount
      : key === 'unreadBugs'
        ? admin.unreadBugs
        : key === 'pendingIdeas'
          ? admin.pendingIdeas
          : 0

// แถบสถานะแพ็กเกจเล็กๆ บนสุดของเมนู — ลูกค้ารู้ตลอดว่าเหลือกี่วัน
const planLine = computed(() => {
  const a = auth.access
  if (!a || a.reason === 'ADMIN') return null
  if (a.lifetime) return { text: `${a.planName ?? 'แพ็กเกจ'} · ใช้ได้ตลอด`, warn: false }
  if (a.reason === 'GRACE') return { text: `หมดอายุแล้ว ต่ออายุก่อน ${fmtDayShort(a.graceUntil)}`, warn: true }
  if (a.daysLeft != null) return { text: `${a.planName ?? 'แพ็กเกจ'} · เหลือ ${a.daysLeft} วัน`, warn: a.daysLeft <= 7 }
  return null
})
</script>

<template>
  <ul class="layout-menu">
    <li v-if="planLine" class="fd-plan-line" :class="{ 'is-warn': planLine.warn }">
      <router-link to="/subscription">
        <i class="pi" :class="planLine.warn ? 'pi-exclamation-triangle' : 'pi-verified'" />
        <span>{{ planLine.text }}</span>
      </router-link>
    </li>
    <li v-if="signupUrl" class="fd-demo-cta">
      <a :href="signupUrl" target="_blank" rel="noopener"><span aria-hidden="true">🦀</span> สมัครใช้กับฟาร์มของคุณ <i class="pi pi-external-link" /></a>
    </li>
    <li v-for="g in groups" :key="g.label" class="layout-root-menuitem">
      <div class="layout-menuitem-root-text">{{ g.label }}</div>
      <ul class="layout-submenu">
        <AppMenuItem
          v-for="item in g.items"
          :key="item.name"
          :item="item"
          :badge="badgeOf(item.badgeKey)"
          :attention="attention.forMenu(item.name).length > 0"
        />
      </ul>
    </li>
  </ul>
</template>

<style scoped lang="scss">
.fd-demo-cta a {
  display: flex;
  align-items: center;
  gap: 0.5rem;
  margin-bottom: 0.25rem;
  padding: 0.6rem 0.9rem;
  border-radius: var(--content-border-radius);
  background: var(--p-primary-color);
  color: var(--p-primary-contrast-color);
  font-weight: 600;
}
.fd-plan-line {
  margin: 0.75rem 0 0.25rem;

  a {
    display: flex;
    align-items: center;
    gap: 0.5rem;
    padding: 0.6rem 0.9rem;
    border-radius: var(--content-border-radius);
    background: var(--p-primary-50);
    color: var(--p-primary-700);
    font-size: 0.95rem;
  }

  &.is-warn a {
    background: #fef3c7;
    color: #92400e;
  }
}

/* ⚠️ Vue scoped: :global(x) แทนที่ "ทั้ง selector" ด้วย x → ต้องใส่ทั้งก้อนไว้ในวงเล็บ */
:global(.app-dark .fd-plan-line a) {
  background: color-mix(in srgb, var(--p-primary-500) 18%, transparent);
  color: var(--p-primary-200);
}
:global(.app-dark .fd-plan-line.is-warn a) {
  background: rgba(245, 158, 11, 0.18);
  color: #fcd34d;
}
</style>
