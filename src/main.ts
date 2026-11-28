import { createApp } from 'vue'
import { createPinia } from 'pinia'
import PrimeVue from 'primevue/config'
import ConfirmationService from 'primevue/confirmationservice'
import ToastService from 'primevue/toastservice'
import Tooltip from 'primevue/tooltip'

import '@/assets/styles.scss'
import '@/assets/tailwind.css'

import App from './App.vue'
import router from './router'
import { AppPreset } from './theme/preset'
import { applyTheme } from './lib/theme'

const app = createApp(App)

app.use(createPinia())
app.use(router)
app.use(PrimeVue, {
  theme: {
    preset: AppPreset,
    // ธีมมืด = class app-dark บน <html> (lib/theme.ts สลับให้)
    options: { darkModeSelector: '.app-dark', cssLayer: false },
  },
  pt: {
    // ช่องตัวเลขที่มีทศนิยม (ขีด · pH · กก. · เงิน): PrimeVue ตั้ง inputmode="numeric" เองเมื่อ minFractionDigits = 0
    // → แป้น iPhone ไม่มีปุ่มจุด พิมพ์ "3.5 ขีด" ไม่ได้ (เจอจริงตอนทดสอบบนมือถือ) · ช่องจำนวนเต็มคงเป็น numeric
    inputnumber: {
      pcInputText: {
        root: (opts: { parent?: { props?: { maxFractionDigits?: number } } }) => ({
          // ตั้ง max-fraction-digits="0" = จำนวนเต็ม → numeric · ไม่ตั้ง = PrimeVue รับทศนิยมได้อยู่แล้ว → decimal
          inputmode: opts?.parent?.props?.maxFractionDigits === 0 ? 'numeric' : 'decimal',
        }),
      },
    },
  },
  locale: {
    accept: 'ตกลง',
    reject: 'ยกเลิก',
    emptyMessage: 'ไม่มีข้อมูล',
    emptySearchMessage: 'ไม่พบที่ค้นหา',
    emptySelectionMessage: 'ยังไม่ได้เลือก',
    choose: 'เลือกไฟล์',
    upload: 'อัปโหลด',
    cancel: 'ยกเลิก',
    dayNames: ['อาทิตย์', 'จันทร์', 'อังคาร', 'พุธ', 'พฤหัสบดี', 'ศุกร์', 'เสาร์'],
    dayNamesShort: ['อา', 'จ', 'อ', 'พ', 'พฤ', 'ศ', 'ส'],
    dayNamesMin: ['อา', 'จ', 'อ', 'พ', 'พฤ', 'ศ', 'ส'],
    monthNames: ['มกราคม', 'กุมภาพันธ์', 'มีนาคม', 'เมษายน', 'พฤษภาคม', 'มิถุนายน', 'กรกฎาคม', 'สิงหาคม', 'กันยายน', 'ตุลาคม', 'พฤศจิกายน', 'ธันวาคม'],
    monthNamesShort: ['ม.ค.', 'ก.พ.', 'มี.ค.', 'เม.ย.', 'พ.ค.', 'มิ.ย.', 'ก.ค.', 'ส.ค.', 'ก.ย.', 'ต.ค.', 'พ.ย.', 'ธ.ค.'],
    today: 'วันนี้',
    clear: 'ล้าง',
    firstDayOfWeek: 0,
  },
})
app.use(ToastService)
app.use(ConfirmationService)
app.directive('tooltip', Tooltip)

applyTheme() // ใส่ธีมก่อน mount กันจอกระพริบสว่าง→มืด
app.mount('#app')
