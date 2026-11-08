// ════════════════════════════════════════════════════════════════════
//  รูปข้อมูลที่ backend ส่งมา — ตรงกับ Backend/express-farmland/API.md (v2)
//  วันที่มาเป็น ISO string · เงินเป็น number (บาท) · น้ำหนักเป็นกรัม
// ════════════════════════════════════════════════════════════════════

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
}

export interface Me {
  id: number
  email: string
  name: string | null
  role: Role
  avatarUrl: string | null
  notifyEmail: string | null
  weightUnit: WeightUnit
  hasPassword: boolean
  emailIsPlaceholder: boolean
  uiPrefs: Record<string, unknown> | null
  createdAt: string
  providers: OAuthProvider[]
  access: Access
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
}

export interface MyBilling {
  access: Access
  slips: Slip[]
  subscriptions: Subscription[]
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
}

// ── หลังบ้าน ──

export interface AdminOverview {
  totalUsers: number
  newUsers: number
  activeCustomers: number
  expiringSoon: number
  waiting: number
  pendingSlips: number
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
