import type { ThemeDefinition } from 'vuetify'

// ── ระบบธีมเทศกาล (ข้อ 1.2) ────────────────────────────────────────────
// family (โทนเทศกาล) × mode (light/dark) = ธีม Vuetify แบน 1 ตัว ชื่อ `<family>-<mode>`
// ผู้ใช้เลือก family จากเมนู + สลับ dark/light แยกอิสระ (lib/theme.ts)
// ไล่เฉด navbar เก็บเป็น CSS var --fd-appbar-gradient ผูกกับ .v-theme--<name> ใน global.css

export type ThemeFamily = 'base' | 'cny' | 'songkran' | 'christmas' | 'valentine'
export type ThemeMode = 'light' | 'dark'

export const THEME_FAMILIES: { value: ThemeFamily; label: string; swatch: string; emoji: string }[] = [
  { value: 'base', label: 'ฟาร์ม (ปกติ)', swatch: '#2e7d32', emoji: '🦀' },
  { value: 'cny', label: 'ตรุษจีน', swatch: '#c62828', emoji: '🧧' },
  { value: 'songkran', label: 'สงกรานต์', swatch: '#0097a7', emoji: '💦' },
  { value: 'christmas', label: 'คริสต์มาส', swatch: '#0f7a34', emoji: '🎄' },
  { value: 'valentine', label: 'วาเลนไทน์', swatch: '#d81b60', emoji: '💗' },
]

export const themeName = (family: ThemeFamily, mode: ThemeMode) => `${family}-${mode}`

// ค่าสีร่วม (error/success/warning/info) — ต่างกันแค่โทน light/dark
const lightCommon = { error: '#c62828', success: '#2e7d32', warning: '#ef6c00', info: '#0277bd' }
const darkCommon = { error: '#ef5350', success: '#66bb6a', warning: '#ffa726', info: '#4fc3f7' }

function light(primary: string, secondary: string, background = '#f4f6f5'): ThemeDefinition {
  return {
    dark: false,
    colors: { primary, secondary, surface: '#ffffff', 'surface-bright': '#ffffff', background, ...lightCommon },
  }
}
function dark(
  primary: string,
  secondary: string,
  background = '#141519',
  surface = '#1e1f24',
  surfaceBright = '#2a2b31',
): ThemeDefinition {
  return {
    dark: true,
    colors: { primary, secondary, surface, 'surface-bright': surfaceBright, background, ...darkCommon },
  }
}

// palette ต่อ family + gradient navbar (เข้มขอบ → อ่อนกลาง, ข้อ 1.1)
type FamilyDef = { light: ThemeDefinition; dark: ThemeDefinition; gradLight: string; gradDark: string }

const g = (a: string, b: string, c: string) => `linear-gradient(90deg, ${a} 0%, ${b} 50%, ${c} 100%)`

const FAMILIES: Record<ThemeFamily, FamilyDef> = {
  base: {
    light: light('#2e7d32', '#0277bd'),
    dark: dark('#66bb6a', '#4fc3f7'),
    gradLight: g('#1b5e20', '#388e3c', '#1b5e20'),
    gradDark: g('#0d3311', '#1b5e20', '#0d3311'),
  },
  cny: {
    light: light('#c62828', '#f9a825', '#fbeeee'),
    dark: dark('#ef5350', '#ffca28', '#1a1213', '#241618', '#301c1f'),
    gradLight: g('#7f0000', '#c62828', '#7f0000'),
    gradDark: g('#4e0000', '#8e0000', '#4e0000'),
  },
  songkran: {
    light: light('#0097a7', '#ffb300', '#eef8fa'),
    dark: dark('#4dd0e1', '#ffd54f', '#0e1618', '#152227', '#1c2e34'),
    gradLight: g('#006064', '#0097a7', '#006064'),
    gradDark: g('#003b40', '#00666e', '#003b40'),
  },
  christmas: {
    light: light('#0f7a34', '#c62828', '#f2f7f2'),
    dark: dark('#66bb6a', '#ef5350', '#0f1611', '#16211a', '#1d2c22'),
    gradLight: g('#7f0000', '#0f7a34', '#7f0000'),
    gradDark: g('#4e0000', '#0d3311', '#4e0000'),
  },
  valentine: {
    light: light('#d81b60', '#f06292', '#fdeef4'),
    dark: dark('#f06292', '#f8bbd0', '#1a0f14', '#241620', '#301d29'),
    gradLight: g('#880e4f', '#d81b60', '#880e4f'),
    gradDark: g('#560027', '#880e4f', '#560027'),
  },
}

// ธีมทั้งหมด (10 ตัว) สำหรับ createVuetify
export const themes: Record<string, ThemeDefinition> = {}
for (const [family, def] of Object.entries(FAMILIES) as [ThemeFamily, FamilyDef][]) {
  themes[themeName(family, 'light')] = def.light
  themes[themeName(family, 'dark')] = def.dark
}

// gradient navbar ต่อธีม → ใช้สร้าง CSS var ที่ App.vue ผูกเข้ากับ class ธีม
export const appbarGradients: Record<string, string> = {}
for (const [family, def] of Object.entries(FAMILIES) as [ThemeFamily, FamilyDef][]) {
  appbarGradients[themeName(family, 'light')] = def.gradLight
  appbarGradients[themeName(family, 'dark')] = def.gradDark
}
