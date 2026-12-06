import type { DeathFacts, Tip, TipKey } from '@/api/types'
import { fmtNum } from '@/lib/water'

// ════════════════════════════════════════════════════════════════════
//  ข้อความการ์ดแนะนำ + ป๊อปอัปปูตาย (L3 + L5 · backend docs/beginner-plan.md ข้อ 6)
//  หลัก: ข้อความสั้น 2-3 บรรทัด + "อ่านต่อ" ไปบทความ (เนื้อหาเต็มอยู่บทความที่เดียว ห้ามเขียนซ้ำ)
//  เงื่อนไขว่าขึ้นเมื่อไร = backend services/learn/rules.ts + lib/tipDetect.ts (เดโม api/mock/tips.ts)
//  ⚠️ ห้ามใช้ "—" / "–" ในข้อความ
// ════════════════════════════════════════════════════════════════════

/** ที่ที่การ์ดขึ้น: หน้ากล่องปู · หน้าน้ำ · ป๊อปอัปปูตัวนั้น */
export type TipPlace = 'crabs' | 'water' | 'crab'

export interface TipCardText {
  icon: string
  title: string
  text: (t: Tip) => string
  /** การ์ดปูรายตัวหลายตัวในระบบเดียวกัน → หน้ากล่องปูรวมเป็นใบเดียว (ตัวเดียว = ใช้ text) */
  group?: (ts: Tip[]) => string
  /** key บทความใน content/learn · ไม่มี = ไม่มี "อ่านต่อ" */
  article?: string
  places: TipPlace[]
  /** ปุ่มพาไปทำต่อ (ไม่โชว์ในหน้าที่ปุ่มนั้นอยู่แล้ว) */
  action?: { label: string; icon: string; to: string; notOn?: TipPlace }
}

const num = (v: unknown) => (typeof v === 'number' ? v : 0)
const str = (v: unknown) => (typeof v === 'string' ? v : '')
const n2 = (v: unknown) => fmtNum(num(v))
const inDays = (v: unknown) => (num(v) === 0 ? 'ในวันเดียว' : `ใน ${num(v)} วัน`)
const RECORD_WATER = { label: 'บันทึกค่าน้ำ', icon: 'pi pi-plus', to: '/water?action=record', notOn: 'water' as const }
/** ชื่อปูในการ์ดรวม เช่น "A1 (3 รอบ) · B2 (4 รอบ)" */
const crabList = (ts: Tip[], extra: (t: Tip) => string) => ts.map((t) => `${str(t.facts.name)} (${extra(t)})`).join(' · ')

const REFUSE_ADVICE = 'ถ้าตัวอื่นกินปกติ มักเป็นช่วงใกล้ลอกคราบ (ปูหยุดกินก่อนลอก เป็นเรื่องปกติ) หรือป่วย · ลดอาหารตัวนี้ เก็บเศษออก และดูว่ายังขยับปกติไหม'
const EGG_ADVICE = 'ลองเสริมหมึกหรือกุ้ง 1-2 วันต่อสัปดาห์ (ตั้งที่ "ปรับรายวัน" ในแผนให้อาหาร) · ดูการ์ดวิเคราะห์อาหารหน้าแรกว่าอาหารแบบไหนทำให้ไข่ขึ้นเร็ว'

export const TIP_CARDS: Record<TipKey, TipCardText> = {
  'new-system': {
    icon: '🧫',
    title: 'ระบบใหม่: ระบบกรองต้องใช้เวลา',
    text: () =>
      'ถ้าระบบกรองเพิ่งต่อเสร็จ แบคทีเรียที่กำจัดของเสียต้องใช้ 3-6 สัปดาห์กว่าจะพร้อม ช่วงนี้ใส่ปูน้อยๆ ให้อาหารน้อย และวัดแอมโมเนียกับไนไตรท์ทุก 2-3 วัน',
    article: 'new-system',
    places: ['crabs'],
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
    places: ['crabs'],
  },

  // ── L5 ตัวตรวจย้อนหลัง (สวิตช์ tips_history) ──
  'water-stale': {
    icon: '💧',
    title: 'ไม่ได้วัดน้ำนานแล้ว',
    text: (t) =>
      `ไม่ได้วัดน้ำมา ${num(t.facts.days)} วัน · น้ำเสียมองด้วยตาไม่เห็น แอมโมเนียกับไนไตรท์ขึ้นได้ทั้งที่น้ำยังใสและปูยังดูปกติ · วัดแอมโมเนีย ไนไตรท์ และ pH ทุกรอบที่แอปเตือน`,
    article: 'ammonia-ph',
    places: ['crabs', 'water'],
    action: RECORD_WATER,
  },
  'alk-low': {
    icon: '🛡️',
    title: 'อัลคาไลน์ต่ำหลายครั้งติดกัน',
    text: (t) =>
      `อัลคาไลน์ต่ำกว่าเกณฑ์ ${num(t.facts.times)} ครั้งที่วัดติดกัน (ล่าสุด ${n2(t.facts.value)}) · อัลคาไลน์เป็นตัวกันไม่ให้ pH แกว่ง และปูใช้สร้างกระดองตอนลอกคราบ · ใส่ตามที่แอปคำนวณแล้ววัดซ้ำ ถ้าต่ำทุกครั้ง ให้เติมทีละน้อยแต่บ่อยขึ้น`,
    article: 'alkalinity',
    places: ['water'],
  },
  'ph-swing': {
    icon: '🎢',
    title: 'pH เปลี่ยนเร็ว',
    text: (t) =>
      `pH ${n2(t.facts.from)} → ${n2(t.facts.to)} ${inDays(t.facts.days)} · ปูต้องปรับตัวตามจนเครียดและกินน้อยลง · pH แกว่งมักเป็นเพราะอัลคาไลน์ต่ำ ให้ดูอัลคาไลน์ก่อน และปรับน้ำทีละน้อย`,
    article: 'alkalinity',
    places: ['water'],
  },
  'salinity-swing': {
    icon: '🧂',
    title: 'ความเค็มเปลี่ยนเร็ว',
    text: (t) =>
      `ความเค็ม ${n2(t.facts.from)} → ${n2(t.facts.to)} ${str(t.facts.unit)} ${inDays(t.facts.days)} · เปลี่ยนแรงในเวลาสั้นๆ ทำให้ปูช็อค · เติมน้ำจืดหรือน้ำเกลือทีละน้อย ให้ใกล้ค่าเดิม`,
    article: 'water-swing',
    places: ['water'],
  },
  'temp-swing': {
    icon: '🌡️',
    title: 'อุณหภูมิน้ำเปลี่ยนเร็ว',
    text: (t) =>
      `อุณหภูมิ ${n2(t.facts.from)} → ${n2(t.facts.to)} °C ${inDays(t.facts.days)} · น้ำร้อนขึ้นหรือเย็นลงเร็วทำให้ปูเครียดและกินน้อยลง · เติมน้ำให้อุณหภูมิใกล้น้ำเดิม ไม่ให้เปลี่ยนเกิน 2 °C ในครั้งเดียว · บังแดดหรือกันลมเย็น`,
    article: 'water-swing',
    places: ['water'],
  },
  cycling: {
    icon: '🧫',
    title: 'ระบบใหม่: ของเสียยังสูง',
    text: (t) =>
      `ระบบนี้สร้างในแอปมา ${num(t.facts.ageDays)} วัน ${str(t.facts.names)}เกินเกณฑ์ · ระบบกรองใหม่ยังมีแบคทีเรียกำจัดของเสียไม่พอ ต้องใช้ 3-6 สัปดาห์ · ช่วงนี้ให้อาหารน้อย เติมจุลินทรีย์ และวัดทุก 2-3 วัน`,
    article: 'new-system',
    places: ['water'],
  },
  'mineral-low': {
    icon: '🦴',
    title: 'Mg/Ca ต่ำ: ปูลอกคราบยาก',
    text: (t) =>
      `ผลวัดล่าสุด ${str(t.facts.names)}ต่ำ · ปูใช้แคลเซียมและแมกนีเซียมสร้างกระดองใหม่ ถ้าต่ำช่วงลอกคราบ กระดองจะแข็งช้าหรือลอกไม่ผ่าน · ใส่ตามคำแนะนำในหน้านี้แล้ววัดซ้ำ`,
    article: 'alkalinity',
    places: ['water'],
  },
  'group-refuse': {
    icon: '🍽️',
    title: 'ไม่กินหลายตัวพร้อมกัน',
    text: (t) => {
      const runs = num(t.facts.rounds) > 1 ? ` ติดกัน ${num(t.facts.rounds)} รอบ` : ''
      return `รอบล่าสุดไม่กิน ${num(t.facts.none)} จาก ${num(t.facts.total)} ตัว (${num(t.facts.pct)}%)${runs} · ปูหลายตัวไม่กินพร้อมกันมักเป็นเรื่องน้ำ ให้วัดน้ำก่อน · รอบหน้าให้น้อยลงและเก็บเศษออก`
    },
    article: 'feeding',
    places: ['crabs'],
    action: RECORD_WATER,
  },
  'crab-refuse': {
    icon: '😶',
    title: 'ไม่กินหลายรอบติด',
    text: (t) => `${str(t.facts.name)} ไม่กิน ${num(t.facts.rounds)} รอบติด · ${REFUSE_ADVICE}`,
    group: (ts) => `${ts.length} ตัวไม่กินหลายรอบติดกัน: ${crabList(ts, (t) => `${num(t.facts.rounds)} รอบ`)} · ${REFUSE_ADVICE}`,
    places: ['crabs', 'crab'],
  },
  'egg-stall': {
    icon: '🥚',
    title: '% ไข่ไม่ขึ้น',
    text: (t) => `${str(t.facts.name)} % ไข่ไม่ขึ้นมา ${num(t.facts.checks)} รอบเช็ค (${num(t.facts.days)} วัน · ล่าสุด ${num(t.facts.pct)}%) · ${EGG_ADVICE}`,
    group: (ts) => `${ts.length} ตัว % ไข่ไม่ขึ้นหลายรอบเช็คติดกัน: ${crabList(ts, (t) => `${num(t.facts.pct)}%`)} · ${EGG_ADVICE}`,
    article: 'feeding',
    places: ['crabs', 'crab'],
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
