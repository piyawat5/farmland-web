import type {
  AdminOverview,
  AdminSlip,
  AdminUserDetail,
  AdminUserRow,
  AttentionItem,
  AuthResult,
  GrantInput,
  Me,
  MyBilling,
  Paged,
  Plan,
  PlanInput,
  Role,
  ShopInfo,
  ShopSettings,
  Slip,
  SlipStatus,
  Subscription,
  UploadedImage,
  UserAccessFilter,
  WeightUnit,
} from './types'

// ════════════════════════════════════════════════════════════════════
//  สัญญากลางของชั้น API — หน้าเว็บเรียกผ่าน interface นี้เท่านั้น
//  มี 2 ตัวจริง: http/ (ยิง backend) และ mock/ (demo ข้อมูลในเครื่อง)
//  เพิ่มฟีเจอร์ใหม่ = เพิ่มที่นี่ก่อน แล้ว TypeScript จะบังคับให้ทำทั้ง 2 ตัว (demo จะได้ไม่ตามหลัง)
// ════════════════════════════════════════════════════════════════════

export type UploadKind = 'slip' | 'crab' | 'bug'
export type SocialProvider = 'google' | 'line' | 'facebook'

export interface ApiClient {
  /** true = demo (ไม่มี backend) */
  readonly isDemo: boolean

  auth: {
    login(email: string, password: string): Promise<AuthResult>
    register(input: { email: string; password: string; name?: string }): Promise<AuthResult>
    logout(refreshToken: string | null): Promise<void>
    me(): Promise<Me>
    updateProfile(input: { name?: string | null; notifyEmail?: string | null; weightUnit?: WeightUnit }): Promise<Me>
    updatePrefs(patch: Record<string, unknown>): Promise<Record<string, unknown>>
    changePassword(input: { currentPassword?: string; newPassword: string }): Promise<void>
    /** ปุ่มล็อกอินโซเชียลที่ตั้งค่าแล้วฝั่ง backend */
    providers(): Promise<SocialProvider[]>
    /** URL ที่ต้องเปิดเพื่อล็อกอินด้วย provider (demo = null) */
    oauthStartUrl(provider: SocialProvider): string | null
  }

  billing: {
    shop(): Promise<ShopInfo>
    plans(): Promise<Plan[]>
    me(): Promise<MyBilling>
    createSlip(input: { planId: number; imageUrl: string; imagePublicId?: string | null; amount?: number; note?: string | null }): Promise<Slip>
  }

  uploads: {
    image(file: File, kind: UploadKind): Promise<UploadedImage>
  }

  attention: {
    list(): Promise<AttentionItem[]>
  }

  admin: {
    overview(): Promise<AdminOverview>
    users(q: { q?: string; access?: UserAccessFilter; skip?: number; take?: number }): Promise<Paged<AdminUserRow>>
    user(id: number): Promise<AdminUserDetail>
    updateUser(id: number, input: { active?: boolean; role?: Role; name?: string | null }): Promise<AdminUserRow>
    grant(userId: number, input: GrantInput): Promise<Subscription>
    revoke(subscriptionId: number): Promise<Subscription>
    slips(q: { status?: SlipStatus; skip?: number; take?: number }): Promise<Paged<AdminSlip>>
    approveSlip(id: number, note?: string | null): Promise<Subscription>
    rejectSlip(id: number, reason: string): Promise<Slip>
    plans(): Promise<Plan[]>
    createPlan(input: PlanInput): Promise<Plan>
    updatePlan(id: number, input: Partial<PlanInput>): Promise<Plan>
    deletePlan(id: number): Promise<void>
    settings(): Promise<ShopSettings>
    updateSettings(input: Partial<ShopSettings>): Promise<ShopSettings>
  }
}

/** error ที่หน้าเว็บโชว์ได้ทันที (ข้อความภาษาไทยจาก backend หรือจาก mock) */
export class ApiError extends Error {
  status: number
  details?: unknown

  constructor(message: string, status = 0, details?: unknown) {
    super(message)
    this.name = 'ApiError'
    this.status = status
    this.details = details
  }
}
