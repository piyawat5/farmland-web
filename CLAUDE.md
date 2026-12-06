# CLAUDE.md — farmland-web (Frontend) · v2

> อ่านไฟล์นี้ก่อนเริ่มงานทุก session

## 👉 บริบท
- **กำลังรื้อทำใหม่เป็น v2** บน branch `v2` — แผนเต็ม + สถานะเฟสอยู่ที่ backend: [../../Backend/express-farmland/docs/v2-plan.md](../../Backend/express-farmland/docs/v2-plan.md) และ [../../Backend/express-farmland/CLAUDE.md](../../Backend/express-farmland/CLAUDE.md) (อ่านคู่กันเสมอ)
- โค้ด v1 (Vuetify) อยู่ที่ tag `v1-final` · บันทึกเดิมของ v1: [docs/v1-notes.md](./docs/v1-notes.md)
- v2 **ไม่ใช้ Vuetify** → PrimeVue 4 (Aura) + Sakai layout + Tailwind + ฟอนต์ Kanit · ต้นแบบหน้าตา/sidebar: `D:/my-project/Frontend/vue-quest-web` (`src/layout/*`, `src/assets/layout/*`) แต่สีหลัก **teal** และเขียนเป็น **TypeScript**
- build 2 แบบจากโค้ดชุดเดียว: ตัวจริง (`VITE_API_MODE=http`) / demo (`VITE_API_MODE=mock` ข้อมูลฟาร์มตัวอย่างในเครื่อง) — เพิ่ม mock คู่กับทุกฟีเจอร์
- ของ v1 ที่ยกมาใช้ต่อได้ (ไม่ผูก Vuetify — ยกมาครบแล้วใน P9): `src/lib/village/*`, `lib/receipt.ts`, `lib/imageShare.ts`, `lib/imageMontage.ts`, `lib/realtime.ts`, `lib/token.ts`, interceptor ใน `lib/api.ts`, ไอคอนขวดใน `plugins/waterBottleIcons.ts`
- ข้อความ UI ภาษาไทย ตัวหนังสือน้อย ปุ่มใหญ่ (≥44px) พื้นทึบ ไม่มีแอนิเมชันหนัก (ห้าม `backdrop-filter`)

## โครงสร้าง v2 (P1–P9)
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
  lib/feedCycle.ts     — วงรอบ + อาหารของวัน (สำเนา backend lib/feedingCycle.ts + dayPlan) · lib/feed.ts — ผลการกิน/วงรอบ/ชิ้น · พูด: speakCode ("A12" → "เอ สิบสอง") · speakFood ("หอยหนึ่งชิ้น" ติดกัน — เว้นวรรค = เครื่องหยุดจังหวะ) · thaiNumber
  lib/speech.ts        — Web Speech th-TH (เสียงไทยโหลดล่วงหน้า · speak sync ถึง synth.speak คืน Promise<done|blocked|cancelled>) + Wake Lock (ขอใหม่เมื่อกลับมาที่แอป)
  stores/feeding.ts    — รอบของระบบที่เลือก · แตะ = เปลี่ยนบนจอทันที + คิวคำขอตามลำดับ · ระหว่างคิวไม่หมดไม่โหลดทับ (ไม่งั้นผลที่แตะเด้งกลับ)
  views/FeedView.vue   — แผน + 14 วัน (แตะวันเปลี่ยนอาหาร/ไม่ให้) · สต็อก "พออีก N รอบ" · รอบที่ผ่านมา (แตะแก้ย้อนหลัง)
  components/feed/     — FeedingBar (แถบบนหน้ากล่องปู ปุ่มหลักทีละปุ่มตามช่วงรอบ + การ์ดลืมปิดรอบ + โหมดแตะกล่อง) · VoiceFeedMode (จอเต็ม)
                          · RoundEditDialog (แก้ผลการกินรายตัว) · PlanDialog · StockDialog (ซื้อ/นับใหม่/ประวัติ/เพิ่มอาหาร)

  # P5 น้ำ
  api/mock/water.ts    — น้ำของ demo (กติกาเดียวกับ backend services/water/*) · วัดเป็น "หยด" (ตัวเลขจริงของฟาร์มเจ้าของ) ย้อนหลัง 6 ครั้ง
                          ครั้งล่าสุด 5 วันก่อน Mg ต่ำ → ต้องใส่แมกนีเซียม · K ไม่ได้วัดครั้งล่าสุด (ค่าเดิม) · บันทึกแล้วเรียก waterTested ของ mock/reminders
  lib/water.ts         — ส่วนบน = กติกา (สำเนา backend lib/water.ts: statusOf · doseFor · roundDose · adviceLabel) · ส่วนล่าง = ชื่อสั้น/ข้อความ/สีขวด
  views/WaterView.vue  — ตอนนี้ (✓ ปกติทุกค่า / คำแนะนำ + ใส่แล้ว ✓) · แท็บ ค่าที่วัด (การ์ด + กราฟเล็ก) / ประวัติ (การ์ดรายวัน ชิปเขียว/แดง แตะแก้/ลบ)
                          · ?action=record|targets (จากแจ้งเตือน "วัดค่าน้ำ" / หน้าแรก)
  components/water/    — RecordDialog (ช่องใหญ่ทีละค่า → หน้าผล · ใช้แก้ผลเก่าด้วย) · AdviceList · ParamSheet (เกณฑ์ + กฎเป็นประโยคเดียว + กราฟ)
                          · TargetsDialog (ตั้งเกณฑ์ทีเดียวทุกค่า) · WaterStatusBar (แถบบนหน้ากล่องปู) · WaterBottle (ขวด SVG จาก v1) · Sparkline (เขียนเอง)

  # P6 ขาย & บัญชี
  api/mock/sales.ts    — ขาย + บัญชีของ demo (กติกาเดียวกับ backend services/sales/*) · ล็อตเก่า 12 ตัวขายหมดแล้ว 2 ใบ (กำไร ✓) · ใบจองคุณสมชาย 2 ตัว
                          · ตัวช่วยค่าไฟตั้งไว้เดือนก่อน · รายการลงเอง 4 รายการ · แก้สถานะปูผ่าน farmMut + setSaleProvider ของ mock/farm.ts (กัน import วน)
                          · อ่านการซื้ออาหารผ่าน feedBuys() ของ mock/feed.ts
  lib/profit.ts        — สำเนา backend lib/profit.ts (หมวด→กลุ่ม · เดือน · shareCosts กำไรรายล็อต · electricMonthly) — แก้คู่กัน
  lib/sale.ts          — SaleLine · priceOf (น้ำหนัก × ราคา/กก. ปัดบาท) · repriceLines (ไม่ทับตัวที่แก้เอง) · ชิปกรอง · autoPick ("ช่วยเลือกให้": % สูงสุด แล้วอยู่ในฟาร์มนานสุด) · holdTag "🔖 สมชาย"
  lib/ledger.ts        — หมวด (ไอคอน/สี/คำง่าย) · summarize · monthLabel/monthRange · DEVICE_PRESETS (วัตต์เฉลี่ย) · exportLedgerExcel (import('xlsx') ตอนกด — แยก chunk 425 KB)
  lib/receipt.ts       — ใบเสร็จ/ใบจองเป็นรูป PNG 1080px **วาด canvas เอง** (รูปปูทุกตัว + น้ำหนัก + % + ราคา) · lib/share.ts — แชร์ไฟล์ / คัดลอกรูป / ดาวน์โหลด
  components/sale/     — SellBar (โหมดขายบนผัง: ชิปกรอง · ช่วยเลือกให้ · เลือกทุกตัวที่ตรง) · SaleDialog (ลูกค้า + ราคา/กก. + รายตัว + ⚠ ใส่ราคาล็อตตรงนั้น
                          → จองไว้ก่อน/ขายแล้ว → ใบเสร็จ · เปิดใบเดิม = หน้าใบเสร็จ + ขายแล้ว/แก้ไข/ยกเลิก · "เลือกปูบนผังใหม่" ให้ใบจอง)
  components/ledger/   — EntryDialog (ลงเอง ปุ่มใหญ่ตามหมวด) · ElectricDialog (ตัวช่วยค่าไฟ)
  views/LedgerView.vue — เดือน ‹ › · แท็บ รายเดือน (กำไร + แยกหมวด + รายการรายวัน แตะไปต้นทาง) / กำไรรายล็อต / การขาย (ใบจอง + ใบในเดือน) · Excel (เดือน/ปี/เลือกวัน)
                          · ?tab=lots|sales · ?action=electric

  # P7 หน้าแรก · วิเคราะห์อาหาร · ประวัติปู
  lib/home.ts          — การ์ดทั้งหมด (HOME_CARDS) + แบบสำเร็จรูป 3 แบบ (เน้นงานวันนี้ / การขายและเงิน / การเลี้ยง) · จำใน uiPrefs.home
                          { cards (ลำดับ = บนจอ · ไม่มี = ซ่อน), readyPct, weather } · การ์ดใหม่ (P8 ประกาศ) = เพิ่มที่นี่ + ใน HomeView CARD
  views/HomeView.vue   — วนการ์ดตาม uiPrefs · ช่องที่การ์ดซ่อนตัวเอง (v-if เป็นเท็จ) ใช้ `.fd-home-slot:empty { display:none }` · จอ ≥1200px = 2 คอลัมน์
  components/home/     — HomeCard (โครงการ์ด) · StartCard · TasksCard · WaterCard (ทุกระบบ) · FeedStockCard · ReadyCard / CheckDueCard (ผังของระบบที่เลือก
                          ผ่าน useHomeGrid — 2 การ์ดโหลดผังครั้งเดียว) · ProfitCard (summarize ตัวเดียวกับหน้าบัญชี) · LotCostCard · AnalysisCard + AnalysisDialog
                          · WeatherCard (Open-Meteo + ค้นชื่อ/GPS) · MenuCard · HomeLayoutDialog (แก้ในหน้าต่าง บันทึกครั้งเดียวตอนปิด)
  lib/feedAnalysis.ts  — สำเนา backend lib/feedAnalysis.ts (pure) — แก้คู่กัน · lib/analysisText.ts — ผล → ประโยคไทย ("ปูที่กินหอยเป็นหลัก ไข่ขึ้นเร็วกว่า ~2%")
  lib/weather.ts       — Open-Meteo forecast + geocoding (ฟรี ไม่ต้อง key) · จำผล 30 นาทีใน sessionStorage · weatherHint (ร้อน ≥35° / ฝน ≥80%)
  views/HistoryView.vue — 2 แท็บ ของระบบที่เลือก: components/history/CompareTab (ก่อน-หลัง: รอบก่อน|ตอนรับเข้า · % ขึ้นมากสุด · แตะรูป = ตัวดูรูป 2 รูป)
                          · AllCrabsTab (Paginator 15/30/50 จำใน localStorage · ชิปสถานะมีตัวเลข · ค้นชื่อ/กล่อง · ปูที่ลบแล้วเปิดได้แค่รูป) · ?tab=all
  demo: mock/feed.ts สร้างประวัติให้อาหารย้อนหลัง 2 เดือน (แถว A หอย · B,D ปลา · C สลับ) ใช้เฉพาะ analysis · mock/farm.ts มีปูที่ลบแล้ว 1 ตัว (C7) ให้ประวัติปูมีแถว "ลบแล้ว"

  # P8 ชุมชน & สอน
  api/mock/community.ts — ไอเดีย 6 เรื่อง (ครบทุกสถานะ + ของผู้ชม 1) · เรื่องที่แจ้ง 2 (ขอข้อมูลเพิ่ม ยังไม่อ่าน → ⚠ / แก้แล้ว)
                          · ประกาศต้องรู้ "ยินดีต้อนรับสู่เดโม" (เด้งตอนเข้าเดโม) + ทั่วไป 2 · ไม่มีลิงก์คลิป · ⚠️ ข้อมูลจากหน้าเว็บต้อง `plain()` ก่อนเก็บ
  lib/community.ts     — ป้ายสถานะไอเดีย/เรื่องที่แจ้ง (คำ+ไอคอน+สี) · deviceInfo/deviceLabel ("Android · Chrome · จอ 412×915") · openBugReport() หน้าต่างแจ้งปัญหาตัวกลาง
  stores/news.ts       — ประกาศ: mustRead (ป๊อปอัปเก่าสุดก่อน) · general (การ์ดหน้าแรก) · ack = หายจากจอทันที · settled = โหลดครั้งแรกจบแล้ว
  components/community/ — MustReadPopup (ไม่มีกากบาท/Esc · ทางออกเดียว "รับทราบ") · BugReportDialog (ตัวเดียวใน AppLayout · แนบหน้า+เครื่องให้เอง)
                          · BugThread (เธรด ใช้ทั้งผู้ใช้และหลังบ้าน `side`) · BugDialog · IdeasTab · BugsTab · IdeaDialog · PhotoStrip (รูปแนบ ≤3 kind=bug)
  views/CommunityView.vue — 2 แท็บ ไอเดีย / แจ้งปัญหา (?tab=bugs · ?bug=<id> เปิดเรื่องนั้น) · ⚠ bug_reply ที่แท็บ
  lib/tours.ts         — เรื่องสอน 8 เรื่อง + ขั้น (`el` = selector `data-tour` / `data-attention` · array = ลองตัวแรกที่เห็นบนจอ · `missing` = ข้อความตอนหาปุ่มไม่เจอ)
                          · ⚠️ key ของเรื่อง = key ลิงก์คลิปในหลังบ้าน (เปลี่ยน key = ลิงก์หลุด)
  lib/tour.ts + components/TourOverlay.vue — สอนทีละขั้น: ไปหน้านั้น → รอปุ่ม ≤3 วิ → เจาะรูด้วย box-shadow (ไม่มี backdrop-filter) · หาไม่เจอ = การ์ดกลางจอ
                          · ฉากมืด+กรอบรับคลิกเอง (กดทะลุไม่ได้) · Esc = ข้าม (ดัก capture ของ window) · ดูจบ = uiPrefs.tours[key]
  views/LearnView.vue  — การ์ดทีละเรื่อง ▶ สอนทีละขั้น + 🎬 ดูคลิป (เฉพาะเรื่องที่มีลิงก์) + ✓ ดูแล้ว
  components/home/NewsCard.vue — การ์ด `news` (ประกาศทั่วไป · ✕ = ack · ไม่มี = ซ่อนตัวเอง) · lib/home.ts `known` + AUTO_ON: การ์ดใหม่เปิดให้คนที่จัดหน้าแรกไว้ก่อนมีการ์ดนั้น (ปิดเองแล้วไม่กลับมา)
  views/admin/         — AdminBugsView (ยังไม่อ่านขึ้นก่อน · ตอบ + สถานะทีเดียว · ข้อความสำเร็จรูป) · AdminIdeasView (สถานะ + ตอบ + แถบกำลังพัฒนา)
                          · AdminNewsView (ต้องรู้/ทั่วไป · ตั้งเวลา · นับคนรับทราบ · ให้เห็นอีกรอบ) · AdminLearnView (ลิงก์คลิปต่อเรื่อง) · เมนูหลังบ้านมีตัวเลขแดง unreadBugs/pendingIdeas

  # P9 หมู่บ้านฟาร์ม (ย้ายจาก v1 Phase 23)
  lib/village/         — catalog (ของตกแต่ง 205 ชิ้น SVG string) · avatarParts · mounts (16) · pets (16 + บอทเดินตาม) · walk (rAF + คีย์บอร์ด/D-pad)
                          ยกจาก v1 แทบไม่แก้ · world.ts เขียนใหม่ใช้ side/row/col ของกล่อง v2 (ด้านหน้าก่อน เว้นทางเดิน แล้วด้านหลัง + ป้าย)
                          · letters.ts (สติกเกอร์อารมณ์จดหมาย)
  api/http/realtime.ts — WebSocket เส้นเดียว: ห้องรอบให้อาหาร (P4) + ห้องหมู่บ้าน `joinVillage()` (enter/move/emote/leave · onLive = ต่อติดไหม) + `onVillageInbox`
                          · ต่อสายเฉพาะตอนมีคนฟัง · hello รอบที่ 2+ = ต่อกลับ → ส่ง `village.reconnected` ให้หน้าโหลดใหม่
  api/mock/village.ts  — เพื่อนบ้าน 4 ฟาร์ม (ลุงสมปองเปิดให้ทุกคน · แม่ค้าปูนิ่มอนุญาตแล้ว · น้องเมย์ขอแล้วอนุญาตเองใน 2.5 วิ · พี่ต้นขอเข้าฟาร์มเรา)
                          · ฟาร์มเราใช้ผังจริงจาก mock/farm · ฝากจดหมายฟาร์มคนอื่น = ตอบเองใน 5 วิ · live จำลองเพื่อนบ้าน 1 คนเดินตามผังจริง (ไม่ทะลุกล่อง)
  stores/village.ts    — mine (`/village/me`) · joined · myAvatar (ไม่เคยตั้ง = สุ่มตาม id) · ล้างตอนออกจากระบบ
  views/VillageView.vue — เข้าร่วม (การ์ดอธิบายว่าคนอื่นเห็นอะไร) · คำขอเข้าชม (⚠ village-requests) · จดหมาย/คำตอบใหม่ (⚠ village-mail) · สมุดรายชื่อ · คนที่อนุญาต · ออกจากหมู่บ้าน
  views/VillageFarmView.vue — /village/farm/:id · แถบบน (ชิปเห็นกันสด · ขี่/ลง · จดหมาย · ตกแต่ง/บันทึก & ออก · เมนู ⋮) · สวิตช์เปิดให้ทุกคน (เจ้าของ)
  components/village/  — FarmCanvas (โลก DOM+SVG ไม่ใช่ canvas — ทัวร์/คลิกใช้ได้) · DecorPalette (แผงลอย ไม่มีฉากมืด) · AvatarEditor · LetterDialog
                          · FarmBoxDialog (ดูปูในกล่อง อ่านอย่างเดียว · เจ้าของมีปุ่มไปหน้ากล่องปู) · FarmBookDialog (สมุดฟาร์ม = ค่าน้ำ 10 ครั้ง) · DPad · FarmAvatar
  lib/demo.ts          — `VITE_APP_URL` (เฉพาะ build เดโม) → ปุ่ม "สมัครใช้กับฟาร์มของคุณ" ในเมนู + ลิงก์ในป๊อปอัปต้อนรับ · ไม่ตั้ง = ไม่โชว์ · ตั้งไว้ใน `.env.demo` แล้ว = `https://farmland2.family-sivarom.com`
  ⚠️ โดเมนถาวรของ v2 (2026-11-28 ไม่ย้ายไปโดเมนเดิม): หน้าเว็บ `farmland2.family-sivarom.com` · API `api-farmland2.family-sivarom.com` (อยู่ใน `.env.production` แล้ว · ลบ `.env.production.local` ทิ้ง) → `npm run build` / `npm run build:demo` เฉยๆ ได้เลย ไม่ต้องใส่ env ตอน build
```
- **R1 ปรับตามผลทดสอบ (2026-11-17)** — รายละเอียด/เหตุผลอยู่ใน CLAUDE.md ของ backend หัวข้อ R1
  - ⚠️ **ห้าม `<label>` ครอบคอมโพเนนต์ที่มีปุ่มข้างใน (เช่น SelectOrCreate)** — แตะตรงที่ไม่ใช่ปุ่ม/ช่องพิมพ์ เบราว์เซอร์ส่งคลิกต่อให้ "ปุ่มแรกใน label" (เจอจริง: แตะช่องเลือกคนขาย แต่หน้าต่าง "เพิ่มคนขายใหม่" เด้งทับ ผู้ใช้เลยเพิ่มคนเดิมซ้ำ) → ใช้ `<div>`
  - ⚠️ **InputNumber ของ PrimeVue ตั้ง `inputmode="numeric"` เองเมื่อ minFractionDigits = 0 → แป้น iPhone ไม่มีจุด** → แก้ทั้งแอปที่ `main.ts` `pt.inputnumber.pcInputText.root` (ช่องที่ตั้ง `:max-fraction-digits="0"` = numeric · นอกนั้น decimal) · ช่องจำนวนเต็มใหม่ให้ใส่ `:max-fraction-digits="0"`
  - ⚠️ **ทุกฟังก์ชันส่งข้อมูลเช็ค `if (saving.value) return` ก่อน await** (`:loading` อย่างเดียวกดซ้ำทัน) · `api/http/index.ts` `once()` = คำขอ POST/PUT/PATCH ที่เหมือนกันระหว่างรอใช้คำตอบเดิม (คำขอแนบไฟล์ไม่ผ่าน → ต้องกันที่ปุ่ม)
  - ป้าย ⚠: `AttentionMark` กรองด้วย `systemIds` ตามระบบที่เลือก (`any-system` = ไม่กรอง ใช้ในหน้าแรก) และ `:item` กับ `itemIds` · แถบบน (SystemSwitcher) ขึ้น ⚠ ข้างระบบที่ยังค้าง · รายการเริ่มต้นใช้งานมีขั้น "วัดค่าน้ำครั้งแรก" และกด "ทำเลย" = สลับไประบบที่ค้างก่อน
  - รหัสกล่อง: `lib/farm.ts` `sideBoxCode` (ด้านหลังต่อตัวอักษร) · `boxLabel` = รหัสเฉยๆ · `rowOfCode`/`rowRange` · CrabGrid เอาตัวอักษรแถวจากรหัสจริง (ไม่ใช่ `rowLetter(index)`) · ตัวอักษรแถว sticky ซ้าย · ปุ่มลูกศร + "ปัดซ้ายดูกล่องเพิ่ม" (ขึ้นจนกว่าจะเคยเลื่อน 1 ครั้ง · `farmland.v2.gridScrolled`) · หน้ากล่องปูปุ่มด้าน "ด้านหน้า A-D / ด้านหลัง E-H" สีต่างกัน (หลัง = ม่วง) · ⚠️ ต้องเป็น `SelectButton` เล็ก (ผู้ใช้ 2026-11-18: แบบการ์ดใหญ่ 2 ปุ่ม + แถบ "กำลังดู" เกะกะ) → ตัวเลขจำนวนปูเป็นป้ายเล็กในปุ่ม + ข้อความ "มองจากฝั่ง…" บรรทัดเดียว
  - ขาย: กล่องที่มีปู > 1 ตัว แตะ = Popover เลือกทีละตัว (`CrabGrid` emit `pick(box, el)`) · ป้าย "เลือก 1/2"
  - เสียงนำทาง: เปิดด้วย `voiceMode.value.start(kind)` ตรงๆ ในฟังก์ชันที่รับการแตะ (ไม่ใช่ v-model + watch) → ประโยคแรก**จริง**พูดในจังหวะแตะ · ไม่พูด "ด้านหน้า/หลัง" · ค่าเริ่มต้น 0.85 / 3 วิ (คีย์ `voicePrefs2`)
  - ⚠️ **iPhone เงียบทั้งรอบ ต้องแตะ "ถัดไป" ถึงมีเสียง** (ผู้ใช้แจ้ง 2 รอบ · แก้รอบ 2 = 2026-11-18): `primeSpeech()` ของ R1 พูด ' ' เสียง 0 แล้วโดน cancel ในไม่กี่ ms = เครื่องไม่นับ → ลบทิ้งแล้ว · `speak()` ใน `lib/speech.ts` เป็น sync จนถึง `synth.speak()` (ไม่มี await/รอ 80ms คั่นหลัง cancel) + โหลดเสียงไทยล่วงหน้าตอน import · คืน `'done' | 'blocked' | 'cancelled'` (Chrome = error `not-allowed` · Safari = ทิ้งเงียบ ไม่มี event → watchdog 1.5 วิ ลองซ้ำ 1 ครั้ง) · ได้ `blocked` ตอนเปลี่ยนกล่องตามเวลา = **หยุดเดิน** + แถบ "แตะจอทีละกล่องแทน" + ปุ่ม "ฟังกล่องนี้" (ห้ามเดินต่อเงียบๆ) · ⚙ โชว์ "เสียงที่ใช้" + "พูดเองตอนเปลี่ยนกล่อง: ได้ ✓ / เครื่องไม่ยอม" ไว้ถามผู้ใช้ · เทสจำลองด้วยการห่อ `speechSynthesis.speak` ให้ทิ้งเมื่อ `!navigator.userActivation.isActive` (เครื่องนี้มีเสียงไทย Microsoft Pattara · headless Chrome พูดได้ ยิง start/end จริง)
  - `ComboSelect` = Select แบบพิมพ์เองได้ที่แตะช่องแล้วรายการเด้ง (ใช้แทน `<Select editable>` ทุกที่) · placeholder จางกว่าเดิม (preset.ts + ตัวบางใน _core.scss) ไม่แดงตอนช่องผิด
  - ปฏิทินแจ้งเตือน: กล่องลอยชี้ออกจากวันที่ ด้านบน (ชนแถบบน = ด้านล่าง) · มือถือแตะ / คอมชี้เมาส์ · เลื่อนในตัวกล่องชั้นใน (ไม่งั้นหางลูกศรโดนตัด)
  - สต็อกอาหาร: ซื้อ/นับ "เป็นกิโล" (`guessPiecesPerKg` · จำวิธีที่เลือกต่ออาหาร `feedBuyBy`) · ปุ่ม ✏️ แก้/ลบอาหาร · แผน: วันเริ่ม ตามเดิม/เมื่อวาน/วันนี้/พรุ่งนี้/เลือกวัน (ย้อนได้ 60 วัน)
  - ห้ามใช้ "—" / "–" ในข้อความที่ผู้ใช้เห็น (ช่วงตัวเลขใช้ "-")
  - เทส Playwright: เดโมเริ่มที่หน้า login ต้องกด "เข้าดูเดโม" · เปิดหน้าต่างของ store ด้วย `$pinia._s.get('farm').openSystemDialog()` (push `?action=` ซ้ำหน้าเดิมไม่ทำงาน) · Esc ตอนรายการ Select เปิดอยู่ = ปิด Dialog ทั้งอัน
- ⚠️ **token ร่วมกันทุกแท็บ (localStorage) + refresh token ใช้ได้ครั้งเดียว** (แก้ 2026-11-22 · ผู้ใช้เจอ 401 "เซสชันหมดอายุหรือไม่ถูกต้อง" นานๆ ที ตอนอัปรูป/เปลี่ยนเมนู) — เทสจริง: 2 แท็บ refresh พร้อมกัน → แท็บที่ช้ากว่าโดน 401 ถูกเตะไปหน้า login · `api/http/client.ts` ตอนนี้:
  - **ขอ token ใหม่ก่อนหมดอายุ** (request interceptor · `tokenStore.dueForRefresh` = อายุ exp−iat นับจากนาฬิกาเครื่องตอนได้ token ลบ 1 นาที) → ใช้งานปกติไม่เห็น 401 ใน DevTools แล้ว · session เก่าที่ไม่มีค่านี้ = พึ่ง 401 ตามเดิม
  - `refreshAccessToken(stale)` ต้องส่ง token ที่โดน 401 มาด้วย: ในเครื่องเป็นตัวอื่นแล้ว = มีคนขอให้แล้ว ไม่ยิงซ้ำ · ขอจริงในคิว **Web Locks** `farmland.v2.refresh` (ทีละแท็บ · ได้คิวแล้วเช็คซ้ำ) · single-flight ในแท็บล้างตอน promise จบ
  - refresh ล้มเพราะเน็ต/5xx = `offline` **ไม่เตะออก** (เดิมพลาดอะไรก็ล้าง token) · เตะออกเฉพาะ server ตอบ 400/401 และ refresh token ในเครื่องยังเป็นตัวเดิม · backend ผ่อนผันตัวที่เพิ่งหมุนอีก 60 วิ
- **ทดลองใช้ฟรี (2026-11-28)** — รายละเอียดใน CLAUDE.md ของ backend หัวข้อ Log · `SubscriptionView`: `selectedPlanId` เป็น `number | 'trial'` · การ์ดแรก "ทดลองใช้ ฟรี" (เฉพาะ `billing.trial.available` และไม่ใช่เดโม) เลือกไว้ให้ → ขั้น 2 = ปุ่ม `startTrial` อย่างเดียว (ไม่มี QR/สลิป) → `auth.fetchMe()` แล้วพาไป `/` · ข้อความสถานะ/`SubscriptionBanner`/`AccessTag` แยกกรณี `access.trial` · ตั้งค่าร้านมีช่อง `trialDays` (0 = ปิด)
- **2026-12-06 (L3 · แผน backend `docs/beginner-plan.md` ข้อ 6 + 8)** · ทุกอย่างอยู่หลังสวิตช์ `tips` (`FeatureKey` ใหม่ · ปิด = หน้าตาเหมือนเดิมทุกจุด · เดโมเปิดให้) · **เนื้อหา** `src/content/tips.ts`: `TIP_CARDS` (การ์ด `new-system` 🧫 / `new-lot` 🦀 · ข้อความรับ `Tip` ไปใส่ตัวเลข) · `DEATH_STEPS` 5 ข้อ (มี `short` ใช้ตอนย่อ · ข้อ 2 `water` = ปุ่มบันทึกค่าน้ำ) · `CAUSES` 6 ข้อ + `rankCauses(facts)` (ข้อที่ข้อมูลฟาร์มชี้มาก่อน พร้อมเหตุผล `why` · เกณฑ์ตัวเลขอยู่ backend `rules.ts` หน้าเว็บอ่านแค่ `flags`) · **store** `stores/tips.ts` (`load` กันคำตอบเก่าทับด้วยเลขลำดับ · `cardsFor(systemId)` · `dismiss` = `uiPrefs.tips[id] = วันที่` · `openDeath/closeDeath` · ปิดป๊อปอัปครั้งแรก = จด `uiPrefs.tips["crab-death"]` → ครั้งต่อไปย่อ · `clear` ตอนออกจากระบบ) · **การ์ด** `components/learn/TipCards.vue` ใต้การ์ดหัวของ `CrabsView` (เฉพาะระบบที่เลือก · "อ่านต่อ" เฉพาะบทความที่เปิดได้ · "รู้แล้ว ซ่อน") · `CrabsView` โหลด `/tips` ใหม่เมื่อจำนวนระบบ/ปูเปลี่ยน · **ป๊อปอัปปูตาย** `components/learn/DeathPopup.vue` (mount ใน `AppLayout`) · `CrabDialog` กด "ใช่ ปูตาย" สำเร็จ → `tips.openDeath(id)` → `GET /crabs/:id/death-facts` · ครั้งแรกเต็ม (ขั้นตอน 5 ข้อ + สาเหตุครบ) · ต่อไปย่อ (ขั้นตอนบรรทัดเดียว + สาเหตุที่ตรงสูงสุด 3 ข้อ + "ดูสาเหตุอื่นอีก N ข้อ") · ตายพร้อมกัน = กล่องแดงบนสุด + ปุ่ม "บันทึกค่าน้ำตอนนี้" (เปลี่ยนระบบให้ถ้าไม่ใช่ระบบที่เลือก → `water?action=record`) · `full` จับตอนเปิด (ปิดแล้วค่า "เคยเห็น" เปลี่ยน เนื้อหาห้ามเปลี่ยนระหว่างปิด) · **คิวป๊อปอัป**: ป๊อปอัปปูตายเปิดอยู่ = `reminders.checkPopup` ไม่เปิดงานด่วน + `MustReadPopup` รอ · **ลิงก์ของที่ต้องมี** ใน `SystemDialog` ขั้นเลือกแบบ (สร้างใหม่เท่านั้น · สวิตช์ `tips` + อ่านบทความ `gear-test-kits` ได้) → ปิดหน้าต่าง + `learn?tab=gear` · **บทความร่าง `crab-death`** ใน `content/learn/farm.ts` (ก่อน `feeding` · ยังไม่ใส่ใน mock `PUBLISHED` จนผู้ใช้อ่านทวน) · mock `api/mock/tips.ts` สำเนากติกา (`TIP_RULES`) · ระบบตัวอย่างเดโมนับเป็นอายุ 90 วัน + ล็อตเก่า = **เดโมไม่มีการ์ด** (ป๊อปอัปปูตายมี) · เทส: เดโม Chrome 44 ข้อ + ตัวจริง Chrome+backend 37 ข้อ (แอดมินเห็นของใหม่ · ลูกค้าเหมือนเดิม · มือถือ 360 + คอม) ไม่มี console error · ⚠️ vite dev ครั้งแรกหลังเพิ่ม dependency ใหม่ "optimized dependencies changed. reloading" กลางเทส = `Failed to fetch dynamically imported module` → รันซ้ำผ่าน (ไม่ใช่บั๊ก)
- **2026-12-05 (L2 · แผน backend `docs/beginner-plan.md`)** · **สวิตช์ของใหม่**: `me.features` (`FeatureKey` = `water_v2` · `egg_compare`) · `auth.has(key)` · หลังบ้าน "ตั้งค่าร้าน" มีแผง "ของใหม่" (ปิด / แอดมินเท่านั้น / ทุกคน · กดแล้ว `fetchMe` ของตัวเองเปลี่ยนทันที) · **เดโมเปิดของใหม่ทุกอย่าง** (`api/mock/index.ts` me.features · mock น้ำ `V2 = true` เกณฑ์แบบใหม่ 9 ค่า) · **ค่าน้ำแบบใหม่ตัดสินด้วย `WaterState.v2`** (ค่าที่ backend คิดจริง ไม่ใช่ me.features) · `lib/water.ts` สำเนา backend: `ammoniaFactor` · `assess` · `ZONE` + แสดงผล `ZONE_TEXT/COLOR/SEVERITY` · `WATCH_TEXT` · `DANGER_STEPS` · `CARD_SWATCHES` (สีจากรูปการ์ด MONITOR ที่ผู้ใช้ส่ง) · `swatchesFor` · `ammoniaNote` · `fmtAdj` · `targetHint(v2)` (แทน `TARGET_HINT`) · `RecordDialog`: แถบสีใต้ pH/แอมโมเนีย/ไนไตรท์ (แตะ = ใส่ตัวเลข · ขีดสีใต้ช่อง = โซนของค่านั้นคิดตาม pH ที่กรอก) · ป้ายโซนสด · คำแนะนำครั้งแรก (`uiPrefs.waterStripTip`) · แตะ "เกณฑ์ ✏️" = แก้ตรงนั้น (`updateParam`) · หน้าผล `ZoneNotes` (กล่องแดงอันตราย + เฝ้าดู) **เลื่อนขึ้นบนสุดหลังบันทึก** (เจอจริง: ค้างตำแหน่งเลื่อนของฟอร์ม มองไม่เห็นกล่องแดง) · `AdviceList`: แอมโมเนียบอก "เทียบที่ pH 8.0" + กรอบแดง + "ปรับเกณฑ์ของฉัน" · `WaterView`: `ZoneNotes` ใน "ตอนนี้" · ป้ายโซนบนการ์ด · ชิปประวัติใช้ `assess` · `ParamSheet` อธิบายแอมโมเนียตาม pH · **เทียบรูปไข่** `components/farm/EggCompare.vue` (ลิงก์ "📷 เทียบรูป" ใน `CheckFields` เฉพาะปูไข่ + `egg_compare` · แตะรูป = ใส่ % · 🔍 = ตัวดูรูปกลาง) · `lib/learn.ts canReadArticle` (ลิงก์บทความเฉพาะที่คนนั้นเปิดได้) · `TEST_KITS` + เทอร์โมมิเตอร์ · เทส: เดโม Chrome 58 ข้อ + ตัวจริง Chrome+backend 38 ข้อ (มือถือ 360 + คอม) ไม่มี console error · ⚠️ **repo นี้ไม่มี config ของ prettier — ห้ามรัน `prettier --write`** (ค่าเริ่มต้นใส่ `;` + `"` + ตัดบรรทัด 80 ทั้งไฟล์ · เจอจริง ต้องคืนทีละไฟล์) · ถ้าจำเป็นจริง `--no-semi --single-quote --print-width 200` ใกล้สุดแต่ยังไม่ตรงทุกไฟล์
- **2026-12-05 (L0 + L1 ทองหลางฟาร์ม · แผน backend `docs/beginner-plan.md`)** · **L0** ชื่อ "ระบบจัดการปู" → **"ทองหลางฟาร์ม"** (index.html · AuthShell · แถบบน · `document.title` · ค่าเริ่มต้นชื่อร้าน · หน้า privacy/ลบข้อมูล · mock) · โลโก้ = ไอคอนปูเดิมไปก่อน (ผู้ใช้สั่ง) · **L1 ศูนย์การเรียนรู้** (แทน "สอนใช้งาน" · เมนู/MenuCard/เมนูโปรไฟล์เปลี่ยนชื่อ) `views/LearnView.vue` 3 แท็บ `?tab=app|farm|gear` (ใช้แอป = ทัวร์เดิม · เลี้ยงปู · อุปกรณ์ · จอแคบซ่อนไอคอนแท็บ ไม่งั้น "ของที่ต้องมี" ล้น เลยใช้คำว่า "อุปกรณ์") · ไม่มีบทความที่คนนี้เห็น = ไม่มีแท็บ (เหลือทัวร์) · หน้าบทความ `views/LearnArticleView.vue` route `learn/:key` · **เนื้อหา `src/content/learn/`** (`farm.ts` 6 เรื่อง · `gear.ts` 3 เรื่อง · `sources.ts` · `media.ts` รูป Cloudinary + `EGG_REFS` 15 รูปส่องไข่ 0-90% ลายมือผู้ใช้) · ข้อความบทความ = markdown ย่อ (`components/learn/ArticleBody.vue`: ย่อหน้า / "- " / `**หนา**` ไม่ใช้ v-html · ⚠️ Tailwind preflight ลบจุดหน้า `ul` ต้องใส่ `list-style: disc` เอง) · widget ที่วาดจากข้อมูลจริง: `EggGallery` (แตะ = ตัวดูรูปกลาง) · `KitList` (= `TEST_KITS` ใช้ร่วมกับ `TestKitsDialog`) · `AmmoniaTable` (`lib/water.ts ammoniaFactor` สูตรเดียวที่ L2 จะใช้คิดสถานะ) · **เผยแพร่ = แอดมินกดท้ายบทความ** (`lib/learn.ts` `learnState` + `api.admin.publishArticle` → backend `content.published`) · ร่างเห็นเฉพาะแอดมิน (เดโม role USER → เดโมไม่เห็นร่าง · เดโมโชว์บทความไหน = ใส่ key ใน `api/mock/community.ts PUBLISHED` หลังผู้ใช้ตรวจแล้ว) · หลังบ้าน "คลิป & บทความ" มีรายการบทความ + สถานะ · `TEST_KITS` เปลี่ยนเป็น MONITOR ทุกค่า (ค้น Shopee "ชุดเทส monitor …") · เทส: Chrome + backend จริง 38 ข้อ (แอดมินมือถือ → เผยแพร่ → ลูกค้าคอมเห็น 1 เรื่อง · เปิดร่างตรงๆ = ไม่พบ → เก็บเป็นร่าง) + หลังแก้ 8 ข้อ + เดโม 6 ข้อ ไม่มี console error (ยกเว้น 504 Outdated Optimize Dep ครั้งแรกของ vite dev) · ⚠️ รูป `loading="lazy"` เทสต้อง scroll ก่อนเช็ค `naturalWidth` · เดโมต้องกด "เข้าดูเดโม" ที่หน้า login ก่อน
- **2026-12-02 (ลูกค้าจ่ายเงินคนแรกขอ 2 ข้อ)** — รายละเอียดใน CLAUDE.md ของ backend หัวข้อ Log · ① `IntakeDialog` **แก้ระหว่างรับปูเข้าได้**: แตะกล่อง ✓ ที่ใส่ในรอบนี้ = `startEdit` โหลด `api.crabs.get` แล้วเติมฟอร์มจากรอบเช็คแรก (`checks` เรียงใหม่→เก่า = ตัวท้าย · `checkedAt: null` ไม่ส่งวัน) → "บันทึกการแก้ไข" = `crabs.update` (ชนิดก่อน) + `crabs.updateCheck` · "ลบตัวนี้ (ใส่ผิด)" = `crabs.remove` แล้วเลือกกล่องเดิมไว้ใส่ใหม่ · ลิงก์ "ใส่ปูอีกตัวในกล่องนี้" = `pickBox(b, { addMore: true })` · ปุ่ม "กลับ" กลายเป็น "แก้ข้อมูลล็อต" (+ ✏ แก้ ที่แถบล็อต) เมื่อมี `lotId` → `lots.update` (คืนค่าเมื่อกด "ไม่แก้") · หน้าสรุปมี "กลับไปแก้" · ปิดหน้าต่างทั้งที่ลบจนไม่เหลือ = `lots.remove` ล็อตว่าง · โหลดฟาร์มใหม่ตาม `changed` (ไม่ใช่ `added.length`) · `CrabGrid` emit `pick(box, el)` → ต้องห่อ `(b) => pickBox(b)` ② `SystemDialog` ติ๊ก "แต่ละชั้นมีกล่องไม่เท่ากัน" → ช่องจำนวนทีละชั้น (`rowCols` · เปลี่ยนจำนวนชั้น = เติม/ตัดท้าย) · ส่ง `rowCols` array หรือ null เสมอ · `lib/farm.ts` `normShape`/`colsOfRow` = สำเนา backend · `CrabGrid`/หมู่บ้านวาดจากกล่องจริงอยู่แล้ว ไม่ต้องแก้ · mock `createBoxes(id, layout, shape)` · เทส: เดโม Chrome 59 ข้อ (มือถือ = คอนโดด้านเดียว · คอม = หน้า-หลัง เช็คด้านหลัง D9 มี E9/F9 ไม่มี) · ตัวจริง Chrome+backend 23 ข้อ + ตรวจ DB · ⚠️ เทส Playwright: ปุ่ม popup อย่าจับด้วย `/ปิด/` (ชน "เ**ปิด**เมนู" ของปุ่มแฮมเบอร์เกอร์) ใช้ `/^(รับทราบ|ปิด)$/` · มือถือลิงก์ในเมนูที่ซ่อนนอกจอนับเป็น visible → กด `.layout-menu-button` ก่อนเสมอ · ผู้ใช้ใหม่ไม่มีระบบ → เริ่มจาก "ทำเลย" ที่หน้าแรก
- **2026-11-30**: ทดลองใช้ฟรีค่าเริ่มต้น 14 วัน (mock + ฟอร์มตั้งค่าร้าน · ค่าจริงอยู่ที่ DB) · ค่าน้ำมาตรฐานปรับตามฟาร์มผู้ใช้ (อัลคาไลน์ 170-240 · Ca 320-440 · Mg 1,000-1,250 · ต่อช้อน: โซดา 34 · Mg 5.6 · Ca 13 ที่ 400 ล.) แก้คู่กันที่ `api/mock/water.ts` + `lib/water.ts` `TARGET_HINT` · ฟาร์มเดโมอัลคาไลน์ล่าสุด 160 → โซดา 2.5 ช้อน
- **ค่าน้ำมาตรฐาน + ปุ่มทดลองบนมือถือ (2026-11-28)** — รายละเอียดใน CLAUDE.md ของ backend หัวข้อ Log · `SystemDialog` มีช่อง "น้ำทั้งระบบประมาณกี่ลิตร" (`data-tour="system-liters"` · สร้างใหม่ต้องใส่ · แก้ระบบเว้นว่างได้) · `WaterView`: การ์ด 🪣 ถามลิตรเฉพาะระบบเก่าที่มีกฎมาตรฐานแต่ยังไม่มีลิตร · ลิงก์ "ชุดตรวจน้ำที่แนะนำ" → `TestKitsDialog` (รายการ `lib/water.ts` `TEST_KITS` · ลิงก์ค้นหา Shopee) · `TargetsDialog` ปุ่ม "ใช้ค่ามาตรฐาน" (ยืนยันก่อน → `api.water.resetDefaults`) · `ParamSheet` **บันทึกเฉพาะกฎที่แก้** (`changed()` · ไม่งั้นกดบันทึกเฉยๆ กฎมาตรฐานกลายเป็น auto=false แล้วไม่คิดตามลิตรอีก) + บอก "ค่ามาตรฐาน คิดจากน้ำ N ลิตร" · `AdviceList`: `RETEST` ที่มี note = มีปุ่ม "ทำแล้ว ✓" (`retestWithTodo` · `isPending` นับ) · mock: `mock/farm.ts` `systemHooks.litersChanged` ให้ `mock/water.ts` คิด effect ใหม่ (ไม่ import ไขว้) · ฟาร์มเดโม 400 ลิตร ค่า mg/L · ⚠️ เทสเดโมห้าม `page.goto` กลางเทส (รีโหลด = ข้อมูลกลับค่าตั้งต้น + ประกาศต้องรู้เด้งใหม่) ใช้ `history.pushState` + `popstate` แทน · `SubscriptionView`: ปุ่ม "เริ่มทดลองใช้ฟรี" อยู่ในกล่องต้อนรับบนสุด (มือถือเต็มกว้าง) + แตะการ์ดแพ็กเกจ = `pick()` เลื่อนลงไปขั้น 2 ถ้าอยู่นอกจอ (เจอจริง: คนแตะการ์ดทดลองแล้วไม่เห็นอะไรเปลี่ยน ปุ่มอยู่ใต้การ์ด 5 ใบ แล้วออกไปเลย)
- **R2 ก่อนขึ้น prod (2026-11-22)** — รายละเอียดใน CLAUDE.md ของ backend หัวข้อ Log
  - `components/ScrollHint.vue` ลูกศร "เลื่อนลงดูต่อ": ค่าเริ่มต้น = วางเป็นลูกตัวสุดท้ายในเนื้อหา Dialog (sticky ความสูง 0 ติดขอบล่าง · เลื่อนสุดแล้วหาย) · `page` = ทั้งหน้า (fixed · หายเมื่อเลื่อนเกิน 1/3 จอ) + `avoid=".fd-actionbar"` วัดแถบปุ่มที่ติดขอบล่างแล้วลอยเหนือแถบ (⚠️ ระยะตายตัวไม่ได้: แถบสูงขึ้นตอนมีกล่องข้อความ ⚠ เจอในเทสลูกศรจมใต้ปุ่ม "ขายปู") · `to` = selector ที่จะเลื่อนไป · `mobile-only` · ใช้ใน IntakeDialog + CrabsView
  - เส้นขอบที่ต้องมองเห็น = `var(--fd-line)` (app.scss · สว่าง #7c8aa0 3.5:1 / มืด #64748b 3.75:1) · กล่องปู 2px (ซ้าย 6px สีชนิด) · ⚠️ `--surface-border` ของธีม = 1.2:1 บนขาว ห้ามใช้กับสิ่งที่ต้องเห็นชัด
  - แถบให้อาหาร: ขั้น ① ให้อาหาร (การ์ดใหญ่ 2 ใบ: 🔊 เดินให้อาหารแบบเสียง "แนะนำ" / ให้อาหารครบแล้ว · **ไม่มี**ตัวนับ/โหมดบันทึกการกิน) → ② บันทึกการกิน (โหมด บันทึกการกิน|เปิดดูปู · "แตะ 1 ครั้ง ไม่กิน · 2 กินน้อย · 3 กินหมด" · การ์ด เก็บเศษแบบเสียง / เสร็จแล้ว ปิดรอบ) · แบ่งอาหารย้ายไปหลังลิงก์ "บางกล่องให้อาหารคนละอย่าง" · ปุ่มเสียง `data-tour="feed-voice"` · CrabsView: ขั้น ① ที่ tapMode เป็น record = กลับเป็น crab · หน้าอาหารมีแถบ "ไปให้อาหาร" ตอนรอบเปิด (`/crabs?action=feed` เลื่อนถึงการ์ดรอบ ชดเชยแถบบน + เลื่อนตามอีกครั้งหลัง 700ms ถ้าของข้างบนโหลดทีหลัง)
  - ล็อตปู: ทุกล็อตมีปุ่ม "แก้ไขล็อต (วันที่รับ · คนขาย · ราคา)" · ป๊อปอัปปู "แก้ไขล็อต" → `openLots(id, true)` (`focus-edit`) · ประวัติปูส่ง `&edit=1` · "แก้รอบนี้" มีข้อความบอกว่าเป็นวันเช็คปูตัวเดียว + ปุ่มไปแก้ล็อต · วันที่ใหม่ส่งเป็นวันที่เลือก + เวลาเดิมของล็อต (ไม่เลยตอนนี้) · ราคาว่าง = ไม่เปลี่ยน · demo: `shiftIntakeChecks` ใน mock/farm.ts (กติกาเดียวกับ backend)
  - ⚠️ **router `scrollBehavior`: หน้าเดิมเปลี่ยนแค่ query = ไม่เลื่อน** (เดิม `{top:0}` ทุกครั้ง → `router.replace({query:{}})` หลังจัดการ `?action=` ดึงหน้ากลับขึ้นบนสุด ทับการเลื่อนที่เพิ่งทำ)
  - ⚠️ **`querySelector('.a, .b')` คืนตัวแรกตามลำดับในหน้า ไม่ใช่ตามลำดับ selector** → อยากได้ตามลำดับความสำคัญใช้ `qs('.a') ?? qs('.b')`
  - ⚠️ demo seed `mock/farm.ts` นับวันรับเข้าเป็นวันตามปฏิทินแล้ว (เดิมปัดชั่วโมง → เปิดเดโมหลัง 3 ทุ่ม รอบรับเข้าตกก่อนวันรับล็อต 1 วัน)
  - เทส Playwright: DatePicker `date-format="d/m/yy"` ของ PrimeVue `yy` = ปี 4 หลัก (พิมพ์ "12/11/2026") · Message ของ PrimeVue มีแอนิเมชันตอนขึ้น ถ่ายภาพทันทีดูเหมือนข้อความโดนตัด (รอ ~0.8 วิ)
- ⚠️ **กล่องข้อความ ⚠ ต้องแทรกใต้ปุ่ม ไม่ลอยทับ** — ตอนทดสอบเคยลอยทับปุ่มสลับด้านหน้า/หลังจนกดไม่ได้
- ⚠️ **overlay ซ้อน Dialog ต้องดัก Esc ที่ `window` capture phase แล้ว `stopPropagation`** — Dialog ของ PrimeVue ดัก Esc ที่ document ก่อน (เคยกด Esc ปิดรูปแล้วป๊อปอัปปูปิดตาม)
- ⚠️ ฟอร์มที่มีรูป/AI: ปุ่มบันทึกปิดระหว่างอัปรูป และระหว่าง AI ดูรูป (ถ้าผู้ใช้ยังไม่พิมพ์ % เอง) · AI เติม % เฉพาะตอนผู้ใช้ยังไม่พิมพ์ · `aiPct` เก็บเสมอ (BE ใช้แยกรอบที่คนแก้ค่า AI)
- หน้ากล่องปูตอนรอบเปิด: `tapMode` = ดูปู / บันทึกการกิน (แตะ: กินหมด → ไม่กิน → กินน้อย) / แบ่งอาหาร (เลือกกล่อง + ทั้งแถว) · กด "ให้อาหารแล้ว" แล้วเปลี่ยนเป็นบันทึกการกินเอง · ป้ายบนกล่องผ่าน `CrabGrid :feed-marks` (ซ่อน ⚠ ถึงรอบเช็คระหว่างโหมดนี้ — มุมเดียวกัน)
- ⚠️ **เทส Playwright: ข้อความบนปุ่มเลือกโหมด (เช่น "บันทึกการกิน") ซ้ำกับหัวข้อ** → รอด้วย class ของสถานะ (`.fd-feed.is-record`) ไม่ใช่รอข้อความ
- ⚠️ **`fmtTime()` คืน "20:00 น." แล้ว** — ห้ามต่อ " น." เอง (เคยขึ้น "11:27 น. น.")
- ⚠️ SVG ที่ใช้ `preserveAspectRatio="none"` (กราฟเล็ก) วงกลมจะเบี้ยว → วาดจุดเป็นเส้นยาว ~0 หัวมน + `vector-effect="non-scaling-stroke"`
- เสียงนำทาง: ผู้ใช้ทดสอบบนมือถือแล้ว (2026-11-15) Chrome คอม = เสียงผู้ชาย · Safari iPhone = เสียงผู้หญิง ฟังรู้เรื่องทั้งคู่ · เลือกอ่านรหัสกล่อง "เอ หนึ่ง" (ไม่ใช่ "A1") · ความเร็วเริ่มต้นเดิม · ประโยคไหนฟังไม่รู้เรื่องจะบอกเป็นกรณีไป
- ⚠️ **ปุ่มบนแถบบน (`.layout-topbar-action`) ห้ามใส่ `<span>`** — Sakai ซ่อน span ในปุ่มแถบบน (`display:none` ไว้ทำป้ายในเมนูมือถือ) → ตัวเลขบนกระดิ่งใช้ `<b>`
- ⚠️ **ปุ่มที่แตะแล้วบันทึกทันที (เช่นชิปชั่วโมงส่งอีเมล) ต้องเปลี่ยนค่าบนจอทันทีแล้วบันทึก "ค่าสุดท้าย" ครั้งเดียว** — เจอจริง: บันทึกทุกครั้งที่แตะ แล้วแตะ 2 ปุ่มเร็วๆ ครั้งที่ 2 คิดจากค่าเก่า → ครั้งแรกหาย
- ป๊อปอัปด่วนไม่มีปุ่มปิด/กากบาท/Esc โดยตั้งใจ (`:closable=false :close-on-escape=false`) — ทางออกมีแค่ "ไปทำเลย" / "เตือนอีกครั้งใน 1 ชม." · ออกจากระบบ = ล้างเวลาที่โชว์ล่าสุด (ล็อกอินใหม่เห็นทันที)
- งานจากแจ้งเตือนพาไปหน้าอื่นด้วย query: `/crabs?action=lots&lot=<id>` (กางล็อตนั้น) · เปลี่ยนระบบบนแถบบนให้ตรงกับงานก่อน `router.push`
- `isCheckDue(c, everyDays)` — รอบเช็คมาจาก `grid.checkEveryDays` (แจ้งเตือน "เช็คเนื้อ/ไข่ปู") · null = ปิดอยู่ ไม่ขึ้น ⚠
- หน้าต่างสร้างระบบมีตัวเดียวใน `AppLayout` เปิดผ่าน `farm.openSystemDialog(edit?)` · หน้าแรก "ทำเลย" ส่ง `/crabs?action=system|intake|lots`
- router: `meta.public` / (ไม่มี = ล็อกอินพอ) / `meta.needsAccess` / `meta.admin` — ทุกเมนูมีหน้าจริงครบแล้ว (P9 ลบ `ComingSoonView` + `soon()` ออก)
- หน้ากล่องปูโหมดขาย (P6): `sellOn` + `sellPicked` (id ปู) + `CrabGrid :sell-marks` (เลือกแล้ว / จาง) · ปูในใบจองเลือกไม่ได้ (แตะ = บอกว่าจองให้ใคร) ยกเว้นตอนแก้ใบนั้นเอง (`editingSale`) · แถบล่างแทนปุ่มหลัก "เลือก N ตัว · x กก. [ถัดไป]" · SaleDialog `@saved` = ออกจากโหมดขาย (`@changed` อย่างเดียวยังอยู่ในโหมดขาย เช่น ใส่ราคาล็อตในหน้าต่าง) · `/crabs?action=sell` · `/crabs?sale=<id>` = เลือกปูบนผังใหม่ให้ใบจอง
- ⚠️ **InputNumber ของ PrimeVue อัปเดต v-model ตอน blur/Enter เท่านั้น** — ยอดรวม/ปุ่มที่ `:disabled` ตามค่าที่พิมพ์ ต้องฟัง `@input="(e) => x = inputNum(e.value)"` ด้วย (`lib/format.ts`) · เทส Playwright ต้องใช้ `pressSequentially` (`fill` ไม่ยิงปุ่มกด → ค่าไม่เข้า)
- ⚠️ **วาดรูปลง canvas: SVG ที่ไม่มี width/height + `drawImage` แบบตัดบางส่วน ขยายใหญ่ = ดำทั้งกรอบ (Chrome)** → `lib/receipt.ts` วาดรูปลงผืนของมันเองก่อนค่อยตัด (`rasterize`) · รูปเดโม SVG ใส่ width/height แล้ว · ไม่ใช้ html2canvas (สะดุดสี `color-mix` ของธีม)
- ⚠️ **AttentionMark บนปุ่มแคบ (3 ปุ่มเรียงบนมือถือ) ใช้ `align="start|end"`** — กล่องข้อความกว้างเกินปุ่มได้แต่ไม่ดันปุ่มให้กว้าง (`min-width:0` ที่ตัวครอบ) — ไม่ใส่ = ปุ่มข้างๆ โดนบีบเป็นตัวหนังสือแนวตั้ง
- หน้ากล่องปูเปิดทุกครั้ง = โชว์ผังที่จำไว้ก่อนแล้วโหลดใหม่เบื้องหลัง (หน้าอื่นเปลี่ยนปูได้ เช่น ยกเลิกการขายจากหน้าบัญชี — เคยเห็นปูที่ยกเลิกแล้วยังหายจากผัง)
- จำค่าส่วนตัวของการขายใน `uiPrefs`: `salePrices` (ราคา/กก. ล่าสุดต่อชนิด = ค่าเริ่มต้นใบถัดไป) · `receiptName` (ชื่อร้านบนใบ ค่าเริ่มต้น = ชื่อผู้ใช้)
- กำไรรายล็อตที่ยังขายไม่หมด = ตัวเลขชั่วคราว → สีเทา (ไม่แดง) · ขายหมดแล้วค่อยเขียว/แดง
- ⚠️ Vite dev: เปิดหน้าที่ใช้ component PrimeVue ตัวใหม่ครั้งแรก (เช่น ToggleSwitch ในหน้าบัญชี) = "optimized dependencies changed. reloading" → demo รีเซ็ตกลางเทส · รันเทสรอบสอง/บน build จริงไม่เกิด
- ลิงก์ลัดจากหน้าแรก (P7): `/crabs?crab=<id>` (เปิดป๊อปอัปปู) · `/crabs?action=sell&pct=80` (โหมดขายกรอง % ไว้) · `/feed?action=buy&item=<id>` (หน้าต่างซื้ออาหารชนิดนั้น)
- ⚠️ **รายการเริ่มต้นใช้งานต้องเช็คป้าย ⚠ ด้วย `key` ไม่ใช่ `target`** — ป้ายคนละเรื่องชี้ปุ่มเดียวกันได้ (`feed_low` กับ `feed_stock_missing` ชี้ `feed-stock` ทั้งคู่) เคยทำให้ "ใส่จำนวนอาหาร" กลับเป็นยังไม่ทำทุกครั้งที่อาหารใกล้หมด
- ⚠️ **ปุ่ม/ชิปที่เป็น `inline-flex` ตัดช่องว่างหน้าข้อความในลูกได้** (เจอ "A6เลย 14 วัน") → ใช้ `gap` แทนการเว้นวรรคในข้อความ
- สีแถบ "กินหมด/กินน้อย/ไม่กิน" ในหน้าวิเคราะห์ = ชุดสีสถานะที่ผ่านเช็คตาบอดสี (#0ca30c / #fab219 / #d03b3b) — เขียว/ส้มเดิมของแอป (#22c55e/#f59e0b) แยกไม่ออกสำหรับคนตาบอดสีแดง-เขียว (ΔE 5.7) · ทุกแถบมีคำ + ตัวเลขข้างๆ เสมอ
- ⚠️ เทส Playwright: `.fd-profit` มีทั้งการ์ดกำไรหน้าแรกและหน้าบัญชี → หลังกดเมนูต้อง `waitForURL` ก่อนอ่าน (เคยผ่านแบบหลอกเพราะอ่านจากหน้าแรกที่ยังไม่เปลี่ยน + หน้า lazy ที่โหลดค้างมาเปลี่ยนหน้าทีหลัง)
- ⚠️ **ป๊อปอัป 2 ตัวห้ามซ้อน**: ประกาศต้องรู้มาก่อน → `reminders.checkPopup` รอจน `news.settled` และไม่มีประกาศค้าง · กลับกัน ประกาศที่มาทีหลังรอให้ป๊อปอัปงานด่วนปิดก่อน (เจอจริงในเทส: router.afterEach เช็คงานด่วนก่อนประกาศโหลดเสร็จ → 2 หน้าต่างพร้อมกัน)
- ⚠️ **demo (mock) ต้องคัดลอกข้อมูลที่หน้าเว็บส่งมาเป็นข้อมูลธรรมดาก่อนเก็บ** — ของจาก `ref` เป็น reactive proxy → `structuredClone` ทีหลังพัง (ปุ่มส่งเงียบ ไม่มี error ใน console) · ตัวจริงไม่เจอเพราะ axios แปลงเป็น JSON
- ปุ่มบนจริงที่ทัวร์ชี้ใส่ `data-tour="…"` (กล่องปู: crab-grid / crabs-sell / feeding-bar / water-status · น้ำ: water-record / water-tabs · อาหาร: feed-plan / feed-stock · แจ้งเตือน: reminders-tabs · บัญชี: ledger-month / ledger-add / ledger-tabs / ledger-excel · ประวัติ: history-tabs · หน้าแรก: home-layout · แถบบน: system-switcher / bell / profile) — ย้าย/ลบปุ่มพวกนี้ต้องแก้ lib/tours.ts ด้วย
- เมนูบัญชีมี "สอนใช้งาน" + "แจ้งปัญหาหน้านี้" (จำ path + ชื่อหน้าตอนกด) · เปิดจากหน้าชุมชน = หน้าก่อนหน้า (`router.options.history.state.back`)
- ⚠️ เทส Playwright มือถือ: เมนูด้านซ้ายที่เปิดอยู่บังปุ่ม ☰ → ปิดเมนูด้วยการกดปุ่ม ☰ ซ้ำไม่ได้ (เช็ค `.layout-mobile-active` ก่อนเปิด) · Vite dev ที่ cache ใหม่ reload ทุกครั้งที่เจอ component PrimeVue ตัวใหม่ → เทสจริงให้เปิดทุกหน้าหนึ่งรอบก่อน (p8-warm.mjs)
- สั่งงาน: `npm run dev` (ตัวจริง ต่อ backend :3000) · `npm run dev:demo` · `npm run build` · `npm run build:demo` (→ `dist-demo/`)
- ⚠️ **หมู่บ้าน: สีของตัวละคร/สัตว์ถูกต่อเป็นสตริง SVG แล้ว `v-html` (ของคนอื่นด้วย)** → `normalizeAvatar`/`petSvg`/`mountSvg` รับแค่ `#rrggbb` (backend ตรวจด้วย ชั้นที่ 2) · ห้ามต่อข้อความที่ผู้ใช้พิมพ์ (ชื่อ/จดหมาย) ลง SVG — ใช้ `{{ }}` เท่านั้น
- ⚠️ **SVG ใน catalog ของ v1 มี path เสีย `q--24` (ลบซ้อนลบ)** — สตริง `-${x}` เมื่อ x ติดลบ → Chrome ฟ้อง error ทุกครั้งที่วาด · แก้แล้ว 4 จุด · เพิ่มของใหม่ให้ใช้ `${-x}` · ตรวจทั้งแคตตาล็อกด้วยสคริปต์สร้าง SVG ทุกชิ้นแล้วหา `--`
- หมู่บ้าน: กล้องวางตัวละครที่ 60% ของจอ (`CAM_Y`) + เกิด 2 ช่องใต้ชั้นวาง → เข้าฟาร์มแล้วเห็นแถวกล่องที่มีปูทันที (เดิมกึ่งกลาง = เห็นแค่ลานว่าง แถว A หลุดจอ) · แท่นสมุดฟาร์มอยู่ซ้ายจุดเกิด 2 ช่อง (4 ช่องหลุดจอมือถือ)
- ⚠️ เทส Playwright หมู่บ้าน: เดโมรีเซ็ตทุกครั้งที่โหลดหน้าใหม่ → เปลี่ยนหน้าในแอปด้วย `__vue_app__.config.globalProperties.$router.push` (ห้าม goto/reload) · คลิกของในโลกด้วยเมาส์จริงที่จุดที่ `elementFromPoint` เจอ (ของอาจอยู่ใต้แถบบน/หลุดจอเพราะกล้องตามตัว) · รอฉากมืดของหน้าต่างที่เพิ่งปิดหายก่อนคลิกต่อ
- ⚠️ แถวที่มีข้อความ + ปุ่ม (คำขอ/จดหมาย) บนมือถือ: ข้อความ `flex: 1 1 12rem` + ปุ่ม `margin-left:auto` ให้ขึ้นบรรทัดใหม่เอง — `flex-1 min-w-0` เฉย ๆ ถูกบีบจนเหลือคำละบรรทัด (เจอในภาพหน้าจอ)
