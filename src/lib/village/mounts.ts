// ════════════════════════════════════════════════════════════════════
//  สัตว์ขี่ (ข้อ 8 ฟีดแบ็ค 2026-08-13)
//
//  - วาดในระบบพิกัดเดียวกับตัวละคร (viewBox 0 0 32 40, พื้นอยู่ที่ y≈38)
//    ตัวสัตว์กินพื้นที่ y ≈ 18–38 แล้ว FarmAvatar ยกตัวละครขึ้น RIDER_LIFT หน่วย
//  - ทุกตัววาดหันขวา → หันซ้ายใช้ CSS scaleX(-1) ของ FarmAvatar (ตัวสัตว์พลิกตามเอง)
//  - ขี่แล้วเดินเร็วขึ้น 2 เท่า (ดู MOUNT_SPEED_MULT ที่ walk.ts ใช้)
//  - เก็บลง User.farmAvatar (Json) → ไม่ต้อง migrate และคนอื่นเห็นด้วยผ่าน WS
//
//  ⚠️ premium = ตั้งใจเผื่อไว้สำหรับ "ซื้อด้วยเงินจริง" ในอนาคต — ตอนนี้ยัง
//     เปิดให้ใช้ได้ทุกตัว (ยังไม่มีระบบชำระเงิน) ถ้าจะล็อกจริงให้เช็คที่ AvatarEditor
//     และย้ำอีกชั้นที่ backend (zod ตอนนี้รับ key อะไรก็ได้ ≤24 ตัวอักษร)
// ════════════════════════════════════════════════════════════════════

export type MountDef = {
  key: string
  label: string
  /** สีหลักเริ่มต้น (ผู้ใช้เปลี่ยนได้ในหน้าแต่งตัว) */
  color: string
  /** ตั้งใจให้เป็นของขายในอนาคต */
  premium?: boolean
  /** คำโปรยสั้น ๆ ในหน้าเลือก */
  note?: string
  /** วาดตัวสัตว์ (ไม่รวมคนขี่) */
  render: (color: string) => string
}

/** ยกตัวละครขึ้นกี่หน่วยเวลาขี่ (หน่วยเดียวกับ viewBox ของ avatar) */
export const RIDER_LIFT = 11

/** ขี่แล้วเร็วขึ้นกี่เท่า (ข้อ 8) */
export const MOUNT_SPEED_MULT = 2

const shade = (hex: string, amount: number): string => {
  const n = parseInt(hex.replace('#', ''), 16)
  const cl = (v: number) => Math.max(0, Math.min(255, Math.round(v)))
  const r = cl(((n >> 16) & 255) * (1 + amount))
  const g = cl(((n >> 8) & 255) * (1 + amount))
  const b = cl((n & 255) * (1 + amount))
  return `#${((r << 16) | (g << 8) | b).toString(16).padStart(6, '0')}`
}

/** เงาใต้ตัว — ทุกตัวใช้ร่วมกันเพื่อให้ "ยืนบนพื้น" เท่ากันหมด */
const gnd = `<ellipse cx="16" cy="38.2" rx="9.5" ry="1.8" fill="#000" opacity="0.2"/>`

/** ขา 4 ขาแบบสัตว์กีบ */
const hoofLegs = (c: string, dark: string, top = 30, h = 7) =>
  `<rect x="7.5" y="${top}" width="2.6" height="${h}" rx="1.2" fill="${dark}"/>
   <rect x="12" y="${top}" width="2.6" height="${h}" rx="1.2" fill="${c}"/>
   <rect x="18" y="${top}" width="2.6" height="${h}" rx="1.2" fill="${dark}"/>
   <rect x="22.4" y="${top}" width="2.6" height="${h}" rx="1.2" fill="${c}"/>`

/** อานม้า (ให้รู้ว่านั่งตรงไหน) */
const saddle = (x = 12.5, y = 22.4) =>
  `<rect x="${x}" y="${y}" width="8" height="2.6" rx="1.2" fill="#6d4c41"/>
   <rect x="${x + 1}" y="${y - 1}" width="6" height="1.6" rx="0.8" fill="#8d6e63"/>`

export const MOUNTS: MountDef[] = [
  {
    key: 'horse',
    label: 'ม้า',
    color: '#8d6e63',
    note: 'คลาสสิก วิ่งไว',
    render: (c) => {
      const d = shade(c, -0.28)
      return `${gnd}${hoofLegs(c, d)}
        <ellipse cx="16" cy="26" rx="9.4" ry="5" fill="${c}"/>
        <path d="M23 24 q4-2 5-7 l2.6 0.6 q-1 6 -5.6 9 z" fill="${c}"/>
        <ellipse cx="29.4" cy="17.6" rx="2.8" ry="2.2" fill="${c}"/>
        <path d="M28.6 15.4 l-0.6-2.4 l2 1.6 z" fill="${d}"/>
        <path d="M24 16.6 q3-3 5-2 q-3 2 -4 5 z" fill="${d}"/>
        <circle cx="30.4" cy="17.4" r="0.5" fill="#212121"/>
        <path d="M7.6 22.6 q-3 3 -2 8 q2-4 3-6 z" fill="${d}"/>
        ${saddle()}`
    },
  },
  {
    key: 'pony',
    label: 'ม้าโพนี่',
    color: '#f4a261',
    note: 'ตัวเล็ก น่ารัก',
    render: (c) => {
      const d = shade(c, -0.25)
      return `${gnd}${hoofLegs(c, d, 31, 6)}
        <ellipse cx="16" cy="27" rx="8.4" ry="4.4" fill="${c}"/>
        <path d="M22.6 25.4 q3.4-2 4-6 l2.4 0.6 q-0.8 5 -4.6 8 z" fill="${c}"/>
        <ellipse cx="27.8" cy="19.6" rx="2.6" ry="2" fill="${c}"/>
        <path d="M22.6 18.6 q3-3.4 5-2.4 q-3 2 -4 5 z" fill="#fff" opacity="0.75"/>
        <circle cx="28.8" cy="19.4" r="0.5" fill="#212121"/>
        <path d="M8 24 q-3 2.6 -2.4 7.4 q2-3.6 3.2-5.6 z" fill="#fff" opacity="0.7"/>
        ${saddle(12.8, 23.6)}`
    },
  },
  {
    key: 'unicorn',
    label: 'ยูนิคอร์น',
    color: '#f8bbd0',
    premium: true,
    note: 'มีเขา + แผงคอสายรุ้ง',
    render: (c) => {
      const d = shade(c, -0.2)
      return `${gnd}${hoofLegs(c, d)}
        <ellipse cx="16" cy="26" rx="9.4" ry="5" fill="${c}"/>
        <path d="M23 24 q4-2 5-7 l2.6 0.6 q-1 6 -5.6 9 z" fill="${c}"/>
        <ellipse cx="29.4" cy="17.6" rx="2.8" ry="2.2" fill="${c}"/>
        <path d="M29.8 14.8 l1.6-4.4 l0.6 4.2 z" fill="#ffd54f"/>
        <path d="M23.6 16.4 q3-3 5-2 q-3 2 -4 5 z" fill="#ce93d8"/>
        <path d="M22.4 18.4 q3-2 4.6-1 q-2.6 1.6 -3.6 4 z" fill="#80deea"/>
        <path d="M7.6 22.4 q-3.4 3 -2.4 8.4 q2.4-4.4 3.4-6.4 z" fill="#ce93d8"/>
        <path d="M7 24 q-3 2.6 -2 7 q2-3.6 3-5.4 z" fill="#80deea"/>
        <circle cx="30.4" cy="17.4" r="0.5" fill="#212121"/>
        ${saddle()}`
    },
  },
  {
    key: 'pegasus',
    label: 'ม้ามีปีก',
    color: '#e3f2fd',
    premium: true,
    note: 'ปีกขาวสง่า',
    render: (c) => {
      const d = shade(c, -0.22)
      return `${gnd}${hoofLegs(c, d)}
        <ellipse cx="16" cy="26" rx="9.4" ry="5" fill="${c}"/>
        <path d="M12 24 q-5-6 -9-5 q3 4 4 7 q3 2 5-2 z" fill="#fafafa"/>
        <path d="M13 24.6 q-4-4.6 -7.6-4 q2.4 3 3.4 5.4 z" fill="#e0e0e0"/>
        <path d="M23 24 q4-2 5-7 l2.6 0.6 q-1 6 -5.6 9 z" fill="${c}"/>
        <ellipse cx="29.4" cy="17.6" rx="2.8" ry="2.2" fill="${c}"/>
        <path d="M24 16.6 q3-3 5-2 q-3 2 -4 5 z" fill="#90caf9"/>
        <circle cx="30.4" cy="17.4" r="0.5" fill="#212121"/>
        ${saddle()}`
    },
  },
  {
    key: 'rabbit',
    label: 'กระต่ายยักษ์',
    color: '#fafafa',
    note: 'กระโดดนุ่ม ๆ',
    render: (c) => {
      const d = shade(c, -0.12)
      return `${gnd}
        <ellipse cx="15" cy="30" rx="9.6" ry="6.4" fill="${c}"/>
        <ellipse cx="9.6" cy="34.4" rx="4" ry="2.6" fill="${d}"/>
        <ellipse cx="20.6" cy="34.4" rx="4" ry="2.6" fill="${d}"/>
        <ellipse cx="24" cy="25" rx="4.6" ry="4.2" fill="${c}"/>
        <path d="M23 21.4 q-0.6-6 1.6-8 q1.6 2.4 1 8 z" fill="${c}"/>
        <path d="M25.4 21.6 q0.4-6 2.6-7.4 q1 2.6 -0.6 7.8 z" fill="${c}"/>
        <path d="M23.6 15.6 q0.4-4 1.4-5 q0.8 1.6 0.4 5 z" fill="#f8bbd0"/>
        <circle cx="26" cy="24.4" r="0.6" fill="#212121"/>
        <circle cx="27.4" cy="26" r="0.8" fill="#f48fb1"/>
        <circle cx="6.6" cy="28.6" r="2.6" fill="${d}"/>
        ${saddle(11.6, 24.8)}`
    },
  },
  {
    key: 'mushroom',
    label: 'เห็ดเดินได้',
    color: '#ef5350',
    note: 'เดินต๊อกแต๊ก',
    render: (c) => {
      const d = shade(c, -0.25)
      return `${gnd}
        <rect x="12.4" y="26" width="7.2" height="11" rx="3" fill="#fff8e1"/>
        <path d="M11 30 q-3 1 -3.6 5 q2.4-2 3.6-2.4 z" fill="#ffe0b2"/>
        <path d="M21 30 q3 1 3.6 5 q-2.4-2 -3.6-2.4 z" fill="#ffe0b2"/>
        <path d="M4 26 q3-11 12-11 q9 0 12 11 z" fill="${c}"/>
        <path d="M4 26 q3-11 12-11 q9 0 12 11 z" fill="${d}" opacity="0.25"/>
        <circle cx="9.4" cy="21.4" r="2" fill="#fff8e1"/>
        <circle cx="16.4" cy="18.6" r="2.4" fill="#fff8e1"/>
        <circle cx="22.6" cy="21.8" r="1.8" fill="#fff8e1"/>
        <circle cx="13.6" cy="30" r="0.7" fill="#5d4037"/><circle cx="18.4" cy="30" r="0.7" fill="#5d4037"/>
        <path d="M14.6 32.4 q1.4 1.4 2.8 0" stroke="#5d4037" stroke-width="0.6" fill="none" stroke-linecap="round"/>`
    },
  },
  {
    key: 'turtle',
    label: 'เต่ายักษ์',
    color: '#43a047',
    note: 'ช้าแต่ชัวร์ (ก็ยังเร็ว 2 เท่าอยู่ดี)',
    render: (c) => {
      const d = shade(c, -0.3)
      return `${gnd}
        <ellipse cx="15.4" cy="32.4" rx="11" ry="4.4" fill="${d}"/>
        <path d="M5 31 q3-10 11-10 q8 0 11 10 z" fill="#8d6e63"/>
        <path d="M5 31 q3-10 11-10 q8 0 11 10 z" fill="${c}" opacity="0.45"/>
        ${[[10, 27], [16, 24.4], [22, 27], [13, 29.4], [19, 29.4]].map(([x, y]) => `<path d="M${x} ${(y as number) - 2.4} l2.2 1.4 l-0.9 2.6 h-2.6 l-0.9-2.6 z" fill="#6d4c41" opacity="0.75"/>`).join('')}
        <ellipse cx="27.4" cy="30.6" rx="3.4" ry="2.8" fill="${c}"/>
        <circle cx="29" cy="29.8" r="0.6" fill="#212121"/>
        <path d="M8 34.6 q-2.6 1 -3 2.6 M23 34.6 q2.6 1 3 2.6" stroke="${c}" stroke-width="2.4" stroke-linecap="round"/>`
    },
  },
  {
    key: 'giant_crab',
    label: 'ปูยักษ์ 🦀',
    color: '#ef5350',
    note: 'ของโปรดชาวฟาร์มปู',
    render: (c) => {
      const d = shade(c, -0.28)
      return `${gnd}
        <ellipse cx="16" cy="30" rx="11" ry="7" fill="${c}"/>
        <ellipse cx="16" cy="28.4" rx="9" ry="4.6" fill="${shade(c, 0.18)}"/>
        <circle cx="4.6" cy="26.6" r="3.4" fill="${d}"/><circle cx="27.4" cy="26.6" r="3.4" fill="${d}"/>
        <path d="M3 24.6 l2.6 1.6 M29 24.6 l-2.6 1.6" stroke="${d}" stroke-width="1.4"/>
        <circle cx="12.6" cy="25.6" r="1.5" fill="#fff"/><circle cx="19.4" cy="25.6" r="1.5" fill="#fff"/>
        <circle cx="12.6" cy="25.6" r="0.7" fill="#212121"/><circle cx="19.4" cy="25.6" r="0.7" fill="#212121"/>
        ${[[7, 35.4], [11.4, 36.6], [20.6, 36.6], [25, 35.4]].map(([x, y]) => `<path d="M${x} 33 l${(x as number) < 16 ? -2 : 2} ${(y as number) - 33}" stroke="${d}" stroke-width="1.8" stroke-linecap="round"/>`).join('')}`
    },
  },
  {
    key: 'deer',
    label: 'กวาง',
    color: '#a1887f',
    note: 'เขาสวย ก้าวเบา',
    render: (c) => {
      const d = shade(c, -0.28)
      return `${gnd}${hoofLegs(c, d, 30, 7)}
        <ellipse cx="16" cy="26.4" rx="8.8" ry="4.4" fill="${c}"/>
        ${[[11, 24], [15, 25.4], [19, 24]].map(([x, y]) => `<circle cx="${x}" cy="${y}" r="0.9" fill="#fff8e1" opacity="0.8"/>`).join('')}
        <path d="M22.6 24.6 q4-2.6 4.6-7 l2.4 0.6 q-0.6 6 -4.6 8.6 z" fill="${c}"/>
        <ellipse cx="28.6" cy="17.4" rx="2.6" ry="2" fill="${c}"/>
        <path d="M28 15.4 q0-3 -2-4.4 q2.4 0.6 3 3 M29.4 15.2 q0.6-3 2.4-4 q-1.4 1.6 -1.4 4" stroke="#8d6e63" stroke-width="0.8" fill="none"/>
        <circle cx="29.6" cy="17.2" r="0.5" fill="#212121"/>
        ${saddle(12.4, 22.8)}`
    },
  },
  {
    key: 'tiger',
    label: 'เสือ',
    color: '#fb8c00',
    premium: true,
    note: 'ลายพาดกลอน',
    render: (c) => {
      const d = shade(c, -0.3)
      return `${gnd}
        <rect x="7.4" y="30" width="3" height="7.4" rx="1.4" fill="${d}"/>
        <rect x="12" y="30" width="3" height="7.4" rx="1.4" fill="${c}"/>
        <rect x="18" y="30" width="3" height="7.4" rx="1.4" fill="${d}"/>
        <rect x="22.6" y="30" width="3" height="7.4" rx="1.4" fill="${c}"/>
        <ellipse cx="16" cy="27" rx="10" ry="5.4" fill="${c}"/>
        ${[10, 14, 18].map((x) => `<path d="M${x} 22.6 q1 3 0 5.4" stroke="#3e2723" stroke-width="1.1" fill="none"/>`).join('')}
        <circle cx="26" cy="24.4" r="4.4" fill="${c}"/>
        <path d="M22.6 21 l0.6-3 l2.4 2 M29.4 21 l-0.6-3 l-2.4 2" fill="${c}"/>
        <circle cx="24.6" cy="23.8" r="0.6" fill="#212121"/><circle cx="27.8" cy="23.8" r="0.6" fill="#212121"/>
        <path d="M25.4 26 q0.9 1 1.8 0" stroke="#3e2723" stroke-width="0.6" fill="none"/>
        <path d="M6.4 26.6 q-4-1 -4.4 4" stroke="${c}" stroke-width="2" fill="none" stroke-linecap="round"/>`
    },
  },
  {
    key: 'panda',
    label: 'แพนด้า',
    color: '#fafafa',
    note: 'กอดนุ่ม เดินเนิบ',
    render: (c) => {
      return `${gnd}
        <ellipse cx="15.6" cy="29.4" rx="10" ry="6.6" fill="${c}"/>
        <ellipse cx="9.6" cy="35" rx="3.4" ry="2.4" fill="#263238"/>
        <ellipse cx="21" cy="35" rx="3.4" ry="2.4" fill="#263238"/>
        <path d="M7 26 q-3-3 -1-5 q2-1.4 3.6 2 z" fill="#263238"/>
        <circle cx="25" cy="24.6" r="4.6" fill="${c}"/>
        <circle cx="22" cy="20.6" r="1.8" fill="#263238"/><circle cx="28" cy="20.6" r="1.8" fill="#263238"/>
        <ellipse cx="23.4" cy="24" rx="1.4" ry="1.8" fill="#263238"/>
        <ellipse cx="26.8" cy="24" rx="1.4" ry="1.8" fill="#263238"/>
        <circle cx="23.4" cy="24" r="0.5" fill="#fff"/><circle cx="26.8" cy="24" r="0.5" fill="#fff"/>
        <ellipse cx="25.2" cy="26.6" rx="1" ry="0.7" fill="#263238"/>
        ${saddle(11.6, 23.6)}`
    },
  },
  {
    key: 'dragon',
    label: 'มังกร',
    color: '#43a047',
    premium: true,
    note: 'ปีกหนัง + เกล็ดหลัง',
    render: (c) => {
      const d = shade(c, -0.3)
      return `${gnd}
        <rect x="8" y="30.4" width="3.2" height="7" rx="1.5" fill="${d}"/>
        <rect x="19" y="30.4" width="3.2" height="7" rx="1.5" fill="${d}"/>
        <ellipse cx="15.4" cy="27" rx="10.4" ry="5.4" fill="${c}"/>
        <path d="M4.6 25.6 q-4 1 -4.4 7 q3.6-3 5.4-4.4 z" fill="${d}"/>
        <path d="M11 22.6 q6-8 12-3 q-5-1 -9 4 z" fill="${d}" opacity="0.85"/>
        ${[10, 13.4, 17].map((x) => `<path d="M${x} 22.4 l1.4-2.6 l1.4 2.6 z" fill="#ffca28"/>`).join('')}
        <ellipse cx="26" cy="24" rx="4.6" ry="3.6" fill="${c}"/>
        <path d="M24.6 20.6 l-0.6-3 l2.4 2 M28.4 20.8 l0.8-2.8 l-2.2 1.8" fill="${d}"/>
        <circle cx="27.4" cy="23.2" r="0.6" fill="#ffca28"/>
        <path d="M29.6 25.6 q2 0.4 2.4-1" stroke="#ff7043" stroke-width="0.9" fill="none"/>
        ${saddle(11.6, 23.6)}`
    },
  },
  {
    key: 'snail',
    label: 'หอยทากยักษ์',
    color: '#c69c6d',
    note: 'เปลือกก้นหอยเงา',
    render: (c) => {
      const d = shade(c, -0.3)
      return `${gnd}
        <path d="M6 36 q-2-3 2-4 h18 q4 0 3 4 z" fill="#cfd8dc"/>
        <circle cx="14" cy="28" r="8" fill="${c}"/>
        <path d="M14 28 m0-6 a6 6 0 1 1 -4 10.4 a4.4 4.4 0 1 0 3-8" fill="${d}" opacity="0.6"/>
        <path d="M22 32 q5-1 6-5" stroke="#cfd8dc" stroke-width="3.4" fill="none" stroke-linecap="round"/>
        <circle cx="28.6" cy="25.4" r="1" fill="#eceff1"/>
        <path d="M28.4 24.4 v-2.4 M30 25 l1.4-2" stroke="#cfd8dc" stroke-width="0.8"/>
        <circle cx="28.4" cy="21.4" r="0.9" fill="#212121"/><circle cx="31.6" cy="22.6" r="0.8" fill="#212121"/>`
    },
  },
  {
    key: 'duck_mount',
    label: 'เป็ดยักษ์',
    color: '#ffee58',
    note: 'ก๊าบ ๆ',
    render: (c) => {
      const d = shade(c, -0.2)
      return `${gnd}
        <ellipse cx="15" cy="30" rx="10.4" ry="6.6" fill="${c}"/>
        <path d="M5 28 q-4 2 -3 6 q3-2 5-3 z" fill="${d}"/>
        <ellipse cx="24.6" cy="23.6" rx="4" ry="3.6" fill="${c}"/>
        <path d="M28 23.4 q4 0.4 4 2.2 q-4 1.4 -4.6-0.6 z" fill="#fb8c00"/>
        <circle cx="26" cy="22.4" r="0.7" fill="#212121"/>
        <path d="M11 36.4 l-1.4 2 M19 36.4 l1.4 2" stroke="#fb8c00" stroke-width="1.8" stroke-linecap="round"/>
        ${saddle(11, 25)}`
    },
  },
  {
    key: 'ostrich',
    label: 'นกกระจอกเทศ',
    color: '#5d4037',
    note: 'ขายาว วิ่งเร็ว',
    render: (c) => {
      const d = shade(c, -0.25)
      return `${gnd}
        <path d="M13 31 l-1.6 6.4 M18 31 l1.6 6.4" stroke="#c69c6d" stroke-width="1.6" stroke-linecap="round"/>
        <ellipse cx="15.4" cy="28" rx="9" ry="6" fill="${c}"/>
        <ellipse cx="12" cy="27" rx="5" ry="4" fill="${d}"/>
        <path d="M22.4 25 q3-8 4.4-11" stroke="#c69c6d" stroke-width="2.2" fill="none"/>
        <ellipse cx="27.4" cy="12.6" rx="2.6" ry="2.2" fill="${d}"/>
        <path d="M29.6 12.4 l2.4 1 l-2.4 1 z" fill="#fb8c00"/>
        <circle cx="28.4" cy="11.8" r="0.5" fill="#212121"/>
        ${saddle(11.6, 22.6)}`
    },
  },
  {
    key: 'llama',
    label: 'ลามะ',
    color: '#efebe9',
    note: 'ขนฟู หน้าตาเฉย',
    render: (c) => {
      const d = shade(c, -0.14)
      return `${gnd}${hoofLegs(c, d, 30, 7)}
        <ellipse cx="15" cy="26.6" rx="9" ry="5" fill="${c}"/>
        <path d="M22 24.6 q3-8 4-11.4 l2.6 0.8 q-1.4 5 -3.6 11.6 z" fill="${c}"/>
        <ellipse cx="27.4" cy="12.6" rx="3" ry="2.4" fill="${c}"/>
        <path d="M25.6 10.6 l-0.4-2.6 l1.8 1.8 M29 10.6 l0.6-2.6 l-1.6 1.8" fill="${d}"/>
        <circle cx="28.6" cy="12.2" r="0.5" fill="#212121"/>
        <path d="M26.6 14.4 q1.2 1 2.4 0" stroke="#8d6e63" stroke-width="0.5" fill="none"/>
        ${saddle(11.4, 22.8)}`
    },
  },
]

const MOUNT_BY_KEY = new Map(MOUNTS.map((m) => [m.key, m]))

export const mountDef = (key?: string | null): MountDef | undefined =>
  key ? MOUNT_BY_KEY.get(key) : undefined

/** SVG ของสัตว์ขี่ (ว่างถ้าไม่มี/ไม่ได้ขี่) */
export function mountSvg(key?: string | null, color?: string | null): string {
  const def = mountDef(key)
  // สีจากผู้ใช้คนอื่น → ต้องเป็น hex เป๊ะ ๆ ก่อนต่อลง SVG
  return def ? def.render(color && /^#[0-9a-fA-F]{6}$/.test(color) ? color : def.color) : ''
}
