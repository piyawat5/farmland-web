import { computed, ref } from 'vue'
import { authApi } from '@/services'
import { useAuthStore } from '@/stores/auth'
import { tokenStore } from '@/lib/token'

// ════════════════════════════════════════════════════════════════════
//  โหมดสอน (Tutorial) — ข้อ 3
//  ไฮไลต์ปุ่มจริงบนหน้าจอทีละขั้น พาข้ามหน้าให้เอง
//  ตั้งแต่ "รับปูเข้าล็อต → วางแผนให้อาหาร → บันทึกการกิน → วัดค่าน้ำ → จองปู → ใบเสร็จ"
//
//  จำต่อ user: เก็บ uiPrefs.tourDoneAt/tourSkipped ลง DB (ข้ามเครื่องได้)
//  + สำเนาใน localStorage เพื่อไม่ให้ทัวร์กระพริบก่อน fetchMe เสร็จ
// ════════════════════════════════════════════════════════════════════

/** บั๊มป์เมื่อเพิ่มขั้นตอนใหม่ที่อยากให้คนที่ดูจบไปแล้วเห็นด้วย (hasSeenTour เทียบค่านี้)
 *  2 = เพิ่มหมู่บ้านฟาร์ม (Phase 23) */
export const TOUR_VERSION = 2

export type TourStep = {
  id: string
  /** หน้าที่ต้องอยู่ตอนแสดงขั้นนี้ (ถ้าไม่ตรง จะ router.push ให้) */
  route?: string
  /** selector ของ element ที่จะไฮไลต์ — หาไม่เจอ = แสดงการ์ดกลางจอแทน */
  target?: string
  title: string
  body: string
  /** ข้อความเสริมเล็ก ๆ (เคล็ดลับ) */
  tip?: string
  icon?: string
}

export const TOUR_STEPS: TourStep[] = [
  {
    id: 'welcome',
    route: '/',
    icon: 'mdi-hand-wave',
    title: 'ยินดีต้อนรับสู่ฟาร์มปูคอนโด 🦀',
    body: 'จะพาดูขั้นตอนใช้งานทั้งหมดตั้งแต่รับปูเข้าล็อต จนถึงขายปูและออกใบเสร็จ ใช้เวลาไม่ถึง 2 นาที',
    tip: 'กด "ถัดไป" เพื่อเริ่ม — เลิกดูกลางคันได้ตลอด และเปิดดูใหม่ได้จากเมนูโปรไฟล์มุมขวาบน',
  },
  {
    id: 'intake',
    route: '/crabs',
    target: '[data-tour="intake"]',
    icon: 'mdi-tray-arrow-down',
    title: 'ขั้นที่ 1 — รับปูเข้าล็อต',
    body: 'กดปุ่มนี้แล้วเลือกกล่องที่จะลงปู (คลิก หรือกดค้างแล้วลากเลือกทีละหลายกล่อง) จากนั้นกรอกทีละตัว: กล่อง → น้ำหนัก → %ไข่ → สีเคเบิ้ลไทล์ → แนบรูป → กด "บันทึกปูตัวนี้"',
    tip: 'ยังไม่ต้องรู้ราคาก็บันทึกได้ พอจบล็อตค่อยใส่ราคารวมทีเดียว ระบบจะหารต้นทุนตามน้ำหนักให้เอง',
  },
  {
    id: 'box-grid',
    route: '/crabs',
    target: '[data-tour="box-grid"]',
    icon: 'mdi-grid',
    title: 'ขั้นที่ 2 — ตารางกล่องปู',
    body: 'แต่ละช่องคือ 1 กล่อง (ใส่ปูได้หลายตัว) แตะกล่องเพื่อดู/แก้รายละเอียดปู — น้ำหนัก, %ไข่, การกิน, รูปรอบวัด และประวัติย้อนหลังแยกโซน',
    tip: 'ตัวเลข "14d" คืออายุการเลี้ยง · จุดสี = สีเคเบิ้ลไทล์ที่มัดไว้จริง',
  },
  {
    id: 'feeding-plan',
    route: '/crabs',
    target: '[data-tour="feeding-plan"]',
    icon: 'mdi-food-drumstick',
    title: 'ขั้นที่ 3 — วางแผนการให้อาหาร',
    body: 'ตั้งรอบให้อาหารได้ตามใจ: ทุกวัน / วันเว้นวัน / 2 วันเว้น 1 / 3 เว้น 1 / 2 เว้น 2 หรือกำหนดเอง พร้อมเวลาให้อาหาร และจะเดินเก็บเศษหลังจากนั้นกี่ชั่วโมง',
    tip: 'มีพรีวิว 14 วันข้างหน้าให้ดูว่ารอบตกวันไหนบ้าง ก่อนกดบันทึก',
  },
  {
    id: 'feeding-round',
    route: '/crabs',
    target: '[data-tour="feeding-round"]',
    icon: 'mdi-clipboard-check',
    title: 'ขั้นที่ 4 — บันทึกการกิน (ตอนเก็บเศษอาหาร)',
    body: 'พอถึงรอบ ระบบจะเปิด "รอบให้อาหาร" ให้เอง กล่องที่ยังไม่บันทึกจะมีป้าย 🍤 เด้ง — เลือกก่อนว่ารอบนี้ให้ปลาหรือหอย แล้วแตะกล่องได้เลย: ปูตัวเดียว = กินหมด ✓ ทันที, แตะซ้ำเพื่อแก้เป็นกินน้อย/ไม่กิน',
    tip: 'แบ่งกันบันทึก 2 คนได้ ตัวนับกลางจอจะขยับพร้อมกันทั้งสองเครื่อง และพอครบตัวสุดท้ายจะมีพลุฉลองขึ้นทั้งคู่',
  },
  {
    id: 'energy',
    route: '/crabs',
    target: '[data-tour="view-mode"]',
    icon: 'mdi-battery-heart-variant',
    title: 'ขั้นที่ 5 — ดูว่าตัวไหนกินเยอะ/กินน้อย',
    body: 'สลับเป็นมุมมอง "หลอดพลัง" เพื่อดูคะแนนการกินเฉลี่ย 5 รอบล่าสุดของปูแต่ละตัว — เขียวคือกินดี แดงคือกินน้อย/ไม่กิน',
    tip: 'ปูที่ไม่กินติดกันหลายรอบ มักแปลว่าใกล้แน่นพร้อมขาย หรือเริ่มมีปัญหา ควรเข้าไปดู',
  },
  {
    id: 'water',
    route: '/water',
    target: '[data-tour="water-save"]',
    icon: 'mdi-water',
    title: 'ขั้นที่ 6 — วัดค่าน้ำ',
    body: 'กรอกค่าที่วัดได้ (วัดไม่ครบทุกค่าก็บันทึกได้ เว้นว่างช่องที่ไม่ได้วัด) แล้วกดบันทึก ระบบจะเทียบกับเกณฑ์ที่ตั้งไว้ และถ้าค่าหลุด จะสร้างงาน "ปรุงน้ำ" พร้อมบอกปริมาณสารให้อัตโนมัติ',
    tip: 'ค่าที่ลืมวัดรอบนี้ ระบบจะยกค่าเดิมมาเตือนต่อ (ไม่ถือว่าผ่าน) พร้อมป้าย "ค่าเดิม"',
  },
  {
    id: 'tasks',
    route: '/tasks',
    icon: 'mdi-bell-ring',
    title: 'ขั้นที่ 7 — งานที่ต้องทำ',
    body: 'งานทั้งหมดรวมที่นี่ — ให้อาหาร, เก็บเศษ, วัดค่าน้ำ, ล้างกรอง, ของใกล้หมด แตะแถวเพื่อดูรายละเอียด ปิดงาน หรือปิดย้อนหลังได้',
    tip: 'มีอีเมลสรุปงานค้างส่งให้อัตโนมัติ ตั้งรอบเตือนเพิ่มได้ที่เมนู "การแจ้งเตือนตามรอบ"',
  },
  {
    id: 'sell',
    route: '/commerce',
    target: '[data-tour="sell"]',
    icon: 'mdi-handshake',
    title: 'ขั้นที่ 8 — จองปู & ขายปู',
    body: 'กด "ขายปู" แล้วเลือกลูกค้า → ระบุจำนวนตัวหรือจำนวนกิโล ระบบจะเลือกปูที่พร้อมขายให้ (แก้เองได้) → บันทึกเป็น "การจอง" ไว้ก่อน แล้วค่อยกด "ยืนยันขาย" ตอนส่งของจริง',
    tip: 'ปูที่ถูกจองแล้วจะขึ้นป้าย "จอง" สีม่วงบนกล่อง และถูกกันไม่ให้ลูกค้ารายอื่นจองซ้ำ',
  },
  {
    id: 'receipt',
    route: '/commerce',
    target: '[data-tour="receipt-settings"]',
    icon: 'mdi-receipt',
    title: 'ขั้นที่ 9 — ใบเสนอราคา / ใบเสร็จ',
    body: 'ตั้งชื่อร้าน โลโก้ สี และลำดับบล็อกในใบเสร็จได้ที่นี่ เวลาขายจะออกเป็นรูปภาพให้ ดาวน์โหลด/ก๊อป/แชร์เข้าไลน์ลูกค้าได้เลย',
    tip: 'ที่เดียวกันนี้เปิด "หน้าร้านออนไลน์" พร้อม QR ให้ลูกค้าสแกนเลือกปูเองได้ด้วย',
  },
  {
    id: 'report',
    route: '/report',
    icon: 'mdi-file-chart',
    title: 'ขั้นที่ 10 — รายงาน & ต้นทุน',
    body: 'ดูต้นทุน/กำไรรายตัว ราคาตลาดตามเรทน้ำหนัก และดาวน์โหลดเป็น Excel ได้ ตั้งค่าต้นทุนดำเนินการรายเดือนและเรทราคาต่อกิโลได้จากปุ่มด้านบน',
    tip: 'บนมือถือ ตารางเลื่อนไปทางขวาได้ — กดปุ่มลูกศรกลม ๆ ที่ขอบจอ',
  },
  {
    id: 'village-my-farm',
    route: '/village/my-farm',
    target: '[data-tour="village-decor"]',
    icon: 'mdi-home-heart',
    title: 'ขั้นที่ 11 — หมู่บ้านฟาร์ม: แต่งฟาร์มของเรา',
    body: 'เดินสำรวจฟาร์มตัวเองได้ด้วยปุ่มลูกศร/WASD (บนมือถือใช้ปุ่มทิศทางมุมล่างซ้าย) กด "โหมดตกแต่ง" เพื่อวางถังกรอง โต๊ะ เก้าอี้ บ่อน้ำ ต้นไม้ ฯลฯ แล้วกดบันทึก',
    tip: 'แต่งหน้าตาตัวละครได้ที่ปุ่มรูปคนบนแถบเครื่องมือ — เปลี่ยนหน้า ผม เสื้อ กางเกง หมวก ได้หมด',
  },
  {
    id: 'village-visit',
    route: '/village',
    target: '[data-tour="village-directory"]',
    icon: 'mdi-map-marker-radius',
    title: 'ขั้นที่ 12 — ไปเยี่ยมฟาร์มเพื่อน',
    body: 'เลือกคนที่อยากไปเยี่ยมแล้วกด "ขอเข้าชมฟาร์ม" — เจ้าของจะเห็นป๊อปอัพเด้งขึ้นทันทีให้กดอนุญาต อนุญาตครั้งเดียวเข้าได้ตลอด ไม่ต้องขอใหม่',
    tip: 'ถ้าอยากเปิดฟาร์มให้ทุกคนเข้าได้เลยโดยไม่ต้องอนุมัติทีละคน เปิดสวิตช์ในเมนู ⋮ ที่หน้าฟาร์มของฉัน',
  },
  {
    id: 'village-letter',
    route: '/village/my-farm',
    target: '[data-tour="village-letters"]',
    icon: 'mdi-email-heart-outline',
    title: 'ขั้นที่ 13 — จดหมายจากผู้มาเยือน',
    body: 'คนที่มาเยี่ยมแตะพื้นตรงไหนก็ฝากจดหมายไว้ตรงนั้นได้ กดกล่องจดหมายนี้เพื่ออ่านและตอบกลับ มีเลขแดงบนเมนูเมื่อมีจดหมายใหม่',
    tip: 'ถ้าเปิดหน้าฟาร์มพร้อมกัน 2 เครื่อง จะเห็นตัวละครของกันและกันเดินแบบเรียลไทม์',
  },
  {
    id: 'done',
    icon: 'mdi-check-decagram',
    title: 'จบแล้ว! 🎉',
    body: 'ครบทุกขั้นตอนแล้ว เริ่มใช้งานจริงได้เลย ถ้าลืมขั้นตอนไหน กดเมนูโปรไฟล์มุมขวาบน → "โหมดสอน / วิธีใช้งาน" เพื่อดูใหม่ได้ตลอด',
  },
]

const LS_KEY = (userId: number | string) => `farmland.tourDone.${userId}`

export const tourActive = ref(false)
export const tourIndex = ref(0)

export const tourStep = computed<TourStep | null>(() => TOUR_STEPS[tourIndex.value] ?? null)
export const tourTotal = TOUR_STEPS.length

export function startTour(from = 0) {
  tourIndex.value = from
  tourActive.value = true
}

export function nextStep() {
  if (tourIndex.value >= TOUR_STEPS.length - 1) return void finishTour(true)
  tourIndex.value++
}

export function prevStep() {
  if (tourIndex.value > 0) tourIndex.value--
}

/** ปิดทัวร์ — completed=true คือดูจนจบ, false คือกดข้าม
 *  จำเสมอทั้งสองกรณี: กดข้าม = ไม่อยากดู (เปิดดูใหม่ได้จากเมนูโปรไฟล์ตลอด)
 *  เดิมกดข้ามโดยไม่ติ๊ก checkbox แล้วไม่จำอะไรเลย → ทัวร์เด้งซ้ำทุก session */
export async function finishTour(completed: boolean) {
  tourActive.value = false
  const auth = useAuthStore()
  const uid = auth.user?.id
  if (uid == null) return

  const prefs = { tourDoneAt: new Date().toISOString(), tourSkipped: !completed, tourVersion: TOUR_VERSION }
  localStorage.setItem(LS_KEY(uid), JSON.stringify(prefs))
  try {
    const updated = await authApi.savePrefs(prefs)
    auth.user = updated
    tokenStore.setUser(updated)
  } catch {
    /* เซฟลง DB ไม่ได้ก็ยังมี localStorage กันเด้งซ้ำบนเครื่องนี้ */
  }
}

/** เคยดูทัวร์ "เวอร์ชันปัจจุบัน" แล้วหรือยัง (เช็ค DB ก่อน แล้วค่อย localStorage)
 *  เทียบ tourVersion ด้วย — พอเพิ่มขั้นตอนใหม่แล้วบั๊มป์ TOUR_VERSION คนที่ดูจบไปแล้ว
 *  จะได้เห็นทัวร์รอบใหม่ (เดิมเก็บ tourVersion ลง prefs แต่ไม่เคยเอามาเทียบ) */
export function hasSeenTour(): boolean {
  const auth = useAuthStore()
  const uid = auth.user?.id
  if (uid == null) return true // ยังไม่รู้ว่าเป็นใคร = ยังไม่เด้ง
  const seen = (v: unknown) => ((v as number | undefined) ?? 0) >= TOUR_VERSION
  const p = auth.user?.uiPrefs
  if ((p?.tourDoneAt || p?.tourSkipped) && seen(p?.tourVersion)) return true
  const raw = localStorage.getItem(LS_KEY(uid))
  if (!raw) return false
  try {
    return seen((JSON.parse(raw) as { tourVersion?: number }).tourVersion)
  } catch {
    return false // ค่าเสีย = ถือว่ายังไม่เคยดู (ห้าม throw ตอนบูตแอป)
  }
}

/** เรียกตอนเข้าแอปครั้งแรก — เด้งทัวร์ให้ผู้ใช้ใหม่อัตโนมัติ */
export function maybeAutoStart() {
  if (tourActive.value || hasSeenTour()) return
  setTimeout(() => {
    if (!tourActive.value && !hasSeenTour()) startTour(0)
  }, 800) // รอหน้าแรกวาดเสร็จก่อน ไม่งั้นไฮไลต์ไม่เจอ element
}
