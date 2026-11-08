import { fileURLToPath, URL } from 'node:url'
import { PrimeVueResolver } from '@primevue/auto-import-resolver'
import vue from '@vitejs/plugin-vue'
import Components from 'unplugin-vue-components/vite'
import { defineConfig } from 'vite'

// build 2 แบบจากโค้ดชุดเดียว:
//   npm run build       → ตัวจริง (VITE_API_MODE=http ยิง backend)
//   npm run build:demo  → demo (VITE_API_MODE=mock ข้อมูลฟาร์มตัวอย่างในเครื่อง ไม่มี backend) → dist-demo/
export default defineConfig({
  plugins: [
    vue(),
    // import component ของ PrimeVue อัตโนมัติ (<Button>, <Dialog> ...) ไม่ต้อง import เองทุกไฟล์
    Components({ resolvers: [PrimeVueResolver()], dts: 'src/components.d.ts' }),
  ],
  resolve: {
    alias: { '@': fileURLToPath(new URL('./src', import.meta.url)) },
  },
  server: { port: 5173 },
})
