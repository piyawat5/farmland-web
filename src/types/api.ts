// ════════════════════════════════════════════════════════════════════
//  Types ของ backend express-farmland — สะท้อนจาก API.md / prisma schema
//  เงิน/Decimal backend คืนเป็น number แล้ว; วันที่เป็น ISO string
//  ⚠️ ถ้า backend แก้ schema/route ให้อัปเดตไฟล์นี้ + API.md ให้ตรงกัน
// ════════════════════════════════════════════════════════════════════

// ── enums ──────────────────────────────────────────────────────────────
export type SystemStatus = 'ACTIVE' | 'INACTIVE'
export type BoxStatus = 'EMPTY' | 'OCCUPIED'
export type CrabType = 'MEAT' | 'EGG' | 'UNKNOWN'
export type CrabStatus = 'FATTENING' | 'READY' | 'SOLD' | 'DEAD'
export type WaterParam =
  | 'PH'
  | 'ALKALINITY'
  | 'MAGNESIUM'
  | 'CALCIUM'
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
  note: string | null
  createdAt: string
  updatedAt: string
}

export interface CrabBox {
  id: number
  systemId: number
  code: string
  label: string | null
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
  type: CrabType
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
