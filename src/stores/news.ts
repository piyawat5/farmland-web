import { computed, ref } from 'vue'
import { defineStore } from 'pinia'
import { api } from '@/api'
import type { Announcement } from '@/api/types'
import { useRemindersStore } from './reminders'

// ════════════════════════════════════════════════════════════════════
//  ประกาศ (P8 · ข้อ 5.12)
//    ต้องรู้ (MUST_READ)  ป๊อปอัปทีละเรื่อง (เก่าสุดก่อน) จนกว่าจะกด "รับทราบ" — ไม่มีปุ่มปิดอื่น
//    ทั่วไป (GENERAL)     การ์ด "ประกาศ" บนหน้าแรก · กด ✕ = ไม่โชว์อีก (ack เหมือนกัน)
//  โหลดตอนเปิดแอป + ทุกครั้งที่เปลี่ยนหน้าถ้าเกิน 10 นาที · ระหว่างป๊อปอัปประกาศเปิดอยู่ ป๊อปอัปงานด่วนรอก่อน (ไม่ซ้อน 2 หน้าต่าง)
// ════════════════════════════════════════════════════════════════════

const LOAD_EVERY_MS = 10 * 60_000

export const useNewsStore = defineStore('news', () => {
  const items = ref<Announcement[]>([])
  const loaded = ref(false)
  /** โหลดครั้งแรกจบแล้ว (สำเร็จหรือไม่ก็ตาม) — ป๊อปอัปงานด่วนรอจนกว่าจะรู้ว่ามีประกาศต้องรู้ไหม */
  const settled = ref(false)
  let lastLoad = 0
  let inflight: Promise<void> | null = null

  async function load(force = false): Promise<void> {
    if (inflight) return inflight
    if (!force && Date.now() - lastLoad < LOAD_EVERY_MS) return
    lastLoad = Date.now()
    inflight = api.news
      .list()
      .then((list) => {
        items.value = list
        loaded.value = true
      })
      .catch(() => undefined)
      .finally(() => {
        inflight = null
        settled.value = true
      })
    return inflight
  }

  /** ประกาศต้องรู้ที่ยังไม่รับทราบ — เก่าสุดก่อน (รายการจาก API ใหม่สุดก่อน) */
  const mustRead = computed(() => items.value.filter((a) => a.kind === 'MUST_READ' && !a.acked).reverse())
  const current = computed(() => mustRead.value[0] ?? null)
  /** ป๊อปอัปประกาศเปิดอยู่ → ป๊อปอัปงานด่วนรอ */
  const blocking = computed(() => !!current.value)
  const general = computed(() => items.value.filter((a) => a.kind === 'GENERAL' && !a.acked))

  /** รับทราบ / ปิดการ์ด — หายจากจอทันที แล้วค่อยส่ง (พลาด = โผล่อีกครั้งตอนโหลดรอบหน้า) */
  async function ack(id: number) {
    const a = items.value.find((x) => x.id === id)
    if (a) a.acked = true
    try {
      await api.news.ack(id)
    } catch {
      /* ไม่เป็นไร รอบหน้าโหลดใหม่ */
    }
    // ประกาศต้องรู้หมดแล้ว → ป๊อปอัปงานด่วนที่รออยู่ขึ้นต่อได้เลย
    if (!blocking.value) useRemindersStore().checkPopup()
  }

  function clear() {
    items.value = []
    loaded.value = false
    settled.value = false
    lastLoad = 0
  }

  return { items, loaded, settled, mustRead, current, blocking, general, load, ack, clear }
})
