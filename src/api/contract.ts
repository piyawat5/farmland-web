import type {
  FeatureKey,
  FeatureMode,
  FeatureRow,
  Access,
  Facing,
  FarmAvatarConfig,
  FarmDecorItem,
  FarmLetter,
  FarmLogbook,
  FarmSnapshot,
  MyVillage,
  VillageEvent,
  VillagePerson,
  VillageUser,
  AdminAnnouncement,
  AdminBugPage,
  AdminOverview,
  Announcement,
  AnnouncementInput,
  BugDetail,
  BugPhoto,
  BugRow,
  BugStatus,
  Idea,
  IdeaPage,
  IdeaQuery,
  IdeaStatus,
  NewBugInput,
  SiteContent,
  LearnContent,
  DeathFacts,
  Tip,
  AdminSlip,
  AdminUserDetail,
  AdminUserRow,
  AttentionItem,
  AuthResult,
  CalendarData,
  CheckInput,
  Contact,
  ContactType,
  CrabCompare,
  CrabDetail,
  CrabHistoryPage,
  CrabHistoryQuery,
  CrabSystem,
  CreateCrabInput,
  EggEstimate,
  EntriesInput,
  FeedAnalysis,
  FeedCurrent,
  FeedItem,
  FeedRoundDetail,
  FeedRoundRow,
  PlanData,
  FeedPlanInput,
  WaterParamInput,
  WaterRuleInput,
  WaterState,
  WaterSummary,
  WaterTestRow,
  ElectricDevice,
  ElectricSetup,
  EntryInput,
  LedgerRow,
  LotProfit,
  SaleDetail,
  SaleInput,
  SaleItemInput,
  SaleRow,
  StockMove,
  StockQtyInput,
  GrantInput,
  LotDetail,
  LotSummary,
  NewLotInput,
  SystemGrid,
  SystemInput,
  SystemLayout,
  UpdateCrabInput,
  Me,
  MyBilling,
  Paged,
  Plan,
  PlanInput,
  ReminderRule,
  Role,
  RuleHistoryItem,
  RuleInput,
  TodayData,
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
    updateProfile(input: { name?: string | null; notifyEmail?: string | null; weightUnit?: WeightUnit; emailHours?: number[] }): Promise<Me>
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
    /** ทดลองใช้ฟรี เปิดทันที บัญชีละครั้ง → สิทธิ์ใหม่ */
    startTrial(): Promise<Access>
  }

  uploads: {
    image(file: File, kind: UploadKind): Promise<UploadedImage>
  }

  attention: {
    list(): Promise<AttentionItem[]>
  }

  // ── ฟาร์ม (P2) ──
  systems: {
    list(): Promise<CrabSystem[]>
    /** waterLiters = ปริมาณน้ำทั้งระบบ → ระบบใส่ค่าน้ำมาตรฐาน + คำนวณจำนวนสารปรุงน้ำให้ */
    /** rowCols = จำนวนกล่องแต่ละชั้น (ชั้นไม่เท่ากัน) · null/ไม่ส่ง = ทุกชั้น cols กล่อง */
    create(input: SystemInput & { layout: SystemLayout }): Promise<CrabSystem>
    /** เปลี่ยน waterLiters = จำนวนสารในกฎมาตรฐานคิดใหม่ · rowCols null = กลับเป็นทุกชั้นเท่ากัน */
    update(id: number, input: Partial<SystemInput>): Promise<Omit<CrabSystem, 'aliveCrabs'>>
    remove(id: number): Promise<void>
    grid(id: number): Promise<SystemGrid>
  }

  contacts: {
    list(type?: ContactType): Promise<Contact[]>
    create(input: { type: ContactType; name: string; phone?: string | null; note?: string | null }): Promise<Contact>
  }

  lots: {
    list(q: { systemId?: number; costMissing?: boolean }): Promise<LotSummary[]>
    get(id: number): Promise<LotDetail>
    update(id: number, input: NewLotInput & { note?: string | null }): Promise<LotSummary>
    remove(id: number): Promise<void>
  }

  crabs: {
    create(input: CreateCrabInput): Promise<CrabDetail>
    get(id: number): Promise<CrabDetail>
    update(id: number, input: UpdateCrabInput): Promise<CrabDetail>
    setDead(id: number, dead: boolean): Promise<CrabDetail>
    /** ป๊อปอัปปูตาย (L3) */
    deathFacts(id: number): Promise<DeathFacts>
    remove(id: number): Promise<void>
    /** "เช็ควันนี้" = เพิ่มรอบใหม่ */
    addCheck(id: number, input: CheckInput): Promise<CrabDetail>
    /** "แก้รอบนี้" */
    updateCheck(checkId: number, input: CheckInput): Promise<CrabDetail>
    removeCheck(checkId: number): Promise<CrabDetail>
    /** ประวัติปู (P7) แท็บ "ปูทั้งหมด" — แบ่งหน้า รวมปูที่ขาย/ตาย/ลบ */
    history(q: CrabHistoryQuery): Promise<CrabHistoryPage>
    /** ประวัติปู (P7) แท็บ "ก่อน-หลัง" — ปูที่ยังเลี้ยงอยู่ที่เช็ค ≥ 2 ครั้ง (เรียงตามผัง) */
    compare(systemId: number): Promise<CrabCompare[]>
  }

  eggAi: {
    status(): Promise<{ enabled: boolean }>
    estimate(input: { imageUrl: string; crabId?: number }): Promise<EggEstimate>
  }

  // ── แจ้งเตือน (P3) ──
  reminders: {
    /** แท็บ "วันนี้" — งานที่เปิดอยู่ทุกระบบ + รอบที่กำลังจะมาใน 3 วัน */
    today(): Promise<TodayData>
    /** ปฏิทิน (from/to = "YYYY-MM-DD" ไม่เกิน 2 เดือน) */
    calendar(q: { from: string; to: string; systemId?: number }): Promise<CalendarData>
    rules(systemId: number): Promise<ReminderRule[]>
    createRule(input: RuleInput & { systemId: number; title: string; priority: NonNullable<RuleInput['priority']>; repeat: NonNullable<RuleInput['repeat']> }): Promise<ReminderRule>
    updateRule(id: number, input: RuleInput): Promise<ReminderRule>
    removeRule(id: number): Promise<void>
    history(ruleId: number): Promise<RuleHistoryItem[]>
    /** กด "เสร็จแล้ว" (doneAt = ทำไปเมื่อไร ถ้าไม่ใช่ตอนนี้) */
    doneTask(id: number, doneAt?: string): Promise<void>
    skipTask(id: number): Promise<void>
    /** ทำก่อนกำหนด (จากรายการเร็วๆ นี้) */
    doRuleNow(ruleId: number): Promise<void>
    /** ส่งอีเมลทดสอบไปที่อีเมลรับแจ้งเตือน */
    testEmail(): Promise<{ sentTo: string; tasks: number }>
  }

  // ── อาหารปู (P4) ──
  feed: {
    items(): Promise<FeedItem[]>
    createItem(input: { name: string; emoji?: string | null; unit?: string }): Promise<{ id: number }>
    /** active=false = ลบ (ซ่อน · อาหารที่อยู่ในแผน = 400) */
    updateItem(id: number, input: { name?: string; emoji?: string | null; unit?: string; active?: boolean; piecesPerKg?: number | null }): Promise<void>
    /** + ซื้ออาหาร (ราคาไม่ใส่ก็ได้) · เป็นชิ้น หรือเป็นกิโล */
    buy(id: number, input: StockQtyInput & { priceTHB?: number | null; note?: string | null }): Promise<void>
    /** นับสต็อกใหม่ = มีอยู่จริงเท่านี้ (ชิ้น หรือชั่งเป็นกิโล) */
    recount(id: number, input: StockQtyInput): Promise<void>
    moves(id: number): Promise<StockMove[]>
    plan(systemId: number): Promise<PlanData>
    savePlan(input: FeedPlanInput): Promise<PlanData>
    /** ปรับวันเดียว: skip = วันนี้ไม่ให้อาหาร · itemId = เปลี่ยนอาหาร · ทั้งคู่ว่าง = กลับไปตามแผน */
    setPlanDay(input: { systemId: number; date: string; skip: boolean; itemId: number | null }): Promise<PlanData>
    current(systemId: number): Promise<FeedCurrent>
    rounds(systemId: number, take?: number): Promise<FeedRoundRow[]>
    round(roundId: number): Promise<FeedRoundDetail>
    start(systemId: number): Promise<{ id: number }>
    fed(roundId: number): Promise<void>
    close(roundId: number): Promise<void>
    review(roundId: number, action: 'ok' | 'not_fed'): Promise<void>
    updateEntries(roundId: number, input: EntriesInput): Promise<void>
    /** วิเคราะห์อาหาร (P7) ทั้งฟาร์ม ย้อนหลัง days วัน (30–730 · ค่าเริ่มต้น 180) */
    analysis(days?: number): Promise<FeedAnalysis>
    /** ฟังการเปลี่ยนแปลงรอบให้อาหารจากเครื่องอื่น (คืนฟังก์ชันเลิกฟัง) — demo = ไม่มี */
    subscribe(systemId: number, onChange: () => void): () => void
  }

  // ── น้ำ (P5) ──
  water: {
    state(systemId: number): Promise<WaterState>
    /** แถบสถานะน้ำบนหน้ากล่องปู */
    summary(systemId: number): Promise<WaterSummary>
    tests(systemId: number, opts?: { take?: number; before?: string }): Promise<WaterTestRow[]>
    /** บันทึกผลวัด → คำแนะนำทันที (งาน "วัดค่าน้ำ" ปิดเอง) */
    record(input: { systemId: number; testedAt?: string; note?: string | null; values: { paramId: number; value: number }[] }): Promise<WaterState & { testId: number }>
    /** values: null = ลบค่านั้นออกจากผลวัด */
    updateTest(id: number, input: { testedAt?: string; note?: string | null; values?: { paramId: number; value: number | null }[] }): Promise<void>
    deleteTest(id: number): Promise<void>
    addParam(input: { systemId: number; name: string; unit?: string; color: string; min?: number | null; max?: number | null }): Promise<{ id: number }>
    updateParam(id: number, input: WaterParamInput): Promise<void>
    /** ตั้งเกณฑ์ทีเดียวทุกค่า (active:false = ไม่ได้วัดค่านี้) */
    saveTargets(input: { systemId: number; items: { id: number; min: number | null; max: number | null; unit?: string; active: boolean }[] }): Promise<WaterState>
    /** "ใช้ค่ามาตรฐาน" — เกณฑ์ + กฎต่ำ/สูง ของ 8 ค่าเริ่มต้นกลับเป็นค่ามาตรฐาน (ค่าที่เพิ่มเอง/ผลวัดเดิมไม่แตะ) */
    resetDefaults(systemId: number): Promise<WaterState>
    saveRule(paramId: number, when: 'LOW' | 'HIGH', input: WaterRuleInput): Promise<void>
    deleteRule(paramId: number, when: 'LOW' | 'HIGH'): Promise<void>
    addSubstance(name: string): Promise<{ id: number }>
    /** "ใส่แล้ว ✓" / "รับทราบ ✓" — amount = ใส่จริงเท่าไร (ไม่ส่ง = ตามที่แนะนำ) */
    act(input: { testId: number; paramId: number; amount?: number | null }): Promise<void>
    undoAct(actionId: number): Promise<void>
  }

  // ── ขาย & บัญชี (P6) ──
  sales: {
    /** ใบจองทั้งหมด + ใบที่ขาย/ยกเลิกในช่วง from..to ("YYYY-MM-DD" รวมวัน to) */
    list(q: { from: string; to: string }): Promise<SaleRow[]>
    get(id: number): Promise<SaleDetail>
    /** จองไว้ก่อน / ขายแล้ว — ปูที่ถูกจองไปแล้ว = error (กัน 2 เครื่องขายตัวเดียวกัน) */
    create(input: SaleInput): Promise<SaleDetail>
    /** items = รายการทั้งชุดใหม่ (ตัวที่หายไป = ปล่อยกลับเข้าผัง) */
    update(id: number, input: { customerId?: number | null; soldAt?: string; note?: string | null; items?: SaleItemInput[] }): Promise<SaleDetail>
    /** ใบจอง → ขายแล้ว */
    done(id: number, soldAt?: string): Promise<SaleDetail>
    /** ยกเลิก → ปูกลับเข้ากล่องเดิม */
    cancel(id: number): Promise<SaleDetail>
  }

  ledger: {
    /** ซื้อปู/ซื้ออาหาร/ขายปู (ระบบลงให้) + ที่ลงเอง + ค่าไฟจากตัวช่วย ช่วง from..to (รวมวัน to) */
    list(q: { from: string; to: string }): Promise<LedgerRow[]>
    create(input: EntryInput): Promise<{ id: number }>
    update(id: number, input: Partial<EntryInput>): Promise<void>
    remove(id: number): Promise<void>
    /** กำไรรายล็อต */
    lots(): Promise<LotProfit[]>
    electric(): Promise<ElectricSetup | null>
    saveElectric(input: { devices: ElectricDevice[]; rate: number; active: boolean }): Promise<ElectricSetup>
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
    /** สวิตช์ของใหม่ (ปิด / แอดมินก่อน / ทุกคน) */
    features(): Promise<FeatureRow[]>
    updateFeatures(input: Partial<Record<FeatureKey, FeatureMode>>): Promise<FeatureRow[]>
    // P8 ชุมชน & สอน
    bugs(q: { status?: BugStatus | 'OPEN'; unread?: boolean; skip?: number; take?: number }): Promise<AdminBugPage>
    /** เปิดอ่าน = ล้าง "ยังไม่อ่าน" ฝั่งแอดมิน */
    bug(id: number): Promise<BugDetail>
    /** ตอบ และ/หรือ เปลี่ยนสถานะ */
    replyBug(id: number, input: { body?: string | null; photos?: BugPhoto[]; status?: BugStatus }): Promise<BugDetail>
    ideas(q: { status?: IdeaStatus; sort?: 'top' | 'new'; skip?: number; take?: number }): Promise<IdeaPage>
    updateIdea(id: number, input: { status?: IdeaStatus; reply?: string | null; title?: string; body?: string | null }): Promise<Idea>
    removeIdea(id: number): Promise<void>
    announcements(): Promise<AdminAnnouncement[]>
    createAnnouncement(input: AnnouncementInput): Promise<Announcement>
    updateAnnouncement(id: number, input: Partial<AnnouncementInput>): Promise<Announcement>
    removeAnnouncement(id: number): Promise<void>
    /** ทุกคนเห็นป๊อปอัป/การ์ดอีกรอบ */
    resetAnnouncementAcks(id: number): Promise<void>
    content(): Promise<SiteContent>
    /** videos = แทนทั้งชุด (ค่าว่าง = ลบลิงก์) */
    saveContent(input: { nowBuilding?: string | null; videos?: Record<string, string>; published?: string[] }): Promise<SiteContent>
    /** เผยแพร่/เก็บเป็นร่าง ทีละบทความ (L1) */
    publishArticle(key: string, published: boolean): Promise<SiteContent>
  }

  // ── ชุมชน & สอน (P8) ──
  ideas: {
    list(q: IdeaQuery): Promise<IdeaPage>
    create(input: { title: string; body?: string | null }): Promise<Idea>
    update(id: number, input: { title?: string; body?: string | null }): Promise<Idea>
    remove(id: number): Promise<void>
    /** ส่งสถานะที่ต้องการ (ไม่ใช่สลับ) */
    like(id: number, liked: boolean): Promise<{ likeCount: number; liked: boolean }>
  }
  bugs: {
    list(): Promise<BugRow[]>
    /** เปิดอ่าน = ล้าง ⚠ "ทีมงานตอบแล้ว" */
    get(id: number): Promise<BugDetail>
    create(input: NewBugInput): Promise<BugDetail>
    comment(id: number, input: { body: string; photos?: BugPhoto[] }): Promise<BugDetail>
  }
  news: {
    /** ประกาศที่กำลังแสดง (ใหม่สุดก่อน) + รับทราบแล้วหรือยัง */
    list(): Promise<Announcement[]>
    ack(id: number): Promise<void>
  }
  learn: {
    /** { [เรื่องสอน]: ลิงก์คลิป } */
    videos(): Promise<Record<string, string>>
    /** ศูนย์การเรียนรู้ (L1): ลิงก์คลิป + key บทความที่เผยแพร่แล้ว */
    content(): Promise<LearnContent>
  }
  /** การ์ดแนะนำ (L3) · สวิตช์ tips ปิด = [] */
  tips: {
    list(): Promise<Tip[]>
  }

  // ── หมู่บ้านฟาร์ม (P9) ──
  village: {
    me(): Promise<MyVillage>
    setJoined(joined: boolean): Promise<void>
    saveAvatar(cfg: FarmAvatarConfig): Promise<VillagePerson>
    /** สมุดรายชื่อ (ต้องเข้าร่วมก่อน — ไม่งั้น 403) */
    users(): Promise<VillageUser[]>
    request(ownerId: number, message?: string | null): Promise<{ alreadyApproved: boolean }>
    approve(id: number): Promise<void>
    deny(id: number): Promise<void>
    /** ถอนสิทธิ์ (เจ้าของ) / ยกเลิกคำขอ (ผู้ขอ) */
    revoke(id: number): Promise<void>
    farm(systemId: number): Promise<FarmSnapshot>
    setOpen(systemId: number, open: boolean): Promise<void>
    logbook(systemId: number): Promise<FarmLogbook>
    saveDecor(systemId: number, items: FarmDecorItem[]): Promise<FarmDecorItem[]>
    letters(systemId: number): Promise<FarmLetter[]>
    writeLetter(systemId: number, input: { x: number; y: number; body: string; mood?: string | null }): Promise<FarmLetter>
    readAll(systemId: number): Promise<void>
    reply(letterId: number, reply: string): Promise<void>
    /** เจ้าของเปิดอ่านจดหมาย / ผู้เขียนเปิดดูคำตอบ */
    read(letterId: number): Promise<void>
    removeLetter(letterId: number): Promise<void>
    /** ห้องเดินเล่นแบบเห็นกัน (WebSocket) — null = เดโม (เดินคนเดียว) */
    live: VillageLive | null
  }
}

export interface VillageRoom {
  move(x: number, y: number, f: Facing): void
  emote(emote: string): void
  leave(): void
}

export interface VillageLive {
  join(systemId: number, start: { x: number; y: number; f: Facing }, onEvent: (e: VillageEvent) => void, onLive: (live: boolean) => void): VillageRoom
  /** มีคนขอเข้าชม / จดหมายใหม่ — คืนฟังก์ชันเลิกฟัง */
  onInbox(fn: () => void): () => void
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
