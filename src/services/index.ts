// ════════════════════════════════════════════════════════════════════
//  Service layer — ห่อทุก endpoint ของ backend (ดู API.md)
//  เรียกใช้: import { dashboardApi } from '@/services'
// ════════════════════════════════════════════════════════════════════
import { api } from '@/lib/api'
import type {
  CrabSystem,
  CrabBox,
  FilterTank,
  Crab,
  CrabStatus,
  CrabType,
  WaterTest,
  WaterTestResult,
  WaterTarget,
  Substance,
  DosingCalibration,
  DosingRule,
  DosingRecommendation,
  ReminderRule,
  Task,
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
} from '@/types/api'

const data = <T>(p: Promise<{ data: T }>) => p.then((r) => r.data)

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
  get: (id: number) => data<Crab>(api.get(`/crabs/${id}`)),
  create: (body: Partial<Crab>) => data<Crab>(api.post('/crabs', body)),
  update: (id: number, body: Partial<Crab>) => data<Crab>(api.patch(`/crabs/${id}`, body)),
  remove: (id: number) => api.delete(`/crabs/${id}`),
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
  setStatus: (id: number, status: TaskStatus) => data<Task>(api.patch(`/tasks/${id}`, { status })),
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

export const dashboardApi = {
  overview: (systemId?: number) => data<DashboardOverview>(api.get('/dashboard/overview', { params: { systemId } })),
  finance: (params?: { systemId?: number; from?: string; to?: string }) =>
    data<FinanceSummary>(api.get('/dashboard/finance', { params })),
  crabs: (systemId?: number) => data<CrabAnalytics>(api.get('/dashboard/crabs', { params: { systemId } })),
}
