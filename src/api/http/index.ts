import type { ApiClient } from '../contract'
import { baseURL, http } from './client'
import { joinVillage, onVillageInbox, subscribeFeeding } from './realtime'

// ตัวจริง — ยิง backend ตาม API.md
const get = async <T>(url: string, params?: object) => (await http.get<T>(url, { params })).data

// ── กันกดซ้ำ ──────────────────────────────────────────────────────────
// คำขอเขียนที่ "เหมือนกันทุกตัวอักษร" ระหว่างที่ตัวแรกยังไม่ตอบ = ใช้คำตอบของตัวแรก ไม่ยิงซ้ำ
// เจอจริงตอนทดสอบ: แตะปุ่มสร้างระบบ/ส่งสลิป 2 ครั้งเร็วๆ ได้ 2 แถว (แจ้งเตือนขึ้นซ้ำทุกเรื่อง)
// ยกเว้นปุ่มสลับ (❤) ที่ตั้งใจกดซ้ำได้ · ปุ่มในหน้าจอยังต้องกันซ้ำเองด้วย (คำขอที่มีรูปแนบไม่ผ่านตรงนี้)
const inflight = new Map<string, Promise<unknown>>()
const TOGGLES = /\/like$/
function once<T>(method: string, url: string, body: unknown, run: () => Promise<T>): Promise<T> {
  if (TOGGLES.test(url)) return run()
  let key: string
  try {
    key = `${method} ${url} ${JSON.stringify(body ?? {})}`
  } catch {
    return run()
  }
  const running = inflight.get(key) as Promise<T> | undefined
  if (running) return running
  const p = run().finally(() => inflight.delete(key))
  inflight.set(key, p)
  return p
}

const post = <T>(url: string, body?: unknown) => once('POST', url, body, async () => (await http.post<T>(url, body ?? {})).data)
const patch = <T>(url: string, body: unknown) => once('PATCH', url, body, async () => (await http.patch<T>(url, body)).data)
const put = <T>(url: string, body: unknown) => once('PUT', url, body, async () => (await http.put<T>(url, body)).data)
const del = async (url: string) => {
  await http.delete(url)
}

export const httpApi: ApiClient = {
  isDemo: false,

  auth: {
    login: (email, password) => post('/auth/login', { email, password }),
    register: (input) => post('/auth/register', input),
    logout: async (refreshToken) => {
      await post('/auth/logout', refreshToken ? { refreshToken } : {}).catch(() => undefined)
    },
    me: () => get('/auth/me'),
    updateProfile: (input) => patch('/auth/me', input),
    updatePrefs: (p) => patch('/auth/me/prefs', p),
    changePassword: async (input) => {
      await post('/auth/me/password', input)
    },
    providers: async () => (await get<{ providers: Awaited<ReturnType<ApiClient['auth']['providers']>> }>('/auth/providers')).providers,
    oauthStartUrl: (provider) => `${baseURL}/auth/oauth/${provider}/start`,
  },

  billing: {
    shop: () => get('/public/shop'),
    plans: () => get('/billing/plans'),
    me: () => get('/billing/me'),
    createSlip: (input) => post('/billing/slips', input),
    startTrial: () => post('/billing/trial'),
  },

  uploads: {
    image: async (file, kind) => {
      const form = new FormData()
      form.append('image', file)
      const { data } = await http.post('/uploads/image', form, {
        params: { kind },
        headers: { 'Content-Type': 'multipart/form-data' },
      })
      return data
    },
  },

  attention: {
    list: async () => (await get<{ items: Awaited<ReturnType<ApiClient['attention']['list']>> }>('/attention')).items,
  },

  systems: {
    list: () => get('/systems'),
    create: (input) => post('/systems', input),
    update: (id, input) => patch(`/systems/${id}`, input),
    remove: (id) => del(`/systems/${id}`),
    grid: (id) => get(`/systems/${id}/grid`),
  },

  contacts: {
    list: (type) => get('/contacts', type ? { type } : undefined),
    create: (input) => post('/contacts', input),
  },

  lots: {
    list: (q) => get('/lots', { systemId: q.systemId, costMissing: q.costMissing ? 'true' : undefined }),
    get: (id) => get(`/lots/${id}`),
    update: (id, input) => patch(`/lots/${id}`, input),
    remove: (id) => del(`/lots/${id}`),
  },

  crabs: {
    create: (input) => post('/crabs', input),
    get: (id) => get(`/crabs/${id}`),
    update: (id, input) => patch(`/crabs/${id}`, input),
    setDead: (id, dead) => post(`/crabs/${id}/dead`, { dead }),
    deathFacts: (id) => get(`/crabs/${id}/death-facts`),
    remove: (id) => del(`/crabs/${id}`),
    addCheck: (id, input) => post(`/crabs/${id}/checks`, input),
    updateCheck: (checkId, input) => patch(`/crab-checks/${checkId}`, input),
    removeCheck: async (checkId) => (await http.delete(`/crab-checks/${checkId}`)).data,
    history: (q) => get('/crabs/history', q),
    compare: (systemId) => get('/crabs/compare', { systemId }),
  },

  eggAi: {
    status: () => get('/egg-ai'),
    estimate: (input) => post('/egg-ai/estimate', input),
  },

  reminders: {
    today: () => get('/reminders/today'),
    calendar: (q) => get('/reminders/calendar', q),
    rules: (systemId) => get('/reminders/rules', { systemId }),
    createRule: (input) => post('/reminders/rules', input),
    updateRule: (id, input) => patch(`/reminders/rules/${id}`, input),
    removeRule: (id) => del(`/reminders/rules/${id}`),
    history: (ruleId) => get(`/reminders/rules/${ruleId}/history`),
    doneTask: async (id, doneAt) => {
      await post(`/reminders/tasks/${id}/done`, doneAt ? { doneAt } : {})
    },
    skipTask: async (id) => {
      await post(`/reminders/tasks/${id}/skip`)
    },
    doRuleNow: async (ruleId) => {
      await post(`/reminders/rules/${ruleId}/done`)
    },
    testEmail: () => post('/reminders/test-email'),
  },

  feed: {
    items: () => get('/feed/items'),
    createItem: (input) => post('/feed/items', input),
    updateItem: async (id, input) => {
      await patch(`/feed/items/${id}`, input)
    },
    buy: async (id, input) => {
      await post(`/feed/items/${id}/buy`, input)
    },
    recount: async (id, input) => {
      await post(`/feed/items/${id}/count`, input)
    },
    moves: (id) => get(`/feed/items/${id}/moves`),
    plan: (systemId) => get('/feed/plan', { systemId }),
    savePlan: (input) => put('/feed/plan', input),
    setPlanDay: (input) => put('/feed/plan/day', input),
    current: (systemId) => get('/feed/current', { systemId }),
    rounds: (systemId, take) => get('/feed/rounds', { systemId, take }),
    round: (id) => get(`/feed/rounds/${id}`),
    start: (systemId) => post('/feed/rounds/start', { systemId }),
    fed: async (id) => {
      await post(`/feed/rounds/${id}/fed`)
    },
    close: async (id) => {
      await post(`/feed/rounds/${id}/close`)
    },
    review: async (id, action) => {
      await post(`/feed/rounds/${id}/review`, { action })
    },
    updateEntries: async (id, input) => {
      await patch(`/feed/rounds/${id}/entries`, input)
    },
    analysis: (days) => get('/feed/analysis', days ? { days } : undefined),
    subscribe: subscribeFeeding,
  },

  water: {
    state: (systemId) => get('/water', { systemId }),
    summary: (systemId) => get('/water/summary', { systemId }),
    tests: (systemId, opts) => get('/water/tests', { systemId, ...opts }),
    record: (input) => post('/water/tests', input),
    updateTest: async (id, input) => {
      await patch(`/water/tests/${id}`, input)
    },
    deleteTest: (id) => del(`/water/tests/${id}`),
    addParam: (input) => post('/water/params', input),
    updateParam: async (id, input) => {
      await patch(`/water/params/${id}`, input)
    },
    saveTargets: (input) => put('/water/params/targets', input),
    resetDefaults: (systemId) => post('/water/params/defaults', { systemId }),
    saveRule: async (paramId, when, input) => {
      await put(`/water/params/${paramId}/rules/${when}`, input)
    },
    deleteRule: (paramId, when) => del(`/water/params/${paramId}/rules/${when}`),
    addSubstance: (name) => post('/water/substances', { name }),
    act: async (input) => {
      await post('/water/actions', input)
    },
    undoAct: (id) => del(`/water/actions/${id}`),
  },

  sales: {
    list: (q) => get('/sales', q),
    get: (id) => get(`/sales/${id}`),
    create: (input) => post('/sales', input),
    update: (id, input) => patch(`/sales/${id}`, input),
    done: (id, soldAt) => post(`/sales/${id}/done`, soldAt ? { soldAt } : {}),
    cancel: (id) => post(`/sales/${id}/cancel`),
  },

  ledger: {
    list: (q) => get('/ledger', q),
    create: (input) => post('/ledger', input),
    update: async (id, input) => {
      await patch(`/ledger/${id}`, input)
    },
    remove: (id) => del(`/ledger/${id}`),
    lots: () => get('/ledger/lots'),
    electric: () => get('/ledger/electric'),
    saveElectric: (input) => put('/ledger/electric', input),
  },

  admin: {
    overview: () => get('/admin/overview'),
    users: (q) => get('/admin/users', q),
    user: (id) => get(`/admin/users/${id}`),
    updateUser: (id, input) => patch(`/admin/users/${id}`, input),
    grant: (userId, input) => post(`/admin/users/${userId}/subscriptions`, input),
    revoke: (id) => post(`/admin/subscriptions/${id}/revoke`),
    slips: (q) => get('/admin/slips', q),
    approveSlip: (id, note) => post(`/admin/slips/${id}/approve`, { note: note ?? null }),
    rejectSlip: (id, reason) => post(`/admin/slips/${id}/reject`, { reason }),
    plans: () => get('/admin/plans'),
    createPlan: (input) => post('/admin/plans', input),
    updatePlan: (id, input) => patch(`/admin/plans/${id}`, input),
    deletePlan: (id) => del(`/admin/plans/${id}`),
    settings: () => get('/admin/settings'),
    updateSettings: (input) => put('/admin/settings', input),
    features: () => get('/admin/features'),
    updateFeatures: (input) => put('/admin/features', input),
    bugs: (q) => get('/admin/bugs', { ...q, unread: q.unread ? 1 : undefined }),
    bug: (id) => get(`/admin/bugs/${id}`),
    replyBug: (id, input) => post(`/admin/bugs/${id}/reply`, input),
    ideas: (q) => get('/admin/ideas', q),
    updateIdea: (id, input) => patch(`/admin/ideas/${id}`, input),
    removeIdea: (id) => del(`/admin/ideas/${id}`),
    announcements: () => get('/admin/announcements'),
    createAnnouncement: (input) => post('/admin/announcements', input),
    updateAnnouncement: (id, input) => patch(`/admin/announcements/${id}`, input),
    removeAnnouncement: (id) => del(`/admin/announcements/${id}`),
    resetAnnouncementAcks: (id) => post(`/admin/announcements/${id}/reset-acks`),
    content: () => get('/admin/content'),
    saveContent: (input) => put('/admin/content', input),
    publishArticle: (key, published) => post('/admin/learn/publish', { key, published }),
  },

  // ── ชุมชน & สอน (P8) ──
  ideas: {
    list: (q) => get('/ideas', { ...q, mine: q.mine ? 1 : undefined }),
    create: (input) => post('/ideas', input),
    update: (id, input) => patch(`/ideas/${id}`, input),
    remove: (id) => del(`/ideas/${id}`),
    like: (id, liked) => put(`/ideas/${id}/like`, { liked }),
  },
  bugs: {
    list: () => get('/bugs'),
    get: (id) => get(`/bugs/${id}`),
    create: (input) => post('/bugs', input),
    comment: (id, input) => post(`/bugs/${id}/comments`, input),
  },
  news: {
    list: () => get('/announcements'),
    ack: (id) => post(`/announcements/${id}/ack`),
  },
  learn: {
    videos: () => get('/learn/videos'),
    content: () => get('/learn/content'),
  },
  tips: {
    list: () => get('/tips'),
  },

  // ── หมู่บ้านฟาร์ม (P9) ──
  village: {
    me: () => get('/village/me'),
    setJoined: async (joined) => {
      await put('/village/me/joined', { joined })
    },
    saveAvatar: (cfg) => put('/village/me/avatar', cfg),
    users: () => get('/village/users'),
    request: (ownerId, message) => post('/village/access', { ownerId, message: message || null }),
    approve: async (id) => {
      await post(`/village/access/${id}/approve`)
    },
    deny: async (id) => {
      await post(`/village/access/${id}/deny`)
    },
    revoke: (id) => del(`/village/access/${id}`),
    farm: (systemId) => get(`/village/farms/${systemId}`),
    setOpen: async (systemId, open) => {
      await patch(`/village/farms/${systemId}`, { villageOpen: open })
    },
    logbook: (systemId) => get(`/village/farms/${systemId}/logbook`),
    saveDecor: (systemId, items) => put(`/village/farms/${systemId}/decor`, { items }),
    letters: (systemId) => get(`/village/farms/${systemId}/letters`),
    writeLetter: (systemId, input) => post(`/village/farms/${systemId}/letters`, input),
    readAll: async (systemId) => {
      await post(`/village/farms/${systemId}/letters/read-all`)
    },
    reply: async (id, reply) => {
      await post(`/village/letters/${id}/reply`, { reply })
    },
    read: async (id) => {
      await post(`/village/letters/${id}/read`)
    },
    removeLetter: (id) => del(`/village/letters/${id}`),
    live: { join: joinVillage, onInbox: onVillageInbox },
  },
}
