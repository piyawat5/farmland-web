import { computed, reactive } from 'vue'
import { updatePreset } from '@primeuix/themes'
import { paletteOf } from '@/theme/preset'
import { FAMILY_VAR_NAMES, familyDef, THEME_FAMILIES, type ThemeFamily, type ThemeMode } from '@/theme/families'

// ════════════════════════════════════════════════════════════════════
//  ธีมของแอป: เทศกาล (family) × มืด/สว่าง (mode) + ลดแอนิเมชัน
//  - ผู้ใช้ใหม่ได้ "มืด" เป็นค่าเริ่มต้น (ฟีดแบ็คข้อ 4.2)
//  - จำในเครื่อง (localStorage) ทันที กันจอกระพริบตอนเปิดแอป แล้วซิงค์ขึ้น server (uiPrefs) ให้ข้ามเครื่องได้
// ════════════════════════════════════════════════════════════════════

export type ThemePrefs = { themeFamily: ThemeFamily; themeMode: ThemeMode; reduceMotion: boolean }

const LS_KEY = 'farmland.v2.theme'
const DEFAULTS: ThemePrefs = { themeFamily: 'base', themeMode: 'dark', reduceMotion: false }
const isFamily = (v: unknown): v is ThemeFamily => THEME_FAMILIES.some((f) => f.value === v)

function sanitize(raw: Partial<ThemePrefs> | null | undefined): ThemePrefs {
  return {
    themeFamily: isFamily(raw?.themeFamily) ? raw.themeFamily : DEFAULTS.themeFamily,
    themeMode: raw?.themeMode === 'light' || raw?.themeMode === 'dark' ? raw.themeMode : DEFAULTS.themeMode,
    reduceMotion: typeof raw?.reduceMotion === 'boolean' ? raw.reduceMotion : DEFAULTS.reduceMotion,
  }
}

function readLocal(): ThemePrefs {
  try {
    return sanitize(JSON.parse(localStorage.getItem(LS_KEY) ?? 'null'))
  } catch {
    return { ...DEFAULTS }
  }
}

function saveLocal() {
  try {
    localStorage.setItem(LS_KEY, JSON.stringify(state))
  } catch {
    /* โหมดส่วนตัวของเบราว์เซอร์อาจเขียนไม่ได้ — ไม่เป็นไร */
  }
}

const state = reactive<ThemePrefs>(readLocal())

// auth store ลงทะเบียนไว้ → เปลี่ยนธีมแล้วบันทึกขึ้น server ด้วย
let persistRemote: ((p: ThemePrefs) => void) | null = null
export function onThemeChange(fn: ((p: ThemePrefs) => void) | null) {
  persistRemote = fn
}

/** ธีมที่ตั้งให้ PrimeVue แล้ว — preset ตั้งต้นเป็นทองหลางอยู่แล้ว · สลับมืด/สว่างไม่ต้องสร้าง CSS ใหม่ */
let appliedFamily: ThemeFamily = 'base'

export function applyTheme() {
  const root = document.documentElement
  const def = familyDef(state.themeFamily)
  root.classList.toggle('app-dark', state.themeMode === 'dark')
  root.classList.toggle('fd-still', state.reduceMotion)
  root.style.setProperty('--fd-bar', def.bar[state.themeMode])
  for (const name of FAMILY_VAR_NAMES) root.style.removeProperty(name)
  for (const [name, value] of Object.entries(def.vars?.[state.themeMode] ?? {})) root.style.setProperty(name, value)
  // สีหลัก + การจับคู่ต่อโหมด (ทองหลาง: สว่างใช้น้ำตาล มืดใช้ครีม · เทศกาล: ค่าเดิมของ Aura)
  if (appliedFamily !== def.value) {
    appliedFamily = def.value
    updatePreset({ semantic: { primary: paletteOf(def.palette), colorScheme: def.scheme } })
  }
  document.querySelector('meta[name="theme-color"]')?.setAttribute('content', def.meta?.[state.themeMode] ?? def.swatch)
}

function commit(patch: Partial<ThemePrefs>) {
  Object.assign(state, patch)
  saveLocal()
  applyTheme()
  persistRemote?.({ ...state })
}

/** ใช้ค่าจาก server ตอนล็อกอิน (ถ้ามี) — ค่าในเครื่องเป็นแค่ตัวกันกระพริบ */
export function adoptThemePrefs(remote: Partial<ThemePrefs> | null | undefined) {
  if (!remote || !('themeMode' in remote || 'themeFamily' in remote || 'reduceMotion' in remote)) return
  Object.assign(state, sanitize({ ...state, ...remote }))
  saveLocal()
  applyTheme()
}

export function useAppTheme() {
  return {
    family: computed(() => state.themeFamily),
    mode: computed(() => state.themeMode),
    isDark: computed(() => state.themeMode === 'dark'),
    reduceMotion: computed(() => state.reduceMotion),
    setFamily: (f: ThemeFamily) => commit({ themeFamily: f }),
    setMode: (m: ThemeMode) => commit({ themeMode: m }),
    toggleMode: () => commit({ themeMode: state.themeMode === 'dark' ? 'light' : 'dark' }),
    setReduceMotion: (v: boolean) => commit({ reduceMotion: v }),
  }
}
