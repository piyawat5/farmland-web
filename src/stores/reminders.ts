import { computed, ref, watch } from 'vue'
import { defineStore } from 'pinia'
import { api } from '@/api'
import type { ReminderTask, TodayData } from '@/api/types'
import { playAlert } from '@/lib/sound'
import { useAuthStore } from './auth'
import { useAttentionStore } from './attention'
import { useNewsStore } from './news'
import { useTipsStore } from './tips'

// ════════════════════════════════════════════════════════════════════
//  แจ้งเตือน (P3) — งานวันนี้ + ป๊อปอัปงานด่วน (ข้อ 4.4.2)
//  ป๊อปอัปด่วน: มีงาน "ด่วนมาก" ที่ถึงเวลาแล้ว → เด้งตอนเปิดแอป แล้วเด้งซ้ำทุก 1 ชม. ระหว่างใช้งาน
//  (เช็คตอนเปลี่ยนหน้า + ทุก 1 นาที) · ไม่มีปุ่มปิดถาวร — ต้องทำให้เสร็จ หรือไปลดความสำคัญเอง
// ════════════════════════════════════════════════════════════════════

const POPUP_EVERY_MS = 60 * 60_000
const LOAD_EVERY_MS = 60_000
const REFRESH_EVERY_MS = 5 * 60_000
const POPUP_KEY = 'farmland.v2.urgentPopupAt'

function readShownAt(): number {
  try {
    return Number(localStorage.getItem(POPUP_KEY) ?? 0) || 0
  } catch {
    return 0
  }
}
function writeShownAt(v: number | null) {
  try {
    if (v == null) localStorage.removeItem(POPUP_KEY)
    else localStorage.setItem(POPUP_KEY, String(v))
  } catch {
    /* ignore */
  }
}

export const useRemindersStore = defineStore('reminders', () => {
  const auth = useAuthStore()
  const data = ref<TodayData | null>(null)
  const loaded = ref(false)
  const popupOpen = ref(false)
  /** เดินทุกนาที → งานที่ถึงเวลาระหว่างเปิดหน้าค้างไว้ก็นับเป็น "ถึงเวลาแล้ว" */
  const now = ref(Date.now())
  let lastLoad = 0
  let inflight: Promise<void> | null = null
  let again = false

  /** ทีละคำขอ · ไม่ force = ไม่โหลดซ้ำภายใน 1 นาที */
  async function load(force = false): Promise<void> {
    if (inflight) {
      if (force) again = true
      return inflight
    }
    if (!force && Date.now() - lastLoad < LOAD_EVERY_MS) return
    lastLoad = Date.now()
    inflight = api.reminders
      .today()
      .then((d) => {
        data.value = d
        loaded.value = true
        now.value = Date.now()
      })
      .catch(() => undefined)
      .finally(() => {
        inflight = null
        if (again) {
          again = false
          void load(true)
        }
      })
    return inflight
  }

  const isDue = (t: ReminderTask) => +new Date(t.dueAt) <= now.value
  const tasks = computed(() => (data.value?.tasks ?? []).map((t) => (t.isDue || !isDue(t) ? t : { ...t, isDue: true })))
  const upcoming = computed(() => data.value?.upcoming ?? [])
  const dueCount = computed(() => tasks.value.filter((t) => t.isDue).length)
  const urgent = computed(() => tasks.value.filter((t) => t.priority === 'HIGH' && t.isDue))
  const multiSystem = computed(() => new Set(tasks.value.map((t) => t.systemId)).size > 1)

  // ── ป๊อปอัปด่วน ──
  const soundOn = () => auth.me?.uiPrefs?.sound !== false

  function checkPopup() {
    if (popupOpen.value || !urgent.value.length || !auth.canUseApp) return
    // ป๊อปอัปประกาศ "ต้องรู้" เปิดอยู่ → รอให้กดรับทราบก่อน (ไม่ซ้อน 2 หน้าต่าง · ประกาศเรียกตัวนี้อีกครั้งตอนรับทราบครบ)
    const news = useNewsStore()
    if (!news.settled || news.blocking) return
    // ป๊อปอัปปูตาย (L3) เปิดอยู่ → รอให้ปิดก่อน (เช็คใหม่ทุก 1 นาที/ตอนเปลี่ยนหน้าอยู่แล้ว)
    if (useTipsStore().popupOpen) return
    if (Date.now() - readShownAt() < POPUP_EVERY_MS) return
    popupOpen.value = true
    writeShownAt(Date.now())
    if (soundOn()) void playAlert()
  }

  /** "เตือนอีกครั้งใน 1 ชม." / "ไปทำเลย" */
  function snooze() {
    writeShownAt(Date.now())
    popupOpen.value = false
  }

  // ทำงานด่วนหมดแล้ว → ปิดป๊อปอัปเอง
  watch(urgent, (u) => {
    if (!u.length) popupOpen.value = false
  })

  /** เปลี่ยนหน้า: โหลดใหม่ (ถ้าเกิน 1 นาที) แล้วเช็คป๊อปอัป */
  async function onNavigate() {
    await load()
    checkPopup()
  }

  let timer: ReturnType<typeof setInterval> | null = null
  function start() {
    if (timer) return
    void onNavigate()
    timer = setInterval(() => {
      now.value = Date.now()
      if (Date.now() - lastLoad >= REFRESH_EVERY_MS) void load(true).then(checkPopup)
      else checkPopup()
    }, 60_000)
  }
  function stop() {
    if (timer) clearInterval(timer)
    timer = null
  }

  // ── ปิดงาน ──
  async function afterChange() {
    await load(true)
    void useAttentionStore().load()
  }
  async function done(t: Pick<ReminderTask, 'id'>, doneAt?: string) {
    await api.reminders.doneTask(t.id, doneAt)
    // เอาออกจากรายการทันที ไม่ต้องรอโหลด (กดแล้วการ์ดหายเลย = รู้สึกว่าเสร็จจริง)
    if (data.value) data.value = { ...data.value, tasks: data.value.tasks.filter((x) => x.id !== t.id) }
    await afterChange()
  }
  async function skip(t: Pick<ReminderTask, 'id'>) {
    await api.reminders.skipTask(t.id)
    if (data.value) data.value = { ...data.value, tasks: data.value.tasks.filter((x) => x.id !== t.id) }
    await afterChange()
  }
  async function doNow(ruleId: number) {
    await api.reminders.doRuleNow(ruleId)
    await afterChange()
  }

  /** ออกจากระบบ — ล็อกอินครั้งหน้าเห็นป๊อปอัปทันที */
  function clear() {
    stop()
    data.value = null
    loaded.value = false
    popupOpen.value = false
    lastLoad = 0
    writeShownAt(null)
  }

  return { data, loaded, tasks, upcoming, dueCount, urgent, multiSystem, popupOpen, load, onNavigate, checkPopup, start, stop, snooze, done, skip, doNow, afterChange, clear }
})
