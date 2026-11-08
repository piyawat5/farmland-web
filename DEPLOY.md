# Deploy — farmland-web บน Host Atom / Plesk

Frontend นี้เป็น **static SPA** (Vue + Vite) → build ได้โฟลเดอร์ `dist/` ที่เป็น HTML/JS/CSS ล้วน
ไม่ต้องรัน Node บนเซิร์ฟเวอร์ (ต่างจาก backend) แค่อัปไฟล์ static

## เตรียมก่อน build (ทำครั้งเดียว)
1. แก้ [.env.production](./.env.production) → `VITE_API_BASE_URL` ให้เป็น URL backend จริง (ลงท้าย `/api`)
   - ต้องเป็น **https** ถ้าหน้าเว็บเปิดผ่าน https (ไม่งั้น browser บล็อก mixed content)
   - backend เปิด CORS ทุก origin อยู่แล้ว → อยู่คนละ subdomain ได้

## ขั้นตอน deploy

### 1) Build (ในเครื่อง dev)
```powershell
cd D:\my-project\Frontend\farmland-web
npm run build
```
ได้โฟลเดอร์ `dist/` (มี `index.html`, `assets/`, และ `.htaccess` ที่ใส่ให้แล้ว)

### 2) ตั้งปลายทางใน Plesk
**แนะนำ: subdomain** เช่น `app.family-sivarom.com` (ง่ายสุด เสิร์ฟจาก root)
- Plesk → Websites & Domains → Add Subdomain → ตั้งชื่อ + document root (เช่น `app.family-sivarom.com`)
- เปิด SSL: Plesk → SSL/TLS Certificates → ออก Let's Encrypt ให้ subdomain

### 3) อัปโฟลเดอร์ `dist/`
อัป **ทุกอย่างที่อยู่ "ข้างใน" `dist/`** (ไม่ใช่ตัวโฟลเดอร์ dist) ไปไว้ใน document root ของ subdomain
- ผ่าน Plesk File Manager (ลากไฟล์เข้า/อัป zip แล้วแตก) หรือ FTP
- ต้องเห็น `index.html` อยู่ระดับบนสุดของ document root
- ⚠️ ให้แน่ใจว่า `.htaccess` ถูกอัปด้วย (เป็นไฟล์ซ่อน — เปิด "Show hidden files" ใน File Manager/FTP)

### 4) เช็ก
- เปิด `https://app.family-sivarom.com` → เห็นแดชบอร์ด
- กดเข้าเมนูอื่นแล้ว **refresh** (เช่น `/tasks`) → ต้องไม่ 404 (ถ้า 404 = `.htaccess` ไม่ถูกอัป หรือ mod_rewrite ปิด)
- เปิด DevTools → Network → ดูว่าเรียก API ไปที่ URL production ถูก (ไม่ใช่ localhost)

## อัปเดตเวอร์ชันใหม่ภายหลัง
แค่ `npm run build` ใหม่ แล้วอัปไฟล์ใน `dist/` ทับ (ลบของเก่าใน `assets/` ก่อนได้ กัน asset เก่าค้าง)

## ทางเลือก: เสิร์ฟใน subfolder แทน subdomain
ถ้าจะวางใต้โดเมนเดิม เช่น `family-sivarom.com/crab/`:
1. `vite.config.ts` → เพิ่ม `base: '/crab/'`
2. `public/.htaccess` → เปลี่ยน `RewriteBase /` เป็น `RewriteBase /crab/` และ `RewriteRule ^ index.html` เป็น `RewriteRule ^ /crab/index.html`
3. build แล้วอัปลงโฟลเดอร์ `crab/` ใน document root
(subdomain ง่ายกว่า แนะนำแบบนั้น)

## หมายเหตุ
- **CORS:** backend `app.ts` ใช้ `cors()` เปิดหมด — โปรดักชันจริงควรจำกัด origin เป็นโดเมน frontend ภายหลัง
- backend ต้อง deploy + มี public URL ก่อน frontend ถึงจะเรียก API ได้ (ดู CLAUDE.md ฝั่ง backend เรื่อง Plesk + Passenger)
