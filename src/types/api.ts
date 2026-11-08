// ════════════════════════════════════════════════════════════════════
//  Types ของ backend express-farmland — สะท้อนจาก API.md / prisma schema
//  เงิน/Decimal backend คืนเป็น number แล้ว; วันที่เป็น ISO string
//  ⚠️ ถ้า backend แก้ schema/route ให้อัปเดตไฟล์นี้ + API.md ให้ตรงกัน
// ════════════════════════════════════════════════════════════════════

// ── auth ────────────────────────────────────────────────────────────────
export type Role = 'ADMIN' | 'FARM_OWNER'

/** ค่าตั้งค่า UI ต่อผู้ใช้ (จำข้ามเครื่อง) — Phase 22: โหมดสอน */
export interface UiPrefs {
  tourDoneAt?: string | null
  tourSkipped?: boolean
  tourVersion?: number
}

export interface AuthUser {
  id: number
  email: string
  name: string | null
  role: Role
  avatarUrl?: string | null // รูปโปรไฟล์จาก OAuth (ข้อ 4.5)
  uiPrefs?: UiPrefs | null
}

export interface AuthResult {
  accessToken: string
  refreshToken: string
  user: AuthUser
}

// ── enums ──────────────────────────────────────────────────────────────
export type SystemStatus = 'ACTIVE' | 'INACTIVE'
export type BoxStatus = 'EMPTY' | 'OCCUPIED'
export type CrabType = 'MEAT' | 'EGG' | 'UNKNOWN'
export type CrabSex = 'MALE' | 'INTERSEX' | 'FEMALE' | 'UNKNOWN'
export type CrabGrade = 'A' | 'B'
export type CrabStatus = 'FATTENING' | 'READY' | 'SOLD' | 'DEAD'
export type WaterParam =
  | 'PH'
  | 'ALKALINITY'
  | 'MAGNESIUM'
  | 'CALCIUM'
  | 'POTASSIUM'
  | 'SALINITY'
  | 'AMMONIA'
  | 'NITRITE'
export type SubstanceCategory = 'MINERAL' | 'MICROORGANISM' | 'OTHER'
export type RuleCondition = 'BELOW_MIN' | 'ABOVE_MAX'
export type DosingActionType = 'DOSE' | 'MEASURE_NEXT' | 'NOTE'
export type ReminderType =
  | 'WATER_TEST'
  | 'DOSING'
  | 'FRESHWATER_TOPUP'
  | 'FEEDING'
  | 'SCRAP_COLLECT'
  | 'FILTER_CLEAN'
  | 'SUBSTANCE_PREP'
  | 'RESTOCK'
  | 'CRAB_CHECK'
  | 'CUSTOM'
export type ScheduleKind = 'INTERVAL_DAYS' | 'INTERVAL_MONTHS' | 'CRON' | 'EVENT'
export type TriggerEvent = 'AFTER_FRESHWATER' | 'AFTER_WATER_TEST' | 'AFTER_FEEDING'
export type TaskStatus = 'PENDING' | 'DONE' | 'SKIPPED' | 'CANCELLED'
export type ContactType = 'BUYER' | 'SELLER' | 'BOTH'
export type TxnKind = 'BUY' | 'SELL'
export type TxnStatus = 'QUOTE' | 'CONFIRMED' | 'DONE' | 'CANCELLED'
export type OutreachStatus = 'PENDING' | 'CONTACTED' | 'HAS_STOCK' | 'NO_STOCK' | 'DEALT'
export type LedgerKind = 'INCOME' | 'EXPENSE'
export type LedgerCategory =
  | 'CRAB_SALE'
  | 'CRAB_PURCHASE'
  | 'FOOD'
  | 'SUBSTANCE'
  | 'EQUIPMENT'
  | 'OTHER'

// ── A. ฮาร์ดแวร์ ────────────────────────────────────────────────────────
export interface CrabSystem {
  id: number
  name: string
  location: string | null
  waterVolumeL: number | null
  minLevelNote: string | null
  maxLevelNote: string | null
  status: SystemStatus
  ownerId: number | null
  notifyEmail: string | null // อีเมลแจ้งเตือนเฉพาะระบบ (ข้อ 4)
  eggCheckDays: number | null // เกณฑ์เลี้ยงครบกี่วันควรเช็คปูไข่ (ข้อ 3)
  meatCheckDays: number | null // เกณฑ์เลี้ยงครบกี่วันควรเช็คปูเนื้อ (ข้อ 3)
  sizeBuckets: SizeBucket[] | null // ช่วงไซส์ (ตัวโล) สำหรับข้อความโพสต์ (ข้อ 5)
  receiptSettings: ReceiptSettings | null // ตั้งค่าใบเสร็จ/ใบเสนอราคา (ข้อ 3)
  reportSettings: ReportSettings | null // ตั้งค่ารายงาน/คำนวณราคาปู (ต้นทุนคงที่ + เรทไซส์)
  weatherLat: number | null // พิกัดการ์ดสภาพอากาศ (ข้อ 2.2)
  weatherLng: number | null
  weatherPlace: string | null
  publicEnabled: boolean // เปิดหน้าร้าน public (ข้อ 5)
  publicSlug: string | null // โทเคนใน URL /shop/:slug
  villageOpen?: boolean // เปิดฟาร์มให้ผู้ใช้ที่ล็อกอินทุกคนเข้าชม (Phase 23 — คนละเรื่องกับ publicEnabled)
  note: string | null
  createdAt: string
  updatedAt: string
}

export interface SizeBucket {
  minPerKilo: number // ตัวต่อโล ต่ำสุดของช่วง (เช่น 4)
  maxPerKilo: number // ตัวต่อโล สูงสุดของช่วง (เช่น 5)
}

// ── หน้าร้าน public (ข้อ 5) — จาก GET /public/shop/:slug ──
export interface PublicShopCrab {
  id: number
  code: string | null
  type: CrabType
  weightG: number | null
  firmnessPct: number | null
  cableTieColor: string | null
  price: number | null // = ราคา/กก. × น้ำหนัก (คำนวณจาก backend)
  imageUrl: string | null // รูปปูล่าสุด (จากรอบวัด MEASURE) — null = ไม่มีรูป
  daysRaised: number | null // จำนวนวันเลี้ยง (นับจาก purchaseDate)
}
export interface PublicShop {
  shop: {
    name: string
    logoUrl: string | null
    color: string | null
    footerNote: string | null
    priceEgg: number | null
    priceMeat: number | null
  }
  crabs: PublicShopCrab[]
}

// ── ตั้งค่ารายงาน/คำนวณราคาปู ต่อระบบ (เมนู "รายงาน") ──
export interface ReportFixedCost {
  label: string // ชื่อรายการ เช่น ค่าไฟ / ค่าแรง
  monthly: number // ต้นทุนต่อเดือน (บาท)
}
export interface ReportSizeTier {
  label: string // ชื่อเรท เช่น L / 3-4 ตัวโล
  minG: number // น้ำหนักต่ำสุดของเรท (กรัม)
  maxG: number // น้ำหนักสูงสุดของเรท (กรัม)
  perKilo?: number | null // A = จำนวนตัว/กก. (ใช้ตัวที่ใหญ่กว่า เช่น "3-4 ตัวโล" ใส่ 3) — optional เพื่อรองรับ tier เก่าที่บันทึกก่อนมีคอลัมน์นี้
  pricePerKilo: number // C = ราคาของเรท
  divisorG: number // B = ค่าเฉลี่ยจำนวน ≈ 1000 ÷ A (เช่น A=3 → 333)
}
export interface ReportSettings {
  fixedCosts?: ReportFixedCost[] | null // ต้นทุนคงที่รายเดือน
  daysPerMonth?: number | null // ตัวหารต่อวัน (ดีฟอลต์ 30)
  boxCount?: number | null // ตัวหารต่อกล่อง (ดีฟอลต์ = จำนวนกล่อง)
  sizeTiers?: ReportSizeTier[] | null // เรทไซส์ + ราคา
}

// ตั้งค่าใบเสร็จ/ใบเสนอราคาต่อระบบปู (ข้อ 3) — โลโก้/สี/ชื่อร้าน/หมายเหตุ/ลำดับบล็อก
export interface ReceiptSettings {
  shopName?: string | null
  logoUrl?: string | null
  color?: string | null // สี accent ของเอกสาร (hex)
  footerNote?: string | null // หมายเหตุมุมซ้ายล่าง (3.4)
  blockOrder?: string[] | null // ลำดับบล็อก (3.5)
  priceEgg?: number | null // ราคา/กก. ปูไข่ (หน้าร้าน public ข้อ 5)
  priceMeat?: number | null // ราคา/กก. ปูเนื้อ
}

export interface CrabBox {
  id: number
  systemId: number
  code: string
  label: string | null
  color: string | null // สีพื้นกล่อง ปรับเองได้ (ข้อ 1.11)
  status: BoxStatus
  note: string | null
}

export interface FilterTank {
  id: number
  systemId: number
  name: string
  mediaType: string | null
  cleanIntervalDays: number | null
  lastCleanedAt: string | null
}

// ── B. ปู ───────────────────────────────────────────────────────────────
export interface Crab {
  id: number
  code: string | null
  systemId: number
  boxId: number | null
  cableTieColor: string | null // สีเคเบิ้ลไทล์รัดกล้ามแยกตัว (ข้อ 2.2)
  feedingNote: string | null // พฤติกรรมการกิน (ข้อ 4)
  lastCheckedAt: string | null // วันเช็คไข่/เนื้อล่าสุด (ข้อ 3, 8)
  lastFedAt: string | null // ให้อาหารล่าสุด (ข้อ 3.6)
  type: CrabType
  sex: CrabSex
  grade: CrabGrade | null
  sourceSellerId: number | null
  buyerId: number | null
  lockedForBuyerId: number | null
  purchasePrice: number | null
  purchaseDate: string | null
  weightG: number | null
  startFirmnessPct: number | null
  currentFirmnessPct: number | null
  readyAt: string | null
  sellPrice: number | null
  sellDate: string | null
  status: CrabStatus
  round: number | null
  note: string | null
  deletedAt?: string | null // ข้อ 4.3: soft delete
}

// ── ประวัติแยกโซน (ข้อ 8) — คืนจาก GET /crabs/:id ──
export type CrabHistoryZone = 'MEASURE' | 'CLASSIFY' | 'FEEDING' | 'SOURCE'

export interface CrabHistory {
  id: number
  crabId: number
  zone: CrabHistoryZone | string
  snapshot: Record<string, unknown>
  recordedAt: string
}

export interface CrabDetail extends Crab {
  history: CrabHistory[]
}

// ── ประวัติปูทุกตัว (ข้อ 4.3) — จาก GET /crabs/log (รวมขายแล้ว/ถูกลบ) ──
export interface CrabLogEntry extends Crab {
  box: { id: number; code: string; label: string | null } | null
  buyer: { id: number; name: string } | null
  history: CrabHistory[]
}

// ── ภาพรวมพัฒนาการปู before/after (ข้อ 2) — จาก GET /crabs/progress ──
export interface MeasureRound {
  recordedAt: string
  measuredAt: string | null // = lastCheckedAt ในรอบนั้น
  weightG: number | null
  firmnessPct: number | null
  imageUrl: string | null
}
export interface CrabProgress {
  id: number
  code: string | null
  boxId: number | null
  boxCode: string | null
  boxLabel: string | null // ชื่อกล่องที่ผู้ใช้ตั้งเอง (ใช้แทน code ถ้ามี)
  type: CrabType
  cableTieColor: string | null
  status: CrabStatus
  before: MeasureRound | null // รอบก่อนหน้า
  after: MeasureRound | null // รอบล่าสุด
  deltaDays: number | null // จำนวนวัน before → after
}

/** AI ประเมิน % ไข่จากรูปส่องไข่ — จาก POST /crabs/egg-estimate (ฟีดแบ็ค 2026-10-17 ข้อ 1.2) */
export interface EggEstimate {
  usable: boolean // false = รูปนี้อ่านไม่ได้ (ไม่ได้ส่องไฟ/มืด/เบลอ) → eggPct = null
  eggPct: number | null // ปัดทีละ 5
  confidence: 'high' | 'medium' | 'low'
  reason: string // สิ่งที่ AI เห็น (ภาษาไทยสั้น ๆ)
  referenceCount: number // จำนวนรูปตัวอย่างของฟาร์มที่ใช้เทียบ
  previousPct: number | null // % รอบก่อนของปูตัวเดียวกัน (ถ้ามี)
  model: string
}

// ── B2. แผนให้อาหาร + รอบให้อาหาร (Phase 21) ──────────────────────────
export type FeedingRoundStatus = 'OPEN' | 'COMPLETED' | 'SKIPPED'
/** อาหารของรอบ (Phase 24) — null = ยังไม่เลือก */
export type FoodType = 'FISH' | 'SHELLFISH' | 'MIXED'
/** ผลการกินแบบติ๊กทีเดียว — server แปลงเป็นป้ายเดิมจากอาหารของรอบ */
export type EatResult = 'ATE' | 'LITTLE' | 'NONE'

/** แผน "ให้ onDays วัน เว้น offDays วัน" — 1/1 = วันเว้นวัน, 2/1 = 2 เว้น 1, 1/0 = ทุกวัน */
export interface FeedingPlan {
  id: number
  systemId: number
  onDays: number
  offDays: number
  anchorDate: string
  timeOfDay: string // "HH:mm"
  recordLeadHours: number // เดินเก็บเศษ+บันทึกหลังให้อาหารกี่ ชม.
  active: boolean
  nextDueAt: string | null
  lastRunAt: string | null
  note: string | null
  preview?: { date: string; feed: boolean }[] // พรีวิววันให้อาหาร 14 วันข้างหน้า
}

export interface FeedingRoundCrab {
  crabId: number
  code: string | null
  boxId: number | null
  boxCode: string | null
  cableTieColor: string | null
  recorded: boolean
  tags: string[]
  note: string | null
  score: number | null
  recordedAt: string | null
  recordedByUserId: number | null
  recordedByName: string | null
}

export interface FeedingRoundBox {
  boxId: number
  code: string | null
  label: string | null
  total: number
  recorded: number
  done: boolean // บันทึกครบทุกตัวในกล่องนี้แล้ว → ป้ายหาย
}

export interface FeedingRoundStats {
  normalCount: number // กินปกติ (100 คะแนน)
  lowCount: number
  noneCount: number
  avgScore: number | null
  recordedCount: number
  expectedCount: number
}

/** snapshot รอบเต็ม — REST และ WebSocket คืนก้อนเดียวกัน */
export interface FeedingRound {
  id: number
  systemId: number
  planId: number | null
  feedDate: string // "YYYY-MM-DD"
  dueAt: string
  recordDueAt: string
  status: FeedingRoundStatus
  startedAt: string | null
  completedAt: string | null
  foodType: FoodType | null
  foodGrams: number | null // กรัมรวมทั้งระบบ
  total: number
  recorded: number
  remaining: number
  boxes: FeedingRoundBox[]
  crabs: FeedingRoundCrab[]
  stats: FeedingRoundStats
}

/** สรุปรอบย้อนหลัง (จาก GET /systems/:id/feeding-rounds) */
export interface FeedingRoundSummary {
  id: number
  systemId: number
  feedDate: string
  dueAt: string
  status: FeedingRoundStatus
  startedAt: string | null
  completedAt: string | null
  expectedCount: number
  recordedCount: number
  normalCount: number
  avgScore: number | null
  foodType: FoodType | null
  foodGrams: number | null
}

// ── วิเคราะห์อาหาร (GET /systems/:id/feeding-analysis) ──
export type FoodKey = FoodType | 'UNKNOWN'

export interface FeedingFoodTotal {
  rounds: number
  roundsWithGrams: number
  grams: number
  entries: number // ปู×มื้อ ที่บันทึก
  ate: number
  little: number
  none: number
  avgScore: number | null
}

export interface FeedingGrowthSummary {
  intervals: number
  crabs: number
  avgDays: number | null
  pctSamples: number
  avgPctPerWeek: number | null
  medianPctPerWeek: number | null
  weightSamples: number
  avgWeightPerWeek: number | null
  gramsSamples: number
  gramsPerPct: number | null // กรัมอาหารต่อ %ไข่ที่เพิ่ม 1%
}

export interface FeedingAnalysisRound {
  id: number
  feedDate: string
  status: FeedingRoundStatus
  foodType: FoodType | null // ที่บันทึกไว้จริง
  effectiveFood: FoodKey // ที่ใช้คำนวณ (อนุมานจากป้ายถ้ายังไม่เคยเลือก)
  inferred: boolean
  foodGrams: number | null
  recorded: number
  ate: number
  little: number
  none: number
  avgScore: number | null
}

export interface FeedingGrowthInterval {
  crabId: number
  crabCode: string | null
  boxCode: string | null
  crabType: CrabType
  from: string
  to: string
  days: number
  pctFrom: number | null
  pctTo: number | null
  pctPerWeek: number | null
  weightFrom: number | null
  weightTo: number | null
  weightPerWeek: number | null
  fishMeals: number
  shellMeals: number
  fishShare: number
  group: FoodType
  grams: number | null
}

export interface FeedingAnalysis {
  range: { from: string | null; to: string | null; firstFeedDate: string | null; lastFeedDate: string | null }
  settings: { minIntervalDays: number; majorityShare: number }
  totals: Record<FoodKey, FeedingFoodTotal>
  byWeek: ({ week: string } & Record<FoodKey, { rounds: number; grams: number }>)[]
  growth: Partial<Record<CrabType, Record<FoodType, FeedingGrowthSummary>>>
  rounds: FeedingAnalysisRound[]
  intervals: FeedingGrowthInterval[]
}

/** หลอดพลัง — คะแนนการกินเฉลี่ย N รอบล่าสุดต่อปู */
export interface CrabEnergy {
  crabId: number
  boxId: number | null
  avgScore: number
  samples: number // มีข้อมูลกี่รอบ (น้อย = ยังเชื่อไม่ได้มาก)
  lastScore: number | null
  lastRecordedAt: string | null
  series: (number | null)[] // เก่า→ใหม่
}

// ผลอัปโหลดรูป (Cloudinary) — จาก POST /uploads/crab-image
export interface UploadResult {
  url: string
  publicId: string
}

// ── C. น้ำ ──────────────────────────────────────────────────────────────
export interface WaterTest {
  id: number
  systemId: number
  testedAt: string
  ph: number | null
  alkalinity: number | null
  magnesium: number | null
  calcium: number | null
  potassium: number | null
  salinity: number | null
  ammonia: number | null
  nitrite: number | null
  note: string | null
  taskId: number | null
}

export type RecStatus = 'BELOW_MIN' | 'ABOVE_MAX' | 'OK' | 'NO_TARGET'

export interface DosingRecommendation {
  parameter: WaterParam
  current: number
  status: RecStatus
  target: { min: number | null; max: number | null }
  action?: DosingActionType
  substance?: { id: number; name: string; unit: string }
  dose?: number
  doseUnit?: string
  message?: string
  stale?: boolean // ค่านี้ยกมาจากรอบก่อน (รอบล่าสุดไม่ได้วัด) — ข้อ 2.1
}

export interface WaterTestResult {
  waterTest: WaterTest
  recommendations: DosingRecommendation[]
  closedTaskId?: number | null
  dosingTaskId?: number | null
}

export interface WaterTarget {
  id: number
  systemId: number
  parameter: WaterParam
  minTarget: number | null
  maxTarget: number | null
  unit: string | null
}

export interface Substance {
  id: number
  name: string
  category: SubstanceCategory
  unit: string
  needsPrep: boolean
  prepLeadDays: number | null
  needsRepurchase: boolean
  note: string | null
  active: boolean
}

export interface DosingCalibration {
  id: number
  systemId: number
  substanceId: number
  parameter: WaterParam
  effectPerUnit: number
  unit: string
  note: string | null
}

export interface DosingRule {
  id: number
  systemId: number | null
  parameter: WaterParam
  condition: RuleCondition
  actionType: DosingActionType
  substanceId: number | null
  fixedDose: number | null
  message: string | null
  active: boolean
}

// ── D. Reminder ─────────────────────────────────────────────────────────
export interface ReminderRule {
  id: number
  systemId: number | null
  type: ReminderType
  title: string
  scheduleKind: ScheduleKind
  intervalValue: number | null
  cronExpr: string | null
  triggerEvent: TriggerEvent | null
  timeOfDay: string | null
  leadDays: number | null
  reNotifyEveryMin: number
  payload: Record<string, unknown> | null
  active: boolean
  lastRunAt: string | null
  nextRunAt: string | null
}

export interface Task {
  id: number
  ruleId: number | null
  systemId: number | null
  userId: number | null
  type: ReminderType
  title: string
  detail: string | null
  dueAt: string
  status: TaskStatus
  completedAt: string | null
  lastNotifiedAt: string | null
  notifyCount: number
  linkType: string | null
  linkId: number | null
  parentTaskId: number | null
  createdAt: string
}

// ประวัติรอบที่ผ่านมาของงานตามรอบ (ข้อ 2.3) — งานพี่น้องที่ปิด/ข้ามแล้ว
export interface TaskHistoryEntry {
  id: number
  status: TaskStatus
  completedAt: string | null
  dueAt: string
  title: string
  type: ReminderType
}

// ── E. คู่ค้า ───────────────────────────────────────────────────────────
export interface Contact {
  id: number
  name: string
  type: ContactType
  phone: string | null
  lineId: string | null
  isRegular: boolean
  note: string | null
  active: boolean
}

export interface Transaction {
  id: number
  contactId: number
  kind: TxnKind
  status: TxnStatus
  crabId: number | null
  qty: number
  pricePerUnit: number
  totalPrice: number
  costBasis: number | null
  profit: number | null
  round: number | null
  occurredAt: string | null
  note: string | null
}

export interface TxnFinancials {
  qty: number
  pricePerUnit: number
  totalPrice: number
  costBasis: number | null
  profit: number | null
}

export interface OutreachLog {
  id: number
  contactId: number
  round: number
  kind: TxnKind
  status: OutreachStatus
  contactedAt: string | null
  note: string | null
}

// ── F. การเงิน ──────────────────────────────────────────────────────────
export interface LedgerEntry {
  id: number
  systemId: number | null
  kind: LedgerKind
  category: string
  amount: number
  occurredAt: string
  transactionId: number | null
  note: string | null
}

export interface FinanceCategoryRow {
  category: string
  income: number
  expense: number
  net: number
}

export interface FinanceMonthRow {
  month: string // YYYY-MM
  income: number
  expense: number
  net: number
}

export interface FinanceSummary {
  totalIncome: number
  totalExpense: number
  net: number
  entryCount: number
  byCategory: FinanceCategoryRow[]
  byMonth: FinanceMonthRow[]
}

export interface CrabAnalyticItem {
  id: number
  code: string | null
  type: CrabType
  weightG: number | null
  currentFirmnessPct: number | null
  purchasePrice: number | null
  sellPrice: number | null
  profit: number | null
  durationDays: number | null
  profitPerDay: number | null
}

export interface CrabAnalytics {
  soldCount: number
  totalProfit: number
  avgProfit: number | null
  avgDurationDays: number | null
  avgProfitPerDay: number | null
  avgWeightG: number | null
  avgFirmnessPct: number | null
  byStatus: Record<string, number>
  items: CrabAnalyticItem[]
}

// ── G. คลังของ ──────────────────────────────────────────────────────────
export type InventoryCategory = 'FOOD' | 'SUBSTANCE' | 'EQUIPMENT' | 'OTHER'

export interface InventoryItem {
  id: number
  name: string
  category: InventoryCategory
  substanceId: number | null
  currentQty: number
  unit: string
  lowThreshold: number | null
  note: string | null
}

export interface DashboardOverview {
  systemCount: number
  crabs: Record<string, number>
  boxes: Record<string, number>
  pendingTasks: number
  finance: {
    totalIncome: number
    totalExpense: number
    net: number
  }
}

// ── H. หมู่บ้านฟาร์ม (Phase 23) ──────────────────────────────────────────
/** สถานะสิทธิ์ของ "เรา" ต่อฟาร์มของคนหนึ่ง */
export type VillageAccessState = 'SELF' | 'APPROVED' | 'PENDING' | 'DENIED' | 'OPEN' | 'NONE'
export type FarmAccessStatus = 'PENDING' | 'APPROVED' | 'DENIED'
export type Facing = 'u' | 'd' | 'l' | 'r'

/** หน้าตาตัวละคร — ทุกค่าเป็นคีย์จากแคตตาล็อกใน lib/village/avatarParts.ts */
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
  // ── สัตว์ขี่ + สัตว์เลี้ยง (ข้อ 8/10 ฟีดแบ็ค 2026-08-13) — คีย์จาก lib/village/{mounts,pets}.ts
  // อยู่ในนี้เพราะ "คนอื่นต้องเห็น" (uiPrefs เป็นค่าส่วนตัว) และไม่ต้อง migrate (farmAvatar เป็น Json)
  mount?: string | null
  mountColor?: string
  /** ขึ้นหลังอยู่ไหม — แยกจาก mount เพื่อลงจากหลังโดยไม่ลืมว่าเลือกตัวไหนไว้ */
  riding?: boolean
  pet?: string | null
  petColor?: string
}

/** ข้อมูลผู้ใช้เท่าที่คนอื่นเห็นได้ (ไม่มี email ยกเว้น admin) */
export interface VillagePerson {
  id: number
  name: string | null
  avatarUrl: string | null
  farmAvatar: FarmAvatarConfig | null
}

export interface VillageUser extends VillagePerson {
  email: string | null
  systems: { id: number; name: string; villageOpen: boolean }[]
  access: VillageAccessState
  canVisit: boolean
  accessId: number | null
}

export interface FarmAccess {
  id: number
  status: FarmAccessStatus
  message?: string | null
  requestedAt: string
  decidedAt?: string | null
  revokedAt?: string | null
  visitor?: VillagePerson
  owner?: VillagePerson
}

export interface MyVillage {
  me: VillagePerson
  systems: { id: number; name: string; villageOpen: boolean }[]
  grantsGiven: FarmAccess[]
  grantsReceived: FarmAccess[]
}

export interface VillageInbox {
  pending: FarmAccess[]
  unreadLetters: number
  unreadReplies: number
}

/** ของตกแต่ง 1 ชิ้น — พิกัดเป็นช่องตาราง (tile) ไม่ใช่พิกเซล */
export interface FarmDecorItem {
  id?: number
  kind: string
  x: number
  y: number
  z: number
  rot: 0 | 90 | 180 | 270
  scale: number // เปอร์เซ็นต์ 50–200
  flip: boolean
  variant?: string | null
}

export interface FarmLetter {
  id: number
  x: number
  y: number
  body: string
  mood?: string | null
  reply?: string | null
  repliedAt?: string | null
  readAt?: string | null
  createdAt: string
  authorId: number
  author: VillagePerson
}

/**
 * ปู 1 ตัวอย่างที่หน้าฟาร์มเห็น (ข้อ 1/7 ฟีดแบ็ค 2026-08-13)
 * = ทุกอย่างที่ "มองเห็นได้จากการยืนดูกล่อง" — ไม่มีต้นทุน/ผู้ขาย/คนจอง
 * (purchaseDate มีเฉพาะตอนเป็นเจ้าของฟาร์ม)
 */
export interface FarmCrab {
  id: number
  code: string | null
  boxId: number | null
  type: CrabType
  sex: CrabSex
  grade: CrabGrade | null
  status: CrabStatus
  weightG: number | null
  currentFirmnessPct: number | null
  cableTieColor: string | null
  feedingNote: string | null
  lastCheckedAt: string | null
  ageDays: number | null
  purchaseDate?: string | null
}

/** กล่องปูอย่างที่หน้าหมู่บ้านเห็น — ไม่มีข้อมูลเชิงธุรกิจ (ราคา/ต้นทุน) */
export interface FarmBox {
  id: number
  code: string
  label: string | null
  color: string | null
  status: BoxStatus
  crabCount: number
  crabs: FarmCrab[]
}

/** รายละเอียดปู 1 ตัวในฟาร์ม — จาก GET /village/farms/:id/crabs/:crabId */
export interface FarmCrabDetail {
  crab: FarmCrab & {
    box: { id: number; code: string; label: string | null } | null
    createdAt: string
    note?: string | null
    purchasePrice?: number | null
    sourceSellerId?: number | null
    lockedForBuyerId?: number | null
  }
  history: CrabHistory[]
  canEdit: boolean
}

/** สมุดบันทึกฟาร์ม (แท่นหนังสือ ข้อ 9) — ค่าน้ำ + พัฒนาการปูของฟาร์มนั้น */
export interface FarmLogbook {
  tests: WaterTest[]
  targets: WaterTarget[]
  progress: CrabProgress[]
}

export interface FarmSnapshot {
  system: {
    id: number
    name: string
    ownerId: number | null
    owner: VillagePerson | null
    villageOpen: boolean
  }
  boxes: FarmBox[]
  decor: Required<FarmDecorItem>[]
  letters: FarmLetter[]
  canEdit: boolean
}

/** ตัวละคร 1 คนที่กำลังเดินอยู่ในฟาร์ม (มาจาก WebSocket — ไม่ได้เก็บใน DB) */
export interface PresenceUser {
  userId: number
  name: string | null
  avatarUrl: string | null
  farmAvatar: FarmAvatarConfig | null
  x: number
  y: number
  f: Facing
}
