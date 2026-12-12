import { AURA_SCHEME, THONGLANG, THONGLANG_SCHEME, type PrimaryScheme } from './preset'

// ════════════════════════════════════════════════════════════════════
//  ธีมเทศกาล (ยกมาจาก v1 — ผู้ใช้ขอให้เก็บไว้) — 5 ชุด × มืด/สว่าง
//  palette = ชื่อชุดสีที่ใช้เป็นสีหลัก (Aura หรือ primitive ใน preset.ts) · scheme = จับคู่สีหลักต่อโหมด
//  bar = ไล่สีของแถบบน · vars = ตัวแปร CSS ที่ต่างจากค่าเริ่มต้น (variables/_common.scss) ต่อโหมด
//  meta = สีแถบเบราว์เซอร์มือถือ (ไม่ใส่ = swatch)
// ════════════════════════════════════════════════════════════════════

export type ThemeFamily = 'base' | 'cny' | 'songkran' | 'christmas' | 'valentine'
export type ThemeMode = 'light' | 'dark'

const g = (a: string, b: string, c: string) => `linear-gradient(90deg, ${a} 0%, ${b} 50%, ${c} 100%)`

/** แถบบนสีอ่อน (ครีม) → ตัวหนังสือ/ปุ่มบนแถบเป็นสีเข้ม */
const LIGHT_BAR_VARS = {
  '--fd-on-bar': THONGLANG[900],
  '--fd-on-bar-muted': 'rgba(67, 45, 29, 0.8)',
  '--fd-on-bar-soft': 'rgba(67, 45, 29, 0.09)',
  '--fd-on-bar-line': 'rgba(67, 45, 29, 0.4)',
  '--fd-on-bar-warn': '#b45309',
}
/** เมนูที่เลือก = สีเดียวกับปุ่มหลัก (สว่าง น้ำตาล/ตัวครีม · มืด ครีม/ตัวน้ำตาล) */
const ACTIVE_IS_PRIMARY = { '--fd-active': 'var(--p-primary-color)', '--fd-active-text': 'var(--p-primary-contrast-color)' }

export const THEME_FAMILIES: {
  value: ThemeFamily
  label: string
  emoji: string
  palette: string
  scheme: PrimaryScheme
  swatch: string
  bar: Record<ThemeMode, string>
  vars?: Partial<Record<ThemeMode, Record<string, string>>>
  meta?: Record<ThemeMode, string>
}[] = [
  {
    value: 'base',
    label: 'ปกติ',
    emoji: '🦀',
    palette: 'thonglang',
    scheme: THONGLANG_SCHEME,
    swatch: '#B09881',
    bar: { light: g(THONGLANG[300], THONGLANG[200], THONGLANG[300]), dark: g('#1F1610', '#3B2A1D', '#1F1610') },
    vars: {
      light: { ...LIGHT_BAR_VARS, ...ACTIVE_IS_PRIMARY, '--fd-ground': 'var(--p-surface-200)' },
      dark: ACTIVE_IS_PRIMARY,
    },
    meta: { light: THONGLANG[200], dark: '#2C1E14' },
  },
  {
    value: 'cny',
    label: 'ตรุษจีน',
    emoji: '🧧',
    palette: 'red',
    scheme: AURA_SCHEME,
    swatch: '#dc2626',
    bar: { light: g('#7f0000', '#c62828', '#7f0000'), dark: g('#4e0000', '#8e0000', '#4e0000') },
  },
  {
    value: 'songkran',
    label: 'สงกรานต์',
    emoji: '💦',
    palette: 'cyan',
    scheme: AURA_SCHEME,
    swatch: '#0891b2',
    bar: { light: g('#006064', '#0097a7', '#006064'), dark: g('#003b40', '#00666e', '#003b40') },
  },
  {
    value: 'christmas',
    label: 'คริสต์มาส',
    emoji: '🎄',
    palette: 'green',
    scheme: AURA_SCHEME,
    swatch: '#16a34a',
    bar: { light: g('#7f0000', '#0f7a34', '#7f0000'), dark: g('#4e0000', '#0d3311', '#4e0000') },
  },
  {
    value: 'valentine',
    label: 'วาเลนไทน์',
    emoji: '💗',
    palette: 'pink',
    scheme: AURA_SCHEME,
    swatch: '#db2777',
    bar: { light: g('#880e4f', '#d81b60', '#880e4f'), dark: g('#560027', '#880e4f', '#560027') },
  },
]

/** ชื่อตัวแปรทั้งหมดที่ธีมไหนก็ได้ตั้ง — เปลี่ยนธีมต้องล้างของธีมก่อนออกก่อน */
export const FAMILY_VAR_NAMES = [...new Set(THEME_FAMILIES.flatMap((f) => Object.values(f.vars ?? {}).flatMap((v) => Object.keys(v ?? {}))))]

export const familyDef = (f: ThemeFamily) => THEME_FAMILIES.find((x) => x.value === f) ?? THEME_FAMILIES[0]
