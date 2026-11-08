import { computed, reactive, readonly } from 'vue'

// สถานะ layout แบบ Sakai (ยกมาจาก vue-quest-web) — เมนู static บนจอใหญ่ / overlay บนมือถือ
const layoutConfig = reactive({ menuMode: 'static' as 'static' | 'overlay' })

const layoutState = reactive({
  staticMenuDesktopInactive: false,
  overlayMenuActive: false,
  staticMenuMobileActive: false,
  activeMenuItem: null as string | null,
})

export function useLayout() {
  const setActiveMenuItem = (item: string | { value: string } | null) => {
    layoutState.activeMenuItem = typeof item === 'object' && item ? item.value : item
  }

  const onMenuToggle = () => {
    if (layoutConfig.menuMode === 'overlay') layoutState.overlayMenuActive = !layoutState.overlayMenuActive
    if (window.innerWidth > 991) layoutState.staticMenuDesktopInactive = !layoutState.staticMenuDesktopInactive
    else layoutState.staticMenuMobileActive = !layoutState.staticMenuMobileActive
  }

  const resetMenu = () => {
    layoutState.overlayMenuActive = false
    layoutState.staticMenuMobileActive = false
  }

  const isSidebarActive = computed(() => layoutState.overlayMenuActive || layoutState.staticMenuMobileActive)

  return {
    layoutConfig: readonly(layoutConfig),
    layoutState: readonly(layoutState),
    onMenuToggle,
    isSidebarActive,
    setActiveMenuItem,
    resetMenu,
  }
}
