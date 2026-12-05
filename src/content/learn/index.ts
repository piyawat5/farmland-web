import { FARM_ARTICLES } from './farm'
import { GEAR_ARTICLES } from './gear'
import type { Article } from './types'

export type { Article, ArticleSection, ArticleTab, ArticleWidget } from './types'
export { EGG_REFS, learnImg } from './media'

/** บทความทั้งหมด (เรียงตามที่โชว์ในแต่ละแท็บ) · เพิ่มบทความใหม่ = เพิ่มใน farm.ts / gear.ts */
export const ARTICLES: Article[] = [...FARM_ARTICLES, ...GEAR_ARTICLES]

export const articleByKey = (key: string) => ARTICLES.find((a) => a.key === key)

/**
 * บทความที่คนนี้เห็น: เผยแพร่แล้ว · แอดมินเห็นร่างด้วย (ไว้อ่านทวนบนเว็บจริงก่อนกดเผยแพร่)
 */
export const visibleArticles = (published: readonly string[], isAdmin: boolean) =>
  ARTICLES.filter((a) => isAdmin || published.includes(a.key))
