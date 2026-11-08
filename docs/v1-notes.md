# CLAUDE.md — farmland-web (Frontend)

> Frontend ของระบบจัดการเลี้ยง **ปูคอนโด (RAS)** — คู่กับ backend `express-farmland`
> อ่านไฟล์นี้ก่อนเริ่มงานทุก session

## 👉 บริบทสำคัญ (อ่านก่อน)
- **Backend อยู่คนละ repo:** `../../Backend/express-farmland` (ถ้าเปิดผ่าน `farmland-crab.code-workspace` จะเห็นทั้งคู่)
- 📄 **สัญญา API ทั้งหมดอยู่ที่ [Backend/express-farmland/API.md](../../Backend/express-farmland/API.md)** — เป็นแหล่งความจริงของ endpoint/shape; business logic ดู `CLAUDE.md` ของ backend
- ผู้ใช้ = เจ้าของฟาร์มคนเดียว (single user) — **ยังไม่มี login/auth**
- คอมเมนต์/ข้อความ UI เป็นภาษาไทย (ผู้ใช้ถนัดไทย)

## Stack
| หัวข้อ | เลือก |
|---|---|
| Framework | Vue 3 (`<script setup>` + TypeScript) |
| Build | Vite |
| UI | **Vuetify 3** (Material) + `@mdi/font` |
| State | Pinia |
| Routing | Vue Router 4 |
| HTTP | axios (instance กลางที่ `src/lib/api.ts`) |
| Path alias | `@/` → `src/` |

## โครงสร้างไฟล์
```
src/
  main.ts              — bootstrap (pinia + router + vuetify)
  App.vue              — layout shell (app-bar + navigation-drawer)
  plugins/vuetify.ts   — ธีม (primary เขียว, secondary ฟ้า)
  router/index.ts      — routes + navRoutes (ใช้สร้างเมนู)
  lib/
    api.ts             — axios instance + apiErrorMessage()
    format.ts          — baht() / num() / shortDate()
  types/api.ts         — ⭐ types ทุกโมดูลจาก API.md (sync ให้ตรงเมื่อ backend เปลี่ยน)
  services/index.ts    — ⭐ service layer: systemApi/crabApi/waterApi/.../dashboardApi
  views/               — DashboardView / TasksView / CrabsView / LedgerView
```

## Conventions
- **เรียก API ผ่าน `services/index.ts` เท่านั้น** (อย่าเรียก axios ตรงใน component) — เพิ่ม endpoint ใหม่ที่นั่น
- ทุก service คืน `Promise<T>` (unwrap `.data` ให้แล้ว); จับ error ด้วย `apiErrorMessage(e)`
- เงิน backend คืนเป็น `number` แล้ว (ไม่ต้อง parse Decimal); วันที่เป็น ISO string
- query boolean ส่งเป็น `true`/`false` string เท่านั้น (axios params จัดการให้ แต่ระวังค่า `false` — backend ใช้ enum ไม่ใช่ coerce)
- เพิ่มหน้าใหม่: สร้าง `views/XxxView.vue` + เพิ่มใน `router/index.ts` (มี `meta.title` + `meta.icon`) → เมนูซ้ายอัปเดตเอง

## ตั้งค่า / รัน
- env: `.env` → `VITE_API_BASE_URL=http://localhost:3000/api`
- dev: `npm run dev` (port 5173) — **ต้องเปิด backend ด้วย** (`cd ../../Backend/express-farmland && npm run dev`)
- type-check + build: `npm run build`
- backend เปิด CORS ทุก origin แล้ว → เรียกข้าม port ได้เลย

## สถานะงาน
- [x] scaffold + Vuetify + router + axios client + types/services ครบทุกโมดูล (A–F)
- [x] **Pinia `stores/system.ts`** — ระบบปูที่ active (selector บน app bar); ทุกหน้าใช้ `activeId` ร่วมกัน
- [x] DashboardView — overview + finance + crab analytics (ผูก activeId)
- [x] TasksView — list งาน + skip/notify
- [x] CrabsView — **box grid แบบกล่องปูจริง** (เทา=ว่าง, น้ำเงิน=มีปู) คลิกกล่อง→เพิ่ม/ดู/แก้/ลบปู; parse code `A1` เป็น row(อักษร)×col(เลข); **สร้างระบบใหม่กรอก rows×cols → gen กล่อง A1..F5 อัตโนมัติ**; **ลบระบบ** (ปุ่มถังขยะ); หลายระบบสลับผ่าน selector (code ซ้ำข้ามระบบได้)
- [x] **รับปูเข้าล็อต** (CrabsView) — โหมดเลือกหลายกล่อง (`selectMode`/`selectedIds`) → กรอกราคารวม + น้ำหนักรายตัว → **กระจายต้นทุนตามน้ำหนัก** (`allocations` computed) สร้างปูทีละตัว + ลง BUY transaction 1 ใบ (status DONE, ผูกปูตัวแรกให้ ledger ได้ systemId) เข้า ledger อัตโนมัติ
- [x] **toast กลาง** `stores/ui.ts` + `<v-snackbar>` ใน App.vue → `ui.success()/ui.error(e)/ui.notify()` (แทน error หลัง modal)
- [x] **fix number bug:** `numOrNull()` ใน `lib/format.ts` — ช่อง `v-model.number` ที่ว่างคืน `''` (string) ทำ zod ฟ้อง; ใช้ครอบทุกช่อง number ก่อนส่ง (crab/water/commerce/ledger)
- backend: `code`/`note` ของ crab เป็น `.nullable()`; createCrab auto code = ชื่อระบบ+รหัสกล่อง; เพิ่ม `generate-grid` endpoint
- [x] WaterView — บันทึกผลวัด 7 พารามิเตอร์ → คำแนะนำปรุงน้ำ + dosing preview (ไม่บันทึก) + ตั้งค่าเป้าหมาย min/max + ประวัติ
- [x] CommerceView — tab คู่ค้า (CRUD) + tab ซื้อขาย (**preview กำไรสด** ตาม ข้อ 4.5, advance status QUOTE→CONFIRMED→DONE, ลบ)
- [x] LedgerView — ตารางบัญชี + dialog เพิ่มรายการ manual
- [x] SubstancesView — คลังสาร & จุลินทรีย์ (CRUD แยกหมวด MINERAL/MICROORGANISM/OTHER, flag needsPrep/needsRepurchase)
- [x] **ขายยกล็อต** (CommerceView) — ปุ่ม "ขายยกล็อต" → ดึงปู status READY (เก่าก่อน) อัตโนมัติตามจำนวนตัว/น้ำหนัก กก. (ไม่พอเตือน shortfall) → preview กำไรสด (รายรับจาก ราคา/กก. × กก. หรือใส่ราคารวมเอง) → ยืนยัน: mark crab SOLD + กระจาย sellPrice ตามน้ำหนัก + SELL transaction (DONE) เข้า ledger
- [x] TasksView — คลิกงานดูรายละเอียด (dialog) + **badge แดงนับงานค้างบนเมนู** (`stores/tasks.ts` → App.vue nav)
- [x] RemindersView — จัดการ ReminderRule (เพิ่ม/แก้/ลบ/เปิด-ปิด) รองรับ INTERVAL_DAYS/MONTHS/CRON/EVENT → ตั้ง "เติมจุลินทรีย์ทุก N วัน" ได้เอง; tick สร้าง Task + เมลเตือน
- [x] box grid: แก้ mobile — เมาส์ลากระบาย / มือถือแตะเลือก + เลื่อนจอได้ (เลิกใช้ touch-action:none; แยก pointerType)
- [x] InventoryView — คลังของ (CRUD + ปรับสต็อก +/− + แจ้งของใกล้หมด); backend โมดูล G (`/api/inventory`); **สร้าง Task RESTOCK ทันทีที่ตัดสต็อกต่ำกว่าเกณฑ์** (ไม่ต้องรอ cron) + tick เป็น safety net + เติมพ้นเกณฑ์ปิดงานเอง
- [x] DosingView — **สูตรปรุงน้ำ**: ตั้ง DosingCalibration ("เบกกิ้งโซดา 1 ช้อน → Alk +1.5") + DosingRule ("Alk ต่ำ → เติมเบกกิ้งโซดา"); ตั้งเสร็จ → หน้า "น้ำ" คำนวณ `dose=(max−current)/effect` ให้อัตโนมัติ (ต้องมี WaterTarget.maxTarget ด้วย)
- [x] **ล็อกปูให้ลูกค้าประจำ** (ข้อ 1) — CrabsView ฟอร์มปูมี dropdown "ล็อกให้ลูกค้าประจำ" (`lockedForBuyerId`, เลือกได้เฉพาะ contact ที่ `isRegular` + BUYER/BOTH); หน้าขายยกล็อต **กันไม่ดึงปูที่ล็อกให้คนอื่น** + ดึงปูที่ล็อกให้ผู้ซื้อรายนั้นขึ้นก่อน (ฟิลด์มีใน schema/route อยู่แล้ว — ไม่ต้อง migrate)
- [x] **กล่องปูแสดงไซส์+เนื้อ/ไข่+ล็อก** (ข้อ 6) — box face โชว์ ขีด (`khitLabel`=น้ำหนัก/100) + ป้ายเนื้อ(ฟ้า)/ไข่(ส้ม) + ✓ พร้อมขาย + 🔒 ล็อก (สายพันธุ์ปูดำ/ขาวทองหลาง = future, ยังไม่ทำ schema)
- [x] **ขายยกล็อต v2** (ข้อ 4,5) — เพิ่มกรองไซส์ min/max ขีด; ระบบเลือกปูให้ตามเป้า (`autoPick`) แต่ **ติ๊กเลือก/เอาออกเองได้** (ตาราง candidates มี checkbox, `selectedIds` เป็น source of truth, re-pick เมื่อเป้า/ตัวกรอง/ผู้ซื้อเปลี่ยนผ่าน `pickSignature` watch)
- [x] **ประวัติวัดน้ำ v2** (ข้อ 7) — expansion panel ต่อรอบ: โชว์ครบ 7 ค่า + วันที่ + **เทียบรอบก่อน (delta ↑/↓)** + ปุ่ม "ดูคำแนะนำปรุงน้ำรอบนี้" (recompute ผ่าน `dosingPreview` ไม่ต้อง persist); แก้บั๊กเดิมที่โชว์แค่ 3 ค่า
- `lib/format.ts` เพิ่ม `toKhit()`/`khitLabel()` (ขีด = 100 ก.)
- [ ] **ถัดไป:** กราฟ (ความแน่นเทียบเวลา), OutreachLog (ไล่ทักคู่ค้าต่อรอบ), SubstancePrep (จับเวลาเพาะจุลินทรีย์ — ต้องเพิ่ม backend), จัดการถังกรอง, สายพันธุ์ปู (ปูดำ/ขาวทองหลาง — ต้อง migrate)

## หมายเหตุ implementation
- ทุกหน้าที่ผูกระบบ: `onMounted(() => systemStore.load().then(load))` + `watch(activeId, load)`
- ฟอร์มวันที่: input `type="date"` (YYYY-MM-DD) → แปลงเป็น ISO ด้วย `new Date(d).toISOString()` ก่อนส่ง
- preview กำไร (CommerceView): `watch` ปัจจัย → เรียก `transactionApi.preview()` (ไม่บันทึก) แสดงสด ก่อนกดบันทึกจริง

## หมายเหตุจาก backend (กันงง)
- ปิด Task เป็น DONE ต้องมาจากการบันทึก record จริง (เช่น POST water-test) — หน้า Task กดปิดเองไม่ได้ (ได้แค่ SKIP/CANCEL)
- Transaction status → DONE จะลง LedgerEntry อัตโนมัติ (เห็นใน /ledger ผูก `transactionId`)
- ค่าปฏิบัติการจริง (water target min/max, calibration) ยังว่างใน backend — ผู้ใช้กรอกผ่าน UI เอง
