import Aura from '@primeuix/themes/aura'
import { definePreset } from '@primeuix/themes'

// ════════════════════════════════════════════════════════════════════
//  ธีม PrimeVue ของแอป = Aura + ชุดสี "ทองหลางฟาร์ม" (2026-12-12 ผู้ใช้กำหนด)
//    primary   #FFE4C1 ครีมพีช  = thonglang.200
//    secondary #E7E0D8 เทาอุ่น  = warm.200 (พื้นหลังหน้า/เส้นขอบ)
//    tertiary  #B09881 น้ำตาลเทา = warm.400 (ตัวหนังสือรองในธีมมืด/placeholder)
//  ⚠️ 3 สีนี้สว่างทั้งหมด → ตัวหนังสือ/เส้นสีหลักบนพื้นขาวมองไม่เห็น (#FFE4C1 บนขาว = 1.2:1)
//     ธีมสว่าง: สีหลัก (ตัวหนังสือ/ปุ่ม) = น้ำตาล thonglang.700 · ครีมเป็นสีตัวหนังสือบนปุ่ม + พื้นของที่เลือก + แถบบน
//     ธีมมืด:  สีหลัก = ครีม #FFE4C1 ตรงๆ ตัวหนังสือบนปุ่มน้ำตาลเข้ม
//  สีหลักเปลี่ยนตามเทศกาลตอนรัน (lib/theme.ts → families.ts scheme) · พื้น (warm) ใช้ทุกเทศกาล
// ════════════════════════════════════════════════════════════════════

/** สีหลัก ไล่จากครีมไปน้ำตาลคาราเมล (เฉดเดียวกับ #FFE4C1) */
export const THONGLANG = {
  50: '#FFF9F1',
  100: '#FFF1DE',
  200: '#FFE4C1',
  300: '#F8CF9E',
  400: '#E8B47C',
  500: '#C8935C',
  600: '#A06F43',
  700: '#7E5433',
  800: '#5F3F27',
  900: '#432D1D',
  950: '#2C1E14',
}

/** พื้น/ตัวหนังสือ โทนอุ่น (เฉดเดียวกับ #E7E0D8 + #B09881) แทน slate ที่อมฟ้า
 *  ตัวเลขตรวจ contrast แล้ว: 700 บนขาว 11:1 · 500 บนขาว 6.4:1 บน 200 4.9:1 · 400 บน 900 5.7:1 */
const WARM = {
  50: '#FAF8F5',
  100: '#F3EFEA',
  200: '#E7E0D8',
  300: '#D2C6B9',
  400: '#B09881',
  500: '#6F5B4B',
  600: '#5A4A3D',
  700: '#463A30',
  800: '#362D26',
  900: '#28211C',
  950: '#1A1512',
}

const STEPS = [50, 100, 200, 300, 400, 500, 600, 700, 800, 900, 950] as const

export const paletteOf = (name: string) => Object.fromEntries(STEPS.map((k) => [k, `{${name}.${k}}`]))

const surface = { 0: '#ffffff', ...paletteOf('warm') }

/** การจับคู่ "สีหลัก" ต่อโหมด (semantic primary + highlight) — แต่ละเทศกาลเลือกชุดเอง */
export type PrimaryScheme = Record<'light' | 'dark', { primary: Record<string, string>; highlight: Record<string, string> }>

/** ค่าเดิมของ Aura (500 สว่าง / 400 มืด) — ใช้กับธีมเทศกาลที่เป็นสีสด */
export const AURA_SCHEME: PrimaryScheme = {
  light: {
    primary: { color: '{primary.500}', contrastColor: '#ffffff', hoverColor: '{primary.600}', activeColor: '{primary.700}' },
    highlight: { background: '{primary.50}', focusBackground: '{primary.100}', color: '{primary.700}', focusColor: '{primary.800}' },
  },
  dark: {
    primary: { color: '{primary.400}', contrastColor: '{surface.900}', hoverColor: '{primary.300}', activeColor: '{primary.200}' },
    highlight: {
      background: 'color-mix(in srgb, {primary.400}, transparent 84%)',
      focusBackground: 'color-mix(in srgb, {primary.400}, transparent 76%)',
      color: 'rgba(255,255,255,.87)',
      focusColor: 'rgba(255,255,255,.87)',
    },
  },
}

/** ทองหลางฟาร์ม: สว่าง = ปุ่มน้ำตาลตัวครีม (5.3:1) + ของที่เลือกพื้นครีม · มืด = ปุ่มครีมตัวน้ำตาลเข้ม (13:1) */
export const THONGLANG_SCHEME: PrimaryScheme = {
  light: {
    primary: { color: '{primary.700}', contrastColor: '{primary.200}', hoverColor: '{primary.800}', activeColor: '{primary.900}' },
    highlight: { background: '{primary.200}', focusBackground: '{primary.300}', color: '{primary.900}', focusColor: '{primary.950}' },
  },
  dark: {
    primary: { color: '{primary.200}', contrastColor: '{primary.950}', hoverColor: '{primary.100}', activeColor: '{primary.300}' },
    highlight: {
      background: 'color-mix(in srgb, {primary.200}, transparent 84%)',
      focusBackground: 'color-mix(in srgb, {primary.200}, transparent 76%)',
      color: 'rgba(255,255,255,.87)',
      focusColor: 'rgba(255,255,255,.87)',
    },
  },
}

// placeholder จางกว่าค่าเริ่มต้นของ Aura ชัดๆ + ไม่เป็นสีแดงตอนช่องผิด (กรอบแดงพอแล้ว)
// เจอจริง: ผู้ใช้เห็น "เช่น 3.5" / "% ไข่" แล้วนึกว่ามีค่าอยู่แล้ว (ร่วมกับ ::placeholder ใน _core.scss ตัวบาง)
export const AppPreset = definePreset(Aura, {
  primitive: { thonglang: THONGLANG, warm: WARM },
  semantic: {
    primary: paletteOf('thonglang'),
    colorScheme: {
      light: {
        surface,
        ...THONGLANG_SCHEME.light,
        formField: { placeholderColor: '{surface.400}', invalidPlaceholderColor: '{surface.400}' },
      },
      dark: {
        surface,
        ...THONGLANG_SCHEME.dark,
        formField: { placeholderColor: '{surface.500}', invalidPlaceholderColor: '{surface.500}' },
      },
    },
  },
  components: {
    // ปุ่มแบบเส้นขอบ: Aura ใช้ primary.200 เป็นขอบ = ครีมบนขาวมองไม่เห็น → ใช้สีหลักเต็ม (ทุกเทศกาล)
    button: { colorScheme: { light: { outlined: { primary: { borderColor: '{primary.color}' } } } } },
  },
})
