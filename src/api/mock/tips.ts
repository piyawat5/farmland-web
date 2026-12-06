import { ApiError } from '../contract'
import type { DeathFacts, Tip } from '../types'
import { dayOffset } from '@/lib/date'
import { farmDb } from './farm'
import { mockWater } from './water'

// ════════════════════════════════════════════════════════════════════
//  เดโม: การ์ดแนะนำ + ป๊อปอัปปูตาย (L3) — กติกาเดียวกับ backend services/learn/tips.service.ts
//  ⚠️ ตัวเลขชุดเดียวกับ backend services/learn/rules.ts แก้ที่หนึ่งต้องแก้อีกที่
// ════════════════════════════════════════════════════════════════════

const TIP_RULES = {
  deathCluster: { count: 2, days: 3 },
  transportDays: 7,
  newSystemDays: 42,
  waterStaleDays: 3,
  firstLots: 2,
  newLotCardDays: 7,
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

export async function listTips(): Promise<Tip[]> {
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
