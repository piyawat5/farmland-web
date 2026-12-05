// ════════════════════════════════════════════════════════════════════
//  ศูนย์การเรียนรู้ (L1 · backend docs/beginner-plan.md ข้อ 4)
//  บทความอยู่ใน farm.ts (แท็บเลี้ยงปู) / gear.ts (แท็บอุปกรณ์) · ผู้ใช้เป็นคนตรวจเนื้อหา
//  เผยแพร่ = แอดมินกดในหน้าบทความ (เก็บ key ใน AppSetting content.published) · ยังไม่กด = ร่าง เห็นเฉพาะแอดมิน
//  ⚠️ ห้ามใช้ "—" / "–" ในข้อความ (คนไทยเห็นแล้วรู้ว่าใช้ AI) · ช่วงตัวเลขใช้ "-"
// ════════════════════════════════════════════════════════════════════

/** farm = แท็บเลี้ยงปู · gear = แท็บอุปกรณ์ (แท็บใช้แอป = ทัวร์ใน lib/tours.ts) */
export type ArticleTab = 'farm' | 'gear'

/** ส่วนที่ต้องวาดด้วยโค้ด (ข้อมูลมาจากที่เดียวกับที่แอปใช้จริง ไม่พิมพ์ซ้ำในบทความ) */
export type ArticleWidget = 'egg-gallery' | 'test-kits' | 'ammonia-table'

export interface ArticleSection {
  heading?: string
  /**
   * ข้อความแบบง่าย: เว้นบรรทัดว่าง = ย่อหน้าใหม่ · บรรทัดขึ้นต้น "- " = หัวข้อย่อย · **ตัวหนา**
   * (ไม่ใช้ HTML · ArticleBody.vue แปลงเอง)
   */
  body?: string
  /** รูปบน Cloudinary (ใช้ learnImg) */
  image?: string
  caption?: string
  widget?: ArticleWidget
}

export interface ArticleSource {
  label: string
  url: string
}

export interface Article {
  /** ตรงกับที่เก็บใน content.published · [a-z0-9-] */
  key: string
  tab: ArticleTab
  icon: string
  title: string
  /** 1-2 ประโยค โชว์บนการ์ดและหัวบทความ */
  summary: string
  minutes: number
  sections: ArticleSection[]
  sources: ArticleSource[]
}
