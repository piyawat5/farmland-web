import type { FarmAvatarConfig, Facing } from '@/api/types'
import { mountSvg, RIDER_LIFT } from './mounts'

// ════════════════════════════════════════════════════════════════════
//  ชิ้นส่วนตัวละครหมู่บ้านฟาร์ม (Phase 23, ข้อ 1.5.5)
//
//  วาดเป็น SVG ล้วน ซ้อนเลเยอร์ (เงา → ขา → ตัว → แขน → หัว → หน้า → ผม → หมวก → ของประดับ)
//  ใช้ไอดิออมเดียวกับ plugins/waterBottleIcons.ts + components/ThemeDecor.vue คือ
//  "เขียน path ตรง ๆ ไม่พึ่ง library" — โปรเจกต์นี้ไม่มี dep รูปภาพ/เกมเลย
//
//  ระบบพิกัด: viewBox 0 0 32 40 (กว้าง 32 สูง 40) เท้าอยู่ y≈38 หัวอยู่ y≈4..18
//  ทุกชิ้นคืน "สตริง SVG" เพื่อให้ FarmAvatar.vue เอาไปต่อกันด้วย v-html ครั้งเดียว
//  (เร็วกว่าสร้าง component ซ้อนกัน 9 ชั้น × 10 ตัวละคร)
// ════════════════════════════════════════════════════════════════════

export type PartOption = { key: string; label: string }

/** สีผิว */
export const SKINS: (PartOption & { hex: string })[] = [
  { key: 'light', label: 'อ่อน', hex: '#ffdbb4' },
  { key: 'fair', label: 'ขาวเหลือง', hex: '#f5c99b' },
  { key: 'tan', label: 'สองสี', hex: '#e0ac69' },
  { key: 'brown', label: 'แทน', hex: '#c68642' },
  { key: 'deep', label: 'เข้ม', hex: '#8d5524' },
]

export const HAIRS: PartOption[] = [
  { key: 'none', label: 'ไม่มีผม' },
  { key: 'short', label: 'สั้น' },
  { key: 'buzz', label: 'เกรียน' },
  { key: 'bob', label: 'บ๊อบ' },
  { key: 'long', label: 'ยาว' },
  { key: 'pony', label: 'หางม้า' },
  { key: 'bun', label: 'มวยผม' },
  { key: 'spiky', label: 'ตั้งชี้' },
  { key: 'curly', label: 'หยิก' },
]

export const FACES: PartOption[] = [
  { key: 'smile', label: 'ยิ้ม' },
  { key: 'happy', label: 'ดีใจ' },
  { key: 'calm', label: 'เรียบ ๆ' },
  { key: 'wink', label: 'ขยิบตา' },
  { key: 'cool', label: 'แว่นกันแดด' },
  { key: 'glasses', label: 'แว่นสายตา' },
]

export const SHIRTS: PartOption[] = [
  { key: 'tee', label: 'เสื้อยืด' },
  { key: 'polo', label: 'โปโล' },
  { key: 'tank', label: 'กล้าม' },
  { key: 'hoodie', label: 'ฮู้ด' },
  { key: 'apron', label: 'ผ้ากันเปื้อน' },
  { key: 'stripe', label: 'ลายขวาง' },
  { key: 'flower', label: 'ลายดอก' },
]

export const PANTS: PartOption[] = [
  { key: 'jeans', label: 'กางเกงยาว' },
  { key: 'shorts', label: 'ขาสั้น' },
  { key: 'boots', label: 'บู๊ตยาง' },
  { key: 'skirt', label: 'กระโปรง' },
]

export const HATS: PartOption[] = [
  { key: 'none', label: 'ไม่ใส่' },
  { key: 'straw', label: 'งอบชาวนา' },
  { key: 'cap', label: 'แก๊ป' },
  { key: 'bucket', label: 'บักเก็ต' },
  { key: 'beanie', label: 'ไหมพรม' },
  { key: 'crown', label: 'มงกุฎ' },
  { key: 'crab', label: 'หมวกปู 🦀' },
]

export const ACCESSORIES: PartOption[] = [
  { key: 'none', label: 'ไม่มี' },
  { key: 'scarf', label: 'ผ้าพันคอ' },
  { key: 'bag', label: 'กระเป๋าสะพาย' },
  { key: 'net', label: 'สวิงช้อนปู' },
  { key: 'bucket', label: 'ถังปู' },
]

/** จานสีสำหรับเสื้อ/กางเกง/ผม/หมวก */
export const PALETTE = [
  '#e53935', '#d81b60', '#8e24aa', '#5e35b1', '#3949ab', '#1e88e5',
  '#00897b', '#43a047', '#7cb342', '#fdd835', '#fb8c00', '#f4511e',
  '#6d4c41', '#546e7a', '#212121', '#fafafa',
]

/** ค่าเริ่มต้นครบทุกช่อง (mount/pet เป็น 'none' = ไม่มี) */
export type AvatarConfigFull = {
  skin: string
  face: string
  hair: string
  hairColor: string
  shirt: string
  shirtColor: string
  pants: string
  pantsColor: string
  hat: string
  hatColor: string
  accessory: string
  mount: string
  mountColor: string
  riding: boolean
  pet: string
  petColor: string
}

export const DEFAULT_AVATAR: AvatarConfigFull = {
  skin: 'fair',
  face: 'smile',
  hair: 'short',
  hairColor: '#3b2a1a',
  shirt: 'tee',
  shirtColor: '#1e88e5',
  pants: 'jeans',
  pantsColor: '#37474f',
  hat: 'none',
  hatColor: '#f4a261',
  accessory: 'none',
  mount: 'none',
  mountColor: '#8d6e63',
  riding: false,
  pet: 'none',
  petColor: '#a1887f',
}

/** สี hex เป๊ะ ๆ เท่านั้น — สีถูกต่อเป็นสตริง SVG แล้ว v-html (ของคนอื่นด้วย) · backend ตรวจแล้ว นี่คือชั้นที่ 2 */
export const HEX_COLOR = /^#[0-9a-fA-F]{6}$/
export const safeColor = (c: unknown, fallback: string) => (typeof c === 'string' && HEX_COLOR.test(c) ? c : fallback)
const COLOR_KEYS = ['hairColor', 'shirtColor', 'pantsColor', 'hatColor', 'mountColor', 'petColor'] as const

/** เติมค่าที่ขาดด้วยดีฟอลต์ — config จาก DB อาจไม่ครบทุก key */
export function normalizeAvatar(cfg?: FarmAvatarConfig | null): AvatarConfigFull {
  const out: AvatarConfigFull = {
    ...DEFAULT_AVATAR,
    ...(cfg ?? {}),
    // 4 ช่องนี้เป็น nullable ใน DB → ?? แทน spread (null จะทับดีฟอลต์)
    hat: cfg?.hat ?? DEFAULT_AVATAR.hat,
    accessory: cfg?.accessory ?? DEFAULT_AVATAR.accessory,
    mount: cfg?.mount ?? DEFAULT_AVATAR.mount,
    pet: cfg?.pet ?? DEFAULT_AVATAR.pet,
  }
  for (const k of COLOR_KEYS) out[k] = safeColor(out[k], DEFAULT_AVATAR[k])
  return out
}

/** ขี่สัตว์อยู่ไหม (เลือกไว้ + กดขึ้นหลังแล้ว) */
export function isRiding(cfg?: FarmAvatarConfig | null): boolean {
  const a = normalizeAvatar(cfg)
  return !!a.riding && a.mount !== 'none'
}

const skinHex = (key: string) => SKINS.find((s) => s.key === key)?.hex ?? SKINS[1].hex

/** สีเข้มขึ้น/อ่อนลงเล็กน้อย (ทำเงาผ้า/ขอบ โดยไม่ต้องให้ผู้ใช้เลือกสีที่ 2) */
function shade(hex: string, amount: number): string {
  const n = parseInt(hex.replace('#', ''), 16)
  const cl = (v: number) => Math.max(0, Math.min(255, Math.round(v)))
  const r = cl(((n >> 16) & 255) * (1 + amount))
  const g = cl(((n >> 8) & 255) * (1 + amount))
  const b = cl((n & 255) * (1 + amount))
  return `#${((r << 16) | (g << 8) | b).toString(16).padStart(6, '0')}`
}

// ── ชิ้นส่วน ────────────────────────────────────────────────────────

function pantsSvg(kind: string, color: string, facing: Facing): string {
  const dark = shade(color, -0.25)
  switch (kind) {
    case 'shorts':
      return `<rect x="10" y="26" width="12" height="6" rx="1.5" fill="${color}"/>
        <rect x="10" y="31" width="5" height="4" fill="${dark}"/><rect x="17" y="31" width="5" height="4" fill="${dark}"/>`
    case 'boots':
      return `<rect x="10" y="26" width="12" height="7" rx="1.5" fill="${color}"/>
        <rect x="10.5" y="31" width="4.5" height="7" rx="1.4" fill="#ffca28"/>
        <rect x="17" y="31" width="4.5" height="7" rx="1.4" fill="#ffca28"/>`
    case 'skirt':
      return `<path d="M9.5 26 h13 l2.2 8 h-17.4 z" fill="${color}"/>
        <rect x="12" y="33" width="3" height="5" rx="1.2" fill="${skinHex('fair')}" opacity="0.9"/>
        <rect x="17" y="33" width="3" height="5" rx="1.2" fill="${skinHex('fair')}" opacity="0.9"/>`
    default: // jeans
      return `<rect x="10" y="26" width="12" height="6" rx="1.5" fill="${color}"/>
        <rect x="10.5" y="31" width="4.5" height="7" rx="1.2" fill="${color}"/>
        <rect x="17" y="31" width="4.5" height="7" rx="1.2" fill="${color}"/>
        <rect x="10.5" y="36" width="4.5" height="2" rx="1" fill="${dark}"/>
        <rect x="17" y="36" width="4.5" height="2" rx="1" fill="${dark}"/>
        ${facing === 'd' ? `<rect x="15.6" y="26" width="0.8" height="9" fill="${dark}" opacity="0.6"/>` : ''}`
  }
}

function shirtSvg(kind: string, color: string, skin: string): string {
  const dark = shade(color, -0.22)
  const light = shade(color, 0.2)
  const body = `<rect x="9.5" y="17" width="13" height="10" rx="3" fill="${color}"/>`
  const arms = `<rect x="6.6" y="18" width="3.6" height="8" rx="1.8" fill="${color}"/>
    <rect x="21.8" y="18" width="3.6" height="8" rx="1.8" fill="${color}"/>`
  const hands = `<circle cx="8.4" cy="26.4" r="1.9" fill="${skin}"/><circle cx="23.6" cy="26.4" r="1.9" fill="${skin}"/>`
  switch (kind) {
    case 'tank':
      return `${body}<rect x="9.5" y="17" width="13" height="3.4" fill="${dark}" opacity="0.35"/>
        <rect x="7" y="19" width="2.6" height="7" rx="1.3" fill="${skin}"/>
        <rect x="22.4" y="19" width="2.6" height="7" rx="1.3" fill="${skin}"/>${hands}`
    case 'polo':
      return `${body}${arms}<path d="M13.6 17 l2.4 3 l2.4-3 z" fill="#ffffff" opacity="0.85"/>
        <circle cx="16" cy="21.6" r="0.5" fill="${dark}"/>${hands}`
    case 'hoodie':
      return `${body}${arms}<path d="M12.4 17 q3.6 4.6 7.2 0 l0.6 1.4 q-4.2 4.4 -8.4 0 z" fill="${dark}"/>
        <rect x="12.8" y="23" width="6.4" height="3" rx="1.5" fill="${dark}" opacity="0.55"/>${hands}`
    case 'apron':
      return `${body}${arms}<path d="M12.2 17.4 h7.6 v9.6 h-7.6 z" fill="#fff8e1"/>
        <path d="M12.2 17.4 l1.6-0.6 M19.8 17.4 l-1.6-0.6" stroke="#e0d7b8" stroke-width="0.7"/>
        <rect x="13.4" y="22.4" width="5.2" height="2.6" rx="0.6" fill="#ffe0b2"/>${hands}`
    case 'stripe':
      return `${body}${arms}
        <rect x="9.5" y="19" width="13" height="1.6" fill="${light}"/>
        <rect x="9.5" y="22" width="13" height="1.6" fill="${light}"/>
        <rect x="9.5" y="25" width="13" height="1.6" fill="${light}"/>${hands}`
    case 'flower':
      return `${body}${arms}
        <circle cx="12.6" cy="20" r="1.1" fill="#fff59d"/><circle cx="18.8" cy="22.6" r="1.1" fill="#ffab91"/>
        <circle cx="15.4" cy="24.6" r="0.9" fill="#a5d6a7"/><circle cx="19.4" cy="18.8" r="0.8" fill="#fff59d"/>
        <circle cx="11.8" cy="24.2" r="0.8" fill="#b39ddb"/>${hands}`
    default: // tee
      return `${body}${arms}<path d="M13.4 17 q2.6 2.8 5.2 0" fill="none" stroke="${dark}" stroke-width="0.8"/>${hands}`
  }
}

function hairSvg(kind: string, color: string, facing: Facing): string {
  const dark = shade(color, -0.3)
  if (kind === 'none') return ''
  switch (kind) {
    case 'buzz':
      return `<path d="M10.4 10.6 a5.6 5.6 0 0 1 11.2 0 q-5.6-2.2 -11.2 0 z" fill="${color}"/>`
    case 'bob':
      return `<path d="M10 12 a6 6 0 0 1 12 0 v3.4 q-1.6-1-1.6-3.4 q-4.4 1.8 -8.8 0 v3.4 q-1.6 -1 -1.6 -3.4 z" fill="${color}"/>`
    case 'long':
      return `<path d="M9.8 12 a6.2 6.2 0 0 1 12.4 0 v8 q-1.8-0.6-2-4 q-4.4 1.6 -8.4 0 q-0.2 3.4 -2 4 z" fill="${color}"/>`
    case 'pony':
      return `<path d="M10.2 11.6 a5.8 5.8 0 0 1 11.6 0 q-5.8-2.4 -11.6 0 z" fill="${color}"/>
        <path d="M21.4 11.4 q3.6 1.6 2.6 6.4 q-0.4 2 -2.2 1.4 q1.4-3.6 -1.2-6.6 z" fill="${color}"/>`
    case 'bun':
      return `<path d="M10.2 11.6 a5.8 5.8 0 0 1 11.6 0 q-5.8-2.4 -11.6 0 z" fill="${color}"/>
        <circle cx="16" cy="4.6" r="2.6" fill="${color}"/><circle cx="16" cy="4.6" r="1.2" fill="${dark}" opacity="0.4"/>`
    case 'spiky':
      return `<path d="M10.2 11.4 l1.4-3.4 l1.6 2.4 l1.6-3.6 l1.6 3.4 l1.8-2.8 l1.4 3 l1.6-1.8 q0.8 2 0.6 3.2 q-5.8-2.6 -11.6 0 q-0.4-1.2 0-3 z" fill="${color}"/>`
    case 'curly':
      return `<circle cx="11.6" cy="10.6" r="2.4" fill="${color}"/><circle cx="15" cy="8.6" r="2.7" fill="${color}"/>
        <circle cx="18.8" cy="9.4" r="2.5" fill="${color}"/><circle cx="20.8" cy="12" r="2.1" fill="${color}"/>
        <circle cx="10.8" cy="13" r="1.9" fill="${color}"/>`
    default: // short
      return `<path d="M10.2 11.8 a5.8 5.8 0 0 1 11.6 0 q-2-1.4 -5.8-1.2 q-3.4 0.2 -5.8 1.2 z" fill="${color}"/>
        ${facing === 'd' ? `<path d="M19.6 10.6 q1.8 0.4 2.2 2 q-1-2.6 -2.2-2 z" fill="${dark}"/>` : ''}`
  }
}

function faceSvg(kind: string, facing: Facing): string {
  if (facing === 'u') return '' // หันหลัง = ไม่เห็นหน้า
  // หันข้าง: ตาข้างเดียว เลื่อนตามทิศ
  const side = facing === 'l' || facing === 'r'
  const ex1 = side ? (facing === 'l' ? 12.6 : 17.4) : 13.8
  const ex2 = side ? (facing === 'l' ? 14.6 : 19.4) : 18.2
  const eye = (cx: number) => `<circle cx="${cx}" cy="14" r="0.95" fill="#2b2b2b"/>`
  const mouthX = side ? (facing === 'l' ? 13.2 : 16.8) : 16

  switch (kind) {
    case 'happy':
      return `<path d="M${ex1 - 1} 14 q1 -1.4 2 0" stroke="#2b2b2b" stroke-width="0.9" fill="none" stroke-linecap="round"/>
        <path d="M${ex2 - 1} 14 q1 -1.4 2 0" stroke="#2b2b2b" stroke-width="0.9" fill="none" stroke-linecap="round"/>
        <path d="M${mouthX - 1.8} 16.4 q1.8 2 3.6 0" stroke="#2b2b2b" stroke-width="0.9" fill="none" stroke-linecap="round"/>`
    case 'calm':
      return `${eye(ex1)}${eye(ex2)}<path d="M${mouthX - 1.2} 16.8 h2.4" stroke="#2b2b2b" stroke-width="0.9" stroke-linecap="round"/>`
    case 'wink':
      return `${eye(ex1)}<path d="M${ex2 - 1} 14 q1 -1.2 2 0" stroke="#2b2b2b" stroke-width="0.9" fill="none" stroke-linecap="round"/>
        <path d="M${mouthX - 1.4} 16.6 q1.4 1.6 2.8 0" stroke="#2b2b2b" stroke-width="0.9" fill="none" stroke-linecap="round"/>`
    case 'cool':
      return `<rect x="11.8" y="12.6" width="8.4" height="2.8" rx="1.1" fill="#263238"/>
        <rect x="11" y="13.2" width="1.2" height="0.8" fill="#263238"/><rect x="19.8" y="13.2" width="1.2" height="0.8" fill="#263238"/>
        <path d="M${mouthX - 1.4} 16.8 q1.4 1.4 2.8 0" stroke="#2b2b2b" stroke-width="0.9" fill="none" stroke-linecap="round"/>`
    case 'glasses':
      return `${eye(ex1)}${eye(ex2)}
        <circle cx="${ex1}" cy="14" r="2" fill="none" stroke="#455a64" stroke-width="0.7"/>
        <circle cx="${ex2}" cy="14" r="2" fill="none" stroke="#455a64" stroke-width="0.7"/>
        <path d="M${ex1 + 2} 14 h${ex2 - ex1 - 4}" stroke="#455a64" stroke-width="0.7"/>
        <path d="M${mouthX - 1.2} 16.8 h2.4" stroke="#2b2b2b" stroke-width="0.9" stroke-linecap="round"/>`
    default: // smile
      return `${eye(ex1)}${eye(ex2)}
        <path d="M${mouthX - 1.5} 16.4 q1.5 1.8 3 0" stroke="#2b2b2b" stroke-width="0.9" fill="none" stroke-linecap="round"/>`
  }
}

function hatSvg(kind: string, color: string): string {
  const dark = shade(color, -0.28)
  switch (kind) {
    case 'straw':
      return `<ellipse cx="16" cy="10.4" rx="9.4" ry="2.8" fill="${color}"/>
        <path d="M11.6 10 a4.4 4.4 0 0 1 8.8 0 z" fill="${dark}"/>
        <ellipse cx="16" cy="10.4" rx="9.4" ry="2.8" fill="none" stroke="${dark}" stroke-width="0.5" opacity="0.6"/>`
    case 'cap':
      return `<path d="M10.6 10.4 a5.4 5.4 0 0 1 10.8 0 z" fill="${color}"/>
        <path d="M20.8 10.4 h4.4 q0.6 0 0.4 1 h-4.8 z" fill="${dark}"/>
        <circle cx="16" cy="5.6" r="0.8" fill="${dark}"/>`
    case 'bucket':
      return `<path d="M11 10.2 a5 5 0 0 1 10 0 z" fill="${color}"/>
        <path d="M9.4 10 h13.2 q0.6 1.8 -1 2.4 h-11.2 q-1.6-0.6 -1-2.4 z" fill="${dark}"/>`
    case 'beanie':
      return `<path d="M10.6 10.6 a5.4 5.4 0 0 1 10.8 0 z" fill="${color}"/>
        <rect x="10.2" y="10" width="11.6" height="1.9" rx="0.9" fill="${dark}"/>
        <circle cx="16" cy="4.8" r="1.5" fill="${dark}"/>`
    case 'crown':
      return `<path d="M10.8 10.4 l0-4 l2.6 2 l2.6-3 l2.6 3 l2.6-2 l0 4 z" fill="#ffd54f"/>
        <rect x="10.8" y="10.2" width="10.4" height="1.4" fill="#ffb300"/>
        <circle cx="16" cy="8.4" r="0.8" fill="#e53935"/>`
    case 'crab':
      return `<ellipse cx="16" cy="9" rx="5" ry="3.4" fill="#ef5350"/>
        <circle cx="11.6" cy="8" r="1.7" fill="#ef5350"/><circle cx="20.4" cy="8" r="1.7" fill="#ef5350"/>
        <circle cx="14.4" cy="7.6" r="0.7" fill="#fff"/><circle cx="17.6" cy="7.6" r="0.7" fill="#fff"/>
        <circle cx="14.4" cy="7.6" r="0.35" fill="#212121"/><circle cx="17.6" cy="7.6" r="0.35" fill="#212121"/>`
    default:
      return ''
  }
}

function accessorySvg(kind: string): string {
  switch (kind) {
    case 'scarf':
      return `<path d="M11.8 17 q4.2 2.4 8.4 0 l0.4 1.8 q-4.6 2.6 -9.2 0 z" fill="#e53935"/>
        <path d="M19.6 18.4 l2 5 l-2.2 0.6 l-1.4-4.8 z" fill="#c62828"/>`
    case 'bag':
      return `<path d="M12 17.6 q4 3 8 0" fill="none" stroke="#6d4c41" stroke-width="0.9"/>
        <rect x="20.6" y="22.4" width="4.4" height="4" rx="1" fill="#8d6e63"/>
        <rect x="20.6" y="23.4" width="4.4" height="0.9" fill="#5d4037"/>`
    case 'net':
      return `<rect x="24.4" y="12" width="0.9" height="15" rx="0.4" fill="#8d6e63" transform="rotate(12 24.8 20)"/>
        <ellipse cx="26.2" cy="11.4" rx="3.2" ry="2.4" fill="none" stroke="#546e7a" stroke-width="0.8"/>
        <path d="M23.4 11.4 q2.8 3.6 5.6 0" fill="#90a4ae" opacity="0.55"/>`
    case 'bucket':
      return `<path d="M23.2 28 h5.2 l-0.7 5.4 h-3.8 z" fill="#42a5f5"/>
        <ellipse cx="25.8" cy="28" rx="2.6" ry="0.8" fill="#64b5f6"/>
        <path d="M23.4 27.6 q2.4-3 5 0" fill="none" stroke="#1e88e5" stroke-width="0.7"/>
        <ellipse cx="25.8" cy="29.4" rx="1.6" ry="0.6" fill="#ef5350"/>`
    default:
      return ''
  }
}

/**
 * ประกอบตัวละครทั้งตัวเป็นสตริง SVG (ไม่รวมแท็ก <svg> ด้านนอก)
 * ถ้าขี่สัตว์อยู่: วาดสัตว์ก่อน (อยู่หลัง) แล้วยกตัวละครขึ้นไปนั่งบนอาน
 */
export function buildAvatarSvg(cfg: FarmAvatarConfig | null | undefined, facing: Facing = 'd'): string {
  const a = normalizeAvatar(cfg)
  const body = buildBodySvg(a, facing)
  if (!a.riding || a.mount === 'none') return body
  // ⚠️ ตัวสัตว์วาดหันขวาเหมือนตัวละคร → พลิกซ้ายด้วย scaleX(-1) ที่ระดับ <svg> ทีเดียว
  //    (ถ้าพลิกแยกชั้น คนกับสัตว์จะหันคนละทาง)
  return `${mountSvg(a.mount, a.mountColor)}<g transform="translate(0,-${RIDER_LIFT})">${body}</g>`
}

function buildBodySvg(a: AvatarConfigFull, facing: Facing): string {
  const skin = skinHex(a.skin)
  const earShade = shade(skin, -0.18)

  return [
    // เงาใต้เท้า — ทำให้ตัวละครดู "ยืนอยู่บนพื้น" ไม่ลอย
    `<ellipse cx="16" cy="38.4" rx="6.2" ry="1.5" fill="#000" opacity="0.18"/>`,
    pantsSvg(a.pants, a.pantsColor, facing),
    shirtSvg(a.shirt, a.shirtColor, skin),
    // คอ + หัว
    `<rect x="14.6" y="15.6" width="2.8" height="2.6" fill="${earShade}"/>`,
    `<circle cx="16" cy="13.2" r="5.6" fill="${skin}"/>`,
    // หู (ซ่อนตอนหันหลัง เพราะผมบัง)
    facing === 'u' ? '' : `<circle cx="10.6" cy="13.6" r="1.3" fill="${earShade}"/><circle cx="21.4" cy="13.6" r="1.3" fill="${earShade}"/>`,
    faceSvg(a.face, facing),
    hairSvg(a.hair, a.hairColor, facing),
    hatSvg(a.hat, a.hatColor),
    accessorySvg(a.accessory),
  ].join('')
}

/** สุ่มหน้าตาเริ่มต้นให้คนที่ยังไม่เคยตั้ง — deterministic ตาม userId (คนเดิมได้หน้าเดิมเสมอ) */
export function avatarFromUserId(userId: number): FarmAvatarConfig {
  const pick = <T>(arr: T[], salt: number) => arr[(userId * 7 + salt * 13) % arr.length]
  return {
    skin: pick(SKINS, 1).key,
    face: pick(FACES, 2).key,
    hair: pick(HAIRS.filter((h) => h.key !== 'none'), 3).key,
    hairColor: pick(['#3b2a1a', '#1a1a1a', '#6d4c41', '#a1887f', '#e0a458'], 4),
    shirt: pick(SHIRTS, 5).key,
    shirtColor: pick(PALETTE, 6),
    pants: pick(PANTS, 7).key,
    pantsColor: pick(['#37474f', '#1565c0', '#4e342e', '#455a64'], 8),
    hat: 'none',
    hatColor: '#f4a261',
    accessory: 'none',
  }
}
