<script setup lang="ts">
import { computed, onBeforeUnmount, watch } from 'vue'
import ThemeDecor from '@/components/ThemeDecor.vue'
import SubscriptionBanner from '@/components/SubscriptionBanner.vue'
import { useLayout } from './composables/layout'
import AppSidebar from './AppSidebar.vue'
import AppTopbar from './AppTopbar.vue'

// โครงหน้าแบบ Sakai/Quest: topbar + sidebar การ์ดลอยด้านซ้าย + เนื้อหา
const { layoutConfig, layoutState, isSidebarActive, resetMenu } = useLayout()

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
