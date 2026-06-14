import { createRouter, createWebHistory, type RouteRecordRaw } from 'vue-router'

const routes: RouteRecordRaw[] = [
  {
    path: '/',
    name: 'dashboard',
    component: () => import('@/views/DashboardView.vue'),
    meta: { title: 'แดชบอร์ด', icon: 'mdi-view-dashboard' },
  },
  {
    path: '/tasks',
    name: 'tasks',
    component: () => import('@/views/TasksView.vue'),
    meta: { title: 'งานที่ต้องทำ', icon: 'mdi-bell-ring' },
  },
  {
    path: '/crabs',
    name: 'crabs',
    component: () => import('@/views/CrabsView.vue'),
    meta: { title: 'ปู', icon: 'mdi-fishbowl' },
  },
  {
    path: '/water',
    name: 'water',
    component: () => import('@/views/WaterView.vue'),
    meta: { title: 'น้ำ & ปรุงน้ำ', icon: 'mdi-water' },
  },
  {
    path: '/commerce',
    name: 'commerce',
    component: () => import('@/views/CommerceView.vue'),
    meta: { title: 'คู่ค้า & ซื้อขาย', icon: 'mdi-handshake' },
  },
  {
    path: '/ledger',
    name: 'ledger',
    component: () => import('@/views/LedgerView.vue'),
    meta: { title: 'สมุดบัญชี', icon: 'mdi-cash-multiple' },
  },
]

export const navRoutes = routes

export const router = createRouter({
  history: createWebHistory(),
  routes,
})

router.afterEach((to) => {
  document.title = `${(to.meta.title as string) ?? ''} · ฟาร์มปู`
})

export default router
