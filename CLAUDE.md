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
  lib/speech.ts        — Web Speech th-TH (หาเสียงไทย · speak คืน Promise) + Wake Lock (ขอใหม่เมื่อกลับมาที่แอป)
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
  lib/demo.ts          — `VITE_APP_URL` (เฉพาะ build เดโม) → ปุ่ม "สมัครใช้กับฟาร์มของคุณ" ในเมนู + ลิงก์ในป๊อปอัปต้อนรับ · ไม่ตั้ง = ไม่โชว์
```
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
