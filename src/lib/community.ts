import { reactive } from 'vue'
import { isDemo } from '@/api'
import type { BugDevice, BugStatus, IdeaStatus } from '@/api/types'

// ════════════════════════════════════════════════════════════════════
//  ชุมชน (P8) — ป้ายสถานะ + หน้าต่าง "แจ้งปัญหา" ตัวเดียวทั้งแอป (mount ใน AppLayout)
//  เปิดจากเมนูบัญชี "แจ้งปัญหาหน้านี้" = จำหน้าที่อยู่ตอนกด · เปิดจากหน้าไอเดีย & แจ้งปัญหา = หน้าก่อนหน้า
// ════════════════════════════════════════════════════════════════════

type Severity = 'secondary' | 'info' | 'success' | 'warn' | 'danger'

export const IDEA_STATUS: Record<IdeaStatus, { label: string; severity: Severity; icon: string }> = {
  PENDING: { label: 'รอพิจารณา', severity: 'secondary', icon: 'pi pi-hourglass' },
  IN_PROGRESS: { label: 'กำลังทำ', severity: 'info', icon: 'pi pi-wrench' },
  DONE: { label: 'เสร็จแล้ว', severity: 'success', icon: 'pi pi-check' },
  DECLINED: { label: 'ยังไม่ทำ', severity: 'warn', icon: 'pi pi-pause' },
}
export const IDEA_STATUS_ORDER: IdeaStatus[] = ['PENDING', 'IN_PROGRESS', 'DONE', 'DECLINED']

export const BUG_STATUS: Record<BugStatus, { label: string; severity: Severity; icon: string }> = {
  RECEIVED: { label: 'รับเรื่องแล้ว', severity: 'info', icon: 'pi pi-inbox' },
  FIXING: { label: 'กำลังแก้', severity: 'warn', icon: 'pi pi-wrench' },
  FIXED: { label: 'แก้แล้ว', severity: 'success', icon: 'pi pi-check' },
  NEED_INFO: { label: 'ขอข้อมูลเพิ่ม', severity: 'danger', icon: 'pi pi-question-circle' },
}
export const BUG_STATUS_ORDER: BugStatus[] = ['RECEIVED', 'FIXING', 'NEED_INFO', 'FIXED']

export const MAX_PHOTOS = 3

/** เครื่องที่ใช้ (แนบให้เองตอนแจ้ง) — ไม่เก็บอะไรที่ระบุตัวคนเกินจำเป็น */
export function deviceInfo(): BugDevice {
  const dark = document.documentElement.classList.contains('app-dark')
  return {
    ua: navigator.userAgent.slice(0, 500),
    screen: `${window.innerWidth}×${window.innerHeight}`,
    theme: dark ? 'dark' : 'light',
    app: isDemo ? 'v2-demo' : 'v2',
    lang: navigator.language?.slice(0, 20),
  }
}

/** "Android · Chrome" / "iPhone · Safari" — อ่านง่ายกว่า userAgent ทั้งก้อน */
export function deviceLabel(d: BugDevice | null | undefined): string {
  const ua = d?.ua ?? ''
  const os = /iPhone|iPad/.test(ua) ? (/iPad/.test(ua) ? 'iPad' : 'iPhone') : /Android/.test(ua) ? 'Android' : /Windows/.test(ua) ? 'Windows' : /Mac OS X/.test(ua) ? 'Mac' : /Linux/.test(ua) ? 'Linux' : ''
  const br = /Edg\//.test(ua) ? 'Edge' : /SamsungBrowser/.test(ua) ? 'Samsung Internet' : /Line\//.test(ua) ? 'LINE' : /FBAN|FBAV/.test(ua) ? 'Facebook' : /Chrome\//.test(ua) ? 'Chrome' : /Firefox\//.test(ua) ? 'Firefox' : /Safari\//.test(ua) ? 'Safari' : ''
  return [os, br, d?.screen ? `จอ ${d.screen}` : '', d?.theme === 'light' ? 'ธีมสว่าง' : d?.theme === 'dark' ? 'ธีมมืด' : ''].filter(Boolean).join(' · ') || 'ไม่ทราบ'
}

// ── หน้าต่าง "แจ้งปัญหา" ตัวกลาง ──
export const bugReport = reactive({
  open: false,
  page: null as string | null,
  pageTitle: null as string | null,
  /** เพิ่มทุกครั้งที่ส่งสำเร็จ → แท็บแจ้งปัญหาโหลดรายการใหม่ */
  sent: 0,
})

export function openBugReport(page?: { path: string; title?: string | null } | null) {
  bugReport.page = page?.path ?? null
  bugReport.pageTitle = page?.title ?? null
  bugReport.open = true
}
