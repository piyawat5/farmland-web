# CLAUDE.md — farmland-web (Frontend) · v2

> อ่านไฟล์นี้ก่อนเริ่มงานทุก session

## 👉 บริบท
- **กำลังรื้อทำใหม่เป็น v2** บน branch `v2` — แผนเต็ม + สถานะเฟสอยู่ที่ backend: [../../Backend/express-farmland/docs/v2-plan.md](../../Backend/express-farmland/docs/v2-plan.md) และ [../../Backend/express-farmland/CLAUDE.md](../../Backend/express-farmland/CLAUDE.md) (อ่านคู่กันเสมอ)
- โค้ด v1 (Vuetify) อยู่ที่ tag `v1-final` · บันทึกเดิมของ v1: [docs/v1-notes.md](./docs/v1-notes.md)
- v2 **ไม่ใช้ Vuetify** → PrimeVue 4 (Aura) + Sakai layout + Tailwind + ฟอนต์ Kanit · ต้นแบบหน้าตา/sidebar: `D:/my-project/Frontend/vue-quest-web` (`src/layout/*`, `src/assets/layout/*`) แต่สีหลัก **teal** และเขียนเป็น **TypeScript**
- build 2 แบบจากโค้ดชุดเดียว: ตัวจริง (`VITE_API_MODE=http`) / demo (`VITE_API_MODE=mock` ข้อมูลฟาร์มตัวอย่างในเครื่อง) — เพิ่ม mock คู่กับทุกฟีเจอร์
- ของ v1 ที่ยกมาใช้ต่อได้ (ไม่ผูก Vuetify): `src/lib/village/*`, `lib/receipt.ts`, `lib/imageShare.ts`, `lib/imageMontage.ts`, `lib/realtime.ts`, `lib/token.ts`, interceptor ใน `lib/api.ts`, ไอคอนขวดใน `plugins/waterBottleIcons.ts`
- ข้อความ UI ภาษาไทย ตัวหนังสือน้อย ปุ่มใหญ่ (≥44px) พื้นทึบ ไม่มีแอนิเมชันหนัก (ห้าม `backdrop-filter`)

## โครงสร้าง v2 (P1–P4)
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
  lib/farm.ts          — ชนิดปู/เพศ/เกรด · รหัสกล่อง · boxLabel (หน้า/หลัง) · daysInFarm (นับจากวันรับล็อต) · isCheckDue (รอบจาก grid.checkEveryDays) · สีเคเบิ้ลไทล์
  lib/checkDraft.ts    — ร่างการเช็ค 1 รอบ + checkProblem (มีรูปต้องมี %) — ใช้ร่วม เช็ควันนี้ / แก้รอบนี้ / รับปูเข้า
  lib/photoViewer.ts + components/PhotoViewer.vue — ตัวดูรูปกลาง (mount ใน App.vue) openPhotos(items, index)
  lib/image.ts         — ย่อรูปก่อนอัป (1600px JPEG) · lib/eggAi.ts — สถานะ AI (cache)
  components/SelectOrCreate.vue — เลือกคู่ค้า + "เพิ่มใหม่" ในช่อง (ข้อ 4.14.5) ใช้ซ้ำได้ทุกที่
  components/farm/     — CrabGrid (ผังกล่อง 1 ด้าน · compact สำหรับรับปู) · CrabDialog (ป๊อปอัปปู) · CheckFields (ช่องเช็ค + AI)
                         · CrabQuickForm · IntakeDialog (รับปูเข้า 3 ขั้น) · AddCrabDialog · LotsDialog · SystemDialog + LayoutIcon
                         · SystemSwitcher (แถบบน) · WeightInput (สลับ ขีด/กรัม ในช่อง) · PhotoPicker

  # P3 แจ้งเตือน
  api/mock/reminders.ts — แจ้งเตือนของ demo (กติกาเดียวกับ backend services/reminders/*) · มีงานด่วนเลยกำหนด → ผู้ชมเห็นป๊อปอัปทันที
                          อ่านข้อมูลฟาร์มผ่าน farmDb/lastOf ของ mock/farm.ts · ส่งรอบเช็คปูให้ผังกล่องผ่าน setCheckDaysProvider (กัน import วน)
  lib/schedule.ts      — คำนวณรอบ (สำเนา backend services/reminders/schedule.ts — แก้คู่กัน) · ymd/parseYmd ของวันไทย
  lib/reminders.ts     — ความสำคัญ/ชิปวัน-เวลา/แบบสำเร็จรูป · repeatLabel · dueLabel · kindAction (ปุ่ม "ทำเลย" ไปหน้าไหน)
  lib/sound.ts         — เสียงติ๊ด 2 จังหวะ (Web Audio ไม่ต้องมีไฟล์) · ปลดล็อกตอนแตะจอครั้งแรก · ปิดได้ที่ uiPrefs.sound
  stores/reminders.ts  — งานวันนี้ + ป๊อปอัปด่วน (เช็คตอนเปลี่ยนหน้า + ทุก 1 นาที · เด้งซ้ำเมื่อครบ 1 ชม. · จำเวลาใน localStorage)
  views/RemindersView.vue — 3 แท็บ วันนี้ (รวมทุกระบบ) / ปฏิทิน / ตั้งค่าเตือน (ระบบที่เลือกบนแถบบน)
  components/reminders/ — TaskCard (การ์ดงาน ปุ่มใหญ่ปุ่มเดียว) · RuleSheet (ตั้งค่า 1 เรื่อง ชิปล้วน + ประวัติจุดสี)
                          · ReminderCalendar (เขียนเอง ไม่ใช้ FullCalendar) · UrgentPopup (mount ใน AppLayout · ปิดถาวรไม่ได้)

  # P4 อาหารปู
  api/mock/feed.ts     — อาหารของ demo (กติกาเดียวกับ backend services/feed/*) · แผนทุกวัน 08:00 สลับปลา/หอย + ประวัติ 6 วัน + เมื่อวานระบบปิดให้ + หอยใกล้หมด
  api/http/realtime.ts — WebSocket "เคาะ" feeding.changed + polling 20 วิ สำรอง · 4401 = refreshAccessToken แล้วต่อใหม่ · demo = ไม่มี (subscribe คืน no-op)
  lib/feedCycle.ts     — วงรอบ + อาหารของวัน (สำเนา backend lib/feedingCycle.ts + dayPlan) · lib/feed.ts — ผลการกิน/วงรอบ/ชิ้น/speakCode ("A12" → "เอ 12")
  lib/speech.ts        — Web Speech th-TH (หาเสียงไทย · speak คืน Promise) + Wake Lock (ขอใหม่เมื่อกลับมาที่แอป)
  stores/feeding.ts    — รอบของระบบที่เลือก · แตะ = เปลี่ยนบนจอทันที + คิวคำขอตามลำดับ · ระหว่างคิวไม่หมดไม่โหลดทับ (ไม่งั้นผลที่แตะเด้งกลับ)
  views/FeedView.vue   — แผน + 14 วัน (แตะวันเปลี่ยนอาหาร/ไม่ให้) · สต็อก "พออีก N รอบ" · รอบที่ผ่านมา (แตะแก้ย้อนหลัง)
  components/feed/     — FeedingBar (แถบบนหน้ากล่องปู ปุ่มหลักทีละปุ่มตามช่วงรอบ + การ์ดลืมปิดรอบ + โหมดแตะกล่อง) · VoiceFeedMode (จอเต็ม)
                          · RoundEditDialog (แก้ผลการกินรายตัว) · PlanDialog · StockDialog (ซื้อ/นับใหม่/ประวัติ/เพิ่มอาหาร)
```
- ⚠️ **กล่องข้อความ ⚠ ต้องแทรกใต้ปุ่ม ไม่ลอยทับ** — ตอนทดสอบเคยลอยทับปุ่มสลับด้านหน้า/หลังจนกดไม่ได้
- ⚠️ **overlay ซ้อน Dialog ต้องดัก Esc ที่ `window` capture phase แล้ว `stopPropagation`** — Dialog ของ PrimeVue ดัก Esc ที่ document ก่อน (เคยกด Esc ปิดรูปแล้วป๊อปอัปปูปิดตาม)
- ⚠️ ฟอร์มที่มีรูป/AI: ปุ่มบันทึกปิดระหว่างอัปรูป และระหว่าง AI ดูรูป (ถ้าผู้ใช้ยังไม่พิมพ์ % เอง) · AI เติม % เฉพาะตอนผู้ใช้ยังไม่พิมพ์ · `aiPct` เก็บเสมอ (BE ใช้แยกรอบที่คนแก้ค่า AI)
- หน้ากล่องปูตอนรอบเปิด: `tapMode` = ดูปู / บันทึกการกิน (แตะ: กินหมด → ไม่กิน → กินน้อย) / แบ่งอาหาร (เลือกกล่อง + ทั้งแถว) · กด "ให้อาหารแล้ว" แล้วเปลี่ยนเป็นบันทึกการกินเอง · ป้ายบนกล่องผ่าน `CrabGrid :feed-marks` (ซ่อน ⚠ ถึงรอบเช็คระหว่างโหมดนี้ — มุมเดียวกัน)
- ⚠️ **เทส Playwright: ข้อความบนปุ่มเลือกโหมด (เช่น "บันทึกการกิน") ซ้ำกับหัวข้อ** → รอด้วย class ของสถานะ (`.fd-feed.is-record`) ไม่ใช่รอข้อความ
- ⚠️ **ปุ่มบนแถบบน (`.layout-topbar-action`) ห้ามใส่ `<span>`** — Sakai ซ่อน span ในปุ่มแถบบน (`display:none` ไว้ทำป้ายในเมนูมือถือ) → ตัวเลขบนกระดิ่งใช้ `<b>`
- ⚠️ **ปุ่มที่แตะแล้วบันทึกทันที (เช่นชิปชั่วโมงส่งอีเมล) ต้องเปลี่ยนค่าบนจอทันทีแล้วบันทึก "ค่าสุดท้าย" ครั้งเดียว** — เจอจริง: บันทึกทุกครั้งที่แตะ แล้วแตะ 2 ปุ่มเร็วๆ ครั้งที่ 2 คิดจากค่าเก่า → ครั้งแรกหาย
- ป๊อปอัปด่วนไม่มีปุ่มปิด/กากบาท/Esc โดยตั้งใจ (`:closable=false :close-on-escape=false`) — ทางออกมีแค่ "ไปทำเลย" / "เตือนอีกครั้งใน 1 ชม." · ออกจากระบบ = ล้างเวลาที่โชว์ล่าสุด (ล็อกอินใหม่เห็นทันที)
- งานจากแจ้งเตือนพาไปหน้าอื่นด้วย query: `/crabs?action=lots&lot=<id>` (กางล็อตนั้น) · เปลี่ยนระบบบนแถบบนให้ตรงกับงานก่อน `router.push`
- `isCheckDue(c, everyDays)` — รอบเช็คมาจาก `grid.checkEveryDays` (แจ้งเตือน "เช็คเนื้อ/ไข่ปู") · null = ปิดอยู่ ไม่ขึ้น ⚠
- หน้าต่างสร้างระบบมีตัวเดียวใน `AppLayout` เปิดผ่าน `farm.openSystemDialog(edit?)` · หน้าแรก "ทำเลย" ส่ง `/crabs?action=system|intake|lots`
- router: `meta.public` / (ไม่มี = ล็อกอินพอ) / `meta.needsAccess` / `meta.admin` — เมนูที่ยังไม่ทำชี้ไป `ComingSoonView` (ฟังก์ชัน `soon()` ใน router) แทนที่ทีละเฟส
- สั่งงาน: `npm run dev` (ตัวจริง ต่อ backend :3000) · `npm run dev:demo` · `npm run build` · `npm run build:demo` (→ `dist-demo/`)
