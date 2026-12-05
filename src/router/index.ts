import { createRouter, createWebHistory, type RouteRecordRaw } from 'vue-router'
import { useAuthStore } from '@/stores/auth'
import { useAttentionStore } from '@/stores/attention'
import { useAdminStore } from '@/stores/admin'
import { useRemindersStore } from '@/stores/reminders'
import { useNewsStore } from '@/stores/news'

// ════════════════════════════════════════════════════════════════════
//  ชั้นสิทธิ์ของหน้า (ตรงกับ backend):
//    meta.public      ไม่ต้องล็อกอิน
//    (ไม่มี meta)      ล็อกอินแล้วพอ — หน้าแพ็กเกจ/รอเปิดใช้งาน
//    meta.needsAccess ต้องมีสิทธิ์ใช้งาน (ไม่มี → พาไปหน้าแพ็กเกจ)
//    meta.admin       หลังบ้าน
// ════════════════════════════════════════════════════════════════════

declare module 'vue-router' {
  interface RouteMeta {
    public?: boolean
    needsAccess?: boolean
    admin?: boolean
    title?: string
    icon?: string
  }
}

const routes: RouteRecordRaw[] = [
  { path: '/login', name: 'login', component: () => import('@/views/auth/LoginView.vue'), meta: { public: true, title: 'เข้าสู่ระบบ' } },
  { path: '/register', name: 'register', component: () => import('@/views/auth/RegisterView.vue'), meta: { public: true, title: 'สมัครใช้งาน' } },
  { path: '/oauth/callback', name: 'oauth-callback', component: () => import('@/views/auth/OAuthCallbackView.vue'), meta: { public: true } },
  { path: '/privacy', name: 'privacy', component: () => import('@/views/legal/PrivacyView.vue'), meta: { public: true, title: 'นโยบายความเป็นส่วนตัว' } },
  { path: '/data-deletion', name: 'data-deletion', component: () => import('@/views/legal/DataDeletionView.vue'), meta: { public: true, title: 'การลบข้อมูล' } },

  // ล็อกอินแล้วพอ (ยังไม่ต้องจ่าย)
  { path: '/subscription', name: 'subscription', component: () => import('@/views/SubscriptionView.vue'), meta: { title: 'แพ็กเกจของฉัน' } },

  {
    path: '/',
    component: () => import('@/layout/AppLayout.vue'),
    children: [
      { path: '', name: 'home', component: () => import('@/views/HomeView.vue'), meta: { needsAccess: true, title: 'หน้าแรก' } },
      { path: 'profile', name: 'profile', component: () => import('@/views/ProfileView.vue'), meta: { needsAccess: true, title: 'บัญชี & การแจ้งเตือน' } },
      { path: 'crabs', name: 'crabs', component: () => import('@/views/CrabsView.vue'), meta: { needsAccess: true, title: 'กล่องปู' } },
      { path: 'water', name: 'water', component: () => import('@/views/WaterView.vue'), meta: { needsAccess: true, title: 'น้ำ' } },
      { path: 'feed', name: 'feed', component: () => import('@/views/FeedView.vue'), meta: { needsAccess: true, title: 'อาหารปู' } },
      { path: 'reminders', name: 'reminders', component: () => import('@/views/RemindersView.vue'), meta: { needsAccess: true, title: 'แจ้งเตือน' } },
      { path: 'ledger', name: 'ledger', component: () => import('@/views/LedgerView.vue'), meta: { needsAccess: true, title: 'บัญชี' } },
      { path: 'history', name: 'history', component: () => import('@/views/HistoryView.vue'), meta: { needsAccess: true, title: 'ประวัติปู' } },
      { path: 'village', name: 'village', component: () => import('@/views/VillageView.vue'), meta: { needsAccess: true, title: 'หมู่บ้านฟาร์ม' } },
      { path: 'village/farm/:systemId(\\d+)', name: 'village-farm', component: () => import('@/views/VillageFarmView.vue'), meta: { needsAccess: true, title: 'หมู่บ้านฟาร์ม' } },
      { path: 'learn', name: 'learn', component: () => import('@/views/LearnView.vue'), meta: { needsAccess: true, title: 'ศูนย์การเรียนรู้' } },
      { path: 'learn/:key([a-z0-9-]+)', name: 'learn-article', component: () => import('@/views/LearnArticleView.vue'), meta: { needsAccess: true, title: 'ศูนย์การเรียนรู้' } },
      { path: 'community', name: 'community', component: () => import('@/views/CommunityView.vue'), meta: { needsAccess: true, title: 'ไอเดีย & แจ้งปัญหา' } },

      { path: 'admin', name: 'admin', component: () => import('@/views/admin/AdminOverviewView.vue'), meta: { admin: true, title: 'หลังบ้าน' } },
      { path: 'admin/users', name: 'admin-users', component: () => import('@/views/admin/AdminUsersView.vue'), meta: { admin: true, title: 'ผู้ใช้ & สิทธิ์' } },
      { path: 'admin/slips', name: 'admin-slips', component: () => import('@/views/admin/AdminSlipsView.vue'), meta: { admin: true, title: 'สลิปรอตรวจ' } },
      { path: 'admin/bugs', name: 'admin-bugs', component: () => import('@/views/admin/AdminBugsView.vue'), meta: { admin: true, title: 'แจ้งปัญหา' } },
      { path: 'admin/ideas', name: 'admin-ideas', component: () => import('@/views/admin/AdminIdeasView.vue'), meta: { admin: true, title: 'ไอเดีย' } },
      { path: 'admin/news', name: 'admin-news', component: () => import('@/views/admin/AdminNewsView.vue'), meta: { admin: true, title: 'ประกาศ' } },
      { path: 'admin/learn', name: 'admin-learn', component: () => import('@/views/admin/AdminLearnView.vue'), meta: { admin: true, title: 'คลิป & บทความ' } },
      { path: 'admin/plans', name: 'admin-plans', component: () => import('@/views/admin/AdminPlansView.vue'), meta: { admin: true, title: 'แพ็กเกจ & ราคา' } },
      { path: 'admin/settings', name: 'admin-settings', component: () => import('@/views/admin/AdminSettingsView.vue'), meta: { admin: true, title: 'ตั้งค่าร้าน' } },
    ],
  },
  { path: '/:pathMatch(.*)*', redirect: '/' },
]

const router = createRouter({
  history: createWebHistory(),
  routes,
  // หน้าเดิมเปลี่ยนแค่ query (เช่น ล้าง ?action= หลังทำแล้ว / สลับแท็บ ?tab=) = ไม่เด้งขึ้นบนสุด
  // (เจอในเทส: /crabs?action=feed เลื่อนไปแถบให้อาหารแล้ว router.replace({query:{}}) ดึงกลับขึ้นบนสุด)
  scrollBehavior: (to, from, saved) => saved ?? (to.path === from.path ? false : { top: 0 }),
})

router.beforeEach(async (to) => {
  const auth = useAuthStore()
  await auth.init()

  if (to.meta.public) {
    // ล็อกอินอยู่แล้วเปิดหน้าเข้าสู่ระบบ → พาเข้าแอปเลย
    if (auth.isLoggedIn && (to.name === 'login' || to.name === 'register')) {
      return auth.canUseApp ? { name: 'home' } : { name: 'subscription' }
    }
    return true
  }
  if (!auth.isLoggedIn) return { name: 'login', query: to.fullPath !== '/' ? { next: to.fullPath } : {} }
  if (to.meta.admin && !auth.isAdmin) return { name: 'home' }
  if (to.meta.needsAccess && !auth.canUseApp) return { name: 'subscription' }
  return true
})

// โหลดป้าย ⚠ ใหม่ทุกครั้งที่เปลี่ยนหน้า (เบาๆ — 1 request, ไม่ซ้อนกัน)
router.afterEach((to) => {
  const auth = useAuthStore()
  document.title = to.meta.title ? `${to.meta.title} · ทองหลางฟาร์ม` : 'ทองหลางฟาร์ม'
  if (!auth.isLoggedIn || !auth.canUseApp) return
  useAttentionStore().load()
  // ป๊อปอัปงานด่วน: เช็คทุกครั้งที่เปลี่ยนหน้า (เด้งซ้ำเมื่อครบ 1 ชม.)
  void useRemindersStore().onNavigate()
  // ประกาศ: โหลดใหม่ถ้าเกิน 10 นาที (ประกาศต้องรู้ที่ออกระหว่างเปิดแอปค้างไว้ก็เด้ง)
  void useNewsStore().load()
  if (auth.isAdmin) useAdminStore().refreshCounts()
})

export default router
