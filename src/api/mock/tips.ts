import { ApiError } from '../contract'
import type { DeathFacts, Tip } from '../types'
import { dayOffset } from '@/lib/date'
import { addDays, ymd } from '@/lib/feedCycle'
import { daysBetween, detectEggStall, detectFeeding, detectWater } from '@/lib/tipDetect'
import { farmDb } from './farm'
import { roundsForTips } from './feed'
import { mockWater, waterForTips } from './water'

// ════════════════════════════════════════════════════════════════════
//  เดโม: การ์ดแนะนำ + ป๊อปอัปปูตาย (L3) + ตัวตรวจย้อนหลัง (L5) — กติกาเดียวกับ backend services/learn/tips.service.ts
//  ⚠️ ตัวเลขชุดเดียวกับ backend services/learn/rules.ts แก้ที่หนึ่งต้องแก้อีกที่ · ตัวตรวจ L5 = lib/tipDetect.ts (สำเนาของ backend)
// ════════════════════════════════════════════════════════════════════

const TIP_RULES = {
  deathCluster: { count: 2, days: 3 },
  transportDays: 7,
  newSystemDays: 42,
  waterStaleDays: 3,
  firstLots: 2,
  newLotCardDays: 7,
  // ── L5 ──
  alkLowTests: 2,
  swing: { PH: 0.5, SAL: 3, TEMP: 3 },
  swingWithinDays: 7,
  waterFreshDays: 14,
  waterStaleCardDays: 7,
  groupRefuse: { pct: 30, minCrabs: 2 },
  crabRefuseRounds: 3,
  intakeGraceDays: 3,
  feedFreshDays: 7,
  eggStall: { checks: 3, minSpanDays: 14, belowPct: 80 },
  repeatDays: 14,
} as const

/** วันที่ผ่านมาแล้ว (นับเป็นวัน) */
const daysAgo = (iso: string) => Math.max(0, -(dayOffset(iso) ?? 0))

/** เดโมไม่เก็บวันสร้างระบบ: ระบบตัวอย่าง = เก่าแล้ว · ระบบที่สร้างในเดโม = นับจากล็อตแรก (ยังไม่มี = วันนี้) */
const SEED_SYSTEM_AGE = 90
function systemAge(systemId: number): number {
  if (systemId === farmDb.systems[0]?.id) return SEED_SYSTEM_AGE
  const lots = farmDb.crabs.filter((c) => c.systemId === systemId && !c.deleted).map((c) => farmDb.lots.find((l) => l.id === c.lotId)!)
  return lots.length ? Math.max(...lots.map((l) => daysAgo(l.createdAt))) : 0
}

export async function listTips(prefs?: Record<string, unknown> | null): Promise<Tip[]> {
  return [...firstTips(), ...historyTips(prefs)]
}

/** L3: ระบบแรก + 2 ล็อตแรก */
function firstTips(): Tip[] {
  const tips: Tip[] = []
  const first = farmDb.systems[0]
  if (first) {
    const ageDays = systemAge(first.id)
    if (ageDays < TIP_RULES.newSystemDays) tips.push({ id: `new-system:${first.id}`, key: 'new-system', systemIds: [first.id], facts: { ageDays } })
  }
  const lots = [...farmDb.lots].sort((a, b) => a.createdAt.localeCompare(b.createdAt) || a.id - b.id).slice(0, TIP_RULES.firstLots)
  for (const l of lots) {
    const days = -(dayOffset(l.receivedAt) ?? 0)
    if (days < 0 || days > TIP_RULES.newLotCardDays) continue
    const crabs = farmDb.crabs.filter((c) => c.lotId === l.id && !c.deleted)
    if (!crabs.length) continue
    tips.push({ id: `new-lot:${l.id}`, key: 'new-lot', systemIds: [...new Set(crabs.map((c) => c.systemId))], facts: { days, count: crabs.length } })
  }
  return tips
}

/** L5: ตัวตรวจย้อนหลัง (ค่าน้ำ · บันทึกการกิน · % ไข่) แบบเดียวกับ backend historyTips */
function historyTips(prefs?: Record<string, unknown> | null): Tip[] {
  const now = new Date()
  const since = ymd(addDays(now, -30))
  const boxCode = (id: number | null) => farmDb.boxes.find((b) => b.id === id)?.code ?? null
  const out: Tip[] = []
  for (const s of farmDb.systems) {
    const aliveCrabs = farmDb.crabs.filter((c) => c.systemId === s.id && c.status === 'ALIVE' && !c.deleted).length
    out.push(...detectWater({ systemId: s.id, systemAgeDays: systemAge(s.id), aliveCrabs, v2: true, ...waterForTips(s.id) }, now, TIP_RULES))
    const rounds = roundsForTips(s.id, since)
    const ids = new Set(rounds.flatMap((r) => r.entries.map((e) => e.crabId)))
    const crabs = farmDb.crabs
      .filter((c) => ids.has(c.id) && !c.deleted)
      .map((c) => ({ id: c.id, name: c.name, box: boxCode(c.boxId), systemId: c.systemId, alive: c.status === 'ALIVE', receivedAt: farmDb.lots.find((l) => l.id === c.lotId)!.receivedAt }))
    out.push(...detectFeeding({ systemId: s.id, rounds, crabs }, now, TIP_RULES))
  }
  for (const c of farmDb.crabs) {
    if (c.type !== 'EGG' || c.status !== 'ALIVE' || c.deleted) continue
    const checks = farmDb.checks
      .filter((k) => k.crabId === c.id && k.pct != null)
      .sort((a, b) => b.checkedAt.localeCompare(a.checkedAt) || b.id - a.id)
      .slice(0, 12)
      .map((k) => ({ id: k.id, checkedAt: k.checkedAt, pct: k.pct! }))
    const t = detectEggStall({ crabId: c.id, systemId: c.systemId, name: c.name, box: boxCode(c.boxId), checks }, TIP_RULES)
    if (t) out.push(t)
  }
  // ซ่อนเรื่องเดียวกัน (ระบบ/ปูเดียวกัน) ไปไม่ถึง repeatDays วัน = ยังไม่ขึ้น
  const hidden = ((prefs ?? {}).tips ?? {}) as Record<string, string>
  return out.filter((t) => {
    const group = t.id.slice(0, t.id.lastIndexOf(':') + 1)
    return !Object.entries(hidden).some(([id, at]) => id !== t.id && id.startsWith(group) && typeof at === 'string' && daysBetween(now, at) < TIP_RULES.repeatDays)
  })
}

export async function deathFacts(crabId: number): Promise<DeathFacts> {
  const crab = farmDb.crabs.find((c) => c.id === crabId && !c.deleted)
  if (!crab) throw new ApiError('ไม่พบปูตัวนี้', 404)
  const lot = farmDb.lots.find((l) => l.id === crab.lotId)!
  const system = farmDb.systems.find((s) => s.id === crab.systemId)!
  const water = await mockWater.summary(crab.systemId)
  const deadInSystem3d = farmDb.crabs.filter(
    (c) => c.systemId === crab.systemId && c.status === 'DEAD' && !c.deleted && c.diedAt && daysAgo(c.diedAt) < TIP_RULES.deathCluster.days,
  ).length
  const daysSinceIntake = Math.max(0, daysAgo(lot.receivedAt) - (crab.diedAt ? daysAgo(crab.diedAt) : 0))
  const systemAgeDays = systemAge(crab.systemId)
  const lastWaterTestDaysAgo = water.testedAt ? daysAgo(water.testedAt) : null
  return {
    crabId: crab.id,
    crabName: crab.name,
    dead: crab.status === 'DEAD',
    systemId: crab.systemId,
    systemName: system.name,
    daysSinceIntake,
    systemAgeDays,
    lastWaterTestDaysAgo,
    outOfRange: water.off.map((o) => ({ key: o.key, name: o.name, status: o.status as 'LOW' | 'HIGH', danger: !!o.danger })),
    deadInSystem3d,
    flags: {
      cluster: deadInSystem3d >= TIP_RULES.deathCluster.count,
      recentIntake: daysSinceIntake <= TIP_RULES.transportDays,
      newSystem: systemAgeDays < TIP_RULES.newSystemDays,
      waterStale: lastWaterTestDaysAgo == null || lastWaterTestDaysAgo > TIP_RULES.waterStaleDays,
    },
    clusterDays: TIP_RULES.deathCluster.days,
  }
}
