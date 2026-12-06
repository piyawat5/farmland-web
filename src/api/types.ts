// ════════════════════════════════════════════════════════════════════
//  รูปข้อมูลที่ backend ส่งมา — ตรงกับ Backend/express-farmland/API.md (v2)
//  วันที่มาเป็น ISO string · เงินเป็น number (บาท) · น้ำหนักเป็นกรัม
// ════════════════════════════════════════════════════════════════════

import type { HistoryTipKey } from '@/lib/tipDetect'

export type Role = 'ADMIN' | 'USER'
export type WeightUnit = 'KHIT' | 'GRAM'
export type OAuthProvider = 'GOOGLE' | 'LINE' | 'FACEBOOK'

export type AccessReason = 'ADMIN' | 'ACTIVE' | 'GRACE' | 'NONE' | 'EXPIRED' | 'SUSPENDED'

export interface Access {
  active: boolean
  reason: AccessReason
  lifetime: boolean
  planName: string | null
  expiresAt: string | null
  graceUntil: string | null
  /** ติดลบ = เลยวันหมดอายุแล้ว (อยู่ในช่วงผ่อนผัน) */
  daysLeft: number | null
  pendingSlips: number
  /** สิทธิ์ที่ใช้อยู่ (หรือหมดไปล่าสุด) เป็นช่วงทดลองใช้ฟรี */
  trial: boolean
}

export interface Me {
  id: number
  email: string
  name: string | null
  role: Role
  avatarUrl: string | null
  notifyEmail: string | null
  weightUnit: WeightUnit
  /** ชั่วโมงที่ส่งอีเมลสรุปงานค้าง เช่น [8, 12, 16, 20] */
  emailHours: number[]
  hasPassword: boolean
  emailIsPlaceholder: boolean
  uiPrefs: Record<string, unknown> | null
  createdAt: string
  providers: OAuthProvider[]
  access: Access
  /** ของใหม่ที่เปิดให้คนนี้แล้ว (สวิตช์ "แอดมินก่อน" · backend เก่าไม่มี = ไม่มีของใหม่) */
  features?: FeatureKey[]
}

/** สวิตช์ของใหม่ (L2 · docs/beginner-plan.md ข้อ 9) — ต้องตรงกับ backend services/features.service.ts */
export type FeatureKey = 'water_v2' | 'egg_compare' | 'tips' | 'starter' | 'tips_history'
export type FeatureMode = 'off' | 'admin' | 'all'
export interface FeatureRow {
  key: FeatureKey
  label: string
  mode: FeatureMode
}

/** การ์ดแนะนำ (L3 + L5) — ต้องตรงกับ backend services/learn/tips.service.ts · ข้อความอยู่ content/tips.ts */
export type TipKey = 'new-system' | 'new-lot' | HistoryTipKey
export interface Tip {
  /** ไม่ซ้ำ ใช้จำว่าปิดแล้ว (uiPrefs.tips) เช่น "new-lot:123" · L5 = "<เรื่อง>:<ระบบหรือปู>:<จุดเริ่มเหตุการณ์>" */
  id: string
  key: TipKey
  /** ระบบที่เกี่ยว · โชว์เฉพาะตอนเลือกระบบนั้นอยู่ */
  systemIds: number[]
  /** การ์ดของปูรายตัว (L5: ไม่กินหลายรอบ · % ไข่ไม่ขึ้น) */
  crabIds?: number[]
  /** new-system { ageDays } · new-lot { days, count } · L5 ดู lib/tipDetect.ts */
  facts: Record<string, number | string | null>
}

/** ข้อมูลประกอบป๊อปอัปปูตาย (L3) · GET /crabs/:id/death-facts */
export interface DeathFacts {
  crabId: number
  crabName: string
  dead: boolean
  systemId: number
  systemName: string
  daysSinceIntake: number
  systemAgeDays: number
  /** null = ระบบนี้ยังไม่เคยวัดน้ำ */
  lastWaterTestDaysAgo: number | null
  /** ค่าน้ำล่าสุดที่หลุดเกณฑ์ (key ค่าเริ่มต้น เช่น NH3 · ค่าที่เพิ่มเอง = null) */
  outOfRange: { key: string | null; name: string; status: 'LOW' | 'HIGH'; danger: boolean }[]
  /** ตายในระบบเดียวกัน วันนี้ + 2 วันก่อน (รวมตัวนี้) */
  deadInSystem3d: number
  /** เงื่อนไขที่เป็นจริง (ตัวเลขเกณฑ์อยู่ backend services/learn/rules.ts) */
  flags: { cluster: boolean; recentIntake: boolean; newSystem: boolean; waterStale: boolean }
  clusterDays: number
}

export interface AuthResult {
  accessToken: string
  refreshToken: string
}

export interface Plan {
  id: number
  code: string
  name: string
  description: string | null
  priceTHB: number
  /** null = ซื้อขาด */
  durationDays: number | null
  active: boolean
  sortOrder: number
}

export type SlipStatus = 'PENDING' | 'APPROVED' | 'REJECTED'

export interface Slip {
  id: number
  planId: number
  plan: { id: number; name: string }
  amount: number
  imageUrl: string
  note: string | null
  status: SlipStatus
  reviewNote: string | null
  reviewedAt: string | null
  createdAt: string
}

export type SubscriptionSource = 'SLIP' | 'MANUAL' | 'TRIAL'

export interface Subscription {
  id: number
  planId: number | null
  plan: { name: string } | null
  startsAt: string
  expiresAt: string | null
  source: SubscriptionSource
  revokedAt: string | null
  note: string | null
  createdAt: string
  grantedBy?: { name: string | null; email: string } | null
}

export interface ShopInfo {
  shopName: string
  promptPayId: string | null
  promptPayName: string | null
  phone: string | null
  facebookName: string | null
  facebookUrl: string | null
  lineOaUrl: string | null
  graceDays: number
  /** ทดลองใช้ฟรีกี่วัน · 0 = ปิด */
  trialDays: number
}

export interface MyBilling {
  access: Access
  slips: Slip[]
  subscriptions: Subscription[]
  /** available = บัญชีนี้ยังไม่เคยมีสิทธิ์เลย และร้านเปิดทดลองอยู่ */
  trial: { days: number; available: boolean }
}

export interface UploadedImage {
  url: string
  publicId: string
}

export type AttentionLevel = 'setup' | 'warn' | 'urgent'

export interface AttentionItem {
  key: string
  level: AttentionLevel
  /** ชื่อ route ของเมนูที่จะขึ้น ⚠ */
  menu: string
  /** ค่า data-attention ของปุ่มเป้าหมาย */
  target: string
  title: string
  cta: string
  /** ตัวเลขประกอบ เช่น จำนวนล็อตที่ยังไม่ใส่ราคา */
  count?: number
  /** เรื่องของระบบไหน — ⚠ บนปุ่มขึ้นเฉพาะตอนเลือกระบบนั้นอยู่ (ไม่มี = ทุกระบบ) */
  systemIds?: number[]
  /** อาหารที่เกี่ยวข้อง — ⚠ ไปอยู่ที่ปุ่ม "ซื้อ" ของอาหารนั้น */
  itemIds?: number[]
}

// ── หลังบ้าน ──

export interface AdminOverview {
  totalUsers: number
  newUsers: number
  activeCustomers: number
  expiringSoon: number
  waiting: number
  pendingSlips: number
  /** P8: เรื่องที่แจ้งที่ยังไม่ได้เปิดอ่าน / ยังไม่ปิด · ไอเดียที่ยังไม่ได้ตัดสินใจ */
  unreadBugs: number
  openBugs: number
  pendingIdeas: number
}

export interface AdminUserRow {
  id: number
  email: string
  name: string | null
  role: Role
  avatarUrl: string | null
  active: boolean
  notifyEmail: string | null
  lastLoginAt: string | null
  createdAt: string
  oauthAccounts: { provider: OAuthProvider }[]
  access: Access
}

export interface AdminUserDetail {
  user: Omit<AdminUserRow, 'access'>
  access: Access
  subscriptions: Subscription[]
  slips: (Omit<Slip, 'plan'> & { plan: { name: string } })[]
}

export interface AdminSlip extends Omit<Slip, 'plan'> {
  user: { id: number; email: string; name: string | null; avatarUrl: string | null }
  plan: { id: number; name: string; priceTHB: number; durationDays: number | null }
  reviewedBy: { id: number; name: string | null; email: string } | null
}

export interface Paged<T> {
  items: T[]
  total: number
}

export type UserAccessFilter = 'active' | 'none' | 'expired' | 'pending'

export interface GrantInput {
  planId?: number | null
  days?: number | null
  lifetime?: boolean
  source: 'MANUAL' | 'TRIAL'
  note?: string | null
}

export type PlanInput = Omit<Plan, 'id'>
export type ShopSettings = ShopInfo

// ── ฟาร์ม (P2) ──

export type SystemLayout = 'BASKET' | 'CONDO_SINGLE' | 'CONDO_DOUBLE'
export type BoxSide = 'FRONT' | 'BACK'
export type CrabType = 'EGG' | 'MEAT' | 'SOFT'
export type CrabSex = 'MALE' | 'FEMALE' | 'INTERSEX'
export type CrabGrade = 'A' | 'B'
export type CrabStatus = 'ALIVE' | 'SOLD' | 'DEAD'
export type ContactType = 'SELLER' | 'CUSTOMER'

export interface CrabSystem {
  id: number
  name: string
  layout: SystemLayout
  rows: number
  /** ชั้นที่ยาวสุด (ชั้นไม่เท่ากัน = ค่ามากสุดของ rowCols) */
  cols: number
  /** จำนวนกล่องแต่ละชั้น เช่น [9,8,8] (ชั้น A ก่อน · กล่องที่ขาดอยู่ด้านขวา · หน้า-หลังใช้ชุดเดียวกัน) · null = ทุกชั้นเท่ากัน */
  rowCols: number[] | null
  sortOrder: number
  /** ปริมาณน้ำทั้งระบบ (ลิตร) — ใช้คำนวณจำนวนสารปรุงน้ำ · null = ยังไม่ได้ใส่ */
  waterLiters: number | null
  aliveCrabs: number
}

/** สร้าง/แก้ระบบปู */
export interface SystemInput {
  name: string
  rows: number
  cols: number
  /** จำนวนกล่องแต่ละชั้น (ชั้นไม่เท่ากัน) · null = ทุกชั้นเท่ากัน */
  rowCols?: number[] | null
  waterLiters?: number | null
}

export interface CrabBox {
  id: number
  side: BoxSide
  row: number
  col: number
  code: string
}

export interface GridCrab {
  id: number
  boxId: number | null
  name: string
  type: CrabType
  sex: CrabSex | null
  grade: CrabGrade | null
  cableTieColor: string | null
  /** กรัม */
  lastWeightG: number | null
  /** % ไข่ (ปูไข่) / % เนื้อ (ปูเนื้อ) */
  lastPct: number | null
  lastPhotoUrl: string | null
  lastCheckedAt: string | null
  lot: { id: number; receivedAt: string; costMissing: boolean }
  /** ใบจองที่ถือปูตัวนี้อยู่ (P6) → ป้าย 🔖 ชื่อลูกค้า · เลือกขายซ้ำไม่ได้ */
  sale: { id: number; no: number; customer: string | null } | null
}

export interface SystemGrid {
  system: Omit<CrabSystem, 'aliveCrabs'>
  /** รอบเช็คเนื้อ/ไข่ (วัน) จากแจ้งเตือน "เช็คเนื้อ/ไข่ปู" — null = ปิดเรื่องนี้ (ไม่ขึ้น ⚠ ถึงรอบ) */
  checkEveryDays: number | null
  boxes: CrabBox[]
  crabs: GridCrab[]
}

export interface Contact {
  id: number
  type: ContactType
  name: string
  phone: string | null
  note: string | null
}

export interface LotSummary {
  id: number
  systemId: number
  receivedAt: string
  totalCost: number | null
  costEnteredAt: string | null
  note: string | null
  createdAt: string
  seller: { id: number; name: string; phone: string | null } | null
  crabCount: number
  aliveCount: number
  soldCount: number
  deadCount: number
}

export interface LotDetail extends Omit<LotSummary, 'crabCount' | 'aliveCount' | 'soldCount' | 'deadCount'> {
  crabs: {
    id: number
    name: string
    type: CrabType
    status: CrabStatus
    lastWeightG: number | null
    lastPct: number | null
    allocatedCost: number | null
    box: { code: string; side: BoxSide } | null
  }[]
}

export interface CrabCheck {
  id: number
  checkedAt: string
  weightG: number | null
  pct: number | null
  aiPct: number | null
  photoUrl: string | null
  note: string | null
  createdAt: string
}

export interface CrabDetail {
  id: number
  code: string
  name: string
  type: CrabType
  sex: CrabSex | null
  grade: CrabGrade | null
  cableTieColor: string | null
  status: CrabStatus
  allocatedCost: number | null
  lastWeightG: number | null
  lastPct: number | null
  lastPhotoUrl: string | null
  lastCheckedAt: string | null
  diedAt: string | null
  soldAt: string | null
  note: string | null
  createdAt: string
  systemId: number
  /** ใบจอง/ใบขายที่ถือปูตัวนี้อยู่ (P6) */
  sale: { id: number; no: number; status: SaleStatus; customer: string | null } | null
  box: { id: number; side: BoxSide; code: string } | null
  system: { id: number; name: string; layout: SystemLayout }
  lot: { id: number; receivedAt: string; totalCost: number | null; seller: { id: number; name: string } | null }
  checks: CrabCheck[]
}

export interface CheckInput {
  checkedAt?: string
  weightG?: number | null
  pct?: number | null
  aiPct?: number | null
  photoUrl?: string | null
  photoPublicId?: string | null
  note?: string | null
}

export interface NewLotInput {
  sellerId?: number | null
  receivedAt?: string
  totalCost?: number | null
}

export interface CreateCrabInput {
  boxId: number
  lotId?: number
  newLot?: NewLotInput
  name?: string | null
  type: CrabType
  sex?: CrabSex | null
  grade?: CrabGrade | null
  cableTieColor?: string | null
  note?: string | null
  check?: CheckInput
}

export interface UpdateCrabInput {
  name?: string
  type?: CrabType
  sex?: CrabSex | null
  grade?: CrabGrade | null
  cableTieColor?: string | null
  note?: string | null
  boxId?: number
  lotId?: number
}

export interface EggEstimate {
  usable: boolean
  pct: number | null
  confidence: 'high' | 'medium' | 'low'
  reason: string
  referenceCount: number
  previousPct: number | null
  model: string
}

// ── แจ้งเตือน (P3) ──────────────────────────────────────────────────

export type Priority = 'HIGH' | 'MEDIUM' | 'LOW'
export type ReminderKind = 'WATER_TEST' | 'FEEDING' | 'CRAB_CHECK' | 'MICROBES' | 'FRESHWATER' | 'FILTER' | 'CUSTOM' | 'LOT_COST' | 'FEED_LOW'
export type RepeatType = 'EVERY_DAYS' | 'WEEKDAYS' | 'ONCE' | 'FEEDING_PLAN'
export type TaskStatus = 'OPEN' | 'DONE' | 'SKIPPED'

/** งาน 1 รอบ */
export interface ReminderTask {
  id: number
  kind: ReminderKind
  title: string
  icon: string
  priority: Priority
  dueAt: string
  status: TaskStatus
  doneAt: string | null
  /** USER = กดเอง · AUTO = ระบบปิดให้ (บันทึกจริงแล้ว) */
  closedBy: 'USER' | 'AUTO' | null
  systemId: number | null
  systemName: string | null
  ruleId: number | null
  /** id ล็อตของงาน "ใส่ราคาล็อต" */
  refId: number | null
  /** ถึงเวลาแล้ว (false = งานของวันนี้ที่ยังไม่ถึงเวลา) */
  isDue: boolean
  /** เลยมากี่วัน (0 = วันนี้) */
  overdueDays: number
  /** กด "เสร็จแล้ว" เองได้ (ใส่ราคาล็อตต้องไปใส่ราคาจริง) */
  canComplete: boolean
  /** เช็คปู: จำนวนปูที่ถึงรอบ */
  count: number | null
}

/** รอบที่กำลังจะมา (ยังไม่เป็นงาน) */
export interface UpcomingItem {
  ruleId: number
  kind: ReminderKind
  title: string
  icon: string
  priority: Priority
  dueAt: string
  systemId: number
  systemName: string
}

export interface TodayData {
  now: string
  tasks: ReminderTask[]
  upcoming: UpcomingItem[]
}

export interface ReminderRule {
  id: number
  systemId: number
  kind: ReminderKind
  /** เรื่องเริ่มต้น 6 เรื่อง (ลบ/แก้ชื่อไม่ได้) */
  defaultKey: ReminderKind | null
  locked: boolean
  title: string
  icon: string
  priority: Priority
  repeat: RepeatType
  everyDays: number | null
  /** 0 = อาทิตย์ */
  weekdays: number[]
  timeOfDay: string
  active: boolean
  nextDueAt: string | null
  lastDoneAt: string | null
  createdAt: string
}

export interface RuleInput {
  title?: string
  icon?: string | null
  priority?: Priority
  repeat?: Exclude<RepeatType, 'FEEDING_PLAN'>
  everyDays?: number | null
  weekdays?: number[]
  timeOfDay?: string
  active?: boolean
  /** "YYYY-MM-DD" — วันเริ่ม (ครั้งเดียว = วันที่เตือน) */
  startDate?: string | null
}

export interface RuleHistoryItem {
  id: number
  status: TaskStatus
  dueAt: string
  doneAt: string | null
  closedBy: 'USER' | 'AUTO' | null
  /** ช้ากี่วัน (0 = ตรงเวลา) */
  lateDays: number
}

export interface PlannedItem {
  ruleId: number
  kind: ReminderKind
  title: string
  icon: string
  priority: Priority
  dueAt: string
  systemId: number
}

export interface CalendarData {
  tasks: ReminderTask[]
  planned: PlannedItem[]
}

// ── อาหารปู (P4) ──────────────────────────────────────────────────────

export type EatResult = 'ATE' | 'LITTLE' | 'NONE'
export type FeedPattern = 'SINGLE' | 'ALTERNATE'

export interface FeedForecast {
  itemId: number
  /** ใช้ในแผน 30 วันข้างหน้าไหม */
  used: boolean
  /** พออีกกี่รอบ */
  rounds: number
  /** วันที่จะไม่พอ "YYYY-MM-DD" (null = พอเกิน 30 วัน) */
  runsOutOn: string | null
  perRound: number
  low: boolean
}

export interface FeedItem {
  id: number
  name: string
  emoji: string | null
  unit: string
  qty: number
  /** เคยใส่จำนวนแล้ว — ยังไม่เคย = ไม่ตัดสต็อก */
  stockSet: boolean
  /** 1 กก. ได้ประมาณกี่ชิ้น (ซื้อเป็นกิโลครั้งล่าสุด) · null = ยังไม่เคย → เดาจากชื่อ (lib/feed.ts guessPiecesPerKg) */
  piecesPerKg?: number | null
  active: boolean
  sortOrder?: number
  forecast?: FeedForecast | null
}

/** ใส่จำนวนเป็นชิ้น หรือเป็นกิโล (kg × piecesPerKg = ชิ้น ระบบแปลงให้) */
export type StockQtyInput = { qty: number; kg?: undefined; piecesPerKg?: undefined } | { qty?: undefined; kg: number; piecesPerKg: number }

export interface StockMove {
  id: number
  kind: 'BUY' | 'USE' | 'ADJUST'
  qty: number
  /** ซื้อ/นับเป็นกิโล (qty = ชิ้นที่แปลงแล้ว) */
  kg?: number | null
  priceTHB: number | null
  note: string | null
  at: string
  round: { feedDate: string; systemName: string } | null
}

export interface FeedingPlan {
  id: number
  systemId?: number
  active: boolean
  onDays: number
  offDays: number
  anchorDate?: string
  timeOfDay: string
  pattern: FeedPattern
  itemId: number | null
  altItemId: number | null
  piecesPerCrab: number
  /** L4: แผนเริ่มต้นที่ระบบตั้งให้ ยังไม่ได้กด "ใช้แผนนี้" */
  confirmNeeded?: boolean
}

export interface PlanPreviewDay {
  date: string
  feed: boolean
  skip: boolean
  itemId: number | null
  override: boolean
  dueAt: string
  need: number
}

export interface PlanData {
  plan: FeedingPlan | null
  crabs?: number
  preview: PlanPreviewDay[]
}

export interface FeedPlanInput {
  systemId: number
  active?: boolean
  onDays: number
  offDays: number
  /** "YYYY-MM-DD" วันแรกที่ให้ */
  anchorDate?: string
  timeOfDay: string
  pattern: FeedPattern
  itemId: number
  altItemId?: number | null
  piecesPerCrab: number
}

export interface FeedEntry {
  crabId: number
  boxId: number | null
  itemId: number | null
  pieces: number
  result: EatResult
}

export interface FeedCurrent {
  plan: FeedingPlan | null
  items: FeedItem[]
  /** รอบที่เปิดอยู่ */
  round: { id: number; feedDate: string; dueAt: string; fedAt: string | null; entries: FeedEntry[] } | null
  /** รอบถัดไปตามแผน (ตอนไม่มีรอบเปิด) */
  next: { date: string; dueAt: string; itemId: number | null; pieces: number; crabs: number; need: number } | null
  /** ของไม่พอ */
  shortages: { itemId: number; need: number; have: number }[]
  /** รอบที่ระบบปิดให้ รอยืนยัน */
  review: { id: number; feedDate: string; dueAt: string; fedAt: string | null; total: number; little: number; none: number }[]
  /** รอบก่อน — เฉพาะตัวที่ไม่กิน/กินน้อย */
  last: { roundId: number; feedDate: string; results: { crabId: number; result: EatResult }[] } | null
}

export interface FeedRoundRow {
  id: number
  feedDate: string
  dueAt: string
  status: 'OPEN' | 'DONE' | 'SKIPPED'
  fedAt: string | null
  closedAt: string | null
  autoClosed: boolean
  reviewPending: boolean
  total: number
  little: number
  none: number
  food: { itemId: number; qty: number }[]
}

export interface EntriesInput {
  crabIds?: number[]
  fromItemId?: number
  result?: EatResult
  itemId?: number | null
  pieces?: number
}

/** รอบ 1 รอบพร้อมผลการกินรายตัว (แก้ย้อนหลัง) */
export interface FeedRoundDetail {
  id: number
  systemId: number
  feedDate: string
  dueAt: string
  status: 'OPEN' | 'DONE' | 'SKIPPED'
  fedAt: string | null
  closedAt: string | null
  autoClosed: boolean
  reviewPending: boolean
  entries: (FeedEntry & { crabName: string; boxCode: string | null; side: BoxSide | null })[]
}

// ════════════════════════════════════════════════════════════════════
//  น้ำ (P5)
// ════════════════════════════════════════════════════════════════════

export type WaterStatus = 'LOW' | 'HIGH' | 'OK' | 'NA'
/** ค่าน้ำแบบใหม่: โซนของ pH / แอมโมเนีย / ไนไตรท์ */
export type WaterZone = 'good' | 'watch' | 'act' | 'danger'
/** แอมโมเนียคิดตาม pH + อุณหภูมิของการวัดครั้งเดียวกัน */
export interface AmmoniaAdj {
  read: number
  /** เท่ากับอ่านได้เท่าไรถ้า pH 8.0 น้ำ 28 °C (ใช้เทียบเกณฑ์) */
  adjusted: number
  factor: number
  ph: number
  tempC: number
  phAssumed: boolean
  tempAssumed: boolean
}
export type WaterWhen = 'LOW' | 'HIGH'
/** DOSE = ใส่สาร (คำนวณจำนวนให้) · WARN = แค่เตือน · RETEST = วัดซ้ำพรุ่งนี้ */
export type WaterDo = 'DOSE' | 'WARN' | 'RETEST'

export interface WaterRule {
  when: WaterWhen
  action: WaterDo
  substanceId: number | null
  /** "ใส่ [1] [ช้อน]" */
  amount: number | null
  doseUnit: string | null
  /** "ค่าจะขึ้น/ลง [2]" ต่อ amount — null = ใส่เท่า amount ทุกครั้ง */
  effect: number | null
  note: string | null
  /** กฎมาตรฐานที่ระบบตั้งให้ (ใส่สาร: คิดจากปริมาณน้ำของระบบ) · แก้เองแล้ว = false */
  auto: boolean
}

export interface WaterParam {
  id: number
  /** ค่าเริ่มต้น: PH ALK MG CA SAL NH3 NO2 K — null = เพิ่มเอง */
  key: string | null
  name: string
  unit: string
  color: string
  min: number | null
  max: number | null
  /** false = ไม่ได้วัดค่านี้ (ซ่อน) */
  active: boolean
  sortOrder: number
  rules: WaterRule[]
}

export interface WaterLatest {
  paramId: number
  value: number
  testedAt: string
  testId: number
  /** ค่าเดิม — ผลวัดครั้งล่าสุดไม่ได้วัดค่านี้ */
  stale: boolean
  status: WaterStatus
  /** ค่าน้ำแบบใหม่ (backend เก่า/สวิตช์ปิด = ไม่มี) */
  zone?: WaterZone | null
  ammonia?: AmmoniaAdj | null
}

export interface WaterAdvice {
  paramId: number
  testId: number
  when: WaterWhen
  /** null = ยังไม่ได้ตั้งว่าต้องทำอะไร */
  action: WaterDo | null
  substanceId: number | null
  substanceName: string | null
  amount: number | null
  unit: string | null
  note: string | null
  /** "ใส่แมกนีเซียม 4 ช้อนแกง" / "เปลี่ยนน้ำ 30%" / "วัดซ้ำพรุ่งนี้" / "" */
  label: string
  done: { id: number; label: string; at: string } | null
}

export interface WaterState {
  /** ค่าน้ำแบบใหม่เปิดให้คนนี้ (ใช้ตัวนี้ตัดสิน ไม่ใช่ me.features · ค่าที่ backend ใช้คิดจริง) */
  v2?: boolean
  /** L4: เกณฑ์มาตรฐานที่ระบบตั้งให้ตอนสร้างระบบ ยังไม่ได้กด "ใช้เกณฑ์นี้" */
  confirmNeeded?: boolean
  params: WaterParam[]
  substances: { id: number; name: string }[]
  lastTest: { id: number; testedAt: string } | null
  latest: WaterLatest[]
  advice: WaterAdvice[]
}

/** แถบสถานะน้ำบนหน้ากล่องปู */
export interface WaterSummary {
  params: number
  missingTargets: number
  testedAt: string | null
  off: { paramId: number; key: string | null; name: string; status: WaterStatus; danger?: boolean }[]
  pending: number
}

export interface WaterTestRow {
  id: number
  testedAt: string
  note: string | null
  readings: { paramId: number; value: number }[]
  actions: { id: number; paramId: number; label: string; at: string }[]
}

export interface WaterRuleInput {
  action: WaterDo
  substanceId?: number | null
  /** สารใหม่ (พิมพ์ในช่องเลือก) */
  substanceName?: string | null
  amount?: number | null
  doseUnit?: string | null
  effect?: number | null
  note?: string | null
}

export interface WaterParamInput {
  name?: string
  unit?: string
  color?: string
  min?: number | null
  max?: number | null
  active?: boolean
}

// ── ขาย & บัญชี (P6) ────────────────────────────────────────────────

export type SaleStatus = 'RESERVED' | 'DONE' | 'CANCELLED'

export interface SaleItem {
  id: number
  crabId: number
  price: number
  /** ราคา/กก. ที่ใช้คิด — null = ใส่ราคาตัวนี้เอง */
  pricePerKg: number | null
  /** สำเนา ณ วันขาย */
  name: string
  place: string
  type: CrabType
  weightG: number | null
  pct: number | null
  photoUrl: string | null
  /** ต้นทุนปูตัวนี้ (แบ่งจากราคาล็อต) — null = ล็อตยังไม่ใส่ราคา */
  cost: number | null
  crabStatus: CrabStatus
  lot: { id: number; receivedAt: string; costMissing: boolean }
}

export interface SaleDetail {
  id: number
  no: number
  status: SaleStatus
  system: { id: number; name: string }
  customer: { id: number; name: string; phone: string | null } | null
  total: number
  reservedAt: string | null
  soldAt: string | null
  cancelledAt: string | null
  note: string | null
  createdAt: string
  items: SaleItem[]
}

export interface SaleRow {
  id: number
  no: number
  status: SaleStatus
  system: { id: number; name: string }
  customer: { id: number; name: string; phone: string | null } | null
  total: number
  count: number
  weightG: number
  photos: string[]
  reservedAt: string | null
  soldAt: string | null
  cancelledAt: string | null
  createdAt: string
}

export interface SaleItemInput {
  crabId: number
  price: number
  pricePerKg?: number | null
}

export interface SaleInput {
  systemId: number
  status: 'RESERVED' | 'DONE'
  customerId?: number | null
  soldAt?: string
  note?: string | null
  items: SaleItemInput[]
}

export type LedgerGroup = 'DIRECT' | 'INDIRECT' | 'INCOME'
/** CRAB / SALE = ระบบลงให้เท่านั้น */
export type LedgerCat = 'CRAB' | 'FEED' | 'SUBSTANCE' | 'ELECTRIC' | 'WATER' | 'EQUIPMENT' | 'LABOR' | 'OTHER' | 'SALE' | 'INCOME'
export type ManualCat = Exclude<LedgerCat, 'CRAB' | 'SALE'>
export type LedgerSource = 'LOT' | 'FEED' | 'SALE' | 'MANUAL' | 'ELECTRIC'

export interface LedgerRow {
  /** "sale:12" "lot:5" "feed:33" "m:7" */
  key: string
  source: LedgerSource
  category: LedgerCat
  group: LedgerGroup
  amount: number
  at: string
  title: string
  detail: string | null
  /** id ต้นทาง (ใบขาย / ล็อต / การซื้ออาหาร / รายการที่ลงเอง) */
  refId: number
  systemName: string | null
}

export interface EntryInput {
  category: ManualCat
  amount: number
  at: string
  note?: string | null
}

export interface LotProfit {
  lotId: number
  systemId: number
  systemName: string
  receivedAt: string
  seller: string | null
  crabs: number
  sold: number
  dead: number
  alive: number
  reserved: number
  cost: number | null
  costMissing: boolean
  revenue: number
  /** ส่วนแบ่งค่าอาหาร + ค่าฟาร์ม (ประมาณ) */
  shared: number
  profit: number
  /** ขาย/ตายหมดแล้ว */
  finished: boolean
}

export interface ElectricDevice {
  key: string
  name: string
  watts: number
  qty: number
  hours: number
}

export interface ElectricSetup {
  devices: ElectricDevice[]
  rate: number
  active: boolean
  startMonth: string
  monthly: number
}

// ── P7 หน้าแรก: วิเคราะห์อาหาร · ประวัติปู ──

/** GET /feed/analysis — รูปเดียวกับผลของ lib/feedAnalysis.ts (backend คิดด้วยกติกาเดียวกัน) */
export type { FeedAnalysis, GrowthGroup, GrowthVerdict, EatStat, EatVerdict, AnItem } from '@/lib/feedAnalysis'

/** สถานะในหน้าประวัติปู — DELETED = ลบเพราะบันทึกผิด */
export type HistoryStatus = 'ALIVE' | 'SOLD' | 'DEAD' | 'DELETED'

export interface CrabHistoryRow {
  id: number
  name: string
  type: CrabType
  status: HistoryStatus
  systemId: number
  allocatedCost: number | null
  lastWeightG: number | null
  lastPct: number | null
  lastPhotoUrl: string | null
  lastCheckedAt: string | null
  diedAt: string | null
  soldAt: string | null
  deletedAt: string | null
  /** จำนวนรอบเช็ค */
  checks: number
  box: { code: string; side: BoxSide } | null
  lot: { id: number; receivedAt: string }
  /** ใบที่ถือปูตัวนี้อยู่ (จองไว้ / ขายแล้ว) */
  sale: { id: number; no: number; status: SaleStatus; customer: string | null } | null
  /** ขายได้เท่าไร (ใบที่ขายแล้วเท่านั้น) */
  salePrice: number | null
}

export interface CrabHistoryPage {
  total: number
  /** จำนวนแยกสถานะ (ตามชนิด/คำค้นที่กรองอยู่) — ตัวเลขบนชิป */
  counts: Record<HistoryStatus, number>
  items: CrabHistoryRow[]
}

export interface CrabHistoryQuery {
  systemId?: number
  status?: HistoryStatus
  type?: CrabType
  q?: string
  skip?: number
  take?: number
}

export interface CompareCheck {
  id: number
  checkedAt: string
  weightG: number | null
  pct: number | null
  photoUrl: string | null
}

/** แท็บ "ก่อน-หลัง" — ปูที่ยังเลี้ยงอยู่ที่เช็คแล้ว ≥ 2 ครั้ง */
export interface CrabCompare {
  id: number
  name: string
  type: CrabType
  box: { code: string; side: BoxSide } | null
  lotReceivedAt: string
  checks: number
  first: CompareCheck
  prev: CompareCheck
  last: CompareCheck
}

// ── ชุมชน & สอน (P8) ─────────────────────────────────────────────────

export type IdeaStatus = 'PENDING' | 'IN_PROGRESS' | 'DONE' | 'DECLINED'
export type IdeaSort = 'top' | 'new'

export interface Idea {
  id: number
  title: string
  body: string | null
  status: IdeaStatus
  /** คำตอบจากทีมงาน (ทุกคนเห็น) */
  reply: string | null
  repliedAt: string | null
  likeCount: number
  liked: boolean
  mine: boolean
  /** ชื่อผู้เขียน (ไม่มีชื่อ = "สมาชิก") — ไม่มีอีเมล */
  authorName: string
  createdAt: string
  updatedAt: string
  /** หลังบ้านเท่านั้น */
  authorId?: number
  authorEmail?: string | null
}

export interface IdeaPage {
  total: number
  counts: Record<IdeaStatus, number>
  /** แถบ "ตอนนี้กำลังพัฒนา: …" (ว่าง = ซ่อน) */
  nowBuilding: string | null
  items: Idea[]
}

export interface IdeaQuery {
  status?: IdeaStatus
  mine?: boolean
  sort?: IdeaSort
  skip?: number
  take?: number
}

export type BugStatus = 'RECEIVED' | 'FIXING' | 'FIXED' | 'NEED_INFO'
export interface BugPhoto {
  url: string
  publicId?: string | null
}
/** เครื่องที่ใช้ — หน้าเว็บเก็บให้เองตอนแจ้ง */
export interface BugDevice {
  ua?: string
  screen?: string
  theme?: string
  app?: string
  lang?: string
}

export interface BugRow {
  id: number
  excerpt: string
  photo: string | null
  pageTitle: string | null
  status: BugStatus
  userUnread: boolean
  adminUnread: boolean
  comments: number
  lastActivityAt: string
  createdAt: string
  /** หลังบ้านเท่านั้น */
  user?: { id: number; name: string | null; email: string }
}

export interface BugComment {
  id: number
  fromAdmin: boolean
  body: string | null
  photos: BugPhoto[]
  /** ทีมงานเปลี่ยนสถานะพร้อมข้อความนี้ */
  status: BugStatus | null
  createdAt: string
}

export interface BugDetail {
  id: number
  body: string
  photos: BugPhoto[]
  page: string | null
  pageTitle: string | null
  device: BugDevice | null
  status: BugStatus
  userUnread: boolean
  adminUnread: boolean
  lastActivityAt: string
  createdAt: string
  comments: BugComment[]
  /** หลังบ้านเท่านั้น */
  user?: { id: number; name: string | null; email: string }
}

export interface NewBugInput {
  body: string
  photos?: BugPhoto[]
  page?: string | null
  pageTitle?: string | null
  device?: BugDevice | null
}

export interface AdminBugPage {
  total: number
  counts: Record<BugStatus, number>
  /** ยังไม่ได้อ่านทั้งหมด (ไม่ขึ้นกับตัวกรอง) */
  unread: number
  items: BugRow[]
}

export type AnnouncementKind = 'MUST_READ' | 'GENERAL'

export interface Announcement {
  id: number
  kind: AnnouncementKind
  title: string
  body: string
  linkUrl: string | null
  startsAt: string
  expiresAt: string | null
  /** ผู้ใช้คนนี้รับทราบ/ปิดการ์ดแล้ว */
  acked: boolean
}

export interface AdminAnnouncement extends Omit<Announcement, 'acked'> {
  createdAt: string
  ackCount: number
  state: 'SCHEDULED' | 'ACTIVE' | 'EXPIRED'
}

export interface AnnouncementInput {
  kind: AnnouncementKind
  title: string
  body: string
  linkUrl?: string | null
  startsAt?: string | null
  expiresAt?: string | null
}

/** เนื้อหาที่แอดมินตั้ง: แถบกำลังพัฒนา + ลิงก์คลิปสอนต่อเรื่อง + บทความที่เผยแพร่แล้ว (L1) */
export interface SiteContent {
  nowBuilding: string | null
  videos: Record<string, string>
  /** key บทความศูนย์การเรียนรู้ที่เผยแพร่แล้ว (ตัวบทความอยู่ที่ content/learn) */
  published: string[]
}

/** ศูนย์การเรียนรู้ (L1): ลิงก์คลิปต่อเรื่องสอน + บทความที่เผยแพร่แล้ว */
export interface LearnContent {
  videos: Record<string, string>
  published: string[]
}

// ── หมู่บ้านฟาร์ม (P9) ───────────────────────────────────────────────
export type Facing = 'u' | 'd' | 'l' | 'r'
/** สิทธิ์ของ "เรา" ต่อฟาร์มของคนหนึ่ง */
export type VillageAccessState = 'SELF' | 'APPROVED' | 'OPEN' | 'PENDING' | 'DENIED' | 'NONE'

/** หน้าตาตัวละคร — ทุกค่าเป็นคีย์จาก lib/village/{avatarParts,mounts,pets}.ts · สีเป็น hex */
export interface FarmAvatarConfig {
  skin?: string
  face?: string
  hair?: string
  hairColor?: string
  shirt?: string
  shirtColor?: string
  pants?: string
  pantsColor?: string
  hat?: string | null
  hatColor?: string
  accessory?: string | null
  mount?: string | null
  mountColor?: string
  /** ขึ้นหลังอยู่ไหม — แยกจาก mount เพื่อลงจากหลังโดยไม่ลืมว่าเลือกตัวไหน */
  riding?: boolean
  pet?: string | null
  petColor?: string
}

/** ข้อมูลคนอื่นเท่าที่เห็นได้ (ไม่มีอีเมล) */
export interface VillagePerson {
  id: number
  name: string | null
  avatarUrl: string | null
  farmAvatar: FarmAvatarConfig | null
}

export interface VillageUser extends VillagePerson {
  systems: { id: number; name: string; villageOpen: boolean; canVisit: boolean }[]
  access: VillageAccessState
  accessId: number | null
}

export interface VillageRequest {
  id: number
  status: 'PENDING' | 'APPROVED'
  message: string | null
  requestedAt: string
  visitor: VillagePerson
}

export interface MyVillage {
  me: VillagePerson
  joined: boolean
  systems: { id: number; name: string; villageOpen: boolean }[]
  /** คนขอเข้าชมฟาร์มเรา (รอตัดสิน) */
  requests: VillageRequest[]
  /** คนที่เราอนุญาตไว้ (ถอนได้) */
  visitors: VillageRequest[]
  /** คำขอของเราที่รอเจ้าของฟาร์ม */
  outgoing: { id: number; ownerId: number; requestedAt: string }[]
  /** จดหมายใหม่ในฟาร์มเรา */
  letters: { id: number; systemId: number; systemName: string; body: string; mood: string | null; createdAt: string; author: VillagePerson }[]
  /** เจ้าของฟาร์มตอบจดหมายของเราแล้ว */
  replies: { id: number; systemId: number; systemName: string; body: string; reply: string; repliedAt: string; owner: VillagePerson }[]
}

/** ของตกแต่ง 1 ชิ้น — พิกัดเป็นช่องตาราง ไม่ใช่พิกเซล */
export interface FarmDecorItem {
  id?: number
  kind: string
  x: number
  y: number
  z: number
  rot: 0 | 90 | 180 | 270
  /** เปอร์เซ็นต์ 50–200 */
  scale: number
  flip: boolean
  variant?: string | null
}

export interface FarmLetter {
  id: number
  x: number
  y: number
  body: string
  mood: string | null
  reply: string | null
  repliedAt: string | null
  readAt: string | null
  createdAt: string
  authorId: number
  author: VillagePerson
}

/** ปู 1 ตัวเท่าที่แขกเห็น (ยืนดูกล่อง) — ไม่มีต้นทุน/ล็อต/ลูกค้า */
export interface FarmCrab {
  id: number
  name: string
  type: CrabType
  cableTieColor: string | null
  lastWeightG: number | null
  lastPct: number | null
  lastPhotoUrl: string | null
  lastCheckedAt: string | null
  /** เลี้ยงมากี่วัน (นับจากวันรับปูเข้าล็อต) */
  days: number
}

export interface FarmBox {
  id: number
  side: BoxSide
  row: number
  col: number
  code: string
  crabs: FarmCrab[]
}

export interface FarmSnapshot {
  system: { id: number; name: string; layout: SystemLayout; ownerId: number; villageOpen: boolean; owner: VillagePerson }
  boxes: FarmBox[]
  decor: FarmDecorItem[]
  letters: FarmLetter[]
  isOwner: boolean
}

export interface FarmLogbook {
  params: { id: number; key: string | null; name: string; unit: string; color: string; min: number | null; max: number | null }[]
  tests: { id: number; testedAt: string; values: { paramId: number; value: number; status: 'LOW' | 'HIGH' | 'OK' | 'NA' }[] }[]
}

/** ตัวละครคนอื่นที่อยู่ในฟาร์มตอนนี้ (WebSocket) */
export interface PresenceUser {
  userId: number
  name: string | null
  avatarUrl: string | null
  farmAvatar: FarmAvatarConfig | null
  x: number
  y: number
  f: Facing
}

/** เหตุการณ์จากห้องหมู่บ้าน (WebSocket) — ข้อความ "เคาะ" ให้ไปโหลดใหม่เอง */
export type VillageEvent =
  | { t: 'village.entered'; systemId: number; peers: PresenceUser[] }
  | { t: 'village.join'; systemId: number; peer: PresenceUser }
  | { t: 'village.leave'; systemId: number; userId: number }
  | { t: 'village.move'; systemId: number; userId: number; x: number; y: number; f: Facing }
  | { t: 'village.emote'; systemId: number; userId: number; emote: string }
  | { t: 'village.letter'; systemId: number }
  | { t: 'village.decor'; systemId: number }
  | { t: 'village.kicked'; systemId: number }
  /** ต่อสายใหม่ได้แล้ว (อาจพลาดอะไรไป → โหลดใหม่) */
  | { t: 'village.reconnected' }
