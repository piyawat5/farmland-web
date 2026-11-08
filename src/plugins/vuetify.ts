import 'vuetify/styles'
import '@mdi/font/css/materialdesignicons.css'
import { createVuetify } from 'vuetify'
import { aliases, mdi } from 'vuetify/iconsets/mdi'
import { waterIconSet } from './waterBottleIcons'
import { themes, themeName, type ThemeFamily, type ThemeMode } from './themes'

// ── ธีมเริ่มต้นจาก localStorage (ข้อ 1.2) ──
// เก็บ family + mode แยกกัน → ธีมที่ active = `<family>-<mode>`
function readSaved(): { family: ThemeFamily; mode: ThemeMode } {
  const validFamilies: ThemeFamily[] = ['base', 'cny', 'songkran', 'christmas', 'valentine']
  const rawFamily = typeof localStorage !== 'undefined' ? localStorage.getItem('themeFamily') : null
  const rawMode = typeof localStorage !== 'undefined' ? localStorage.getItem('themeMode') : null
  // fallback: รองรับค่าเก่า 'theme' (light/dark) จากเวอร์ชันก่อนมีธีมเทศกาล
  const legacy = typeof localStorage !== 'undefined' ? localStorage.getItem('theme') : null
  const family = (validFamilies as string[]).includes(rawFamily ?? '') ? (rawFamily as ThemeFamily) : 'base'
  const mode: ThemeMode =
    rawMode === 'dark' || rawMode === 'light'
      ? rawMode
      : legacy === 'dark'
        ? 'dark'
        : 'light'
  return { family, mode }
}

const saved = readSaved()

export default createVuetify({
  icons: {
    defaultSet: 'mdi',
    aliases,
    sets: { mdi, water: waterIconSet },
  },
  theme: {
    defaultTheme: themeName(saved.family, saved.mode),
    themes,
  },
  defaults: {
    VCard: { rounded: 'lg' },
    VBtn: { rounded: 'lg' },
    VTextField: { color: 'primary' },
    VSelect: { color: 'primary' },
    VAppBar: { flat: true },
  },
})
