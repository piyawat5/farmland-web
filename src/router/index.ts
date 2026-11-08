import { createRouter, createWebHistory, type RouteRecordRaw } from 'vue-router'
import { tokenStore } from '@/lib/token'
import { setAuthExpiredHandler } from '@/lib/api'

// route ที่แสดงในเมนูนำทาง (ต้อง login ทั้งหมด)
const navRoutes: RouteRecordRaw[] = [
  // ── ภาพรวม ──
  {
    path: '/',
    name: 'dashboard',
    component: () => import('@/views/DashboardView.vue'),
    meta: { title: 'แดชบอร์ด', icon: 'mdi-view-dashboard', group: 'overview' },
  },
  {
    path: '/tasks',
    name: 'tasks',
    component: () => import('@/views/TasksView.vue'),
    meta: { title: 'งานที่ต้องทำ', icon: 'mdi-bell-ring', group: 'overview' },
  },
  {
    path: '/calendar',
    name: 'calendar',
    component: () => import('@/views/CalendarView.vue'),
    meta: { title: 'ปฏิทิน', icon: 'mdi-calendar-month', group: 'overview' },
  },
  // ── การเลี้ยงปู ──
  {
    path: '/crabs',
    name: 'crabs',
    component: () => import('@/views/CrabsView.vue'),
    meta: { title: 'ปู', icon: 'mdi-fishbowl', group: 'care' },
  },
  {
    path: '/progress',
    name: 'progress',
    component: () => import('@/views/ProgressView.vue'),
    meta: { title: 'พัฒนาการปู', icon: 'mdi-chart-timeline-variant', group: 'care' },
  },
  {
    path: '/feeding-analysis',
    name: 'feeding-analysis',
    component: () => import('@/views/FeedingAnalysisView.vue'),
    meta: { title: 'วิเคราะห์อาหาร', icon: 'mdi-chart-bar-stacked', group: 'care' },
  },
  {
    path: '/crab-log',
    name: 'crab-log',
    component: () => import('@/views/CrabLogView.vue'),
    meta: { title: 'ประวัติปูทั้งหมด', icon: 'mdi-history', group: 'care' },
  },
  {
    path: '/water',
    name: 'water',
    component: () => import('@/views/WaterView.vue'),
    meta: { title: 'น้ำ & ปรุงน้ำ', icon: 'mdi-water', group: 'care' },
  },
  // ── คลัง & สูตร/ตั้งค่า ──
  {
    path: '/dosing',
    name: 'dosing',
    component: () => import('@/views/DosingView.vue'),
    meta: { title: 'สูตรปรุงน้ำ', icon: 'mdi-beaker-plus', group: 'stock' },
  },
  {
    path: '/substances',
    name: 'substances',
    component: () => import('@/views/SubstancesView.vue'),
    meta: { title: 'คลังสาร & จุลินทรีย์', icon: 'mdi-flask', group: 'stock' },
  },
  {
    path: '/inventory',
    name: 'inventory',
    component: () => import('@/views/InventoryView.vue'),
    meta: { title: 'คลังของ', icon: 'mdi-package-variant-closed', group: 'stock' },
  },
  {
    path: '/reminders',
    name: 'reminders',
    component: () => import('@/views/RemindersView.vue'),
    meta: { title: 'การแจ้งเตือนตามรอบ', icon: 'mdi-bell-cog', group: 'stock' },
  },
  // ── หมู่บ้านฟาร์ม (Phase 23) ──
  {
    path: '/village/my-farm',
    name: 'my-farm',
    component: () => import('@/views/MyFarmView.vue'),
    meta: { title: 'ฟาร์มของฉัน', icon: 'mdi-home-heart', group: 'village' },
  },
  {
    path: '/village',
    name: 'village',
    component: () => import('@/views/FarmVillageView.vue'),
    meta: { title: 'เยี่ยมชมฟาร์ม', icon: 'mdi-map-marker-radius', group: 'village' },
  },
  // ── การเงิน & ซื้อขาย (ล่างสุด) ──
  {
    path: '/commerce',
    name: 'commerce',
    component: () => import('@/views/CommerceView.vue'),
    meta: { title: 'คู่ค้า & ขายปู', icon: 'mdi-handshake', group: 'commerce' },
  },
  {
    path: '/ledger',
    name: 'ledger',
    component: () => import('@/views/LedgerView.vue'),
    meta: { title: 'สมุดบัญชี', icon: 'mdi-cash-multiple', group: 'commerce' },
  },
  {
    path: '/report',
    name: 'report',
    component: () => import('@/views/ReportView.vue'),
    meta: { title: 'รายงาน', icon: 'mdi-file-chart', group: 'commerce' },
  },
]

// route สาธารณะ (ไม่ต้อง login) — login / register / oauth callback
const publicRoutes: RouteRecordRaw[] = [
  {
    path: '/login',
    name: 'login',
    component: () => import('@/views/LoginView.vue'),
    meta: { title: 'เข้าสู่ระบบ', public: true },
  },
  {
    path: '/register',
    name: 'register',
    component: () => import('@/views/RegisterView.vue'),
    meta: { title: 'สมัครสมาชิก', public: true },
  },
  {
    path: '/oauth/callback',
    name: 'oauth-callback',
    component: () => import('@/views/OAuthCallbackView.vue'),
    meta: { title: 'กำลังเข้าสู่ระบบ', public: true },
  },
  // หน้าร้าน public (ข้อ 5) — ลูกค้าแสกน QR ไม่ต้อง login
  {
    path: '/shop/:slug',
    name: 'public-shop',
    component: () => import('@/views/PublicShopView.vue'),
    meta: { title: 'สั่งปู', public: true },
  },
]

// route ที่ต้อง login แต่ "ไม่แสดงในเมนู"
// ⚠️ route ที่มี param ต้องอยู่ตรงนี้เท่านั้น — ถ้าไปอยู่ใน navRoutes เมนูจะขึ้นเป็นรายการที่คลิกแล้วพัง
const hiddenRoutes: RouteRecordRaw[] = [
  {
    path: '/village/farm/:systemId',
    name: 'farm-space',
    component: () => import('@/views/FarmSpaceView.vue'),
    meta: { title: 'เยี่ยมชมฟาร์ม' },
  },
]

export { navRoutes }

export const router = createRouter({
  history: createWebHistory(),
  routes: [...navRoutes, ...publicRoutes, ...hiddenRoutes],
})

// ── guard: ต้อง login ก่อนเข้าหน้าใน app (ข้อ 1.2.5) ──────────────────
router.beforeEach((to) => {
  const isPublic = to.meta.public === true
  const loggedIn = !!tokenStore.access
  if (!isPublic && !loggedIn) {
    return { name: 'login', query: { redirect: to.fullPath } }
  }
  // login แล้วแต่ยังเข้าหน้า login/register → เด้งกลับหน้าแรก
  if (isPublic && loggedIn && (to.name === 'login' || to.name === 'register')) {
    return { path: '/' }
  }
  return true
})

// เมื่อ session หมดอายุ (refresh ใช้ไม่ได้) → เด้งไป login
setAuthExpiredHandler(() => {
  if (router.currentRoute.value.meta.public !== true) {
    router.replace({ name: 'login', query: { redirect: router.currentRoute.value.fullPath } })
  }
})

router.afterEach((to) => {
  document.title = `${(to.meta.title as string) ?? ''} · ฟาร์มปู`
})

export default router
