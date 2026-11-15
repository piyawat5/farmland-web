// ════════════════════════════════════════════════════════════════════
//  หน้าแรกแบบเลือกการ์ดได้ (P7 · ข้อ 4.3, 5.3)
//  - การ์ดทั้งหมดอยู่ที่ HOME_CARDS · แบบสำเร็จรูป 3 แบบ = รายการการ์ดเรียงไว้แล้ว
//  - ผู้ใช้เปิด/ปิด/เรียงเองได้ → จำใน uiPrefs.home.cards (ลำดับ = ลำดับบนจอ · ไม่มีในรายการ = ซ่อน)
//  - การ์ดที่โหลดข้อมูลเอง โหลดเฉพาะตอนเปิดอยู่ (ปิดไว้ = ไม่ยิงคำขอ)
// ════════════════════════════════════════════════════════════════════

export type HomeCardKey = 'start' | 'news' | 'tasks' | 'water' | 'feed' | 'ready' | 'checkDue' | 'profit' | 'lotCost' | 'analysis' | 'weather' | 'menu'

export type HomeCardMeta = { key: HomeCardKey; label: string; icon: string; hint: string }

export const HOME_CARDS: HomeCardMeta[] = [
  { key: 'start', label: 'เริ่มต้นใช้งาน', icon: '🚀', hint: 'ขั้นตอนตั้งค่าครั้งแรก (หายเองเมื่อทำครบ)' },
  { key: 'news', label: 'ประกาศ', icon: '📢', hint: 'ข่าว/อัปเดตจากทีมงาน (ซ่อนเองเมื่อไม่มี)' },
  { key: 'tasks', label: 'งานตอนนี้', icon: '🔔', hint: 'งานที่ถึงเวลาจากแจ้งเตือน' },
  { key: 'water', label: 'สถานะน้ำ', icon: '💧', hint: 'น้ำปกติไหม ค่าไหนหลุด' },
  { key: 'feed', label: 'อาหารพออีกกี่รอบ', icon: '🍤', hint: 'อาหารที่เหลือ · ใกล้หมดไหม' },
  { key: 'ready', label: 'ปูพร้อมขาย', icon: '💰', hint: 'ปูที่ % ไข่/เนื้อถึงเกณฑ์' },
  { key: 'checkDue', label: 'ปูถึงรอบเช็ค', icon: '📷', hint: 'ปูที่ถึงเวลาส่องไข่/ชั่ง' },
  { key: 'profit', label: 'กำไรเดือนนี้', icon: '📈', hint: 'รายรับ − ต้นทุน เดือนนี้' },
  { key: 'lotCost', label: 'ล็อตยังไม่ใส่ราคา', icon: '🏷️', hint: 'ใส่ราคาแล้วกำไรถึงจะถูก' },
  { key: 'analysis', label: 'วิเคราะห์อาหาร', icon: '🔬', hint: 'อาหารไหนไข่ขึ้นเร็วกว่า' },
  { key: 'weather', label: 'อากาศ', icon: '⛅', hint: 'อากาศที่ฟาร์มวันนี้ + 3 วัน' },
  { key: 'menu', label: 'ปุ่มลัดไปเมนู', icon: '🧭', hint: 'ปุ่มใหญ่ไปแต่ละเมนู' },
]

export const cardMeta = (k: HomeCardKey) => HOME_CARDS.find((c) => c.key === k)!

export type HomePreset = { key: 'work' | 'money' | 'grow'; label: string; icon: string; hint: string; cards: HomeCardKey[] }

export const HOME_PRESETS: HomePreset[] = [
  {
    key: 'work',
    label: 'เน้นงานวันนี้',
    icon: '✅',
    hint: 'งาน · น้ำ · อาหาร · ปูถึงรอบเช็ค',
    cards: ['start', 'news', 'tasks', 'water', 'feed', 'checkDue', 'lotCost', 'weather', 'menu'],
  },
  {
    key: 'money',
    label: 'เน้นการขายและเงิน',
    icon: '💰',
    hint: 'กำไร · ปูพร้อมขาย · ล็อตยังไม่ใส่ราคา',
    cards: ['start', 'news', 'profit', 'ready', 'lotCost', 'tasks', 'menu'],
  },
  {
    key: 'grow',
    label: 'เน้นการเลี้ยง',
    icon: '🦀',
    hint: 'น้ำ · ปูถึงรอบเช็ค · วิเคราะห์อาหาร',
    cards: ['start', 'news', 'water', 'checkDue', 'analysis', 'feed', 'tasks', 'weather', 'menu'],
  },
]

export const DEFAULT_CARDS = HOME_PRESETS[0].cards

/** ค่าที่จำใน uiPrefs.home · known = การ์ดที่มีอยู่ตอนผู้ใช้จัดหน้าแรกครั้งล่าสุด (ไว้รู้ว่าการ์ดไหน "ใหม่" ที่ยังไม่เคยเห็น) */
export type HomePrefs = { cards?: string[]; known?: string[]; readyPct?: number; weather?: WeatherPlace | null }
export type WeatherPlace = { lat: number; lng: number; name: string }

/** การ์ดที่มีตอน P7 (ก่อนมี known) — ผู้ใช้ที่จัดหน้าแรกไว้ตอนนั้นยังไม่เคยเห็นการ์ดที่มาทีหลัง */
const P7_CARDS: HomeCardKey[] = ['start', 'tasks', 'water', 'feed', 'ready', 'checkDue', 'profit', 'lotCost', 'analysis', 'weather', 'menu']
/** การ์ดใหม่ที่เปิดให้เองกับคนที่จัดหน้าแรกไว้ก่อนการ์ดนี้จะมี (ใส่ต่อจาก "เริ่มต้นใช้งาน") — ปิดเองแล้วจะไม่กลับมา (อยู่ใน known แล้ว) */
const AUTO_ON: HomeCardKey[] = ['news']

/** การ์ดที่เปิดอยู่ (ตัดของที่ไม่รู้จักออก — เผื่อการ์ดถูกเลิกใช้ในอนาคต) */
export function activeCards(p: HomePrefs | undefined): HomeCardKey[] {
  const all = new Set(HOME_CARDS.map((c) => c.key))
  const list = (p?.cards ?? DEFAULT_CARDS).filter((k): k is HomeCardKey => all.has(k as HomeCardKey))
  if (p?.cards) {
    const seen = new Set(p.known ?? P7_CARDS)
    for (const k of AUTO_ON) {
      if (seen.has(k) || list.includes(k)) continue
      list.splice(list[0] === 'start' ? 1 : 0, 0, k)
    }
  }
  return [...new Set(list)]
}

/** ค่าที่บันทึกตอนผู้ใช้จัดหน้าแรก: การ์ดที่เลือก + การ์ดทั้งหมดที่เห็นตอนนี้ */
export const cardsPrefs = (cards: HomeCardKey[]) => ({ cards, known: HOME_CARDS.map((c) => c.key) })

/** ตรงกับแบบสำเร็จรูปไหน (ไม่ตรง = จัดเอง) */
export function matchPreset(cards: HomeCardKey[]): HomePreset['key'] | null {
  return HOME_PRESETS.find((p) => p.cards.length === cards.length && p.cards.every((k, i) => cards[i] === k))?.key ?? null
}

/** % ขั้นต่ำของ "ปูพร้อมขาย" (ค่าเริ่มต้น 80) */
export const READY_PCT_DEFAULT = 80
