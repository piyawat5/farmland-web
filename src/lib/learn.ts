import { reactive } from 'vue'
import { api } from '@/api'

// ════════════════════════════════════════════════════════════════════
//  ศูนย์การเรียนรู้ (L1): ลิงก์คลิป + บทความที่เผยแพร่แล้ว (ใช้ร่วมกันหน้ารวม / หน้าบทความ / หลังบ้าน)
//  โหลดครั้งเดียวต่อการเปิดแอป · แอดมินกดเผยแพร่ = อัปเดตตรงนี้ทันที
// ════════════════════════════════════════════════════════════════════

export const learnState = reactive({
  videos: {} as Record<string, string>,
  published: [] as string[],
  loaded: false,
})

let inflight: Promise<void> | null = null

export function loadLearn(force = false): Promise<void> {
  if (learnState.loaded && !force) return Promise.resolve()
  inflight ??= api.learn
    .content()
    .then((c) => {
      learnState.videos = c.videos
      learnState.published = c.published
      learnState.loaded = true
    })
    .catch(() => {
      /* โหลดไม่ได้ = ยังสอนทีละขั้นได้ บทความที่เผยแพร่แล้วไม่ขึ้นจนกว่าจะเปิดใหม่ */
    })
    .finally(() => {
      inflight = null
    })
  return inflight
}

export async function setArticlePublished(key: string, on: boolean): Promise<void> {
  const c = await api.admin.publishArticle(key, on)
  learnState.published = c.published
}

/** ลิงก์ไปบทความได้ไหม (ลูกค้า = เผยแพร่แล้ว · แอดมินเห็นร่างด้วย) — เรียก loadLearn() ก่อน */
export const canReadArticle = (key: string, isAdmin: boolean) => isAdmin || learnState.published.includes(key)
