import { createApp } from 'vue'
import { createPinia } from 'pinia'
import VueApexCharts from 'vue3-apexcharts'
import App from './App.vue'
import router from './router'
import vuetify from './plugins/vuetify'
import './styles/global.css'
import './styles/receipt.css' // เอกสารใบเสร็จ/ใบเสนอราคา (ใช้ร่วม Commerce + หน้าร้าน public)

createApp(App)
  .use(createPinia())
  .use(router)
  .use(vuetify)
  .use(VueApexCharts) // กราฟแดชบอร์ด (ข้อ 2.1) — ลงทะเบียน <apexchart> global
  .mount('#app')
