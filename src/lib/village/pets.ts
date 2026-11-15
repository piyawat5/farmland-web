// ════════════════════════════════════════════════════════════════════
//  สัตว์เลี้ยง (ข้อ 10 ฟีดแบ็ค 2026-08-13) — คนละอย่างกับ "สัตว์ขี่"
//
//  - เป็นบอท: เดินตามเจ้าของห่าง ๆ + เดินเล่นเองรอบ ๆ + ร้องเป็นกล่องข้อความ
//  - ไม่มี state ฝั่ง server เลย (ตำแหน่งคำนวณในเครื่องแต่ละคนจากตำแหน่งเจ้าของ)
//    → เห็นสัตว์เลี้ยงของเพื่อนได้โดยไม่เพิ่ม traffic แม้แต่ byte เดียว
//  - เก็บ "ตัวไหน" ไว้ที่ User.farmAvatar.pet (Json) เหมือนสัตว์ขี่ → ไม่ต้อง migrate
//
//  ระบบพิกัดรูป: viewBox 0 0 24 20 (เท้าอยู่ y≈19) วาดหันขวาเสมอ
// ════════════════════════════════════════════════════════════════════
import type { Facing } from '@/api/types'

export type PetDef = {
  key: string
  label: string
  color: string
  /** เสียงร้อง — สุ่มขึ้นเป็นกล่องข้อความเหนือหัว */
  says: string[]
  premium?: boolean
  render: (color: string) => string
}

const shade = (hex: string, amount: number): string => {
  const n = parseInt(hex.replace('#', ''), 16)
  const cl = (v: number) => Math.max(0, Math.min(255, Math.round(v)))
  const r = cl(((n >> 16) & 255) * (1 + amount))
  const g = cl(((n >> 8) & 255) * (1 + amount))
  const b = cl((n & 255) * (1 + amount))
  return `#${((r << 16) | (g << 8) | b).toString(16).padStart(6, '0')}`
}

const gnd = `<ellipse cx="12" cy="19.2" rx="6.4" ry="1.2" fill="#000" opacity="0.18"/>`
const legs4 = (c: string, top = 14.6, h = 4.4) =>
  `<rect x="5.6" y="${top}" width="2" height="${h}" rx="0.9" fill="${c}"/>
   <rect x="9" y="${top}" width="2" height="${h}" rx="0.9" fill="${c}"/>
   <rect x="13.4" y="${top}" width="2" height="${h}" rx="0.9" fill="${c}"/>
   <rect x="16.8" y="${top}" width="2" height="${h}" rx="0.9" fill="${c}"/>`

export const PETS: PetDef[] = [
  {
    key: 'dog',
    label: 'หมา',
    color: '#a1887f',
    says: ['โฮ่ง!', 'โฮ่ง ๆ', 'บ๊อก บ๊อก', 'หง่าววว~'],
    render: (c) => {
      const d = shade(c, -0.28)
      return `${gnd}${legs4(d)}
        <ellipse cx="11" cy="12.4" rx="6.4" ry="3.6" fill="${c}"/>
        <circle cx="18" cy="9.6" r="3.8" fill="${c}"/>
        <path d="M15.4 6.8 q-1.4-3 0.6-3.6 q1.6 0.6 1.4 3.4 z" fill="${d}"/>
        <path d="M20.6 6.8 q1.4-3 -0.6-3.6 q-1.6 0.6 -1.4 3.4 z" fill="${d}"/>
        <circle cx="19.4" cy="9" r="0.55" fill="#212121"/>
        <ellipse cx="21.4" cy="10.4" rx="1.2" ry="0.9" fill="#3e2723"/>
        <path d="M4.6 11 q-3.4-1.6 -3 -4.4 q2.4 1.6 3.6 3.4 z" fill="${d}"/>`
    },
  },
  {
    key: 'shiba',
    label: 'ชิบะ',
    color: '#ffb74d',
    says: ['วู๊ฟ!', 'โฮ่ง!', 'ฮึ่ม~'],
    render: (c) => {
      const d = shade(c, -0.22)
      return `${gnd}${legs4('#fff8e1')}
        <ellipse cx="11" cy="12.4" rx="6.4" ry="3.6" fill="${c}"/>
        <ellipse cx="11" cy="14" rx="5" ry="2" fill="#fff8e1"/>
        <circle cx="18" cy="9.4" r="3.8" fill="${c}"/>
        <path d="M15.4 6.4 q-1-3.2 1-3.4 q1.4 1 1 3.2 z" fill="${d}"/>
        <path d="M20.6 6.4 q1-3.2 -1-3.4 q-1.4 1 -1 3.2 z" fill="${d}"/>
        <path d="M16.6 10.4 q2 1.6 4 0 q-1.4 2.4 -4 0 z" fill="#fff8e1"/>
        <circle cx="19.4" cy="8.8" r="0.55" fill="#212121"/>
        <ellipse cx="21.4" cy="10.2" rx="1.1" ry="0.8" fill="#3e2723"/>
        <path d="M4.6 11.4 q-3-3 -0.6-5 q1.6 2.4 1.6 4.6 z" fill="${d}"/>`
    },
  },
  {
    key: 'cat',
    label: 'แมว',
    color: '#ffcc80',
    says: ['เมี๊ยว~', 'เมี๊ยว ๆ', 'มี้ยววว', 'ฟี่~'],
    render: (c) => {
      const d = shade(c, -0.25)
      return `${gnd}${legs4(d, 15, 4)}
        <ellipse cx="11" cy="12.8" rx="6" ry="3.2" fill="${c}"/>
        <circle cx="17.6" cy="10" r="3.4" fill="${c}"/>
        <path d="M15 7.4 l-0.6-3 l2.6 1.8 z" fill="${d}"/>
        <path d="M20.2 7.4 l0.6-3 l-2.6 1.8 z" fill="${d}"/>
        <circle cx="16.6" cy="9.6" r="0.5" fill="#212121"/><circle cx="19" cy="9.6" r="0.5" fill="#212121"/>
        <path d="M17.4 11 q0.8 0.8 1.4 0" stroke="#3e2723" stroke-width="0.4" fill="none"/>
        <path d="M14.6 10.4 h-2.6 M14.6 11.4 h-2.4" stroke="#3e2723" stroke-width="0.3"/>
        <path d="M5.2 11.6 q-4-2 -3-6 q3 2.6 3.6 5 z" fill="${d}"/>`
    },
  },
  {
    key: 'cat_black',
    label: 'แมวดำ',
    color: '#37474f',
    says: ['เมี๊ยว~', 'มี้ยว!', 'ฟ่อ!'],
    render: (c) => {
      const d = shade(c, -0.3)
      return `${gnd}${legs4(d, 15, 4)}
        <ellipse cx="11" cy="12.8" rx="6" ry="3.2" fill="${c}"/>
        <circle cx="17.6" cy="10" r="3.4" fill="${c}"/>
        <path d="M15 7.4 l-0.6-3 l2.6 1.8 z" fill="${d}"/>
        <path d="M20.2 7.4 l0.6-3 l-2.6 1.8 z" fill="${d}"/>
        <circle cx="16.6" cy="9.6" r="0.7" fill="#ffee58"/><circle cx="19" cy="9.6" r="0.7" fill="#ffee58"/>
        <circle cx="16.6" cy="9.6" r="0.3" fill="#212121"/><circle cx="19" cy="9.6" r="0.3" fill="#212121"/>
        <path d="M5.2 11.6 q-4-2 -3-6 q3 2.6 3.6 5 z" fill="${d}"/>`
    },
  },
  {
    key: 'chicken',
    label: 'ไก่',
    color: '#fafafa',
    says: ['กุ๊ก กุ๊ก', 'เอ้ก อี๊ เอ้ก เอ้ก!', 'กุ๊ก ๆ'],
    render: (c) => {
      const d = shade(c, -0.1)
      return `${gnd}
        <path d="M10 15.4 l-0.6 3.4 M14 15.4 l0.6 3.4" stroke="#fb8c00" stroke-width="1" stroke-linecap="round"/>
        <ellipse cx="11.6" cy="12.4" rx="5.6" ry="4.4" fill="${c}"/>
        <ellipse cx="8.6" cy="12.4" rx="3" ry="3.4" fill="${d}"/>
        <circle cx="16.6" cy="8.6" r="2.8" fill="${c}"/>
        <path d="M15.4 5.8 q1-2 2.4 0 q-1.2 0.6 -2.4 0 z" fill="#e53935"/>
        <path d="M18.8 8.6 l2.4 0.8 l-2.4 0.8 z" fill="#fb8c00"/>
        <circle cx="17.4" cy="8.2" r="0.5" fill="#212121"/>`
    },
  },
  {
    key: 'duck_pet',
    label: 'เป็ด',
    color: '#fff59d',
    says: ['ก๊าบ ๆ', 'ก๊าบ!', 'แง้บ~'],
    render: (c) => {
      const d = shade(c, -0.15)
      return `${gnd}
        <path d="M10 16 l-1 2.6 M14 16 l1 2.6" stroke="#fb8c00" stroke-width="1.1" stroke-linecap="round"/>
        <ellipse cx="11.6" cy="13" rx="6" ry="4" fill="${c}"/>
        <ellipse cx="8" cy="12.4" rx="3.4" ry="2.6" fill="${d}"/>
        <circle cx="17" cy="9.2" r="2.8" fill="${c}"/>
        <path d="M19.4 9 q3 0.4 3 1.6 q-3 1 -3.4-0.4 z" fill="#fb8c00"/>
        <circle cx="17.8" cy="8.6" r="0.5" fill="#212121"/>`
    },
  },
  {
    key: 'rabbit_pet',
    label: 'กระต่าย',
    color: '#fafafa',
    says: ['ฟุด ฟุด', 'ดุ๊ก ดิ๊ก~', '(กระดิกจมูก)'],
    render: (c) => {
      const d = shade(c, -0.12)
      return `${gnd}
        <ellipse cx="11" cy="14" rx="6" ry="4.2" fill="${c}"/>
        <circle cx="17.4" cy="11" r="3.4" fill="${c}"/>
        <path d="M16.4 8 q-0.6-4.4 1-5.4 q1.2 1.8 0.6 5.4 z" fill="${c}"/>
        <path d="M18.6 8 q0.4-4.4 2-5 q0.8 2 -0.6 5.2 z" fill="${c}"/>
        <path d="M17 4.6 q0.2-2.4 0.8-3 q0.4 1 0.2 3 z" fill="#f8bbd0"/>
        <circle cx="18.6" cy="10.6" r="0.5" fill="#212121"/>
        <circle cx="20" cy="11.8" r="0.7" fill="#f48fb1"/>
        <circle cx="5.4" cy="13.4" r="2" fill="${d}"/>`
    },
  },
  {
    key: 'piglet',
    label: 'ลูกหมู',
    color: '#f8bbd0',
    says: ['อู๊ด ๆ', 'อู๊ด!', 'ฟืด ฟืด'],
    render: (c) => {
      const d = shade(c, -0.15)
      return `${gnd}${legs4(d, 15.4, 3.8)}
        <ellipse cx="11" cy="12.6" rx="6.2" ry="3.8" fill="${c}"/>
        <circle cx="17.4" cy="10.4" r="3.4" fill="${c}"/>
        <path d="M15.6 7.6 q-1-2.4 0.8-2.6 q1.2 0.8 0.8 2.4 z" fill="${d}"/>
        <path d="M19.4 7.6 q1-2.4 -0.8-2.6 q-1.2 0.8 -0.8 2.4 z" fill="${d}"/>
        <ellipse cx="20.2" cy="11" rx="1.6" ry="1.3" fill="${d}"/>
        <circle cx="19.7" cy="11" r="0.3" fill="#4e342e"/><circle cx="20.7" cy="11" r="0.3" fill="#4e342e"/>
        <circle cx="17.4" cy="9.8" r="0.5" fill="#212121"/>
        <path d="M4.8 12 q-2.6-0.6 -2-2.4 q1.6 0.4 2.4 1.8 z" fill="${d}"/>`
    },
  },
  {
    key: 'hamster',
    label: 'แฮมสเตอร์',
    color: '#ffe0b2',
    says: ['จี๊ด!', 'จิ๊บ ๆ', '(แทะ ๆ)'],
    render: (c) => {
      const d = shade(c, -0.18)
      return `${gnd}
        <ellipse cx="12" cy="14.6" rx="5.4" ry="4.2" fill="${c}"/>
        <ellipse cx="12" cy="16" rx="3.6" ry="2.6" fill="#fff8e1"/>
        <circle cx="16.4" cy="11.6" r="3" fill="${c}"/>
        <circle cx="14.6" cy="9" r="1.5" fill="${d}"/><circle cx="18.4" cy="9" r="1.5" fill="${d}"/>
        <circle cx="17.4" cy="11.2" r="0.5" fill="#212121"/>
        <circle cx="19" cy="12.4" r="0.5" fill="#f48fb1"/>`
    },
  },
  {
    key: 'parrot',
    label: 'นกแก้ว',
    color: '#43a047',
    says: ['สวัสดีครับ!', 'จ๊าก ๆ', 'ปูสวยจัง!'],
    premium: true,
    render: (c) => {
      const d = shade(c, -0.25)
      return `${gnd}
        <path d="M11 16.4 l-0.6 2.4 M13.4 16.4 l0.6 2.4" stroke="#fb8c00" stroke-width="0.9" stroke-linecap="round"/>
        <ellipse cx="12" cy="12.6" rx="4.6" ry="5" fill="${c}"/>
        <path d="M9 12 q-3.4 2 -3 6 q3-2 4-4.4 z" fill="${d}"/>
        <circle cx="15.4" cy="7.8" r="2.8" fill="${c}"/>
        <path d="M17.6 7.4 q2.6 0.6 1.6 2.4 q-1.6 0.6 -2.2-1 z" fill="#fb8c00"/>
        <circle cx="16" cy="7.2" r="0.5" fill="#212121"/>
        <path d="M13.6 5.4 q1-3 2.6-2.4 q-1 1.4 -1.4 2.8 z" fill="#e53935"/>`
    },
  },
  {
    key: 'turtle_pet',
    label: 'เต่าน้อย',
    color: '#66bb6a',
    says: ['(คลานช้า ๆ)', 'อึบ~', 'ฮึบ!'],
    render: (c) => {
      const d = shade(c, -0.3)
      return `${gnd}
        <ellipse cx="11.4" cy="16" rx="7" ry="2.6" fill="${d}"/>
        <path d="M4.6 15 q2-6 7-6 q5 0 7 6 z" fill="#8d6e63"/>
        <path d="M4.6 15 q2-6 7-6 q5 0 7 6 z" fill="${c}" opacity="0.45"/>
        <ellipse cx="19.4" cy="14.4" rx="2.4" ry="2" fill="${c}"/>
        <circle cx="20.6" cy="13.8" r="0.45" fill="#212121"/>`
    },
  },
  {
    key: 'frog',
    label: 'กบ',
    color: '#8bc34a',
    says: ['อ๊บ อ๊บ', 'อ๊บ!', 'โอ๊บ~'],
    render: (c) => {
      const d = shade(c, -0.25)
      return `${gnd}
        <ellipse cx="12" cy="14.8" rx="7" ry="4.2" fill="${c}"/>
        <ellipse cx="12" cy="16.2" rx="4.6" ry="2.4" fill="#f0f4c3"/>
        <circle cx="8.4" cy="10.4" r="2.4" fill="${c}"/><circle cx="15.6" cy="10.4" r="2.4" fill="${c}"/>
        <circle cx="8.4" cy="10.2" r="1.2" fill="#fff"/><circle cx="15.6" cy="10.2" r="1.2" fill="#fff"/>
        <circle cx="8.4" cy="10.2" r="0.6" fill="#212121"/><circle cx="15.6" cy="10.2" r="0.6" fill="#212121"/>
        <path d="M8.6 15.4 q3.4 2 6.8 0" stroke="${d}" stroke-width="0.7" fill="none"/>
        <path d="M5 17.6 l-2.4 1.4 M19 17.6 l2.4 1.4" stroke="${d}" stroke-width="1.4" stroke-linecap="round"/>`
    },
  },
  {
    key: 'fox',
    label: 'จิ้งจอก',
    color: '#ff7043',
    says: ['เก๊ก!', 'ริงดิงดิง~', 'ฟู่~'],
    premium: true,
    render: (c) => {
      const d = shade(c, -0.25)
      return `${gnd}${legs4('#3e2723', 15, 4)}
        <ellipse cx="11" cy="12.6" rx="6.2" ry="3.4" fill="${c}"/>
        <circle cx="17.4" cy="10" r="3.2" fill="${c}"/>
        <path d="M15 7.4 l-0.6-3.2 l2.6 2 z" fill="${d}"/>
        <path d="M20 7.4 l0.6-3.2 l-2.6 2 z" fill="${d}"/>
        <path d="M18.4 11 l3 1 l-3 1 z" fill="#fff8e1"/>
        <circle cx="17.4" cy="9.6" r="0.5" fill="#212121"/>
        <path d="M4.8 11.6 q-4.4-1.4 -4-5.4 q3.4 2 4.6 4.4 z" fill="${c}"/>
        <path d="M1.4 7.6 q-1 -1.6 -0.6 -2.6 q1.4 1 1.6 2.4 z" fill="#fff8e1"/>`
    },
  },
  {
    key: 'sheep',
    label: 'แกะ',
    color: '#fafafa',
    says: ['แบ๊ะ~', 'แบ๊ะ ๆ', 'เม้~'],
    render: (c) => {
      const d = shade(c, -0.08)
      return `${gnd}${legs4('#455a64', 15.4, 3.8)}
        ${[7, 10.4, 13.8, 16].map((x, i) => `<circle cx="${x}" cy="${12.6 - (i % 2) * 1.4}" r="3.4" fill="${i % 2 ? d : c}"/>`).join('')}
        <circle cx="18.6" cy="10.6" r="2.8" fill="#455a64"/>
        <path d="M16.4 8.4 q-2-1 -2.4 0.6 q1.4 1 2.6 0.4 z" fill="#37474f"/>
        <circle cx="19.4" cy="10.2" r="0.5" fill="#fafafa"/>
        <circle cx="16.6" cy="7" r="2.2" fill="${c}"/>`
    },
  },
  {
    key: 'penguin',
    label: 'เพนกวิน',
    color: '#263238',
    says: ['แง้ก!', 'ป๊าก ๆ', '(เดินเตาะแตะ)'],
    premium: true,
    render: (c) => {
      const d = shade(c, 0.3)
      return `${gnd}
        <path d="M9.6 17 l-1.4 2 M14.4 17 l1.4 2" stroke="#fb8c00" stroke-width="1.2" stroke-linecap="round"/>
        <ellipse cx="12" cy="12" rx="5.4" ry="6.4" fill="${c}"/>
        <ellipse cx="12.6" cy="13" rx="3.6" ry="5" fill="#fafafa"/>
        <path d="M7 10 q-2.4 3 -1.4 6.4 q1.6-2.6 2.4-4.4 z" fill="${d}"/>
        <circle cx="10.6" cy="8" r="0.6" fill="#212121"/><circle cx="13.6" cy="8" r="0.6" fill="#212121"/>
        <path d="M11.4 9.6 l2.6 1 l-2.6 1 z" fill="#fb8c00"/>`
    },
  },
  {
    key: 'crab_pet',
    label: 'ปูน้อย 🦀',
    color: '#ef5350',
    says: ['กร๊อบ!', '(ชูก้าม)', 'ปุ๊ก ๆ'],
    render: (c) => {
      const d = shade(c, -0.28)
      return `${gnd}
        <ellipse cx="12" cy="14" rx="6.4" ry="4" fill="${c}"/>
        <ellipse cx="12" cy="13" rx="5" ry="2.6" fill="${shade(c, 0.2)}"/>
        <circle cx="4.6" cy="11.6" r="2.2" fill="${d}"/><circle cx="19.4" cy="11.6" r="2.2" fill="${d}"/>
        <circle cx="9.6" cy="11.4" r="1" fill="#fff"/><circle cx="14.4" cy="11.4" r="1" fill="#fff"/>
        <circle cx="9.6" cy="11.4" r="0.45" fill="#212121"/><circle cx="14.4" cy="11.4" r="0.45" fill="#212121"/>
        ${[6.4, 9, 15, 17.6].map((x) => `<path d="M${x} 17 l${x < 12 ? -1.4 : 1.4} 2" stroke="${d}" stroke-width="1.1" stroke-linecap="round"/>`).join('')}`
    },
  },
]

const PET_BY_KEY = new Map(PETS.map((p) => [p.key, p]))

export const petDef = (key?: string | null): PetDef | undefined => (key ? PET_BY_KEY.get(key) : undefined)

export function petSvg(key?: string | null, color?: string | null): string {
  const def = petDef(key)
  // สีจากผู้ใช้คนอื่น → ต้องเป็น hex เป๊ะ ๆ ก่อนต่อลง SVG
  return def ? def.render(color && /^#[0-9a-fA-F]{6}$/.test(color) ? color : def.color) : ''
}

// ════════════════════════════════════════════════════════════════════
//  บอทสัตว์เลี้ยง — เดินตามเจ้าของ + เดินเล่นเอง + ร้องเป็นระยะ
//  ทั้งหมดคำนวณในเครื่อง ไม่มีการซิงค์ผ่าน network (ตำแหน่งเจ้าของก็พอ)
// ════════════════════════════════════════════════════════════════════

/** เจ้าของ 1 คน (ตัวเราหรือเพื่อนในฟาร์ม) */
export type PetOwner = {
  id: number
  x: number
  y: number
  pet?: string | null
  petColor?: string | null
}

export type PetState = {
  ownerId: number
  kind: string
  color: string | null
  x: number
  y: number
  f: Facing
  /** ข้อความที่ร้องอยู่ตอนนี้ (null = เงียบ) */
  say: string | null
  /** เดินอยู่ไหม (ใช้ทำแอนิเมชันเด้ง) */
  moving: boolean
}

/** ไกลกว่านี้ = วิ่งตามเจ้าของ */
const FOLLOW_FAR = 2.4
/** ใกล้กว่านี้ = หยุด (ไม่งั้นสั่นอยู่กับที่) */
const FOLLOW_NEAR = 1.1
const PET_SPEED = 3.6
/** เว้นช่วงร้องขั้นต่ำ/สูงสุด (ms) */
const SAY_MIN = 7000
const SAY_MAX = 20000
const SAY_SHOW = 2600

type Internal = PetState & { tx: number; ty: number; nextSayAt: number; sayUntil: number }

/**
 * ฝูงสัตว์เลี้ยงในฟาร์มนี้ — 1 ตัวต่อเจ้าของ 1 คน
 * ใช้เป็น singleton ต่อหน้าฟาร์ม (สร้างใน FarmCanvas)
 */
export function createPetHerd() {
  const pets = new Map<number, Internal>()

  /** ปรับรายชื่อให้ตรงกับคนที่อยู่ในฟาร์มตอนนี้ (เข้า/ออก/เปลี่ยนสัตว์) */
  function sync(owners: PetOwner[], now: number) {
    const seen = new Set<number>()
    for (const o of owners) {
      if (!o.pet || o.pet === 'none') continue
      seen.add(o.id)
      const cur = pets.get(o.id)
      if (!cur) {
        pets.set(o.id, {
          ownerId: o.id,
          kind: o.pet,
          color: o.petColor ?? null,
          x: o.x - 0.8,
          y: o.y + 0.3,
          tx: o.x - 0.8,
          ty: o.y + 0.3,
          f: 'd',
          say: null,
          moving: false,
          nextSayAt: now + SAY_MIN + Math.random() * (SAY_MAX - SAY_MIN),
          sayUntil: 0,
        })
      } else if (cur.kind !== o.pet || cur.color !== (o.petColor ?? null)) {
        cur.kind = o.pet
        cur.color = o.petColor ?? null
      }
    }
    for (const id of [...pets.keys()]) if (!seen.has(id)) pets.delete(id)
  }

  /**
   * ขยับ 1 เฟรม — dt เป็นวินาที
   * @param blocked เดินทะลุช่องนี้ไม่ได้ (ส่ง collision grid ของโลกเข้ามา)
   *                ถ้าไม่ส่ง น้องจะเดินทะลุชั้นวางกล่องปูให้เห็นตำตา
   */
  function step(
    owners: PetOwner[],
    dt: number,
    now: number,
    blocked?: (x: number, y: number) => boolean,
  ): PetState[] {
    const byId = new Map(owners.map((o) => [o.id, o]))
    for (const p of pets.values()) {
      const o = byId.get(p.ownerId)
      if (!o) continue
      const dist = Math.hypot(o.x - p.x, o.y - p.y)

      if (dist > FOLLOW_FAR) {
        // ไกลไป → วิ่งเข้าหาเจ้าของ
        p.tx = o.x - 0.7
        p.ty = o.y + 0.35
      } else if (dist < FOLLOW_NEAR && Math.hypot(p.tx - p.x, p.ty - p.y) < 0.15) {
        // ใกล้พอแล้ว → เดินเล่นรอบ ๆ เจ้าของแบบสุ่ม (ไม่ยืนนิ่งเป็นหุ่น)
        p.tx = o.x + (Math.random() * 2.6 - 1.3)
        p.ty = o.y + (Math.random() * 2 - 0.6)
      }

      const dx = p.tx - p.x
      const dy = p.ty - p.y
      const d = Math.hypot(dx, dy)
      p.moving = d > 0.08
      if (p.moving) {
        const step = Math.min(d, PET_SPEED * dt * (dist > FOLLOW_FAR ? 1.35 : 0.55))
        const nx = p.x + (dx / d) * step
        const ny = p.y + (dy / d) * step
        if (blocked?.(nx, ny)) {
          // ชนของ → เลิกสนใจเป้าเดิม เดี๋ยวรอบหน้าสุ่มเป้าใหม่ (ไม่ต้องทำ pathfinding ให้หมา)
          p.tx = p.x
          p.ty = p.y
          p.moving = false
        } else {
          p.x = nx
          p.y = ny
          p.f = Math.abs(dx) > Math.abs(dy) ? (dx < 0 ? 'l' : 'r') : dy < 0 ? 'u' : 'd'
        }
      }

      // ── ร้อง (กล่องข้อความเหนือหัว) ──
      if (now >= p.nextSayAt) {
        const def = petDef(p.kind)
        p.say = def ? def.says[Math.floor(Math.random() * def.says.length)] : null
        p.sayUntil = now + SAY_SHOW
        p.nextSayAt = now + SAY_MIN + Math.random() * (SAY_MAX - SAY_MIN)
      } else if (p.say && now > p.sayUntil) {
        p.say = null
      }
    }
    return [...pets.values()]
  }

  /** ให้สัตว์เลี้ยงร้องทันที (เช่นตอนเจ้าของกดปุ่มตี — น้องตกใจ) */
  function poke(ownerId: number, now: number) {
    const p = pets.get(ownerId)
    if (!p) return
    const def = petDef(p.kind)
    p.say = def ? def.says[Math.floor(Math.random() * def.says.length)] : null
    p.sayUntil = now + SAY_SHOW
  }

  const clear = () => pets.clear()

  return { sync, step, poke, clear }
}
