import { computed, ref } from 'vue'
import { useTheme } from 'vuetify'
import { themeName, appbarGradients, type ThemeFamily, type ThemeMode } from '@/plugins/themes'

// ── จัดการธีม family + mode (ข้อ 1.2) ──────────────────────────────────
// แยก state 2 ตัว: family (โทนเทศกาล) กับ mode (light/dark) — เปลี่ยนอิสระต่อกัน
// เก็บ localStorage และอัปเดตธีม Vuetify (`<family>-<mode>`) ทันที
const family = ref<ThemeFamily>(readFamily())
const mode = ref<ThemeMode>(readMode())

function readFamily(): ThemeFamily {
  const valid: ThemeFamily[] = ['base', 'cny', 'songkran', 'christmas', 'valentine']
  const raw = localStorage.getItem('themeFamily')
  return (valid as string[]).includes(raw ?? '') ? (raw as ThemeFamily) : 'base'
}
function readMode(): ThemeMode {
  const raw = localStorage.getItem('themeMode')
  if (raw === 'dark' || raw === 'light') return raw
  return localStorage.getItem('theme') === 'dark' ? 'dark' : 'light' // รองรับค่าเก่า
}

export function useAppTheme() {
  const theme = useTheme()

  const isDark = computed(() => mode.value === 'dark')
  const currentName = computed(() => themeName(family.value, mode.value))
  const appbarGradient = computed(() => appbarGradients[currentName.value] ?? '')

  function apply() {
    theme.global.name.value = currentName.value
  }
  function setFamily(f: ThemeFamily) {
    family.value = f
    localStorage.setItem('themeFamily', f)
    apply()
  }
  function setMode(m: ThemeMode) {
    mode.value = m
    localStorage.setItem('themeMode', m)
    apply()
  }
  function toggleMode() {
    setMode(mode.value === 'dark' ? 'light' : 'dark')
  }

  return { family, mode, isDark, currentName, appbarGradient, setFamily, setMode, toggleMode, apply }
}
