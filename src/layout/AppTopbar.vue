<script setup lang="ts">
import { computed, ref } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { isDemo } from '@/api'
import { useAuthStore } from '@/stores/auth'
import { useAttentionStore } from '@/stores/attention'
import { useFarmStore } from '@/stores/farm'
import { useRemindersStore } from '@/stores/reminders'
import { useNewsStore } from '@/stores/news'
import { openBugReport } from '@/lib/community'
import { finishTour } from '@/lib/tour'
import { useVillageStore } from '@/stores/village'
import { useTipsStore } from '@/stores/tips'
import SystemSwitcher from '@/components/farm/SystemSwitcher.vue'
import { useAppTheme } from '@/lib/theme'
import { THEME_FAMILIES } from '@/theme/families'
import { useLayout } from './composables/layout'

const { onMenuToggle } = useLayout()
const auth = useAuthStore()
const attention = useAttentionStore()
const router = useRouter()
const route = useRoute()
const news = useNewsStore()
const village = useVillageStore()
const tips = useTipsStore()
const theme = useAppTheme()
const farm = useFarmStore()
const reminders = useRemindersStore()

const profileAttention = computed(() => attention.forMenu('profile').length > 0)
const initial = computed(() => (auth.displayName || '?').trim().charAt(0).toUpperCase())

const popover = ref<{ toggle: (e: Event) => void; hide: () => void } | null>(null)
const togglePopover = (e: Event) => popover.value?.toggle(e)

/** แจ้งปัญหาหน้านี้ — จำหน้าที่อยู่ตอนกด (ทีมงานจะได้รู้ว่าเกิดที่ไหน) */
function reportBug() {
  popover.value?.hide()
  openBugReport({ path: route.fullPath, title: (route.meta.title as string) ?? null })
}

function go(path: string) {
  popover.value?.hide()
  router.push(path)
}

async function logout() {
  popover.value?.hide()
  await auth.logout()
  attention.clear()
  farm.clear()
  reminders.clear()
  news.clear()
  village.clear()
  tips.clear()
  finishTour(false)
  router.replace('/login')
}
</script>

<template>
  <div class="layout-topbar">
    <div class="layout-topbar-logo-container">
      <button class="layout-menu-button layout-topbar-action fd-on-bar" aria-label="เปิดเมนู" @click="onMenuToggle">
        <i class="pi pi-bars" />
      </button>
      <router-link to="/" class="layout-topbar-logo fd-on-bar fd-brand">
        <span aria-hidden="true">🦀</span>
        <span class="font-semibold" :class="{ 'fd-brand-text': farm.current }">ทองหลางฟาร์ม</span>
      </router-link>
      <Tag v-if="isDemo" value="เดโม" severity="warn" class="ml-2" />
    </div>

    <div class="layout-topbar-actions items-center">
      <SystemSwitcher data-tour="system-switcher" />
      <!-- กระดิ่ง: งานที่ถึงเวลาแล้ว (แดง = มีงานด่วน) -->
      <button
        v-if="auth.canUseApp"
        type="button"
        class="layout-topbar-action fd-on-bar fd-bell"
        data-tour="bell"
        :aria-label="reminders.dueCount ? `แจ้งเตือน ${reminders.dueCount} เรื่อง` : 'แจ้งเตือน'"
        @click="router.push({ name: 'reminders' })"
      >
        <i class="pi pi-bell" />
        <!-- ⚠️ ห้ามใช้ <span>: Sakai ซ่อน span ในปุ่มแถบบน (.layout-topbar-action span { display: none }) -->
        <b v-if="reminders.dueCount" class="fd-bell-badge" :class="{ 'is-urgent': reminders.urgent.length }">{{ reminders.dueCount }}</b>
      </button>
      <button
        type="button"
        class="layout-topbar-action fd-on-bar fd-theme-toggle"
        :aria-label="theme.isDark.value ? 'เปลี่ยนเป็นธีมสว่าง' : 'เปลี่ยนเป็นธีมมืด'"
        @click="theme.toggleMode()"
      >
        <i class="pi" :class="theme.isDark.value ? 'pi-sun' : 'pi-moon'" />
      </button>

      <button type="button" class="fd-avatar-btn" aria-label="เมนูบัญชี" data-tour="profile" @click="togglePopover">
        <img v-if="auth.me?.avatarUrl" :src="auth.me.avatarUrl" alt="" referrerpolicy="no-referrer" />
        <span v-else>{{ initial }}</span>
        <i v-if="profileAttention" class="pi pi-exclamation-triangle fd-attention-dot" />
      </button>

      <Popover ref="popover">
        <div class="fd-profile-menu">
          <div class="px-2 pb-2">
            <div class="font-semibold text-lg">{{ auth.displayName }}</div>
            <div v-if="!auth.me?.emailIsPlaceholder" class="text-sm text-muted-color">{{ auth.me?.email }}</div>
          </div>

          <button class="fd-menu-row" @click="go('/profile')">
            <i class="pi pi-user" />
            <span>บัญชี & การแจ้งเตือน</span>
            <i v-if="profileAttention" class="pi pi-exclamation-triangle fd-menu-attention" />
          </button>
          <button v-if="!auth.isAdmin" class="fd-menu-row" @click="go('/subscription')">
            <i class="pi pi-verified" />
            <span>แพ็กเกจของฉัน</span>
          </button>
          <button v-if="auth.canUseApp" class="fd-menu-row" @click="go('/learn')">
            <i class="pi pi-graduation-cap" />
            <span>ศูนย์การเรียนรู้</span>
          </button>
          <button v-if="auth.canUseApp" class="fd-menu-row fd-report-bug" @click="reportBug">
            <i class="pi pi-exclamation-circle" />
            <span>แจ้งปัญหาหน้านี้</span>
          </button>

          <div class="px-2 pt-3 pb-1 text-sm text-muted-color">ธีม</div>
          <div class="fd-theme-grid">
            <button
              v-for="f in THEME_FAMILIES"
              :key="f.value"
              class="fd-theme-chip"
              :class="{ 'is-active': theme.family.value === f.value }"
              :style="{ '--chip': f.swatch }"
              @click="theme.setFamily(f.value)"
            >
              <span aria-hidden="true">{{ f.emoji }}</span>
              <span>{{ f.label }}</span>
            </button>
          </div>

          <button class="fd-menu-row mt-2 text-red-500" @click="logout">
            <i class="pi pi-sign-out" />
            <span>ออกจากระบบ</span>
          </button>
        </div>
      </Popover>
    </div>
  </div>
</template>

<style scoped lang="scss">
.fd-on-bar {
  color: var(--fd-on-bar) !important;
}
.fd-brand {
  white-space: nowrap;
}
/* มือถือแคบ + มีตัวเลือกระบบปู → เหลือแค่รูปปู ประหยัดที่ */
@media (max-width: 576px) {
  .fd-brand-text {
    display: none;
  }
  /* มือถือ: ที่น้อย → ธีมมืด/สว่างอยู่ในเมนูบัญชีแล้ว เหลือกระดิ่งไว้ */
  .fd-theme-toggle {
    display: none !important;
  }
}
.fd-bell {
  position: relative;
}
.fd-bell-badge {
  position: absolute;
  top: 0.1rem;
  right: 0.05rem;
  min-width: 1.35rem;
  height: 1.35rem;
  padding: 0 0.3rem;
  border-radius: 999px;
  background: #f59e0b;
  color: #1f1300;
  font-size: 0.8rem;
  font-weight: 700;
  line-height: 1.35rem;
  text-align: center;
  box-shadow: 0 0 0 2px var(--fd-bar);

  &.is-urgent {
    background: #ef4444;
    color: #fff;
  }
}
/* มือถือ: ชื่อระบบต้องอยู่บรรทัดเดียว */
@media (max-width: 991px) {
  .layout-topbar {
    padding: 0 0.75rem;
  }
  .fd-brand {
    font-size: 1.15rem !important;
    gap: 0.35rem !important;
  }
  .layout-topbar .layout-topbar-actions {
    gap: 0.4rem;
  }
}
.layout-topbar .layout-topbar-action.fd-on-bar:hover {
  background-color: var(--fd-on-bar-soft);
}

.fd-avatar-btn {
  position: relative;
  width: 2.75rem;
  height: 2.75rem;
  border-radius: 999px;
  border: 2px solid var(--fd-on-bar-line);
  background: var(--fd-on-bar-soft);
  color: var(--fd-on-bar);
  font-weight: 600;
  font-size: 1.1rem;
  cursor: pointer;
  padding: 0;
  overflow: visible;

  img {
    width: 100%;
    height: 100%;
    border-radius: 999px;
    object-fit: cover;
  }
}

.fd-profile-menu {
  min-width: 17rem;
  display: flex;
  flex-direction: column;
}

.fd-menu-row {
  display: flex;
  align-items: center;
  gap: 0.75rem;
  width: 100%;
  min-height: 2.75rem;
  padding: 0.5rem;
  border: 0;
  background: transparent;
  color: inherit;
  font: inherit;
  font-size: 1.05rem;
  text-align: left;
  border-radius: var(--content-border-radius);
  cursor: pointer;

  &:hover {
    background: var(--surface-hover);
  }
}

.fd-theme-grid {
  display: grid;
  grid-template-columns: repeat(2, 1fr);
  gap: 0.4rem;
  padding: 0 0.25rem;
}

.fd-theme-chip {
  display: flex;
  align-items: center;
  gap: 0.4rem;
  min-height: 2.5rem;
  padding: 0.35rem 0.6rem;
  border-radius: 0.6rem;
  border: 2px solid var(--surface-border);
  background: transparent;
  color: inherit;
  font: inherit;
  cursor: pointer;

  &.is-active {
    border-color: var(--chip);
    background: color-mix(in srgb, var(--chip) 14%, transparent);
    font-weight: 600;
  }
}
</style>
