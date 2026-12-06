import { ApiError, type ApiClient } from '../contract'
import type { AttentionItem, Me, Plan, ShopInfo } from '../types'
import { farmAttention, mockFarm } from './farm'
import { mockReminders, reminderAttention } from './reminders'
import { feedAttention, mockFeed } from './feed'
import { mockWater, waterAttention } from './water'
import { mockSales } from './sales'
import { communityAttention, mockCommunity } from './community'
import { mockVillage, villageAttention } from './village'
import { deathFacts, listTips } from './tips'

// ════════════════════════════════════════════════════════════════════
//  Demo — ข้อมูลฟาร์มตัวอย่างในหน่วยความจำ (ไม่มี backend · รีเฟรชแล้วกลับเป็นค่าตั้งต้น)
//  ผู้ชมเดโม = ลูกค้าที่เปิดสิทธิ์แล้ว เห็นหน้าตาระบบจริงทุกเมนู ยกเว้นหลังบ้าน
//  ⚠️ เพิ่มฟีเจอร์ใหม่ใน contract.ts แล้ว TypeScript จะบังคับให้เติมตัวนี้ด้วย
// ════════════════════════════════════════════════════════════════════

const wait = (ms = 250) => new Promise((r) => setTimeout(r, ms))
const now = () => new Date().toISOString()

const plans: Plan[] = [
  { id: 1, code: 'MONTHLY', name: 'รายเดือน', description: null, priceTHB: 199, durationDays: 30, active: true, sortOrder: 1 },
  { id: 2, code: 'YEARLY', name: 'รายปี', description: 'คุ้มกว่ารายเดือน', priceTHB: 1990, durationDays: 365, active: true, sortOrder: 2 },
  { id: 3, code: 'LIFETIME', name: 'ซื้อขาด', description: 'ไม่มีค่ารายเดือน', priceTHB: 4990, durationDays: null, active: true, sortOrder: 3 },
]

const shop: ShopInfo = {
  shopName: 'ทองหลางฟาร์ม',
  promptPayId: '0616366635',
  promptPayName: null,
  phone: null,
  facebookName: 'pintusornsri james piyawat',
  facebookUrl: null,
  lineOaUrl: null,
  graceDays: 3,
  trialDays: 14,
}

const me: Me = {
  id: 1,
  email: 'demo@crab.farm',
  name: 'ฟาร์มตัวอย่าง',
  role: 'USER',
  avatarUrl: null,
  notifyEmail: null,
  weightUnit: 'KHIT',
  emailHours: [8, 12, 16, 20],
  hasPassword: true,
  emailIsPlaceholder: false,
  uiPrefs: {},
  createdAt: now(),
  providers: [],
  access: {
    active: true,
    reason: 'ACTIVE',
    lifetime: true,
    planName: 'เดโม',
    expiresAt: null,
    graceUntil: null,
    daysLeft: null,
    pendingSlips: 0,
    trial: false,
  },
  // เดโมเปิดของใหม่ทุกอย่าง (ไม่ใช่ข้อมูลลูกค้า · ไว้ลอง/โชว์) · ตัวจริงเปิดให้แอดมินก่อนที่หลังบ้าน
  features: ['water_v2', 'egg_compare', 'tips', 'starter', 'tips_history'],
}

const TOKEN = { accessToken: 'demo-access', refreshToken: 'demo-refresh' }
const noAdmin = async (): Promise<never> => {
  await wait()
  throw new ApiError('เดโมไม่มีหลังบ้าน', 403)
}

function attention(): AttentionItem[] {
  const items: AttentionItem[] = [...reminderAttention(), ...farmAttention(), ...waterAttention(), ...feedAttention(), ...communityAttention(), ...villageAttention()]
  if (!me.notifyEmail) {
    items.push({
      key: 'notify_email_missing',
      level: 'setup',
      menu: 'profile',
      target: 'profile-notify-email',
      title: 'ยังไม่ได้ใส่อีเมลรับแจ้งเตือน',
      cta: 'ใส่อีเมล',
    })
  }
  return items
}

export const mockApi: ApiClient = {
  isDemo: true,

  auth: {
    login: async () => {
      await wait()
      return TOKEN
    },
    register: async (input) => {
      await wait()
      if (input.name) me.name = input.name
      return TOKEN
    },
    logout: async () => undefined,
    me: async () => {
      await wait(120)
      return structuredClone(me)
    },
    updateProfile: async (input) => {
      await wait()
      if (input.name !== undefined) me.name = input.name || null
      if (input.notifyEmail !== undefined) me.notifyEmail = input.notifyEmail || null
      if (input.weightUnit) me.weightUnit = input.weightUnit
      if (input.emailHours) me.emailHours = [...new Set(input.emailHours)].sort((a, b) => a - b)
      return structuredClone(me)
    },
    updatePrefs: async (p) => {
      me.uiPrefs = { ...(me.uiPrefs ?? {}), ...p }
      return { ...me.uiPrefs }
    },
    changePassword: async () => {
      await wait()
    },
    providers: async () => [],
    oauthStartUrl: () => null,
  },

  billing: {
    shop: async () => ({ ...shop }),
    plans: async () => plans.map((p) => ({ ...p })),
    me: async () => ({ access: { ...me.access }, slips: [], subscriptions: [], trial: { days: shop.trialDays, available: false } }),
    createSlip: async () => {
      await wait()
      throw new ApiError('เดโมส่งสลิปไม่ได้ สมัครใช้งานจริงได้ที่ระบบตัวจริง', 400)
    },
    startTrial: async () => {
      await wait()
      throw new ApiError('เดโมเปิดใช้อยู่แล้ว สมัครทดลองใช้ฟรีได้ที่ระบบตัวจริง', 400)
    },
  },

  uploads: {
    image: async (file) => {
      await wait(400)
      return { url: URL.createObjectURL(file), publicId: `demo-${Date.now()}` }
    },
  },

  attention: {
    list: async () => attention(),
  },

  ...mockFarm,
  crabs: { ...mockFarm.crabs, deathFacts },
  tips: { list: () => listTips(me.uiPrefs as Record<string, unknown> | null) },

  reminders: mockReminders,

  feed: mockFeed,
  water: mockWater,
  ...mockSales,

  admin: {
    overview: noAdmin,
    users: noAdmin,
    user: noAdmin,
    updateUser: noAdmin,
    grant: noAdmin,
    revoke: noAdmin,
    slips: noAdmin,
    approveSlip: noAdmin,
    rejectSlip: noAdmin,
    plans: noAdmin,
    createPlan: noAdmin,
    updatePlan: noAdmin,
    deletePlan: noAdmin,
    settings: noAdmin,
    updateSettings: noAdmin,
    features: noAdmin,
    updateFeatures: noAdmin,
    bugs: noAdmin,
    bug: noAdmin,
    replyBug: noAdmin,
    ideas: noAdmin,
    updateIdea: noAdmin,
    removeIdea: noAdmin,
    announcements: noAdmin,
    createAnnouncement: noAdmin,
    updateAnnouncement: noAdmin,
    removeAnnouncement: noAdmin,
    resetAnnouncementAcks: noAdmin,
    content: noAdmin,
    saveContent: noAdmin,
    publishArticle: noAdmin,
  },

  ...mockCommunity,
  ...mockVillage,
}
