// ════════════════════════════════════════════════════════════════════
//  ธีมเทศกาล (ยกมาจาก v1 — ผู้ใช้ขอให้เก็บไว้) — 5 ชุด × มืด/สว่าง
//  palette = ชื่อชุดสีของ Aura ที่ใช้เป็นสีหลัก · bar = ไล่สีของแถบบน
// ════════════════════════════════════════════════════════════════════

export type ThemeFamily = 'base' | 'cny' | 'songkran' | 'christmas' | 'valentine'
export type ThemeMode = 'light' | 'dark'

const g = (a: string, b: string, c: string) => `linear-gradient(90deg, ${a} 0%, ${b} 50%, ${c} 100%)`

export const THEME_FAMILIES: {
  value: ThemeFamily
  label: string
  emoji: string
  palette: string
  swatch: string
  bar: Record<ThemeMode, string>
}[] = [
  {
    value: 'base',
    label: 'ปกติ',
    emoji: '🦀',
    palette: 'teal',
    swatch: '#0d9488',
    bar: { light: g('#0f5e59', '#0d9488', '#0f5e59'), dark: g('#042f2e', '#115e59', '#042f2e') },
  },
  {
    value: 'cny',
    label: 'ตรุษจีน',
    emoji: '🧧',
    palette: 'red',
    swatch: '#dc2626',
    bar: { light: g('#7f0000', '#c62828', '#7f0000'), dark: g('#4e0000', '#8e0000', '#4e0000') },
  },
  {
    value: 'songkran',
    label: 'สงกรานต์',
    emoji: '💦',
    palette: 'cyan',
    swatch: '#0891b2',
    bar: { light: g('#006064', '#0097a7', '#006064'), dark: g('#003b40', '#00666e', '#003b40') },
  },
  {
    value: 'christmas',
    label: 'คริสต์มาส',
    emoji: '🎄',
    palette: 'green',
    swatch: '#16a34a',
    bar: { light: g('#7f0000', '#0f7a34', '#7f0000'), dark: g('#4e0000', '#0d3311', '#4e0000') },
  },
  {
    value: 'valentine',
    label: 'วาเลนไทน์',
    emoji: '💗',
    palette: 'pink',
    swatch: '#db2777',
    bar: { light: g('#880e4f', '#d81b60', '#880e4f'), dark: g('#560027', '#880e4f', '#560027') },
  },
]

export const familyDef = (f: ThemeFamily) => THEME_FAMILIES.find((x) => x.value === f) ?? THEME_FAMILIES[0]
