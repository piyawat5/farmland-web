// ════════════════════════════════════════════════════════════════════
//  Service layer — ห่อทุก endpoint ของ backend (ดู API.md)
//  เรียกใช้: import { dashboardApi } from '@/services'
// ════════════════════════════════════════════════════════════════════
import axios from 'axios'
import { api } from '@/lib/api'
import type {
  FarmAvatarConfig,
  FarmCrabDetail,
  FarmDecorItem,
  FarmLetter,
  FarmLogbook,
  FarmSnapshot,
  FarmAccess,
  MyVillage,
  PresenceUser,
  VillageInbox,
  VillagePerson,
  VillageUser,
  AuthResult,
  AuthUser,
  CrabSystem,
  CrabBox,
  FilterTank,
  Crab,
  CrabDetail,
  CrabHistory,
  CrabLogEntry,
  CrabProgress,
  EggEstimate,
  CrabStatus,
  CrabType,
  CrabEnergy,
  EatResult,
  FeedingAnalysis,
  FeedingPlan,
  FeedingRound,
  FeedingRoundSummary,
  FoodType,
  UiPrefs,
  UploadResult,
  WaterTest,
  WaterTestResult,
  WaterTarget,
  Substance,
  DosingCalibration,
  DosingRule,
  DosingRecommendation,
  ReminderRule,
  Task,
  TaskHistoryEntry,
  TaskStatus,
  ReminderType,
  Contact,
  ContactType,
  Transaction,
  TxnKind,
  TxnStatus,
  TxnFinancials,
  OutreachLog,
  OutreachStatus,
  LedgerEntry,
  LedgerKind,
  FinanceSummary,
  CrabAnalytics,
  DashboardOverview,
  InventoryItem,
  InventoryCategory,
  PublicShop,
} from '@/types/api'

// ── หน้าร้าน public (ข้อ 5) — ไม่แนบ token (ลูกค้าไม่ได้ login) ──
const publicClient = axios.create({
  baseURL: import.meta.env.VITE_API_BASE_URL ?? 'http://localhost:3000/api',
})
export const publicApi = {
  shop: (slug: string) => publicClient.get(`/public/shop/${slug}`).then((r) => r.data as PublicShop),
}

const data = <T>(p: Promise<{ data: T }>) => p.then((r) => r.data)

// ── Auth (ข้อ 1) ─────────────────────────────────────────────────────────
export const authApi = {
  register: (body: { email: string; password: string; name?: string }) =>
    data<AuthResult>(api.post('/auth/register', body)),
  login: (body: { email: string; password: string }) =>
    data<AuthResult>(api.post('/auth/login', body)),
  me: () => data<AuthUser>(api.get('/auth/me')),
  logout: (refreshToken: string | null) => api.post('/auth/logout', { refreshToken }),
  /** ค่าตั้งค่า UI ต่อผู้ใช้ (merge) — จำว่าใครติ๊ก "ไม่ต้องแสดงโหมดสอนอีก" ข้ามเครื่อง */
  savePrefs: (patch: UiPrefs) => data<AuthUser>(api.patch('/auth/me/prefs', patch)),
}

// ── A. ฮาร์ดแวร์ ────────────────────────────────────────────────────────
export const systemApi = {
  list: () => data<CrabSystem[]>(api.get('/systems')),
  get: (id: number) => data<CrabSystem>(api.get(`/systems/${id}`)),
  create: (body: Partial<CrabSystem>) => data<CrabSystem>(api.post('/systems', body)),
  update: (id: number, body: Partial<CrabSystem>) => data<CrabSystem>(api.patch(`/systems/${id}`, body)),
  remove: (id: number) => api.delete(`/systems/${id}`),
  boxes: (id: number) => data<CrabBox[]>(api.get(`/systems/${id}/boxes`)),
  createBox: (id: number, body: Partial<CrabBox>) => data<CrabBox>(api.post(`/systems/${id}/boxes`, body)),
  generateBoxes: (id: number, body: { prefix?: string; from: number; to: number; label?: string }) =>
    api.post(`/systems/${id}/boxes/generate`, body),
  generateGrid: (id: number, body: { rows: number; cols: number }) =>
    data<{ requested: number; created: number }>(api.post(`/systems/${id}/boxes/generate-grid`, body)),
  filterTanks: (id: number) => data<FilterTank[]>(api.get(`/systems/${id}/filter-tanks`)),
}

export const boxApi = {
  update: (id: number, body: Partial<CrabBox>) => data<CrabBox>(api.patch(`/boxes/${id}`, body)),
  remove: (id: number) => api.delete(`/boxes/${id}`),
}

export const filterTankApi = {
  create: (systemId: number, body: Partial<FilterTank>) =>
    data<FilterTank>(api.post(`/systems/${systemId}/filter-tanks`, body)),
  update: (id: number, body: Partial<FilterTank>) => data<FilterTank>(api.patch(`/filter-tanks/${id}`, body)),
  remove: (id: number) => api.delete(`/filter-tanks/${id}`),
}

// ── B. ปู ───────────────────────────────────────────────────────────────
export const crabApi = {
  list: (params?: { systemId?: number; status?: CrabStatus; type?: CrabType }) =>
    data<Crab[]>(api.get('/crabs', { params })),
  get: (id: number) => data<CrabDetail>(api.get(`/crabs/${id}`)), // รวมประวัติแยกโซน (ข้อ 8)
  progress: (systemId?: number) => data<CrabProgress[]>(api.get('/crabs/progress', { params: { systemId } })), // before/after (ข้อ 2)
  log: (systemId?: number) => data<CrabLogEntry[]>(api.get('/crabs/log', { params: { systemId } })), // ประวัติปูทุกตัว (ข้อ 4.3)
  create: (body: Partial<Crab>) => data<Crab>(api.post('/crabs', body)),
  update: (id: number, body: Partial<Crab>) => data<Crab>(api.patch(`/crabs/${id}`, body)),
  remove: (id: number) => api.delete(`/crabs/${id}`),
  // บันทึก "ให้อาหารแล้ววันนี้" (ข้อ 3.6) — log event เสมอ แม้ feedingNote ไม่เปลี่ยน
  logFeeding: (id: number) => data<Crab>(api.post(`/crabs/${id}/feeding-log`)),
  // AI ประเมิน % ไข่จากรูปที่เพิ่งอัป (ไม่บันทึกอะไร) — crabId ไม่ต้องใส่ถ้าเป็นปูใหม่ตอนรับล็อต
  estimateEgg: (imageUrl: string, crabId?: number | null) =>
    data<EggEstimate>(api.post('/crabs/egg-estimate', { imageUrl, crabId: crabId ?? undefined }, { timeout: 120_000 })),
  deleteHistory: (historyId: number) => api.delete(`/crabs/history/${historyId}`), // ลบประวัติ 1 แถว (ข้อ 8)
  // แก้ไขรอบในประวัติ 1 แถว (ข้อ 1) — ตัวเลข/วันที่/รูป ย้อนหลัง (ไม่สร้างรอบซ้ำ)
  updateHistory: (
    historyId: number,
    body: {
      imageUrl?: string | null
      imagePublicId?: string | null
      weightG?: number | null
      currentFirmnessPct?: number | null
      lastCheckedAt?: string | null
    },
  ) => data<CrabHistory>(api.patch(`/crabs/history/${historyId}`, body)),
  // ส่งออกรายงาน CSV (ข้อ 6) — คืน blob (แนบ Bearer อัตโนมัติผ่าน api)
  exportCsv: (systemId?: number) =>
    api.get('/crabs/export', { params: { systemId }, responseType: 'blob' }).then((r) => r.data as Blob),
}

// ── B2. แผนให้อาหาร + รอบบันทึกการกิน (Phase 21) ────────────────────────
export const feedingApi = {
  plan: (systemId: number) =>
    data<{ plan: FeedingPlan | null; preview: { date: string; feed: boolean }[] }>(
      api.get(`/systems/${systemId}/feeding-plan`),
    ),
  savePlan: (
    systemId: number,
    body: {
      onDays: number
      offDays: number
      anchorDate: string
      timeOfDay: string
      recordLeadHours?: number
      active?: boolean
      note?: string | null
    },
  ) =>
    data<{ plan: FeedingPlan; preview: { date: string; feed: boolean }[] }>(
      api.put(`/systems/${systemId}/feeding-plan`, body),
    ),
  removePlan: (systemId: number) => api.delete(`/systems/${systemId}/feeding-plan`),
  /** รอบที่เปิดอยู่ + แผน (เปิดรอบให้อัตโนมัติถ้าถึงเวลาแล้ว) */
  current: (systemId: number) =>
    data<{ plan: FeedingPlan | null; round: FeedingRound | null }>(
      api.get(`/systems/${systemId}/feeding-round/current`),
    ),
  openRound: (systemId: number) => data<FeedingRound>(api.post(`/systems/${systemId}/feeding-round/open`, {})),
  /** ดึงรอบตาม id ตรงๆ — ใช้ตอน polling fallback พบว่ารอบเพิ่งปิดระหว่างที่ "current" คืน null ไปแล้ว */
  get: (roundId: number) => data<FeedingRound>(api.get(`/feeding-rounds/${roundId}`)),
  rounds: (systemId: number, take = 20) =>
    data<FeedingRoundSummary[]>(api.get(`/systems/${systemId}/feeding-rounds`, { params: { take } })),
  energy: (systemId: number, rounds = 5) =>
    data<CrabEnergy[]>(api.get(`/systems/${systemId}/feeding-energy`, { params: { rounds } })),
  /** บันทึกการกินของปู 1 ตัว — คืน snapshot รอบเต็ม + celebrated (ครบตัวสุดท้ายหรือยัง) */
  record: (roundId: number, body: { crabId: number; tags: string[]; note?: string | null }) =>
    data<{ round: FeedingRound; celebrated: boolean }>(api.post(`/feeding-rounds/${roundId}/entries`, body)),
  /** ติ๊กทีเดียว — ส่งผลการกิน (server แปลงเป็นป้ายจากอาหารของรอบ); หลายตัว = 1 คำขอ (กินหมดทั้งกล่อง) */
  recordResults: (roundId: number, entries: { crabId: number; result: EatResult }[]) =>
    data<{ round: FeedingRound; celebrated: boolean }>(api.post(`/feeding-rounds/${roundId}/entries/bulk`, { entries })),
  /** อาหารของรอบ (ปลา/หอย/ผสม) + กรัม — ส่งเฉพาะ field ที่จะแก้ */
  setFood: (roundId: number, body: { foodType?: FoodType | null; foodGrams?: number | null }) =>
    data<FeedingRound>(api.patch(`/feeding-rounds/${roundId}/food`, body)),
  analysis: (systemId: number, params: { from?: string; to?: string } = {}) =>
    data<FeedingAnalysis>(api.get(`/systems/${systemId}/feeding-analysis`, { params })),
  unrecord: (roundId: number, crabId: number) =>
    data<FeedingRound>(api.delete(`/feeding-rounds/${roundId}/entries/${crabId}`)),
  closeRound: (roundId: number) => data<FeedingRound>(api.post(`/feeding-rounds/${roundId}/close`, {})),
  /** ข้ามรอบที่เปิดอยู่ (ติดธุระ วันนี้ไม่ได้ให้อาหาร) — ยกเลิกงานเตือนของรอบให้ด้วย */
  skipRound: (roundId: number) => data<FeedingRound>(api.post(`/feeding-rounds/${roundId}/skip`, {})),
  /** ข้ามรอบถัดไปตามแผนล่วงหน้า (ยังไม่ถึงเวลา) — คืนชุดเดียวกับ current (แผน + รอบ) */
  skipNext: (systemId: number) =>
    data<{ plan: FeedingPlan | null; round: FeedingRound | null }>(
      api.post(`/systems/${systemId}/feeding-round/skip-next`, {}),
    ),
}

// ── อัปโหลดรูป (Cloudinary) — รูปประวัติพัฒนาการปู (ข้อ 1) ──
export const uploadApi = {
  crabImage: (file: File) => {
    const form = new FormData()
    form.append('image', file)
    return data<UploadResult>(
      api.post('/uploads/crab-image', form, { headers: { 'Content-Type': 'multipart/form-data' } }),
    )
  },
}

// ── C. น้ำ ──────────────────────────────────────────────────────────────
export const waterApi = {
  tests: (systemId: number, params?: { skip?: number; take?: number }) =>
    data<WaterTest[]>(api.get(`/systems/${systemId}/water-tests`, { params })),
  createTest: (systemId: number, body: Partial<WaterTest>) =>
    data<WaterTestResult>(api.post(`/systems/${systemId}/water-tests`, body)),
  getTest: (id: number) => data<WaterTest>(api.get(`/water-tests/${id}`)),
  updateTest: (id: number, body: Partial<WaterTest>) => data<WaterTest>(api.patch(`/water-tests/${id}`, body)),
  removeTest: (id: number) => api.delete(`/water-tests/${id}`),
  targets: (systemId: number) => data<WaterTarget[]>(api.get(`/systems/${systemId}/water-targets`)),
  upsertTarget: (systemId: number, body: Partial<WaterTarget>) =>
    data<WaterTarget>(api.put(`/systems/${systemId}/water-targets`, body)),
  dosingPreview: (systemId: number, values: Record<string, number | null>) =>
    data<DosingRecommendation[]>(api.post(`/systems/${systemId}/dosing-preview`, values)),
}

export const substanceApi = {
  list: (all = false) => data<Substance[]>(api.get('/substances', { params: { all: all || undefined } })),
  get: (id: number) => data<Substance>(api.get(`/substances/${id}`)),
  create: (body: Partial<Substance>) => data<Substance>(api.post('/substances', body)),
  update: (id: number, body: Partial<Substance>) => data<Substance>(api.patch(`/substances/${id}`, body)),
  remove: (id: number) => api.delete(`/substances/${id}`),
}

export const dosingApi = {
  calibrations: (systemId: number) =>
    data<DosingCalibration[]>(api.get(`/systems/${systemId}/dosing-calibrations`)),
  upsertCalibration: (systemId: number, body: Partial<DosingCalibration>) =>
    data<DosingCalibration>(api.put(`/systems/${systemId}/dosing-calibrations`, body)),
  removeCalibration: (id: number) => api.delete(`/dosing-calibrations/${id}`),
  rules: (systemId: number) => data<DosingRule[]>(api.get(`/systems/${systemId}/dosing-rules`)),
  createRule: (systemId: number, body: Partial<DosingRule>) =>
    data<DosingRule>(api.post(`/systems/${systemId}/dosing-rules`, body)),
  createCentralRule: (body: Partial<DosingRule>) => data<DosingRule>(api.post('/dosing-rules', body)),
  updateRule: (id: number, body: Partial<DosingRule>) => data<DosingRule>(api.patch(`/dosing-rules/${id}`, body)),
  removeRule: (id: number) => api.delete(`/dosing-rules/${id}`),
}

// ── D. Reminder ─────────────────────────────────────────────────────────
export const reminderApi = {
  list: (systemId?: number) => data<ReminderRule[]>(api.get('/reminder-rules', { params: { systemId } })),
  get: (id: number) => data<ReminderRule>(api.get(`/reminder-rules/${id}`)),
  create: (body: Partial<ReminderRule>) => data<ReminderRule>(api.post('/reminder-rules', body)),
  update: (id: number, body: Partial<ReminderRule>) => data<ReminderRule>(api.patch(`/reminder-rules/${id}`, body)),
  remove: (id: number) => api.delete(`/reminder-rules/${id}`),
}

export const taskApi = {
  list: (params?: { systemId?: number; status?: TaskStatus; type?: ReminderType }) =>
    data<Task[]>(api.get('/tasks', { params })),
  get: (id: number) => data<Task>(api.get(`/tasks/${id}`)),
  // ข้อ 2.3: ประวัติรอบที่ผ่านมาของงานตามรอบ (ปิด/ข้ามแล้ว)
  history: (id: number) => data<TaskHistoryEntry[]>(api.get(`/tasks/${id}/history`)),
  // ข้อ 5.4: สร้างงานเตือนครั้งเดียว (ข้อความ + วันครบกำหนด)
  createManual: (body: { title: string; dueAt: string; systemId?: number | null; detail?: string | null }) =>
    data<Task>(api.post('/tasks', body)),
  setStatus: (id: number, status: TaskStatus) => data<Task>(api.patch(`/tasks/${id}`, { status })),
  // ข้อ 6.5.1: ระบุวันที่ปิดงานได้ (doneAt) — รอบถัดไปนับต่อจากวันที่ปิดจริง
  complete: (id: number, doneAt?: string) => data<Task>(api.post(`/tasks/${id}/complete`, doneAt ? { doneAt } : {})),
  notify: (id: number) => data<{ sent: boolean }>(api.post(`/tasks/${id}/notify`)),
  fireEvent: (systemId: number, event: string) =>
    data<{ event: string; tasksCreated: number }>(api.post(`/systems/${systemId}/fire-event`, { event })),
}

// ── E. คู่ค้า ───────────────────────────────────────────────────────────
export const contactApi = {
  list: (params?: { type?: ContactType; isRegular?: boolean; active?: boolean }) =>
    data<Contact[]>(api.get('/contacts', { params })),
  get: (id: number) => data<Contact>(api.get(`/contacts/${id}`)),
  create: (body: Partial<Contact>) => data<Contact>(api.post('/contacts', body)),
  update: (id: number, body: Partial<Contact>) => data<Contact>(api.patch(`/contacts/${id}`, body)),
  remove: (id: number) => api.delete(`/contacts/${id}`),
}

export const transactionApi = {
  list: (params?: { contactId?: number; kind?: TxnKind; status?: TxnStatus; crabId?: number }) =>
    data<Transaction[]>(api.get('/transactions', { params })),
  preview: (body: { kind: TxnKind; qty?: number; pricePerUnit: number; costBasis?: number | null; crabId?: number | null }) =>
    data<TxnFinancials>(api.post('/transactions/preview', body)),
  get: (id: number) => data<Transaction>(api.get(`/transactions/${id}`)),
  create: (body: Partial<Transaction>) => data<Transaction>(api.post('/transactions', body)),
  update: (id: number, body: Partial<Transaction>) => data<Transaction>(api.patch(`/transactions/${id}`, body)),
  remove: (id: number) => api.delete(`/transactions/${id}`),
}

export const outreachApi = {
  list: (params?: { round?: number; kind?: TxnKind; status?: OutreachStatus; contactId?: number }) =>
    data<OutreachLog[]>(api.get('/outreach', { params })),
  startRound: (body: { round: number; kind: TxnKind; contactIds?: number[] }) =>
    data<OutreachLog[]>(api.post('/outreach/start-round', body)),
  create: (body: Partial<OutreachLog>) => data<OutreachLog>(api.post('/outreach', body)),
  update: (id: number, body: Partial<OutreachLog>) => data<OutreachLog>(api.patch(`/outreach/${id}`, body)),
  remove: (id: number) => api.delete(`/outreach/${id}`),
}

// ── F. การเงิน ──────────────────────────────────────────────────────────
export const ledgerApi = {
  list: (params?: { systemId?: number; kind?: LedgerKind; category?: string; from?: string; to?: string }) =>
    data<LedgerEntry[]>(api.get('/ledger', { params })),
  get: (id: number) => data<LedgerEntry>(api.get(`/ledger/${id}`)),
  create: (body: Partial<LedgerEntry>) => data<LedgerEntry>(api.post('/ledger', body)),
  update: (id: number, body: Partial<LedgerEntry>) => data<LedgerEntry>(api.patch(`/ledger/${id}`, body)),
  remove: (id: number) => api.delete(`/ledger/${id}`),
}

export const inventoryApi = {
  list: (params?: { category?: InventoryCategory; lowOnly?: boolean }) =>
    data<InventoryItem[]>(api.get('/inventory', { params })),
  get: (id: number) => data<InventoryItem>(api.get(`/inventory/${id}`)),
  create: (body: Partial<InventoryItem>) => data<InventoryItem>(api.post('/inventory', body)),
  update: (id: number, body: Partial<InventoryItem>) => data<InventoryItem>(api.patch(`/inventory/${id}`, body)),
  adjust: (id: number, delta: number) => data<InventoryItem>(api.post(`/inventory/${id}/adjust`, { delta })),
  remove: (id: number) => api.delete(`/inventory/${id}`),
}

export const dashboardApi = {
  overview: (systemId?: number) => data<DashboardOverview>(api.get('/dashboard/overview', { params: { systemId } })),
  finance: (params?: { systemId?: number; from?: string; to?: string }) =>
    data<FinanceSummary>(api.get('/dashboard/finance', { params })),
  crabs: (systemId?: number) => data<CrabAnalytics>(api.get('/dashboard/crabs', { params: { systemId } })),
}

// ── H. หมู่บ้านฟาร์ม (Phase 23) ────────────────────────────────────────
export const villageApi = {
  /** รายชื่อผู้ใช้ทั้งหมด + สถานะสิทธิ์เยี่ยมชมของเราต่อคนนั้น (ข้อ 1.3) */
  users: () => data<VillageUser[]>(api.get('/village/users')),
  me: () => data<MyVillage>(api.get('/village/me')),
  saveAvatar: (config: FarmAvatarConfig) =>
    data<VillagePerson>(api.patch('/village/me/avatar', config)),
  /** กล่องขาเข้า — คำขอเยี่ยมชมที่ค้าง + จำนวนจดหมาย/คำตอบที่ยังไม่อ่าน */
  inbox: () => data<VillageInbox>(api.get('/village/inbox')),
  seenReplies: () => data<{ marked: number }>(api.post('/village/replies/seen')),

  requestAccess: (ownerId: number, message?: string | null) =>
    data<{ access: FarmAccess; alreadyApproved: boolean }>(
      api.post('/village/access/request', { ownerId, message }),
    ),
  approveAccess: (id: number) => data<FarmAccess>(api.post(`/village/access/${id}/approve`)),
  denyAccess: (id: number) => data<FarmAccess>(api.post(`/village/access/${id}/deny`)),
  /** ถอนสิทธิ์ (เจ้าของ) หรือยกเลิกคำขอ (ผู้ขอ) */
  revokeAccess: (id: number) => data<FarmAccess>(api.delete(`/village/access/${id}`)),

  /** ทุกอย่างที่หน้าฟาร์มต้องใช้ ในคำขอเดียว */
  farm: (systemId: number) => data<FarmSnapshot>(api.get(`/village/farms/${systemId}`)),
  /** ใครเดินอยู่ในฟาร์มบ้าง — ใช้เฉพาะตอน WebSocket ใช้ไม่ได้ */
  presence: (systemId: number) => data<PresenceUser[]>(api.get(`/village/farms/${systemId}/presence`)),
  /** บันทึกผังตกแต่งทั้งชุด (แทนที่ของเดิม) */
  saveDecor: (systemId: number, items: FarmDecorItem[]) =>
    data<Required<FarmDecorItem>[]>(api.put(`/village/farms/${systemId}/decor`, { items })),

  /** รายละเอียดปู 1 ตัว + ประวัติ (ข้อ 1) — แขกได้ read-only, เจ้าของได้ครบรวมต้นทุน */
  crab: (systemId: number, crabId: number) =>
    data<FarmCrabDetail>(api.get(`/village/farms/${systemId}/crabs/${crabId}`)),
  /** แท่นหนังสือ: ค่าน้ำ + พัฒนาการปูของฟาร์มนี้ (ข้อ 9) */
  logbook: (systemId: number) =>
    data<FarmLogbook>(api.get(`/village/farms/${systemId}/logbook`)),

  letters: (systemId: number) => data<FarmLetter[]>(api.get(`/village/farms/${systemId}/letters`)),
  writeLetter: (systemId: number, body: { x: number; y: number; body: string; mood?: string | null }) =>
    data<FarmLetter>(api.post(`/village/farms/${systemId}/letters`, body)),
  readAllLetters: (systemId: number) =>
    data<{ marked: number }>(api.post(`/village/farms/${systemId}/letters/read-all`)),
  replyLetter: (letterId: number, reply: string) =>
    data<FarmLetter>(api.post(`/village/letters/${letterId}/reply`, { reply })),
  removeLetter: (letterId: number) => api.delete(`/village/letters/${letterId}`),
}
