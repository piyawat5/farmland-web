<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, watch } from 'vue'
import ThemeDecor from '@/components/ThemeDecor.vue'
import SubscriptionBanner from '@/components/SubscriptionBanner.vue'
import SystemDialog from '@/components/farm/SystemDialog.vue'
import UrgentPopup from '@/components/reminders/UrgentPopup.vue'
import MustReadPopup from '@/components/community/MustReadPopup.vue'
import DeathPopup from '@/components/learn/DeathPopup.vue'
import BugReportDialog from '@/components/community/BugReportDialog.vue'
import TourOverlay from '@/components/TourOverlay.vue'
import { api } from '@/api'
import { useNewsStore } from '@/stores/news'
import { useAttentionStore } from '@/stores/attention'
import { useRemindersStore } from '@/stores/reminders'
import { useAuthStore } from '@/stores/auth'
import { useFarmStore } from '@/stores/farm'
import { useLayout } from './composables/layout'
import AppSidebar from './AppSidebar.vue'
import AppTopbar from './AppTopbar.vue'

// โครงหน้าแบบ Sakai/Quest: topbar + sidebar การ์ดลอยด้านซ้าย + เนื้อหา
const { layoutConfig, layoutState, isSidebarActive, resetMenu } = useLayout()
const farm = useFarmStore()
const auth = useAuthStore()

const reminders = useRemindersStore()
const news = useNewsStore()

// ตัวเลือกระบบปูบนแถบบนต้องมีข้อมูลทุกหน้า (ไม่ใช่แค่หน้ากล่องปู)
// งานแจ้งเตือน: โหลด + เช็คป๊อปอัปด่วนทุก 1 นาที ตลอดที่เปิดแอป
onMounted(() => {
  if (!auth.canUseApp) return
  farm.ensureLoaded().catch(() => undefined)
  // ประกาศ "ต้องรู้" โหลดก่อน → ถ้ามี ป๊อปอัปงานด่วนรอให้กดรับทราบก่อน (ไม่ซ้อน 2 หน้าต่าง)
  void news.load(true).finally(() => reminders.start())
})
onBeforeUnmount(() => reminders.stop())
// หมู่บ้าน (P9): มีคนขอเข้าชม / จดหมายใหม่ ระหว่างสายเปิดอยู่ → ⚠ ที่เมนูขึ้นทันที (ไม่ต้องรอเปลี่ยนหน้า)
const attention = useAttentionStore()
const offInbox = api.village.live?.onInbox(() => void attention.load())
onBeforeUnmount(() => offInbox?.())
const systemDialogOpen = computed({
  get: () => farm.systemDialog.open,
  set: (v: boolean) => (farm.systemDialog = { ...farm.systemDialog, open: v }),
})

const containerClass = computed(() => ({
  'layout-overlay': layoutConfig.menuMode === 'overlay',
  'layout-static': layoutConfig.menuMode === 'static',
  'layout-static-inactive': layoutState.staticMenuDesktopInactive && layoutConfig.menuMode === 'static',
  'layout-overlay-active': layoutState.overlayMenuActive,
  'layout-mobile-active': layoutState.staticMenuMobileActive,
}))

// มือถือ: แตะนอกเมนู = ปิดเมนู
function onOutsideClick(event: MouseEvent) {
  const sidebar = document.querySelector('.layout-sidebar')
  const button = document.querySelector('.layout-menu-button')
  const t = event.target as Node
  if (!sidebar?.contains(t) && !button?.contains(t)) resetMenu()
}

watch(isSidebarActive, (open) => {
  if (open) document.addEventListener('click', onOutsideClick)
  else document.removeEventListener('click', onOutsideClick)
})
onBeforeUnmount(() => document.removeEventListener('click', onOutsideClick))
</script>

<template>
  <div class="layout-wrapper" :class="containerClass">
    <AppTopbar />
    <AppSidebar />
    <ThemeDecor />
    <div class="layout-main-container fd-main">
      <div class="layout-main">
        <SubscriptionBanner />
        <router-view />
      </div>
      <div class="py-6" />
    </div>
    <div class="layout-mask animate-fadein" />
  </div>
  <SystemDialog v-model:visible="systemDialogOpen" :edit="farm.systemDialog.edit" />
  <MustReadPopup />
  <UrgentPopup />
  <DeathPopup />
  <BugReportDialog />
  <TourOverlay />
</template>

<style scoped>
/* เนื้อหาต้องอยู่เหนือฉากธีม (ThemeDecor z-index 0) */
.fd-main {
  position: relative;
  z-index: 1;
}
.layout-main {
  box-shadow: none;
}
</style>
