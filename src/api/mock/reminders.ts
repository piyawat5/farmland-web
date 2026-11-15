import { ApiError, type ApiClient } from '../contract'
import type { AttentionItem, PlannedItem, Priority, ReminderKind, ReminderRule, ReminderTask, RepeatType, TaskStatus } from '../types'
import { farmDb, lastOf, setCheckDaysProvider } from './farm'
import { lowFeedItems, markFedForSystem, openUnfedRounds } from './feed'
import { fmtDayLong } from '@/lib/date'
import {
  addDays,
  atTime,
  dayDiff,
  endOfDay,
  firstDueFrom,
  firstDueOn,
  isTimeBased,
  nextDueAfter,
  parseYmd,
  projectDues,
  startOfDay,
} from '@/lib/schedule'

// ════════════════════════════════════════════════════════════════════
//  Demo: แจ้งเตือน — กติกาเดียวกับ backend services/reminders/* (แก้ที่หนึ่งต้องแก้อีกที่)
//  ฟาร์มตัวอย่างมีงานด่วนเลยกำหนด 1 เรื่อง → ผู้ชมเดโมเห็นป๊อปอัปเตือนด่วนทันที
// ════════════════════════════════════════════════════════════════════

const wait = (ms = 150) => new Promise((r) => setTimeout(r, ms))

type MRule = Omit<ReminderRule, 'locked' | 'nextDueAt' | 'lastDoneAt' | 'createdAt'> & {
  nextDueAt: Date | null
  lastDoneAt: Date | null
  createdAt: Date
}
type MTask = {
  id: number
  systemId: number | null
  ruleId: number | null
  kind: ReminderKind
  title: string
  priority: Priority
  dueAt: Date
  status: TaskStatus
  doneAt: Date | null
  closedBy: 'USER' | 'AUTO' | null
  refId: number | null
  openKey: string | null
}

const rdb = { rules: [] as MRule[], tasks: [] as MTask[], seq: { rule: 0, task: 0 }, seeded: false }

const DEFAULTS: { key: ReminderKind; title: string; icon: string; priority: Priority; repeat: RepeatType; everyDays: number | null; timeOfDay: string }[] = [
  { key: 'WATER_TEST', title: 'วัดค่าน้ำ', icon: '💧', priority: 'HIGH', repeat: 'EVERY_DAYS', everyDays: 4, timeOfDay: '08:00' },
  { key: 'FEEDING', title: 'ให้อาหารปู', icon: '🍤', priority: 'HIGH', repeat: 'FEEDING_PLAN', everyDays: null, timeOfDay: '18:00' },
  { key: 'CRAB_CHECK', title: 'เช็คเนื้อ/ไข่ปู', icon: '🦀', priority: 'LOW', repeat: 'EVERY_DAYS', everyDays: 21, timeOfDay: '08:00' },
  { key: 'MICROBES', title: 'ใส่จุลินทรีย์', icon: '🧪', priority: 'MEDIUM', repeat: 'EVERY_DAYS', everyDays: 4, timeOfDay: '08:00' },
  { key: 'FRESHWATER', title: 'เติมน้ำจืด', icon: '🚰', priority: 'HIGH', repeat: 'EVERY_DAYS', everyDays: 3, timeOfDay: '08:00' },
  { key: 'FILTER', title: 'เปลี่ยนใยกรองละเอียด', icon: '🧽', priority: 'LOW', repeat: 'EVERY_DAYS', everyDays: 5, timeOfDay: '08:00' },
]
const ORDER = DEFAULTS.map((d) => d.key as string)
const KIND_ICON: Record<ReminderKind, string> = {
  WATER_TEST: '💧',
  FEEDING: '🍤',
  CRAB_CHECK: '🦀',
  MICROBES: '🧪',
  FRESHWATER: '🚰',
  FILTER: '🧽',
  CUSTOM: '🔔',
  LOT_COST: '💰',
  FEED_LOW: '🛒',
}

const sched = (r: MRule) => ({ repeat: r.repeat, everyDays: r.everyDays, weekdays: r.weekdays, timeOfDay: r.timeOfDay })

function ensureDefaults(now: Date) {
  for (const s of farmDb.systems) {
    if (rdb.rules.some((r) => r.systemId === s.id && r.defaultKey)) continue
    for (const d of DEFAULTS) {
      rdb.rules.push({
        id: ++rdb.seq.rule,
        systemId: s.id,
        kind: d.key,
        defaultKey: d.key,
        title: d.title,
        icon: d.icon,
        priority: d.priority,
        repeat: d.repeat,
        everyDays: d.everyDays,
        weekdays: [],
        timeOfDay: d.timeOfDay,
        active: true,
        nextDueAt: d.repeat === 'EVERY_DAYS' && d.key !== 'CRAB_CHECK' ? nextDueAfter({ ...d, weekdays: [] }, now) : null,
        lastDoneAt: null,
        createdAt: now,
      })
    }
  }
}

/** ฟาร์มตัวอย่าง: มีงานเลยกำหนด/ประวัติย้อนหลังให้ปฏิทินมีอะไรดู */
function seedDemo(now: Date) {
  if (rdb.seeded) return
  rdb.seeded = true
  ensureDefaults(now)
  const sysId = farmDb.systems[0]?.id
  if (!sysId) return
  const rule = (k: ReminderKind) => rdb.rules.find((r) => r.systemId === sysId && r.defaultKey === k)!
  const today = startOfDay(now)
  const set = (k: ReminderKind, nextIn: number) => {
    const r = rule(k)
    r.nextDueAt = atTime(addDays(today, nextIn), r.timeOfDay)
    // ประวัติย้อนหลัง 5 รอบ (ตรงเวลา/ช้า/ข้าม สลับกัน)
    let due = r.nextDueAt
    for (let i = 0; i < 5; i++) {
      due = addDays(due, -(r.everyDays ?? 1))
      const late = i === 1 ? 1 : 0
      const status: TaskStatus = i === 3 ? 'SKIPPED' : 'DONE'
      rdb.tasks.push({
        id: ++rdb.seq.task,
        systemId: sysId,
        ruleId: r.id,
        kind: r.kind,
        title: r.title,
        priority: r.priority,
        dueAt: due,
        status,
        doneAt: atTime(addDays(due, late), '09:30'),
        closedBy: 'USER',
        refId: null,
        openKey: null,
      })
      if (i === 0) r.lastDoneAt = atTime(due, '09:30')
    }
  }
  set('WATER_TEST', -1) // เลยกำหนด 1 วัน (ด่วน) → ป๊อปอัป
  set('FRESHWATER', 0)
  set('MICROBES', 1)
  set('FILTER', 3)
  rdb.rules.push({
    id: ++rdb.seq.rule,
    systemId: sysId,
    kind: 'CUSTOM',
    defaultKey: null,
    title: 'ล้างกรองหยาบ',
    icon: '🫧',
    priority: 'MEDIUM',
    repeat: 'WEEKDAYS',
    everyDays: null,
    weekdays: [6],
    timeOfDay: '07:00',
    active: true,
    nextDueAt: firstDueFrom({ repeat: 'WEEKDAYS', everyDays: null, weekdays: [6], timeOfDay: '07:00' }, now),
    lastDoneAt: null,
    createdAt: now,
  })
}

function crabDue(systemId: number, every: number, now: Date) {
  const today = startOfDay(now)
  let count = 0
  let earliest: Date | null = null
  for (const c of farmDb.crabs) {
    if (c.systemId !== systemId || c.status !== 'ALIVE' || c.deleted) continue
    const lot = farmDb.lots.find((l) => l.id === c.lotId)!
    const base = lastOf(c.id).lastCheckedAt ?? lot.receivedAt
    const dueDay = addDays(startOfDay(new Date(base)), every)
    if (dueDay > today) continue
    count++
    if (!earliest || dueDay < earliest) earliest = dueDay
  }
  return count ? { count, earliest: earliest! } : null
}

const openFor = (key: string) => rdb.tasks.find((t) => t.openKey === key)
function pushTask(t: Omit<MTask, 'id' | 'status' | 'doneAt' | 'closedBy'>) {
  if (t.openKey && openFor(t.openKey)) return
  rdb.tasks.push({ ...t, id: ++rdb.seq.task, status: 'OPEN', doneAt: null, closedBy: null })
}
const closeAuto = (t: MTask, now: Date) => Object.assign(t, { status: 'DONE', doneAt: now, closedBy: 'AUTO', openKey: null })

/** เหมือน syncOwner ของ backend */
function sync(now = new Date()) {
  seedDemo(now)
  ensureDefaults(now)
  const eod = endOfDay(now)
  for (const r of rdb.rules) {
    if (!r.active || !isTimeBased(r) || r.kind === 'CRAB_CHECK' || !r.nextDueAt || r.nextDueAt > eod) continue
    pushTask({ systemId: r.systemId, ruleId: r.id, kind: r.kind, title: r.title, priority: r.priority, dueAt: r.nextDueAt, refId: null, openKey: `rule:${r.id}` })
  }
  for (const r of rdb.rules.filter((x) => x.kind === 'CRAB_CHECK' && x.active)) {
    const d = crabDue(r.systemId, r.everyDays ?? 21, now)
    const open = openFor(`rule:${r.id}`)
    const snoozed = r.nextDueAt != null && r.nextDueAt > now
    if (d && !open && !snoozed) {
      const at = atTime(d.earliest, r.timeOfDay)
      pushTask({ systemId: r.systemId, ruleId: r.id, kind: 'CRAB_CHECK', title: r.title, priority: r.priority, dueAt: r.nextDueAt && r.nextDueAt > at ? r.nextDueAt : at, refId: null, openKey: `rule:${r.id}` })
    }
    if (!d && open) closeAuto(open, now)
  }
  const lots = farmDb.lots.filter((l) => l.totalCost == null && farmDb.crabs.some((c) => c.lotId === l.id && !c.deleted))
  for (const l of lots) {
    pushTask({ systemId: l.systemId, ruleId: null, kind: 'LOT_COST', title: `ใส่ราคาล็อต ${fmtDayLong(l.receivedAt).replace(/ \d+$/, '')}`, priority: 'MEDIUM', dueAt: atTime(new Date(l.receivedAt), '20:00'), refId: l.id, openKey: `lot:${l.id}` })
  }
  for (const t of rdb.tasks) {
    if (t.kind === 'LOT_COST' && t.status === 'OPEN' && !lots.some((l) => l.id === t.refId)) closeAuto(t, now)
  }
  // ให้อาหารปู (P4): รอบเปิดแล้วยังไม่กด "ให้อาหารแล้ว" = มีงาน
  const unfed = openUnfedRounds()
  for (const r of rdb.rules.filter((x) => x.kind === 'FEEDING' && x.active)) {
    const u = unfed.find((x) => x.systemId === r.systemId)
    if (u) pushTask({ systemId: r.systemId, ruleId: r.id, kind: 'FEEDING', title: r.title, priority: r.priority, dueAt: u.dueAt, refId: null, openKey: `rule:${r.id}` })
  }
  for (const t of rdb.tasks) {
    if (t.kind === 'FEEDING' && t.status === 'OPEN' && !unfed.some((u) => u.systemId === t.systemId)) closeAuto(t, now)
  }
  // อาหารใกล้หมด (พอไม่ถึง 2 รอบ)
  const low = lowFeedItems()
  for (const f of low) pushTask({ systemId: null, ruleId: null, kind: 'FEED_LOW', title: `${f.name}ใกล้หมด — ซื้อเพิ่ม`, priority: 'MEDIUM', dueAt: now, refId: f.id, openKey: `feed:${f.id}` })
  for (const t of rdb.tasks) {
    if (t.kind === 'FEED_LOW' && t.status === 'OPEN' && !low.some((f) => f.id === t.refId)) closeAuto(t, now)
  }
}

const PRIORITY_RANK = { HIGH: 0, MEDIUM: 1, LOW: 2 } as const
const sysName = (id: number | null) => farmDb.systems.find((s) => s.id === id)?.name ?? null

function shape(t: MTask, now: Date): ReminderTask {
  const rule = rdb.rules.find((r) => r.id === t.ruleId)
  const d = t.kind === 'CRAB_CHECK' && t.status === 'OPEN' && t.systemId ? crabDue(t.systemId, rule?.everyDays ?? 21, now) : null
  return {
    id: t.id,
    kind: t.kind,
    title: t.title,
    icon: rule?.icon ?? KIND_ICON[t.kind],
    priority: t.priority,
    dueAt: t.dueAt.toISOString(),
    status: t.status,
    doneAt: t.doneAt?.toISOString() ?? null,
    closedBy: t.closedBy,
    systemId: t.systemId,
    systemName: sysName(t.systemId),
    ruleId: t.ruleId,
    refId: t.refId,
    isDue: t.dueAt <= now,
    overdueDays: Math.max(0, dayDiff(t.dueAt, now)),
    canComplete: t.kind !== 'LOT_COST' && t.kind !== 'FEED_LOW',
    count: t.kind === 'CRAB_CHECK' ? (d?.count ?? 0) : null,
  }
}

const shapeRule = (r: MRule): ReminderRule => ({
  ...r,
  weekdays: [...r.weekdays],
  nextDueAt: r.nextDueAt?.toISOString() ?? null,
  lastDoneAt: r.lastDoneAt?.toISOString() ?? null,
  createdAt: r.createdAt.toISOString(),
  locked: r.defaultKey != null,
})

function findRule(id: number) {
  const r = rdb.rules.find((x) => x.id === id)
  if (!r) throw new ApiError('ไม่พบแจ้งเตือนนี้', 404)
  return r
}

function advance(rule: MRule, at: Date, status: TaskStatus, now: Date) {
  if (status === 'DONE') rule.lastDoneAt = at
  if (rule.repeat === 'ONCE') {
    rule.active = false
    rule.nextDueAt = null
  } else if (rule.kind === 'CRAB_CHECK') rule.nextDueAt = addDays(now, rule.everyDays ?? 21)
  else if (isTimeBased(rule)) rule.nextDueAt = nextDueAfter(sched(rule), status === 'DONE' ? at : now)
}

async function close(id: number, status: 'DONE' | 'SKIPPED', doneAt?: string) {
  await wait()
  const now = new Date()
  const t = rdb.tasks.find((x) => x.id === id)
  if (!t) throw new ApiError('ไม่พบงานนี้', 404)
  if (t.status !== 'OPEN') throw new ApiError('งานนี้ปิดไปแล้ว', 400)
  if (t.kind === 'LOT_COST') throw new ApiError('งานนี้จะปิดเองเมื่อใส่ราคาล็อตแล้ว', 400)
  if (t.kind === 'FEED_LOW') throw new ApiError('งานนี้จะปิดเองเมื่อซื้ออาหารเพิ่ม', 400)
  if (t.kind === 'FEEDING' && t.systemId && status === 'DONE') markFedForSystem(t.systemId)
  const at = doneAt && new Date(doneAt) < now ? new Date(doneAt) : now
  Object.assign(t, { status, doneAt: at, closedBy: 'USER', openKey: null })
  const rule = rdb.rules.find((r) => r.id === t.ruleId)
  if (rule) advance(rule, at, status, now)
}

/** บันทึกค่าน้ำแล้ว = งาน "วัดค่าน้ำ" ปิดเอง · retest = รอบถัดไปเป็นพรุ่งนี้ (ตรงกับ backend waterTested) */
export function waterTested(systemId: number, at: Date, retest: boolean) {
  const now = new Date()
  sync(now)
  for (const rule of rdb.rules.filter((r) => r.systemId === systemId && r.kind === 'WATER_TEST' && r.active)) {
    if (!isTimeBased(rule)) continue
    if (rule.lastDoneAt && at <= rule.lastDoneAt) continue
    const open = rdb.tasks.find((t) => t.ruleId === rule.id && t.status === 'OPEN')
    if (open) closeAuto(open, at)
    else if (!rdb.tasks.some((t) => t.ruleId === rule.id && t.status === 'DONE' && t.doneAt && t.doneAt >= startOfDay(at))) {
      rdb.tasks.push({
        id: ++rdb.seq.task,
        systemId,
        ruleId: rule.id,
        kind: rule.kind,
        title: rule.title,
        priority: rule.priority,
        dueAt: rule.nextDueAt ?? at,
        status: 'DONE',
        doneAt: at,
        closedBy: 'AUTO',
        refId: null,
        openKey: null,
      })
    }
    advance(rule, at, 'DONE', now)
    if (retest) {
      const tomorrow = atTime(addDays(startOfDay(now), 1), rule.timeOfDay)
      if (!rule.nextDueAt || tomorrow < rule.nextDueAt) rule.nextDueAt = tomorrow
    }
  }
}

function checkSchedule(repeat: RepeatType, everyDays: number | null | undefined, weekdays: number[], startDate?: string | null) {
  if (repeat === 'EVERY_DAYS' && !(everyDays && everyDays >= 1 && everyDays <= 365)) throw new ApiError('ใส่จำนวนวัน 1–365', 400)
  if (repeat === 'WEEKDAYS' && !weekdays.length) throw new ApiError('เลือกวันอย่างน้อย 1 วัน', 400)
  if (repeat === 'ONCE' && !startDate) throw new ApiError('เลือกวันที่จะให้เตือน', 400)
}

// ผังกล่องอ่านรอบเช็คปูจากกฎ
setCheckDaysProvider((systemId) => {
  sync()
  const r = rdb.rules.find((x) => x.systemId === systemId && x.defaultKey === 'CRAB_CHECK')
  if (!r) return 21
  return r.active ? (r.everyDays ?? 21) : null
})

/** ป้าย ⚠ งานถึงเวลา (ตรงกับ attention.service ของ backend) */
export function reminderAttention(): AttentionItem[] {
  const now = new Date()
  sync(now)
  const due = rdb.tasks.filter((t) => t.status === 'OPEN' && t.dueAt <= now)
  if (!due.length) return []
  const high = due.filter((t) => t.priority === 'HIGH').length
  return [
    {
      key: 'tasks_due',
      level: high ? 'urgent' : 'warn',
      menu: 'reminders',
      target: 'reminders-today',
      title: high ? `มีงานด่วน ${high} เรื่องที่ยังไม่ได้ทำ` : `มีงานที่ต้องทำ ${due.length} เรื่อง`,
      cta: 'ดูงาน',
      count: due.length,
    },
  ]
}

export const mockReminders: ApiClient['reminders'] = {
  today: async () => {
    await wait()
    const now = new Date()
    sync(now)
    const tasks = rdb.tasks
      .filter((t) => t.status === 'OPEN')
      .map((t) => shape(t, now))
      .sort((a, b) => PRIORITY_RANK[a.priority] - PRIORITY_RANK[b.priority] || a.dueAt.localeCompare(b.dueAt))
    const eod = endOfDay(now)
    const until = endOfDay(addDays(now, 3))
    const upcoming = rdb.rules
      .filter((r) => r.active && isTimeBased(r) && r.kind !== 'CRAB_CHECK' && r.nextDueAt && r.nextDueAt > eod && r.nextDueAt <= until)
      .sort((a, b) => +a.nextDueAt! - +b.nextDueAt!)
      .map((r) => ({ ruleId: r.id, kind: r.kind, title: r.title, icon: r.icon, priority: r.priority, dueAt: r.nextDueAt!.toISOString(), systemId: r.systemId, systemName: sysName(r.systemId) ?? '' }))
    return { now: now.toISOString(), tasks, upcoming }
  },

  calendar: async (q) => {
    await wait()
    const now = new Date()
    sync(now)
    const from = startOfDay(parseYmd(q.from))
    const to = endOfDay(parseYmd(q.to))
    const inSys = (id: number | null) => !q.systemId || id === q.systemId
    const tasks = rdb.tasks
      .filter((t) => inSys(t.systemId) && ((t.dueAt >= from && t.dueAt <= to) || (t.doneAt && t.doneAt >= from && t.doneAt <= to)))
      .map((t) => shape(t, now))
    const planned: PlannedItem[] = []
    for (const r of rdb.rules) {
      if (!inSys(r.systemId) || !r.active || !isTimeBased(r) || r.kind === 'CRAB_CHECK') continue
      let start = r.nextDueAt
      if (openFor(`rule:${r.id}`) && start) start = r.repeat === 'ONCE' ? null : nextDueAfter(sched(r), start < now ? now : start)
      if (start && start < startOfDay(now)) start = nextDueAfter(sched(r), now)
      for (const dueAt of projectDues(sched(r), start, from, to)) {
        planned.push({ ruleId: r.id, kind: r.kind, title: r.title, icon: r.icon, priority: r.priority, dueAt: dueAt.toISOString(), systemId: r.systemId })
      }
    }
    return { tasks, planned }
  },

  rules: async (systemId) => {
    await wait()
    if (!farmDb.systems.some((s) => s.id === systemId)) throw new ApiError('ไม่พบระบบปูนี้', 404)
    sync()
    const rank = (r: MRule) => (r.defaultKey ? ORDER.indexOf(r.defaultKey) : 100)
    return rdb.rules
      .filter((r) => r.systemId === systemId)
      .sort((a, b) => rank(a) - rank(b) || a.id - b.id)
      .map(shapeRule)
  },

  createRule: async (input) => {
    await wait()
    if (!farmDb.systems.some((s) => s.id === input.systemId)) throw new ApiError('ไม่พบระบบปูนี้', 404)
    const weekdays = [...new Set(input.weekdays ?? [])].sort()
    checkSchedule(input.repeat, input.everyDays, weekdays, input.startDate)
    const s = { repeat: input.repeat, everyDays: input.repeat === 'EVERY_DAYS' ? input.everyDays! : null, weekdays: input.repeat === 'WEEKDAYS' ? weekdays : [], timeOfDay: input.timeOfDay ?? '08:00' }
    const now = new Date()
    const r: MRule = {
      id: ++rdb.seq.rule,
      systemId: input.systemId,
      kind: 'CUSTOM',
      defaultKey: null,
      title: input.title.trim(),
      icon: input.icon || KIND_ICON.CUSTOM,
      priority: input.priority,
      ...s,
      active: input.active ?? true,
      nextDueAt: input.active === false ? null : input.startDate ? firstDueOn(s, parseYmd(input.startDate)) : firstDueFrom(s, now),
      lastDoneAt: null,
      createdAt: now,
    }
    rdb.rules.push(r)
    return shapeRule(r)
  },

  updateRule: async (id, input) => {
    await wait()
    const now = new Date()
    const r = findRule(id)
    const locked = r.defaultKey != null
    const schedTouched = input.repeat !== undefined || input.everyDays !== undefined || input.weekdays !== undefined || input.timeOfDay !== undefined || input.startDate !== undefined
    if (locked && input.title !== undefined && input.title.trim() !== r.title) throw new ApiError('ชื่อเรื่องเริ่มต้นแก้ไม่ได้', 400)
    if (r.kind === 'FEEDING' && (input.repeat !== undefined || input.everyDays !== undefined || input.weekdays !== undefined)) throw new ApiError('รอบให้อาหารตั้งในเมนูอาหารปู', 400)
    if (r.kind === 'CRAB_CHECK' && (input.repeat !== undefined || input.weekdays !== undefined)) throw new ApiError('เช็คปูปรับได้แค่จำนวนวัน', 400)
    const merged = {
      repeat: input.repeat ?? r.repeat,
      everyDays: input.everyDays !== undefined ? input.everyDays : r.everyDays,
      weekdays: input.weekdays !== undefined ? [...new Set(input.weekdays)].sort() : r.weekdays,
      timeOfDay: input.timeOfDay ?? r.timeOfDay,
    }
    if (schedTouched) checkSchedule(merged.repeat, merged.everyDays, merged.weekdays, input.startDate ?? (merged.repeat === 'ONCE' ? 'keep' : null))
    const active = input.active ?? r.active
    const reactivated = active && !r.active
    if (reactivated && merged.repeat === 'ONCE' && !input.startDate) throw new ApiError('เลือกวันที่จะให้เตือน', 400)

    const open = () => rdb.tasks.filter((t) => t.ruleId === id && t.status === 'OPEN')
    let nextDueAt = r.nextDueAt
    if (!active) {
      rdb.tasks = rdb.tasks.filter((t) => !(t.ruleId === id && t.status === 'OPEN'))
      nextDueAt = null
    } else if (r.kind === 'CRAB_CHECK') {
      if (reactivated) nextDueAt = null
    } else if (isTimeBased(merged) && (schedTouched || reactivated)) {
      rdb.tasks = rdb.tasks.filter((t) => !(t.ruleId === id && t.status === 'OPEN' && t.dueAt > now))
      if (!open().length) {
        if (input.startDate) nextDueAt = firstDueOn(merged, parseYmd(input.startDate))
        else if (merged.repeat === 'ONCE') nextDueAt = r.nextDueAt ? firstDueOn(merged, r.nextDueAt) : null
        else if (r.lastDoneAt && !reactivated) nextDueAt = nextDueAfter(merged, r.lastDoneAt)
        else nextDueAt = firstDueFrom(merged, now)
      }
    }
    Object.assign(r, {
      title: input.title?.trim() || r.title,
      icon: input.icon !== undefined ? input.icon || KIND_ICON[r.kind] : r.icon,
      priority: input.priority ?? r.priority,
      ...merged,
      everyDays: merged.repeat === 'EVERY_DAYS' ? merged.everyDays : null,
      weekdays: merged.repeat === 'WEEKDAYS' ? merged.weekdays : [],
      active,
      nextDueAt,
    })
    for (const t of open()) Object.assign(t, { priority: r.priority, title: r.title })
    return shapeRule(r)
  },

  removeRule: async (id) => {
    await wait()
    const r = findRule(id)
    if (r.defaultKey) throw new ApiError('เรื่องเริ่มต้นลบไม่ได้ — ปิดสวิตช์แทนได้', 400)
    rdb.rules = rdb.rules.filter((x) => x.id !== id)
    rdb.tasks = rdb.tasks.filter((t) => t.ruleId !== id)
  },

  history: async (ruleId) => {
    await wait()
    findRule(ruleId)
    return rdb.tasks
      .filter((t) => t.ruleId === ruleId && t.status !== 'OPEN')
      .sort((a, b) => +(b.doneAt ?? 0) - +(a.doneAt ?? 0) || b.id - a.id)
      .slice(0, 30)
      .map((t) => ({
        id: t.id,
        status: t.status,
        dueAt: t.dueAt.toISOString(),
        doneAt: t.doneAt?.toISOString() ?? null,
        closedBy: t.closedBy,
        lateDays: t.doneAt ? Math.max(0, dayDiff(t.dueAt, t.doneAt)) : 0,
      }))
  },

  doneTask: (id, doneAt) => close(id, 'DONE', doneAt),
  skipTask: (id) => close(id, 'SKIPPED'),

  doRuleNow: async (ruleId) => {
    const r = findRule(ruleId)
    if (!r.active || !isTimeBased(r)) throw new ApiError('เรื่องนี้กดทำล่วงหน้าไม่ได้', 400)
    const open = openFor(`rule:${ruleId}`)
    if (open) return close(open.id, 'DONE')
    await wait()
    const now = new Date()
    rdb.tasks.push({ id: ++rdb.seq.task, systemId: r.systemId, ruleId, kind: r.kind, title: r.title, priority: r.priority, dueAt: r.nextDueAt ?? now, status: 'DONE', doneAt: now, closedBy: 'USER', refId: null, openKey: null })
    advance(r, now, 'DONE', now)
  },

  testEmail: async () => {
    await wait()
    throw new ApiError('เดโมไม่ส่งอีเมลจริง — ระบบจริงจะส่งสรุปงานไปที่อีเมลนี้', 400)
  },
}
