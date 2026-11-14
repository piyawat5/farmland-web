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
  stores/              — auth (me + access) · attention (ป้าย ⚠) · admin (ตัวเลขหลังบ้าน) · farm (ระบบปู + ผังกล่อง + ชนิดปูล่าสุด)
  components/AttentionMark.vue — ครอบปุ่มเป้าหมาย: ⚠ + กล่องข้อความชี้ (key ตรงกับ target จาก /api/attention)
  views/               — auth/ · SubscriptionView (รอเปิดใช้งาน/ต่ออายุ) · HomeView · ProfileView · CrabsView · admin/ · legal/ · ComingSoonView

  # P2 ฟาร์ม
  api/mock/farm.ts     — ฟาร์มตัวอย่างของ demo + กติกาเดียวกับ backend (แบ่งต้นทุน/ค่าล่าสุด/ย่อผัง) — แก้ BE แล้วต้องแก้ตรงนี้ด้วย
  lib/farm.ts          — ชนิดปู/เพศ/เกรด · รหัสกล่อง · boxLabel (หน้า/หลัง) · daysInFarm (นับจากวันรับล็อต) · isCheckDue (21 วัน → P3 อ่านจากกฎ) · สีเคเบิ้ลไทล์
  lib/checkDraft.ts    — ร่างการเช็ค 1 รอบ + checkProblem (มีรูปต้องมี %) — ใช้ร่วม เช็ควันนี้ / แก้รอบนี้ / รับปูเข้า
  lib/photoViewer.ts + components/PhotoViewer.vue — ตัวดูรูปกลาง (mount ใน App.vue) openPhotos(items, index)
  lib/image.ts         — ย่อรูปก่อนอัป (1600px JPEG) · lib/eggAi.ts — สถานะ AI (cache)
  components/SelectOrCreate.vue — เลือกคู่ค้า + "เพิ่มใหม่" ในช่อง (ข้อ 4.14.5) ใช้ซ้ำได้ทุกที่
  components/farm/     — CrabGrid (ผังกล่อง 1 ด้าน · compact สำหรับรับปู) · CrabDialog (ป๊อปอัปปู) · CheckFields (ช่องเช็ค + AI)
                         · CrabQuickForm · IntakeDialog (รับปูเข้า 3 ขั้น) · AddCrabDialog · LotsDialog · SystemDialog + LayoutIcon
                         · SystemSwitcher (แถบบน) · WeightInput (สลับ ขีด/กรัม ในช่อง) · PhotoPicker
```
- ⚠️ **กล่องข้อความ ⚠ ต้องแทรกใต้ปุ่ม ไม่ลอยทับ** — ตอนทดสอบเคยลอยทับปุ่มสลับด้านหน้า/หลังจนกดไม่ได้
- ⚠️ **overlay ซ้อน Dialog ต้องดัก Esc ที่ `window` capture phase แล้ว `stopPropagation`** — Dialog ของ PrimeVue ดัก Esc ที่ document ก่อน (เคยกด Esc ปิดรูปแล้วป๊อปอัปปูปิดตาม)
- ⚠️ ฟอร์มที่มีรูป/AI: ปุ่มบันทึกปิดระหว่างอัปรูป และระหว่าง AI ดูรูป (ถ้าผู้ใช้ยังไม่พิมพ์ % เอง) · AI เติม % เฉพาะตอนผู้ใช้ยังไม่พิมพ์ · `aiPct` เก็บเสมอ (BE ใช้แยกรอบที่คนแก้ค่า AI)
- หน้าต่างสร้างระบบมีตัวเดียวใน `AppLayout` เปิดผ่าน `farm.openSystemDialog(edit?)` · หน้าแรก "ทำเลย" ส่ง `/crabs?action=system|intake|lots`
- router: `meta.public` / (ไม่มี = ล็อกอินพอ) / `meta.needsAccess` / `meta.admin` — เมนูที่ยังไม่ทำชี้ไป `ComingSoonView` (ฟังก์ชัน `soon()` ใน router) แทนที่ทีละเฟส
- สั่งงาน: `npm run dev` (ตัวจริง ต่อ backend :3000) · `npm run dev:demo` · `npm run build` · `npm run build:demo` (→ `dist-demo/`)
