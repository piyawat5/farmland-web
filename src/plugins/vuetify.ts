import 'vuetify/styles'
import '@mdi/font/css/materialdesignicons.css'
import { createVuetify } from 'vuetify'
import { aliases, mdi } from 'vuetify/iconsets/mdi'

// ธีมหลักของแอป — โทนเขียว/ฟ้า (น้ำ + ฟาร์ม)
export default createVuetify({
  icons: {
    defaultSet: 'mdi',
    aliases,
    sets: { mdi },
  },
  theme: {
    defaultTheme: 'light',
    themes: {
      light: {
        colors: {
          primary: '#2e7d32', // เขียวฟาร์ม
          secondary: '#0277bd', // ฟ้าน้ำ
          surface: '#ffffff',
          background: '#f5f7f6',
          error: '#c62828',
          success: '#2e7d32',
          warning: '#ef6c00',
        },
      },
    },
  },
  defaults: {
    VCard: { rounded: 'lg' },
    VBtn: { rounded: 'lg' },
  },
})
