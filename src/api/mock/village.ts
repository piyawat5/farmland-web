import { ApiError, type ApiClient, type VillageLive } from '../contract'
import type {
  AttentionItem,
  CrabType,
  Facing,
  FarmAvatarConfig,
  FarmBox,
  FarmCrab,
  FarmDecorItem,
  FarmLetter,
  FarmLogbook,
  FarmSnapshot,
  MyVillage,
  SystemLayout,
  VillagePerson,
  VillageUser,
} from '../types'
import { sideBoxCode } from '@/lib/farm'
import { statusOf } from '@/lib/water'
import { buildWorld, isBlocked } from '@/lib/village/world'
import { farmDb, lastOf } from './farm'
import { mockWater } from './water'

// ════════════════════════════════════════════════════════════════════
//  Demo: หมู่บ้านฟาร์ม (P9) — เพื่อนบ้านตัวอย่าง 4 ฟาร์ม · กติกาเดียวกับ backend (services/village)
//  ไม่มี WebSocket → live จำลองเพื่อนบ้าน 1 คนเดินเล่นในฟาร์ม (ให้คนดูเดโมเห็นว่า "เห็นกันเดิน" เป็นยังไง)
//  ขอเข้าชมฟาร์มน้องเมย์ = อนุญาตเองใน 2.5 วิ · ฝากจดหมายฟาร์มลุงสมปอง = ตอบกลับเองใน 5 วิ
// ════════════════════════════════════════════════════════════════════

const wait = (ms = 200) => new Promise((r) => setTimeout(r, ms))
const plain = <T>(x: T): T => JSON.parse(JSON.stringify(x))
const iso = (daysAgo: number, hour = 10) => {
  const d = new Date()
  d.setDate(d.getDate() - daysAgo)
  d.setHours(hour, 0, 0, 0)
  return d.toISOString()
}
const ME = 1

type MSys = { id: number; ownerId: number; name: string; layout: SystemLayout; villageOpen: boolean; boxes: FarmBox[]; decor: FarmDecorItem[]; logbook: FarmLogbook }
type MPerson = VillagePerson & { joined: boolean }
type MGrant = { id: number; ownerId: number; visitorId: number; status: 'PENDING' | 'APPROVED' | 'DENIED'; message: string | null; requestedAt: string; revoked: boolean }
type MLetter = Omit<FarmLetter, 'author'> & { systemId: number; deleted: boolean; authorReadReplyAt: string | null }

const av = (a: FarmAvatarConfig) => a
const people: MPerson[] = [
  { id: ME, name: 'ฟาร์มตัวอย่าง', avatarUrl: null, farmAvatar: null, joined: true },
  {
    id: 101,
    name: 'ลุงสมปอง ปูไข่',
    avatarUrl: null,
    joined: true,
    farmAvatar: av({ skin: 'brown', face: 'happy', hair: 'buzz', hairColor: '#9e9e9e', shirt: 'polo', shirtColor: '#43a047', pants: 'boots', pantsColor: '#37474f', hat: 'straw', hatColor: '#f4a261', accessory: 'net', mount: 'horse', mountColor: '#8d6e63', riding: false, pet: 'dog', petColor: '#a1887f' }),
  },
  {
    id: 102,
    name: 'แม่ค้าปูนิ่ม บ้านแพ',
    avatarUrl: null,
    joined: true,
    farmAvatar: av({ skin: 'fair', face: 'smile', hair: 'bun', hairColor: '#3b2a1a', shirt: 'apron', shirtColor: '#e53935', pants: 'skirt', pantsColor: '#5e35b1', hat: 'none', accessory: 'bucket', pet: 'cat', petColor: '#fb8c00' }),
  },
  {
    id: 103,
    name: 'น้องเมย์ ฟาร์มใหม่',
    avatarUrl: null,
    joined: true,
    farmAvatar: av({ skin: 'light', face: 'wink', hair: 'pony', hairColor: '#6d4c41', shirt: 'hoodie', shirtColor: '#d81b60', pants: 'shorts', pantsColor: '#1565c0', hat: 'cap', hatColor: '#fdd835', pet: 'rabbit_pet', petColor: '#fafafa' }),
  },
  {
    id: 104,
    name: 'พี่ต้น ชลบุรี',
    avatarUrl: null,
    joined: true,
    farmAvatar: av({ skin: 'tan', face: 'cool', hair: 'spiky', hairColor: '#1a1a1a', shirt: 'tank', shirtColor: '#00897b', pants: 'jeans', pantsColor: '#455a64', hat: 'crab', hatColor: '#e53935' }),
  },
]
const person = (id: number): VillagePerson => {
  const p = people.find((x) => x.id === id)!
  return { id: p.id, name: p.name, avatarUrl: p.avatarUrl, farmAvatar: p.farmAvatar }
}

// ── ฟาร์มเพื่อนบ้าน (สร้างจากผังจริงเหมือนหน้ากล่องปู) ──
let crabSeq = 9000
function makeBoxes(systemId: number, layout: SystemLayout, rows: number, cols: number, fill: number, seed: number): FarmBox[] {
  const sides = layout === 'CONDO_DOUBLE' ? (['FRONT', 'BACK'] as const) : (['FRONT'] as const)
  const out: FarmBox[] = []
  let n = seed
  const rnd = () => ((n = (n * 9301 + 49297) % 233280) / 233280)
  let id = systemId * 100
  for (const side of sides)
    for (let row = 0; row < rows; row++)
      for (let col = 0; col < cols; col++) {
        const crabs: FarmCrab[] = []
        if (rnd() < fill) {
          const type: CrabType = rnd() < 0.7 ? 'EGG' : rnd() < 0.5 ? 'MEAT' : 'SOFT'
          const days = Math.floor(rnd() * 40) + 3
          crabs.push({
            id: ++crabSeq,
            name: sideBoxCode(side, rows, row, col),
            type,
            cableTieColor: ['#e53935', '#fdd835', '#43a047', '#1e88e5', null][Math.floor(rnd() * 5)],
            lastWeightG: Math.round(220 + rnd() * 200),
            lastPct: type === 'SOFT' ? null : Math.min(100, Math.round(days * 2.2 + rnd() * 15)),
            lastPhotoUrl: null,
            lastCheckedAt: iso(Math.floor(rnd() * 7)),
            days,
          })
        }
        out.push({ id: ++id, side, row, col, code: sideBoxCode(side, rows, row, col), crabs })
      }
  return out
}

function fakeLogbook(seed: number): FarmLogbook {
  const params = [
    { id: 1, key: 'PH', name: 'pH', unit: '', color: '#8b5cf6', min: 7.8, max: 8.4 },
    { id: 2, key: 'ALK', name: 'อัลคาไลน์', unit: 'หยด', color: '#0ea5e9', min: 8, max: 12 },
    { id: 3, key: 'MG', name: 'แมกนีเซียม', unit: 'หยด', color: '#10b981', min: 24, max: 30 },
    { id: 4, key: 'SAL', name: 'ความเค็ม', unit: 'ppt', color: '#f59e0b', min: 12, max: 18 },
    { id: 5, key: 'NH3', name: 'แอมโมเนีย', unit: 'ppm', color: '#ef4444', min: 0, max: 0.25 },
  ]
  const base = [8.1, 10, 27, 15, 0.1]
  const tests = Array.from({ length: 6 }, (_, i) => ({
    id: seed * 10 + i,
    testedAt: iso(i * 4, 9),
    values: params.map((p, j) => {
      const wobble = ((seed + i * 3 + j * 7) % 5) - 2
      const v = +(base[j] + wobble * (j === 0 ? 0.15 : j === 4 ? 0.06 : 1.2)).toFixed(2)
      return { paramId: p.id, value: Math.max(0, v), status: statusOf(Math.max(0, v), p.min, p.max) }
    }),
  }))
  return { params, tests }
}

const D = (kind: string, x: number, y: number, extra: Partial<FarmDecorItem> = {}): FarmDecorItem => ({ kind, x, y, z: 0, rot: 0, scale: 100, flip: false, variant: null, ...extra })

const neighbourSystems: MSys[] = [
  {
    id: 901,
    ownerId: 101,
    name: 'ฟาร์มริมคลอง',
    layout: 'CONDO_DOUBLE',
    villageOpen: true,
    boxes: makeBoxes(901, 'CONDO_DOUBLE', 2, 5, 0.8, 11),
    decor: [
      D('floor_grass', 2, 17), D('floor_grass', 4, 17), D('path_stone', 13, 19), D('path_stone', 16, 19),
      D('palm', 2, 2), D('palm', 25, 2), D('tree_mango', 3, 14), D('lotus_pond', 22, 15),
      D('filter_tank', 20, 3), D('chiller', 22, 3), D('air_pump', 23, 5), D('mailbox', 18, 18),
      D('bench', 8, 18), D('lamp_post', 12, 17), D('crab_statue', 16, 16), D('flowers_pink', 5, 20), D('flowers_yellow', 9, 20),
      D('spirit_house', 26, 18), D('umbrella', 24, 19),
    ],
    logbook: fakeLogbook(1),
  },
  {
    id: 902,
    ownerId: 102,
    name: 'บ้านแพปูนิ่ม',
    layout: 'BASKET',
    villageOpen: false,
    boxes: makeBoxes(902, 'BASKET', 3, 6, 0.9, 23),
    decor: [D('path_wood', 12, 16), D('path_wood', 15, 16), D('jetty', 3, 15), D('tree_banana', 25, 3), D('picnic_table', 21, 16), D('bbq', 25, 16), D('sign', 9, 16), D('bush', 2, 3)],
    logbook: fakeLogbook(2),
  },
  {
    id: 903,
    ownerId: 103,
    name: 'ฟาร์มเล็กหลังบ้าน',
    layout: 'CONDO_SINGLE',
    villageOpen: false,
    boxes: makeBoxes(903, 'CONDO_SINGLE', 2, 3, 0.5, 37),
    decor: [D('tree_sakura', 8, 3), D('flower_bed', 18, 12), D('hammock', 20, 4)],
    logbook: fakeLogbook(3),
  },
  {
    id: 904,
    ownerId: 104,
    name: 'ต้นปูม้า',
    layout: 'CONDO_SINGLE',
    villageOpen: false,
    boxes: makeBoxes(904, 'CONDO_SINGLE', 3, 4, 0.7, 41),
    decor: [D('fence', 4, 2), D('generator', 23, 4)],
    logbook: fakeLogbook(4),
  },
]

// ── ฟาร์มของผู้ชมเดโม (ผังจริงจาก mock/farm) ──
const ownOpen = new Map<number, boolean>()
const ownDecor = new Map<number, FarmDecorItem[]>([
  [1, [D('palm', 2, 2), D('palm', 26, 2), D('filter_tank', 23, 15), D('air_pump', 25, 16), D('tree_mango', 2, 15), D('mailbox', 17, 19), D('bench', 9, 19), D('flowers_pink', 5, 20), D('lamp_post', 13, 18)]],
])

function ownSystem(id: number): MSys | null {
  const s = farmDb.systems.find((x) => x.id === id)
  if (!s) return null
  const boxes: FarmBox[] = farmDb.boxes
    .filter((b) => b.systemId === id && b.active)
    .map((b) => ({
      id: b.id,
      side: b.side,
      row: b.row,
      col: b.col,
      code: b.code,
      crabs: farmDb.crabs
        .filter((c) => c.boxId === b.id && c.status === 'ALIVE' && !c.deleted)
        .map((c) => {
          const last = lastOf(c.id)
          const lot = farmDb.lots.find((l) => l.id === c.lotId)
          return {
            id: c.id,
            name: c.name,
            type: c.type,
            cableTieColor: c.cableTieColor,
            lastWeightG: last.lastWeightG,
            lastPct: last.lastPct,
            lastPhotoUrl: last.lastPhotoUrl,
            lastCheckedAt: last.lastCheckedAt,
            days: lot ? Math.max(0, Math.floor((Date.now() - new Date(lot.receivedAt).getTime()) / 86_400_000)) : 0,
          }
        }),
    }))
  return { id, ownerId: ME, name: s.name, layout: s.layout, villageOpen: ownOpen.get(id) ?? false, boxes, decor: ownDecor.get(id) ?? [], logbook: { params: [], tests: [] } }
}

const sysOf = (id: number): MSys | null => (farmDb.systems.some((s) => s.id === id) ? ownSystem(id) : (neighbourSystems.find((s) => s.id === id) ?? null))
const systemsOfUser = (uid: number): MSys[] => (uid === ME ? farmDb.systems.map((s) => ownSystem(s.id)!) : neighbourSystems.filter((s) => s.ownerId === uid))

// ── สิทธิ์ + จดหมาย ──
let seq = 500
const grants: MGrant[] = [
  { id: ++seq, ownerId: 102, visitorId: ME, status: 'APPROVED', message: null, requestedAt: iso(20), revoked: false },
  { id: ++seq, ownerId: ME, visitorId: 102, status: 'APPROVED', message: null, requestedAt: iso(19), revoked: false },
  { id: ++seq, ownerId: ME, visitorId: 104, status: 'PENDING', message: 'ขอดูวิธีจัดกล่องหน่อยครับ จะเอาไปทำตาม 🙏', requestedAt: iso(0, 8), revoked: false },
]
const letters: MLetter[] = [
  { id: ++seq, systemId: 1, authorId: 101, x: 15, y: 18, body: 'ฟาร์มเป็นระเบียบมาก! ปูแถว A ไข่เต็มแล้วนะ ขายได้แล้ว 🦀', mood: 'crab', reply: null, repliedAt: null, readAt: null, createdAt: iso(0, 7), deleted: false, authorReadReplyAt: null },
  { id: ++seq, systemId: 1, authorId: 102, x: 6, y: 18, body: 'แวะมาดูค่ะ ชอบที่วางถังกรองไว้ข้างหลัง', mood: 'heart', reply: 'ขอบคุณครับ ลองทำดูได้เลย', repliedAt: iso(3), readAt: iso(3), createdAt: iso(4), deleted: false, authorReadReplyAt: iso(2) },
  { id: ++seq, systemId: 902, authorId: ME, x: 14, y: 17, body: 'ปูนิ่มตัวใหญ่มากครับ ใช้อาหารอะไรครับ', mood: 'star', reply: 'หอยแมลงภู่สลับปลาค่ะ วันเว้นวัน', repliedAt: iso(0, 9), readAt: iso(0, 9), createdAt: iso(1), deleted: false, authorReadReplyAt: null },
]

const grantOf = (ownerId: number, visitorId: number) => grants.find((g) => g.ownerId === ownerId && g.visitorId === visitorId)
const meJoined = () => people.find((p) => p.id === ME)!.joined

function canView(systemId: number): boolean {
  const s = sysOf(systemId)
  if (!s) return false
  if (s.ownerId === ME) return true
  if (!meJoined()) return false
  if (s.villageOpen) return true
  const g = grantOf(s.ownerId, ME)
  return g?.status === 'APPROVED' && !g.revoked
}
function mustView(systemId: number) {
  if (!canView(systemId)) throw new ApiError('ไม่พบฟาร์มนี้ หรือยังไม่ได้รับอนุญาตให้เข้าชม', 404)
  return sysOf(systemId)!
}
const letterOut = (l: MLetter): FarmLetter => {
  const { systemId: _s, deleted: _d, authorReadReplyAt: _a, ...rest } = l
  return { ...rest, author: person(l.authorId) }
}
const visibleLetters = (s: MSys) => letters.filter((l) => l.systemId === s.id && !l.deleted && (s.ownerId === ME || l.authorId === ME))

/** ⚠ ของเมนูหมู่บ้าน — คำนวณแบบเดียวกับ attention.service */
export function villageAttention(): AttentionItem[] {
  const items: AttentionItem[] = []
  const requests = grants.filter((g) => g.ownerId === ME && g.status === 'PENDING').length
  const mine = new Set(farmDb.systems.map((s) => s.id))
  const unread = letters.filter((l) => mine.has(l.systemId) && !l.deleted && !l.readAt).length
  const replies = letters.filter((l) => l.authorId === ME && !l.deleted && l.reply && !l.authorReadReplyAt).length
  if (requests) items.push({ key: 'village_request', level: 'warn', menu: 'village', target: 'village-requests', title: requests === 1 ? 'มีคนขอเข้าชมฟาร์มของคุณ' : `มี ${requests} คนขอเข้าชมฟาร์มของคุณ`, cta: 'ดูคำขอ', count: requests })
  if (unread + replies)
    items.push({ key: 'village_mail', level: 'warn', menu: 'village', target: 'village-mail', title: unread ? `มีจดหมายใหม่ในฟาร์มของคุณ ${unread} ฉบับ` : 'เพื่อนบ้านตอบจดหมายของคุณแล้ว', cta: 'อ่าน', count: unread + replies })
  return items
}

// ════════════════════════════════════════════════════════════════════
//  live จำลอง: เพื่อนบ้าน 1 คนเดินเล่นในฟาร์ม (เดินตามผังจริง ไม่ทะลุกล่อง)
// ════════════════════════════════════════════════════════════════════
const mockLive: VillageLive = {
  join(systemId, _start, onEvent, onLive) {
    const s = sysOf(systemId)
    // ฟาร์มเรา = แม่ค้าปูนิ่มแวะมาเยี่ยม · ฟาร์มคนอื่น = เจ้าของเดินอยู่ในฟาร์ม
    const npcId = !s ? null : s.ownerId === ME ? 102 : s.ownerId
    let timer: ReturnType<typeof setInterval> | null = null
    const t0 = setTimeout(() => {
      onLive(true)
      if (!s || npcId == null) return
      const w = () => buildWorld(sysOf(systemId)?.boxes ?? [], sysOf(systemId)?.decor ?? [])
      let world = w()
      const p = person(npcId)
      let x = world.spawn.x + 3
      let y = world.spawn.y
      let f: Facing = 'l'
      let target: { x: number; y: number } | null = null
      let pause = 6
      onEvent({ t: 'village.entered', systemId, peers: [{ userId: npcId, name: p.name, avatarUrl: null, farmAvatar: p.farmAvatar, x, y, f }] })
      const pick = () => {
        world = w()
        for (let i = 0; i < 40; i++) {
          const tx = 1.5 + Math.floor(Math.random() * (world.cols - 3))
          const ty = 1.5 + Math.floor(Math.random() * (world.rows - 3))
          if (!isBlocked(world, tx, ty)) return { x: tx, y: ty }
        }
        return null
      }
      timer = setInterval(() => {
        if (pause > 0) {
          pause--
          return
        }
        if (!target) target = pick()
        if (!target) return
        const dx = target.x - x
        const dy = target.y - y
        const dist = Math.hypot(dx, dy)
        if (dist < 0.3) {
          target = null
          pause = 8 + Math.floor(Math.random() * 20)
          if (Math.random() < 0.25) onEvent({ t: 'village.emote', systemId, userId: npcId, emote: 'punch' })
          return
        }
        const step = Math.min(0.32, dist)
        // เดินทีละแกน (แบบตัวละครจริง) — ชนแล้วเลือกที่ใหม่
        const nx = Math.abs(dx) > 0.15 ? x + Math.sign(dx) * step : x
        const ny = Math.abs(dx) > 0.15 ? y : y + Math.sign(dy) * step
        if (isBlocked(world, nx, ny)) {
          target = null
          pause = 3
          return
        }
        f = nx > x ? 'r' : nx < x ? 'l' : ny < y ? 'u' : 'd'
        x = +nx.toFixed(2)
        y = +ny.toFixed(2)
        onEvent({ t: 'village.move', systemId, userId: npcId, x, y, f })
      }, 110)
    }, 400)
    return {
      move: () => undefined,
      emote: () => undefined,
      leave() {
        clearTimeout(t0)
        if (timer) clearInterval(timer)
      },
    }
  },
  onInbox: () => () => undefined,
}

// ════════════════════════════════════════════════════════════════════
export const mockVillage: Pick<ApiClient, 'village'> = {
  village: {
    async me(): Promise<MyVillage> {
      await wait()
      const mine = farmDb.systems.map((s) => s.id)
      const mp = people.find((p) => p.id === ME)!
      const given = grants.filter((g) => g.ownerId === ME && (g.status === 'PENDING' || (g.status === 'APPROVED' && !g.revoked)))
      const shape = (g: MGrant) => ({ id: g.id, status: g.status as 'PENDING' | 'APPROVED', message: g.message, requestedAt: g.requestedAt, visitor: person(g.visitorId) })
      return plain({
        me: person(ME),
        joined: mp.joined,
        systems: farmDb.systems.map((s) => ({ id: s.id, name: s.name, villageOpen: ownOpen.get(s.id) ?? false })),
        requests: given.filter((g) => g.status === 'PENDING').map(shape),
        visitors: given.filter((g) => g.status === 'APPROVED').map(shape),
        outgoing: grants.filter((g) => g.visitorId === ME && g.status === 'PENDING').map((g) => ({ id: g.id, ownerId: g.ownerId, requestedAt: g.requestedAt })),
        letters: letters
          .filter((l) => mine.includes(l.systemId) && !l.deleted && !l.readAt)
          .map((l) => ({ id: l.id, systemId: l.systemId, systemName: sysOf(l.systemId)!.name, body: l.body, mood: l.mood, createdAt: l.createdAt, author: person(l.authorId) })),
        replies: letters
          .filter((l) => l.authorId === ME && !l.deleted && l.reply && !l.authorReadReplyAt)
          .map((l) => {
            const s = sysOf(l.systemId)!
            return { id: l.id, systemId: s.id, systemName: s.name, body: l.body, reply: l.reply!, repliedAt: l.repliedAt!, owner: person(s.ownerId) }
          }),
      })
    },
    async setJoined(joined) {
      await wait()
      people.find((p) => p.id === ME)!.joined = joined
    },
    async saveAvatar(cfg) {
      await wait()
      people.find((p) => p.id === ME)!.farmAvatar = plain(cfg)
      return plain(person(ME))
    },
    async users(): Promise<VillageUser[]> {
      await wait()
      if (!meJoined()) throw new ApiError('ยังไม่ได้เข้าร่วมหมู่บ้าน', 403)
      return plain(
        people
          .filter((p) => p.joined)
          .map((p) => {
            const g = p.id === ME ? undefined : grantOf(p.id, ME)
            let access: VillageUser['access'] = p.id === ME ? 'SELF' : g?.status === 'APPROVED' && !g.revoked ? 'APPROVED' : g?.status === 'PENDING' ? 'PENDING' : g?.status === 'DENIED' && !g.revoked ? 'DENIED' : 'NONE'
            const systems = systemsOfUser(p.id).map((s) => ({ id: s.id, name: s.name, villageOpen: s.villageOpen, canVisit: access === 'SELF' || access === 'APPROVED' || s.villageOpen }))
            if (access === 'NONE' && systems.some((s) => s.villageOpen)) access = 'OPEN'
            return { ...person(p.id), systems, access, accessId: g?.id ?? null }
          }),
      )
    },
    async request(ownerId, message) {
      await wait()
      if (!meJoined()) throw new ApiError('ยังไม่ได้เข้าร่วมหมู่บ้าน', 403)
      if (ownerId === ME) throw new ApiError('ฟาร์มของตัวเองเข้าได้เลย ไม่ต้องขอ', 400)
      let g = grantOf(ownerId, ME)
      if (g?.status === 'APPROVED' && !g.revoked) return { alreadyApproved: true }
      if (g) Object.assign(g, { status: 'PENDING', message: message ?? null, requestedAt: new Date().toISOString(), revoked: false })
      else grants.push((g = { id: ++seq, ownerId, visitorId: ME, status: 'PENDING', message: message ?? null, requestedAt: new Date().toISOString(), revoked: false }))
      // เดโม: เพื่อนบ้านกดอนุญาตเองใน 2.5 วิ
      const row = g
      setTimeout(() => {
        if (row.status === 'PENDING') row.status = 'APPROVED'
      }, 2500)
      return { alreadyApproved: false }
    },
    async approve(id) {
      await wait()
      const g = grants.find((x) => x.id === id && x.ownerId === ME)
      if (!g) throw new ApiError('ไม่พบคำขอนี้', 404)
      Object.assign(g, { status: 'APPROVED', revoked: false })
    },
    async deny(id) {
      await wait()
      const g = grants.find((x) => x.id === id && x.ownerId === ME)
      if (!g) throw new ApiError('ไม่พบคำขอนี้', 404)
      g.status = 'DENIED'
    },
    async revoke(id) {
      await wait()
      const g = grants.find((x) => x.id === id && (x.ownerId === ME || x.visitorId === ME))
      if (!g) throw new ApiError('ไม่พบคำขอนี้', 404)
      Object.assign(g, { status: 'DENIED', revoked: true })
    },
    async farm(systemId): Promise<FarmSnapshot> {
      await wait()
      const s = mustView(systemId)
      return plain({
        system: { id: s.id, name: s.name, layout: s.layout, ownerId: s.ownerId, villageOpen: s.villageOpen, owner: person(s.ownerId) },
        boxes: s.boxes,
        decor: s.decor.map((d, i) => ({ ...d, id: i + 1 })),
        letters: visibleLetters(s).map(letterOut),
        isOwner: s.ownerId === ME,
      })
    },
    async setOpen(systemId, open) {
      await wait()
      if (!farmDb.systems.some((s) => s.id === systemId)) throw new ApiError('ไม่พบฟาร์มนี้', 404)
      ownOpen.set(systemId, open)
    },
    async logbook(systemId): Promise<FarmLogbook> {
      await wait()
      const s = mustView(systemId)
      if (s.ownerId !== ME) return plain(s.logbook)
      // ฟาร์มเรา: อ่านจากหน้าน้ำของเดโมจริง ๆ
      const [state, tests] = await Promise.all([mockWater.state(systemId), mockWater.tests(systemId, { take: 10 })])
      const params = state.params.filter((p) => p.active).map((p) => ({ id: p.id, key: p.key, name: p.name, unit: p.unit, color: p.color, min: p.min, max: p.max }))
      const byId = new Map(params.map((p) => [p.id, p]))
      return plain({
        params,
        tests: tests.map((t) => ({
          id: t.id,
          testedAt: t.testedAt,
          values: t.readings.filter((r) => byId.has(r.paramId)).map((r) => ({ paramId: r.paramId, value: r.value, status: statusOf(r.value, byId.get(r.paramId)!.min, byId.get(r.paramId)!.max) })),
        })),
      })
    },
    async saveDecor(systemId, items) {
      await wait()
      if (!farmDb.systems.some((s) => s.id === systemId)) throw new ApiError('ไม่พบฟาร์มนี้', 404)
      if (items.length > 300) throw new ApiError('วางของได้ไม่เกิน 300 ชิ้นต่อฟาร์ม', 400)
      ownDecor.set(systemId, plain(items).map(({ id: _id, ...d }) => d))
      return plain(ownDecor.get(systemId)!.map((d, i) => ({ ...d, id: i + 1 })))
    },
    async letters(systemId) {
      await wait()
      return plain(visibleLetters(mustView(systemId)).map(letterOut))
    },
    async writeLetter(systemId, input) {
      await wait()
      const s = mustView(systemId)
      if (s.ownerId === ME) throw new ApiError('ฟาร์มของตัวเองไม่ต้องฝากจดหมาย', 400)
      if (!input.body.trim()) throw new ApiError('พิมพ์ข้อความก่อน', 400)
      const l: MLetter = { id: ++seq, systemId, authorId: ME, x: input.x, y: input.y, body: input.body.trim(), mood: input.mood ?? null, reply: null, repliedAt: null, readAt: null, createdAt: new Date().toISOString(), deleted: false, authorReadReplyAt: null }
      letters.push(l)
      // เดโม: เจ้าของฟาร์มอ่านแล้วตอบใน 5 วิ (ไปดูที่หน้าแรกหมู่บ้าน / ⚠ ที่เมนู)
      setTimeout(() => {
        if (l.deleted) return
        Object.assign(l, { reply: 'ขอบคุณที่แวะมานะ ว่าง ๆ มาอีก 😊', repliedAt: new Date().toISOString(), readAt: new Date().toISOString(), authorReadReplyAt: null })
      }, 5000)
      return plain(letterOut(l))
    },
    async readAll(systemId) {
      await wait()
      for (const l of letters) if (l.systemId === systemId && !l.readAt) l.readAt = new Date().toISOString()
    },
    async reply(id, reply) {
      await wait()
      const l = letters.find((x) => x.id === id && !x.deleted)
      if (!l || sysOf(l.systemId)?.ownerId !== ME) throw new ApiError('ไม่พบจดหมายฉบับนี้', 404)
      Object.assign(l, { reply, repliedAt: new Date().toISOString(), readAt: new Date().toISOString(), authorReadReplyAt: null })
    },
    async read(id) {
      const l = letters.find((x) => x.id === id && !x.deleted)
      if (!l) return
      if (sysOf(l.systemId)?.ownerId === ME) l.readAt ??= new Date().toISOString()
      else if (l.authorId === ME && l.reply) l.authorReadReplyAt ??= new Date().toISOString()
    },
    async removeLetter(id) {
      await wait()
      const l = letters.find((x) => x.id === id && !x.deleted)
      if (!l || (l.authorId !== ME && sysOf(l.systemId)?.ownerId !== ME)) throw new ApiError('ไม่พบจดหมายฉบับนี้', 404)
      l.deleted = true
    },
    live: mockLive,
  },
}
