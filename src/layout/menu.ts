// ════════════════════════════════════════════════════════════════════
//  เมนูทั้งแอป (จาก 20+ เมนูใน v1 เหลือ 10 — docs/v2-plan.md ข้อ 3) · หลังบ้าน 9 เมนู
//  name = ชื่อ route (ใช้จับคู่กับป้าย ⚠ จาก /api/attention ที่ส่ง menu มาเป็นชื่อ route)
//  กลุ่มไม่มีย่อ-ขยาย (ฟีดแบ็คข้อ 4.1) — ทุกเมนูมองเห็นตลอด
// ════════════════════════════════════════════════════════════════════

export type BadgeKey = 'pendingSlips' | 'tasksDue' | 'unreadBugs' | 'pendingIdeas'

export interface MenuItem {
  label: string
  icon: string
  to: string
  name: string
  /** ตัวเลขแดงข้างเมนู (สลิปรอตรวจ / งานที่ถึงเวลา) — คำนวณใน AppMenu */
  badgeKey?: BadgeKey
}

export interface MenuGroup {
  label: string
  items: MenuItem[]
  adminOnly?: boolean
}

export const MENU: MenuGroup[] = [
  {
    label: 'ฟาร์มของฉัน',
    items: [
      { label: 'หน้าแรก', icon: 'pi pi-fw pi-home', to: '/', name: 'home' },
      { label: 'กล่องปู', icon: 'pi pi-fw pi-th-large', to: '/crabs', name: 'crabs' },
      { label: 'น้ำ', icon: 'pi pi-fw pi-wave-pulse', to: '/water', name: 'water' },
      { label: 'อาหารปู', icon: 'pi pi-fw pi-shopping-bag', to: '/feed', name: 'feed' },
      { label: 'แจ้งเตือน', icon: 'pi pi-fw pi-bell', to: '/reminders', name: 'reminders', badgeKey: 'tasksDue' },
    ],
  },
  {
    label: 'เงิน',
    items: [{ label: 'บัญชี', icon: 'pi pi-fw pi-wallet', to: '/ledger', name: 'ledger' }],
  },
  {
    label: 'อื่นๆ',
    items: [
      { label: 'ประวัติปู', icon: 'pi pi-fw pi-history', to: '/history', name: 'history' },
      { label: 'หมู่บ้านฟาร์ม', icon: 'pi pi-fw pi-map', to: '/village', name: 'village' },
      { label: 'ศูนย์การเรียนรู้', icon: 'pi pi-fw pi-graduation-cap', to: '/learn', name: 'learn' },
      { label: 'ไอเดีย & แจ้งปัญหา', icon: 'pi pi-fw pi-lightbulb', to: '/community', name: 'community' },
    ],
  },
  {
    label: 'หลังบ้าน',
    adminOnly: true,
    items: [
      { label: 'ภาพรวม', icon: 'pi pi-fw pi-chart-bar', to: '/admin', name: 'admin' },
      { label: 'ผู้ใช้ & สิทธิ์', icon: 'pi pi-fw pi-users', to: '/admin/users', name: 'admin-users' },
      { label: 'สลิปรอตรวจ', icon: 'pi pi-fw pi-receipt', to: '/admin/slips', name: 'admin-slips', badgeKey: 'pendingSlips' },
      { label: 'แจ้งปัญหา', icon: 'pi pi-fw pi-exclamation-circle', to: '/admin/bugs', name: 'admin-bugs', badgeKey: 'unreadBugs' },
      { label: 'ไอเดีย', icon: 'pi pi-fw pi-lightbulb', to: '/admin/ideas', name: 'admin-ideas', badgeKey: 'pendingIdeas' },
      { label: 'ประกาศ', icon: 'pi pi-fw pi-megaphone', to: '/admin/news', name: 'admin-news' },
      { label: 'คลิป & บทความ', icon: 'pi pi-fw pi-video', to: '/admin/learn', name: 'admin-learn' },
      { label: 'แพ็กเกจ & ราคา', icon: 'pi pi-fw pi-ticket', to: '/admin/plans', name: 'admin-plans' },
      { label: 'ตั้งค่าร้าน', icon: 'pi pi-fw pi-cog', to: '/admin/settings', name: 'admin-settings' },
    ],
  },
]
