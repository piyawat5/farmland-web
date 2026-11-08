# CLAUDE.md — farmland-web (Frontend) · v2

> อ่านไฟล์นี้ก่อนเริ่มงานทุก session

## 👉 บริบท
- **กำลังรื้อทำใหม่เป็น v2** บน branch `v2` — แผนเต็ม + สถานะเฟสอยู่ที่ backend: [../../Backend/express-farmland/docs/v2-plan.md](../../Backend/express-farmland/docs/v2-plan.md) และ [../../Backend/express-farmland/CLAUDE.md](../../Backend/express-farmland/CLAUDE.md) (อ่านคู่กันเสมอ)
- โค้ด v1 (Vuetify) อยู่ที่ tag `v1-final` · บันทึกเดิมของ v1: [docs/v1-notes.md](./docs/v1-notes.md)
- v2 **ไม่ใช้ Vuetify** → PrimeVue 4 (Aura) + Sakai layout + Tailwind + ฟอนต์ Kanit · ต้นแบบหน้าตา/sidebar: `D:/my-project/Frontend/vue-quest-web` (`src/layout/*`, `src/assets/layout/*`) แต่สีหลัก **teal** และเขียนเป็น **TypeScript**
- build 2 แบบจากโค้ดชุดเดียว: ตัวจริง (`VITE_API_MODE=http`) / demo (`VITE_API_MODE=mock` ข้อมูลฟาร์มตัวอย่างในเครื่อง) — เพิ่ม mock คู่กับทุกฟีเจอร์
- ของ v1 ที่ยกมาใช้ต่อได้ (ไม่ผูก Vuetify): `src/lib/village/*`, `lib/receipt.ts`, `lib/imageShare.ts`, `lib/imageMontage.ts`, `lib/realtime.ts`, `lib/token.ts`, interceptor ใน `lib/api.ts`, ไอคอนขวดใน `plugins/waterBottleIcons.ts`
- ข้อความ UI ภาษาไทย ตัวหนังสือน้อย ปุ่มใหญ่ (≥44px) พื้นทึบ ไม่มีแอนิเมชันหนัก (ห้าม `backdrop-filter`)

## โครงสร้าง v2 (P1)
```
src/
  api/contract.ts      — interface ApiClient (หน้าเว็บเรียกผ่านตัวนี้เท่านั้น) — เพิ่มฟีเจอร์ = เพิ่มที่นี่ก่อน
  api/http/            — ตัวจริง (axios + refresh token + 402 → หน้าแพ็กเกจ)
  api/mock/            — demo (ข้อมูลในหน่วยความจำ) — TypeScript บังคับให้เติมคู่กับ http เสมอ
  api/types.ts         — รูปข้อมูลตรงกับ Backend/express-farmland/API.md
  layout/              — Sakai/Quest (AppLayout/AppTopbar/AppSidebar/AppMenu) · เมนูทั้งหมดอยู่ที่ layout/menu.ts
  theme/               — preset (Aura + teal + slate) · families (ธีมเทศกาล 5 ชุด)
  lib/theme.ts         — มืด/สว่าง + เทศกาล + ลดแอนิเมชัน (ค่าเริ่มต้น = มืด) ซิงค์ขึ้น uiPrefs
  lib/date.ts          — วันที่ไทยมีชื่อวัน "วันจันทร์ที่ 20 ต.ค. 69" + relDay — ใช้ทุกที่ ห้ามจัดรูปวันที่เอง
  lib/format.ts        — fmtWeight (กรัม→ขีด/กรัม) · fmtBaht
  lib/promptpay.ts     — QR พร้อมเพย์ (EMVCo) ทำในเครื่อง
  stores/              — auth (me + access) · attention (ป้าย ⚠) · admin (ตัวเลขหลังบ้าน)
  components/AttentionMark.vue — ครอบปุ่มเป้าหมาย: ⚠ + กล่องข้อความชี้ (key ตรงกับ target จาก /api/attention)
  views/               — auth/ · SubscriptionView (รอเปิดใช้งาน/ต่ออายุ) · HomeView · ProfileView · admin/ · legal/ · ComingSoonView
```
- router: `meta.public` / (ไม่มี = ล็อกอินพอ) / `meta.needsAccess` / `meta.admin` — เมนูที่ยังไม่ทำชี้ไป `ComingSoonView` (ฟังก์ชัน `soon()` ใน router) แทนที่ทีละเฟส
- สั่งงาน: `npm run dev` (ตัวจริง ต่อ backend :3000) · `npm run dev:demo` · `npm run build` · `npm run build:demo` (→ `dist-demo/`)
