// ════════════════════════════════════════════════════════════════════
//  รูปของศูนย์การเรียนรู้ อยู่บน Cloudinary โฟลเดอร์ farmland/learn/ (อัปครั้งเดียว ไม่ใช้พื้นที่ server)
//  ดึงด้วย f_auto,q_auto + ความกว้างที่ต้องใช้ → มือถือโหลดเบา
// ════════════════════════════════════════════════════════════════════

const BASE = 'https://res.cloudinary.com/dreik9ybx/image/upload'

/** id = ชื่อในโฟลเดอร์ farmland/learn เช่น "egg/egg-30" */
export const learnImg = (id: string, width = 720) => `${BASE}/f_auto,q_auto,c_limit,w_${width}/farmland/learn/${id}.jpg`

/**
 * รูปส่องไข่อ้างอิงจากฟาร์มทีมงาน (ผู้ใช้ส่งมา 2026-12-02 · ลายมือบนรูป = เกณฑ์ที่ใช้กะ)
 * ใช้ในบทความ "ส่องไข่" และ (L2) แถบเทียบรูปข้างช่อง % ไข่
 */
export interface EggRef {
  pct: number
  id: string
  /** สิ่งที่เขียนบนรูป */
  note: string
}

export const EGG_REFS: EggRef[] = [
  { pct: 0, id: 'egg/egg-00', note: 'ไม่มีไข่สีแดง' },
  { pct: 10, id: 'egg/egg-10', note: 'เส้นเล็ก มีไข่สีแดงซีด' },
  { pct: 20, id: 'egg/egg-20', note: 'เส้นทึบบาง มีไรไข่แดงบางๆ' },
  { pct: 30, id: 'egg/egg-30', note: 'เส้นกลาง แดงสด' },
  { pct: 40, id: 'egg/egg-40', note: 'เส้นขนาดกลาง แดงคล้ำ' },
  { pct: 45, id: 'egg/egg-45', note: 'เส้นกลาง แดงคล้ำเกือบทึบ' },
  { pct: 50, id: 'egg/egg-50', note: 'เส้นขนาดกลาง ทึบ' },
  { pct: 60, id: 'egg/egg-60', note: 'เส้นทึบขนาดกลาง มีไรไข่แดงเล็กน้อย' },
  { pct: 65, id: 'egg/egg-65', note: 'เส้นหนา แต่ไม่ทึบ' },
  { pct: 70, id: 'egg/egg-70', note: 'เส้นหนาทึบ เส้นคม' },
  { pct: 80, id: 'egg/egg-80a', note: 'เส้นหนาทึบ ติดโคนหนาม' },
  { pct: 80, id: 'egg/egg-80b', note: 'เส้นหนาถึงโคนหนาม ไม่ทึบ แต่เข้าหนาม' },
  { pct: 85, id: 'egg/egg-85', note: 'มีไข่สีแดงเริ่มเข้าหนาม' },
  { pct: 90, id: 'egg/egg-90a', note: 'ไข่เข้าหนาม แต่ไม่ทึบ' },
  { pct: 90, id: 'egg/egg-90b', note: 'เข้าหนาม แต่ยังไม่ทึบ' },
]
