import Aura from '@primeuix/themes/aura'
import { definePreset } from '@primeuix/themes'

// ════════════════════════════════════════════════════════════════════
//  ธีม PrimeVue ของแอป = Aura + สีหลัก teal (ฟ้าอมเขียว) + พื้นโทน slate ทั้ง 2 โหมด
//  สีหลักเปลี่ยนตามเทศกาลตอนรันด้วย updatePrimaryPalette (lib/theme.ts)
// ════════════════════════════════════════════════════════════════════

const slate = {
  0: '#ffffff',
  50: '{slate.50}',
  100: '{slate.100}',
  200: '{slate.200}',
  300: '{slate.300}',
  400: '{slate.400}',
  500: '{slate.500}',
  600: '{slate.600}',
  700: '{slate.700}',
  800: '{slate.800}',
  900: '{slate.900}',
  950: '{slate.950}',
}

export const paletteOf = (name: string) =>
  Object.fromEntries([50, 100, 200, 300, 400, 500, 600, 700, 800, 900, 950].map((k) => [k, `{${name}.${k}}`]))

// placeholder จางกว่าค่าเริ่มต้นของ Aura ชัดๆ + ไม่เป็นสีแดงตอนช่องผิด (กรอบแดงพอแล้ว)
// เจอจริง: ผู้ใช้เห็น "เช่น 3.5" / "% ไข่" แล้วนึกว่ามีค่าอยู่แล้ว (ร่วมกับ ::placeholder ใน _core.scss ตัวบาง)
export const AppPreset = definePreset(Aura, {
  semantic: {
    primary: paletteOf('teal'),
    colorScheme: {
      light: { surface: slate, formField: { placeholderColor: '{surface.400}', invalidPlaceholderColor: '{surface.400}' } },
      dark: { surface: slate, formField: { placeholderColor: '{surface.500}', invalidPlaceholderColor: '{surface.500}' } },
    },
  },
})
