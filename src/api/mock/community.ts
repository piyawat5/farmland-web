import { ApiError, type ApiClient } from '../contract'
import { realSignupUrl } from '@/lib/demo'
import type { Announcement, AttentionItem, BugComment, BugDetail, BugRow, Idea, IdeaPage, IdeaQuery, IdeaStatus } from '../types'

// ════════════════════════════════════════════════════════════════════
//  Demo — ชุมชน & สอน (P8) · กติกาเดียวกับ backend services/community/*
//  - ไอเดียจากฟาร์มอื่น (ตัวอย่าง) 6 เรื่อง ครบทุกสถานะ · ไอเดียของผู้ชมเดโม 1 เรื่อง (แก้/ลบได้)
//  - เรื่องที่แจ้ง 2 เรื่อง: ทีมงานขอข้อมูลเพิ่ม (ยังไม่อ่าน → ⚠ ที่เมนู) · แก้แล้ว
//  - ประกาศ: ต้องรู้ "ยินดีต้อนรับสู่เดโม" (ป๊อปอัปตอนเปิดเดโม) + ทั่วไป 2 เรื่อง (การ์ดหน้าแรก)
//  - ยังไม่มีลิงก์คลิปสอน (ปุ่ม "ดูคลิป" ไม่ขึ้น — เหมือนระบบจริงก่อนแอดมินใส่ลิงก์)
// ════════════════════════════════════════════════════════════════════

const wait = (ms = 200) => new Promise((r) => setTimeout(r, ms))
/** ตัวจริงส่งเป็น JSON → ได้ข้อมูลธรรมดาเสมอ · demo ต้องคัดลอกเองด้วย (ของจากหน้าเว็บเป็น reactive proxy — structuredClone ทีหลังพัง: เจอจริงตอนเทส) */
const plain = <T>(x: T): T => (x == null ? x : JSON.parse(JSON.stringify(x)))
const ago = (days: number, h = 10) => {
  const d = new Date()
  d.setDate(d.getDate() - days)
  d.setHours(h, 0, 0, 0)
  return d.toISOString()
}

const OPEN = new Set<IdeaStatus>(['PENDING', 'IN_PROGRESS'])
const STATUSES: IdeaStatus[] = ['PENDING', 'IN_PROGRESS', 'DONE', 'DECLINED']

let ideaSeq = 100
const idea = (p: Partial<Idea> & Pick<Idea, 'title' | 'authorName' | 'likeCount' | 'createdAt'>): Idea => ({
  id: ++ideaSeq,
  body: null,
  status: 'PENDING',
  reply: null,
  repliedAt: null,
  liked: false,
  mine: false,
  updatedAt: p.createdAt,
  ...p,
})

const ideas: Idea[] = [
  idea({
    title: 'ติดตั้งเป็นแอปบนมือถือ มีเสียงเตือนแม้ไม่ได้เปิดเว็บ',
    body: 'บางทีลืมเปิดเว็บ เลยไม่รู้ว่าถึงเวลาวัดน้ำ',
    status: 'IN_PROGRESS',
    reply: 'กำลังทำอยู่ครับ เสร็จแล้วจะประกาศให้ทราบ',
    repliedAt: ago(3),
    likeCount: 11,
    liked: true,
    authorName: 'ฟาร์มปูบางปู',
    createdAt: ago(40),
  }),
  idea({ title: 'แจ้งเตือนผ่าน LINE ด้วย', body: 'อีเมลเปิดไม่ค่อยทัน ถ้าเด้งใน LINE จะดีมาก', likeCount: 14, authorName: 'ลุงเสือ ปูนิ่ม', createdAt: ago(25) }),
  idea({ title: 'ส่งประวัติปูเป็นไฟล์ PDF ให้ลูกค้าดูก่อนซื้อ', likeCount: 6, authorName: 'ปูไข่แม่กลอง', createdAt: ago(12) }),
  idea({
    title: 'บันทึกอุณหภูมิน้ำทุกวัน',
    body: 'หน้าร้อนน้ำในบ่อขึ้นไว อยากดูย้อนหลังว่าร้อนแค่ไหน',
    likeCount: 4,
    liked: true,
    mine: true,
    authorName: 'ฟาร์มตัวอย่าง',
    createdAt: ago(2),
  }),
  idea({
    title: 'หน้าแรกเลือกได้ว่าอยากเห็นอะไร',
    status: 'DONE',
    reply: 'ทำแล้วครับ กดปุ่ม "จัดหน้าแรก" มุมขวาบนของหน้าแรก',
    repliedAt: ago(1),
    likeCount: 9,
    authorName: 'สมชาย ฟาร์มปู',
    createdAt: ago(60),
  }),
  idea({
    title: 'เปลี่ยนสีกล่องปูเองได้',
    status: 'DECLINED',
    reply: 'ยังไม่ทำครับ สีบนกล่องใช้บอกสถานะ (⚠ ถึงรอบเช็ค / 🔖 จอง) ถ้าเปลี่ยนเองได้จะดูสถานะยาก',
    repliedAt: ago(20),
    likeCount: 2,
    authorName: 'ปูคอนโดบ้านแพ้ว',
    createdAt: ago(30),
  }),
]
const NOW_BUILDING = 'ติดตั้งเป็นแอปบนมือถือ (มีเสียงเตือนแม้ไม่ได้เปิดเว็บ)'

let bugSeq = 50
let commentSeq = 500
const bugs: BugDetail[] = [
  {
    id: ++bugSeq,
    body: 'รูปปูที่ถ่ายจากมือถือ บางรูปขึ้นกลับหัว',
    photos: [],
    page: '/crabs',
    pageTitle: 'กล่องปู',
    device: { ua: 'Mozilla/5.0 (Linux; Android 14) Chrome/130', screen: '412×915', theme: 'dark', app: 'v2' },
    status: 'NEED_INFO',
    userUnread: true,
    adminUnread: false,
    lastActivityAt: ago(0, 8),
    createdAt: ago(1, 19),
    comments: [
      {
        id: ++commentSeq,
        fromAdmin: true,
        body: 'ขอบคุณที่แจ้งครับ 🙏 ถ่ายจากปุ่มกล้องในแอป หรือเลือกรูปจากคลังรูปครับ? ถ้ามีรูปที่กลับหัวแนบมาให้ดูด้วยจะดีมาก',
        photos: [],
        status: 'NEED_INFO',
        createdAt: ago(0, 8),
      },
    ],
  },
  {
    id: ++bugSeq,
    body: 'ใส่ค่า pH เป็นทศนิยม (7.8) แล้วปุ่มบันทึกกดไม่ได้',
    photos: [],
    page: '/water',
    pageTitle: 'น้ำ',
    device: { ua: 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_1) Safari/604.1', screen: '390×844', theme: 'light', app: 'v2' },
    status: 'FIXED',
    userUnread: false,
    adminUnread: false,
    lastActivityAt: ago(4, 15),
    createdAt: ago(7, 9),
    comments: [
      { id: ++commentSeq, fromAdmin: true, body: 'รับเรื่องแล้วครับ เจอสาเหตุแล้ว', photos: [], status: 'FIXING', createdAt: ago(6, 11) },
      { id: ++commentSeq, fromAdmin: true, body: 'แก้แล้วครับ ลองบันทึกใหม่ได้เลย', photos: [], status: 'FIXED', createdAt: ago(4, 15) },
      { id: ++commentSeq, fromAdmin: false, body: 'ใช้ได้แล้วครับ ขอบคุณครับ', photos: [], status: null, createdAt: ago(4, 16) },
    ],
  },
]

const news: Announcement[] = [
  {
    id: 3,
    kind: 'MUST_READ',
    title: 'ยินดีต้อนรับสู่เดโม 🦀',
    body: 'นี่คือฟาร์มตัวอย่าง กดเล่นได้ทุกปุ่ม\nรีเฟรชหน้าเว็บเมื่อไร ข้อมูลกลับเป็นเหมือนเดิม\nอยากใช้กับฟาร์มของคุณ สมัครได้ที่ระบบตัวจริง',
    // ลิงก์ไปหน้าสมัครของระบบจริง (VITE_APP_URL ตอน build เดโม — ไม่ตั้ง = ไม่มีลิงก์)
    linkUrl: realSignupUrl,
    startsAt: ago(0, 0),
    expiresAt: null,
    acked: false,
  },
  {
    id: 2,
    kind: 'GENERAL',
    title: 'ใหม่: จัดหน้าแรกเองได้แล้ว',
    body: 'กดปุ่ม "จัดหน้าแรก" มุมขวาบน เลือกแบบเน้นงาน / เน้นเงิน / เน้นการเลี้ยง หรือเลือกการ์ดเอง',
    linkUrl: null,
    startsAt: ago(1),
    expiresAt: null,
    acked: false,
  },
  {
    id: 1,
    kind: 'GENERAL',
    title: 'สอนใช้งานทีละขั้น',
    body: 'เมนู อื่นๆ → ศูนย์การเรียนรู้ กด ▶ แล้วระบบพาไปชี้ที่ปุ่มจริงทีละขั้น',
    linkUrl: null,
    startsAt: ago(5),
    expiresAt: null,
    acked: false,
  },
]

const videos: Record<string, string> = {}
/**
 * บทความศูนย์การเรียนรู้ที่เดโมโชว์ (L1) · เดโมเปิดให้คนทั่วไปดู → ใส่เฉพาะ key ที่ผู้ใช้อ่านทวนแล้ว
 * (ตัวจริงแอดมินกดเผยแพร่ในหน้าบทความ · เดโมไม่มีแอดมิน ต้องแก้ที่นี่)
 */
const PUBLISHED: string[] = ['new-system', 'ammonia-ph', 'alkalinity', 'new-lot', 'crab-death', 'feeding', 'egg-candling', 'gear-test-kits', 'gear-filter', 'gear-microbes']

// ── ไอเดีย ──
function list(q: IdeaQuery): IdeaPage {
  const base = q.mine ? ideas.filter((i) => i.mine) : ideas
  const rows = base.filter((i) => !q.status || i.status === q.status)
  const sort = q.sort ?? 'top'
  rows.sort((a, b) => {
    if (!q.status) {
      const d = (OPEN.has(a.status) ? 0 : 1) - (OPEN.has(b.status) ? 0 : 1)
      if (d) return d
    }
    if (sort === 'top' && a.likeCount !== b.likeCount) return b.likeCount - a.likeCount
    return b.createdAt.localeCompare(a.createdAt) || b.id - a.id
  })
  const skip = q.skip ?? 0
  const take = q.take ?? 20
  const counts = Object.fromEntries(STATUSES.map((s) => [s, base.filter((i) => i.status === s).length])) as Record<IdeaStatus, number>
  return { total: rows.length, counts, nowBuilding: NOW_BUILDING, items: structuredClone(rows.slice(skip, skip + take)) }
}

function ownPending(id: number) {
  const i = ideas.find((x) => x.id === id && x.mine)
  if (!i) throw new ApiError('ไม่พบไอเดีย', 404)
  if (i.status !== 'PENDING') throw new ApiError('ทีมงานรับเรื่องไปแล้ว แก้ไม่ได้ พิมพ์บอกในไอเดียใหม่ได้', 400)
  return i
}

// ── แจ้งปัญหา ──
const toRow = (b: BugDetail): BugRow => ({
  id: b.id,
  excerpt: b.body.length > 140 ? `${b.body.slice(0, 140)}…` : b.body,
  photo: b.photos[0]?.url ?? null,
  pageTitle: b.pageTitle,
  status: b.status,
  userUnread: b.userUnread,
  adminUnread: b.adminUnread,
  comments: b.comments.length,
  lastActivityAt: b.lastActivityAt,
  createdAt: b.createdAt,
})
const findBug = (id: number) => {
  const b = bugs.find((x) => x.id === id)
  if (!b) throw new ApiError('ไม่พบเรื่องที่แจ้ง', 404)
  return b
}

/** ⚠ bug_reply — เหมือน backend attention.service */
export function communityAttention(): AttentionItem[] {
  const unread = bugs.filter((b) => b.userUnread)
  if (!unread.length) return []
  return [
    {
      key: 'bug_reply',
      level: 'warn',
      menu: 'community',
      target: 'community-bugs',
      title: unread.some((b) => b.status === 'NEED_INFO') ? 'ทีมงานขอข้อมูลเพิ่มเรื่องที่คุณแจ้ง' : 'ทีมงานตอบเรื่องที่คุณแจ้งแล้ว',
      cta: 'อ่าน',
      count: unread.length,
    },
  ]
}

export const mockCommunity: Pick<ApiClient, 'ideas' | 'bugs' | 'news' | 'learn'> = {
  ideas: {
    list: async (q) => {
      await wait()
      return list(q)
    },
    create: async (input) => {
      await wait()
      const today = ideas.filter((i) => i.mine && Date.now() - +new Date(i.createdAt) < 86400_000).length
      if (today >= 5) throw new ApiError('เสนอได้วันละ 5 ไอเดีย พรุ่งนี้มาเสนอต่อได้', 429)
      const now = new Date().toISOString()
      const row = idea({ title: input.title.trim(), body: input.body?.trim() || null, likeCount: 1, liked: true, mine: true, authorName: 'ฟาร์มตัวอย่าง', createdAt: now })
      ideas.push(row)
      return structuredClone(row)
    },
    update: async (id, input) => {
      await wait()
      const i = ownPending(id)
      if (input.title !== undefined) i.title = input.title.trim()
      if (input.body !== undefined) i.body = input.body?.trim() || null
      i.updatedAt = new Date().toISOString()
      return structuredClone(i)
    },
    remove: async (id) => {
      await wait()
      ownPending(id)
      ideas.splice(
        ideas.findIndex((x) => x.id === id),
        1,
      )
    },
    like: async (id, liked) => {
      await wait(120)
      const i = ideas.find((x) => x.id === id)
      if (!i) throw new ApiError('ไม่พบไอเดีย', 404)
      if (i.liked !== liked) {
        i.liked = liked
        i.likeCount += liked ? 1 : -1
      }
      return { likeCount: i.likeCount, liked: i.liked }
    },
  },

  bugs: {
    list: async () => {
      await wait()
      return [...bugs].sort((a, b) => b.lastActivityAt.localeCompare(a.lastActivityAt)).map(toRow)
    },
    get: async (id) => {
      await wait()
      const b = findBug(id)
      b.userUnread = false
      return structuredClone(b)
    },
    create: async (input) => {
      await wait(400)
      const now = new Date().toISOString()
      const b: BugDetail = {
        id: ++bugSeq,
        body: input.body.trim(),
        photos: plain(input.photos) ?? [],
        page: input.page ?? null,
        pageTitle: input.pageTitle ?? null,
        device: plain(input.device) ?? null,
        status: 'RECEIVED',
        userUnread: false,
        adminUnread: true,
        lastActivityAt: now,
        createdAt: now,
        comments: [],
      }
      bugs.push(b)
      return structuredClone(b)
    },
    comment: async (id, input) => {
      await wait()
      const b = findBug(id)
      const now = new Date().toISOString()
      const c: BugComment = { id: ++commentSeq, fromAdmin: false, body: input.body.trim(), photos: plain(input.photos) ?? [], status: null, createdAt: now }
      b.comments.push(c)
      if (b.status === 'FIXED' || b.status === 'NEED_INFO') b.status = 'RECEIVED'
      b.adminUnread = true
      b.userUnread = false
      b.lastActivityAt = now
      return structuredClone(b)
    },
  },

  news: {
    list: async () => {
      await wait(150)
      return structuredClone(news)
    },
    ack: async (id) => {
      const n = news.find((x) => x.id === id)
      if (!n) throw new ApiError('ไม่พบประกาศ', 404)
      n.acked = true
    },
  },

  learn: {
    videos: async () => ({ ...videos }),
    content: async () => ({ videos: { ...videos }, published: [...PUBLISHED] }),
  },
}
