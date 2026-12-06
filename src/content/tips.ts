import type { DeathFacts, Tip, TipKey } from '@/api/types'

// ════════════════════════════════════════════════════════════════════
//  ข้อความการ์ดแนะนำ + ป๊อปอัปปูตาย (L3 · backend docs/beginner-plan.md ข้อ 6)
//  หลัก: ข้อความสั้น 2-3 บรรทัด + "อ่านต่อ" ไปบทความ (เนื้อหาเต็มอยู่บทความที่เดียว ห้ามเขียนซ้ำ)
//  เงื่อนไขว่าขึ้นเมื่อไร = backend services/learn/rules.ts (เดโม api/mock/tips.ts)
//  ⚠️ ห้ามใช้ "—" / "–" ในข้อความ
// ════════════════════════════════════════════════════════════════════

export interface TipCardText {
  icon: string
  title: string
  text: (t: Tip) => string
  /** key บทความใน content/learn */
  article: string
}

const num = (v: unknown) => (typeof v === 'number' ? v : 0)

export const TIP_CARDS: Record<TipKey, TipCardText> = {
  'new-system': {
    icon: '🧫',
    title: 'ระบบใหม่: ระบบกรองต้องใช้เวลา',
    text: () =>
      'ถ้าระบบกรองเพิ่งต่อเสร็จ แบคทีเรียที่กำจัดของเสียต้องใช้ 3-6 สัปดาห์กว่าจะพร้อม ช่วงนี้ใส่ปูน้อยๆ ให้อาหารน้อย และวัดแอมโมเนียกับไนไตรท์ทุก 2-3 วัน',
    article: 'new-system',
  },
  'new-lot': {
    icon: '🦀',
    title: 'รับปูใหม่: 3 วันแรก',
    text: (t) => {
      const d = num(t.facts.days)
      const when = d === 0 ? 'รับเข้าวันนี้' : `รับเข้ามา ${d} วัน`
      return `ล็อตนี้${when} (${num(t.facts.count)} ตัว) · 3 วันแรกให้อาหารน้อย ไม่กินเป็นเรื่องปกติ · ดูปูทุกวัน ตัวที่ตายเอาออกทันที · ล็อตต่อไปปรับความเค็มกับอุณหภูมิก่อนลงกล่อง`
    },
    article: 'new-lot',
  },
}

// ── ป๊อปอัปปูตาย ──

/** บทความเต็มของป๊อปอัปปูตาย */
export const DEATH_ARTICLE = 'crab-death'
/** key ใน uiPrefs.tips ที่จำว่าเคยเห็นป๊อปอัปแบบเต็มแล้ว (ครั้งต่อไปโชว์แบบย่อ) */
export const DEATH_SEEN = 'crab-death'

export interface DeathStep {
  text: string
  /** แบบย่อ */
  short: string
  /** ข้อนี้มีปุ่มไปบันทึกค่าน้ำ */
  water?: boolean
}

export const DEATH_STEPS: DeathStep[] = [
  { text: 'เอาปูตายออกจากกล่องทันที ปูตายเน่าเร็วและทำให้น้ำเสีย', short: 'เอาปูตายออก' },
  { text: 'วัดแอมโมเนีย ไนไตรท์ pH และความเค็ม', short: 'วัดน้ำ', water: true },
  { text: 'ดูว่าน้ำไหลเข้ากล่องนั้นปกติไหม ท่อตันหรือปั๊มดับหรือเปล่า', short: 'ดูน้ำไหลเข้ากล่อง' },
  { text: 'ดูปูกล่องข้างๆ ว่ายังขยับและกินปกติไหม', short: 'ดูปูกล่องข้างๆ' },
  { text: 'ถ้าค่าน้ำไม่ดี งดอาหารรอบหน้า', short: 'น้ำไม่ดีงดอาหาร' },
]

export type DeathCauseKey = 'water' | 'transport' | 'molt' | 'shock' | 'oxygen' | 'chemical'

interface DeathCause {
  key: DeathCauseKey
  title: string
  text: string
}

/** เรียงตามที่พบบ่อยในปูขุนในกล่อง (ตัวที่ข้อมูลฟาร์มชี้ จะถูกยกขึ้นไปก่อน) */
const CAUSES: DeathCause[] = [
  { key: 'water', title: 'น้ำเสีย', text: 'แอมโมเนียหรือไนไตรท์สูง จากเศษอาหาร ปูตายค้าง หรือระบบกรองที่ยังใหม่' },
  { key: 'transport', title: 'อ่อนแอจากการขนส่ง', text: 'ปูที่เพิ่งรับมาเดินทางไกลและยังไม่ชินกับน้ำใหม่ มักตายในสัปดาห์แรก' },
  { key: 'molt', title: 'ลอกคราบไม่ผ่าน', text: 'Mg Ca หรืออัลคาไลน์ต่ำ ปูสร้างกระดองใหม่ไม่ทัน' },
  { key: 'shock', title: 'น้ำเปลี่ยนเร็วเกินไป', text: 'ความเค็ม อุณหภูมิ หรือ pH เปลี่ยนแรงในเวลาสั้นๆ เช่นเติมน้ำใหม่ทีละมาก' },
  { key: 'oxygen', title: 'ออกซิเจนไม่พอ', text: 'ปั๊มดับ ท่อตัน หรือน้ำไม่ไหลเข้ากล่องนั้น' },
  { key: 'chemical', title: 'คลอรีนหรือสารเคมี', text: 'ใช้น้ำประปาที่ยังไม่พักคลอรีน ล้างอุปกรณ์ด้วยน้ำยา หรือยาฆ่าแมลงปลิวเข้ามา' },
]

export interface RankedCause extends DeathCause {
  /** ข้อมูลฟาร์มที่ชี้มาทางนี้ · null = ไม่มีข้อมูลชี้ (ยังเป็นไปได้) */
  why: string | null
}

const offNames = (f: DeathFacts, keys: string[], status?: 'LOW' | 'HIGH') =>
  f.outOfRange.filter((o) => o.key && keys.includes(o.key) && (!status || o.status === status))

/** สาเหตุที่น่าจะเป็น: ข้อที่ข้อมูลฟาร์มชี้ขึ้นก่อน (ตายหลายตัวพร้อมกัน = น้ำมาก่อนเสมอ) */
export function rankCauses(f: DeathFacts): RankedCause[] {
  const why: Record<DeathCauseKey, string[]> = { water: [], transport: [], molt: [], shock: [], oxygen: [], chemical: [] }

  if (f.flags.cluster) why.water.push(`ระบบนี้ตาย ${f.deadInSystem3d} ตัวใน ${f.clusterDays} วัน`)
  const toxic = offNames(f, ['NH3', 'NO2'], 'HIGH')
  if (toxic.length) why.water.push(`ผลวัดล่าสุด ${toxic.map((o) => o.name).join(' ')} สูง`)
  if (f.flags.newSystem) why.water.push(`ระบบนี้สร้างในแอปมา ${f.systemAgeDays} วัน ถ้าระบบกรองเพิ่งต่อ แบคทีเรียอาจยังไม่พร้อม`)
  if (f.flags.waterStale) why.water.push(f.lastWaterTestDaysAgo == null ? 'ระบบนี้ยังไม่เคยวัดน้ำ' : `ไม่ได้วัดน้ำมา ${f.lastWaterTestDaysAgo} วัน`)

  if (f.flags.recentIntake) why.transport.push(f.daysSinceIntake === 0 ? 'รับเข้าวันนี้' : `รับเข้ามาได้ ${f.daysSinceIntake} วัน`)

  const low = offNames(f, ['MG', 'CA', 'ALK'], 'LOW')
  if (low.length) why.molt.push(`ผลวัดล่าสุด ${low.map((o) => o.name).join(' ')} ต่ำ`)

  const swing = offNames(f, ['SAL', 'TEMP', 'PH'])
  if (swing.length) why.shock.push(`ผลวัดล่าสุด ${swing.map((o) => `${o.name}${o.status === 'LOW' ? 'ต่ำ' : 'สูง'}`).join(' ')}`)

  const ranked = CAUSES.map((c) => ({ ...c, why: why[c.key].length ? why[c.key].join(' · ') : null }))
  return [...ranked.filter((c) => c.why), ...ranked.filter((c) => !c.why)]
}
