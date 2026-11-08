# CLAUDE.md — farmland-web (Frontend) · v2

> อ่านไฟล์นี้ก่อนเริ่มงานทุก session

## 👉 บริบท
- **กำลังรื้อทำใหม่เป็น v2** บน branch `v2` — แผนเต็ม + สถานะเฟสอยู่ที่ backend: [../../Backend/express-farmland/docs/v2-plan.md](../../Backend/express-farmland/docs/v2-plan.md) และ [../../Backend/express-farmland/CLAUDE.md](../../Backend/express-farmland/CLAUDE.md) (อ่านคู่กันเสมอ)
- โค้ด v1 (Vuetify) อยู่ที่ tag `v1-final` · บันทึกเดิมของ v1: [docs/v1-notes.md](./docs/v1-notes.md)
- v2 **ไม่ใช้ Vuetify** → PrimeVue 4 (Aura) + Sakai layout + Tailwind + ฟอนต์ Kanit · ต้นแบบหน้าตา/sidebar: `D:/my-project/Frontend/vue-quest-web` (`src/layout/*`, `src/assets/layout/*`) แต่สีหลัก **teal** และเขียนเป็น **TypeScript**
- build 2 แบบจากโค้ดชุดเดียว: ตัวจริง (`VITE_API_MODE=http`) / demo (`VITE_API_MODE=mock` ข้อมูลฟาร์มตัวอย่างในเครื่อง) — เพิ่ม mock คู่กับทุกฟีเจอร์
- ของ v1 ที่ยกมาใช้ต่อได้ (ไม่ผูก Vuetify): `src/lib/village/*`, `lib/receipt.ts`, `lib/imageShare.ts`, `lib/imageMontage.ts`, `lib/realtime.ts`, `lib/token.ts`, interceptor ใน `lib/api.ts`, ไอคอนขวดใน `plugins/waterBottleIcons.ts`
- ข้อความ UI ภาษาไทย ตัวหนังสือน้อย ปุ่มใหญ่ (≥44px) พื้นทึบ ไม่มีแอนิเมชันหนัก (ห้าม `backdrop-filter`)
