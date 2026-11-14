import { computed, ref, watch } from 'vue'
import { defineStore } from 'pinia'
import { api } from '@/api'
import type { EatResult, FeedCurrent, FeedEntry } from '@/api/types'
import { useFarmStore } from './farm'
import { useAttentionStore } from './attention'
import { useRemindersStore } from './reminders'

// ════════════════════════════════════════════════════════════════════
//  รอบให้อาหารของระบบที่เลือกบนแถบบน (P4)
//  - แตะกล่อง = เปลี่ยนบนจอทันที แล้วส่งขึ้น server ทีละคำขอตามลำดับ (คิว)
//  - หลายเครื่องช่วยกันบันทึก: เครื่องอื่นแก้ → WebSocket "เคาะ" → โหลดใหม่
//    ⚠️ ระหว่างคิวยังส่งไม่หมด ไม่โหลดทับ (ไม่งั้นแตะเร็วๆ แล้วผลที่เพิ่งแตะเด้งกลับ) — รอคิวหมดแล้วโหลดทีเดียว
// ════════════════════════════════════════════════════════════════════

export const useFeedingStore = defineStore('feeding', () => {
  const farm = useFarmStore()
  const data = ref<FeedCurrent | null>(null)
  const systemId = ref<number | null>(null)
  const loading = ref(false)
  const error = ref<string | null>(null)

  let inflight: Promise<void> | null = null
  let again = false
  let pending = 0
  let dirty = false
  let queue: Promise<unknown> = Promise.resolve()
  let unsub: (() => void) | null = null

  async function load(): Promise<void> {
    const id = systemId.value
    if (!id) return
    if (inflight) {
      again = true
      return inflight
    }
    loading.value = !data.value
    inflight = api.feed
      .current(id)
      .then((d) => {
        if (systemId.value === id) data.value = d
        error.value = null
      })
      .catch((e) => {
        error.value = e instanceof Error ? e.message : 'โหลดไม่สำเร็จ'
      })
      .finally(() => {
        inflight = null
        loading.value = false
        if (again) {
          again = false
          void load()
        }
      })
    return inflight
  }

  function onRemoteChange() {
    if (pending > 0) dirty = true
    else void load()
  }

  // ตามระบบที่เลือกบนแถบบน + ฟังเครื่องอื่น
  watch(
    () => farm.current?.id ?? null,
    (id) => {
      if (id === systemId.value) return
      unsub?.()
      unsub = null
      data.value = null
      systemId.value = id
      if (id) {
        void load()
        unsub = api.feed.subscribe(id, onRemoteChange)
      }
    },
    { immediate: true },
  )

  const round = computed(() => data.value?.round ?? null)
  const items = computed(() => data.value?.items ?? [])
  const entryByCrab = computed(() => new Map((round.value?.entries ?? []).map((e) => [e.crabId, e])))
  const lastByCrab = computed(() => new Map((data.value?.last?.results ?? []).map((r) => [r.crabId, r.result])))
  /** idle = ไม่มีรอบเปิด · feed = ถึงเวลาให้อาหาร · record = ให้แล้ว รอบันทึกการกิน */
  const phase = computed<'idle' | 'feed' | 'record'>(() => (!round.value ? 'idle' : round.value.fedAt ? 'record' : 'feed'))
  const counts = computed(() => {
    const es = round.value?.entries ?? []
    return { total: es.length, none: es.filter((e) => e.result === 'NONE').length, little: es.filter((e) => e.result === 'LITTLE').length }
  })
  /** อาหารที่ใช้ในรอบนี้ (มากกว่า 1 อย่าง = แบ่งกล่อง → โชว์ไอคอนอาหารบนกล่อง) */
  const roundFoods = computed(() => {
    const m = new Map<number, number>()
    for (const e of round.value?.entries ?? []) if (e.itemId) m.set(e.itemId, (m.get(e.itemId) ?? 0) + e.pieces)
    return [...m].map(([itemId, qty]) => ({ itemId, qty }))
  })

  /** ส่งคำขอเข้าคิว (ทีละคำขอตามลำดับที่แตะ) — พลาด = โหลดของจริงกลับมา */
  function enqueue(fn: () => Promise<unknown>): Promise<void> {
    pending++
    const run = queue.then(fn)
    queue = run.catch(() => undefined)
    return run
      .then(() => undefined)
      .catch((e) => {
        dirty = true
        throw e
      })
      .finally(() => {
        pending--
        if (pending === 0 && dirty) {
          dirty = false
          void load()
        }
      })
  }

  function patchLocal(match: (e: FeedEntry) => boolean, patch: Partial<FeedEntry>) {
    const r = data.value?.round
    if (!r) return
    r.entries = r.entries.map((e) => (match(e) ? { ...e, ...patch } : e))
  }

  async function setResult(crabIds: number[], result: EatResult) {
    const r = round.value
    if (!r || !crabIds.length) return
    const set = new Set(crabIds)
    // ปูที่ยังไม่มีแถว (รับเข้าระหว่างรอบ) → server สร้างให้ · บนจอเติมแถวชั่วคราว
    const have = new Set(r.entries.map((e) => e.crabId))
    const missing = crabIds.filter((c) => !have.has(c))
    if (missing.length) {
      const base = r.entries[0]
      r.entries = [
        ...r.entries,
        ...missing.map((crabId) => ({ crabId, boxId: farm.grid?.crabs.find((c) => c.id === crabId)?.boxId ?? null, itemId: base?.itemId ?? null, pieces: base?.pieces ?? 1, result: 'ATE' as EatResult })),
      ]
    }
    patchLocal((e) => set.has(e.crabId), { result })
    return enqueue(() => api.feed.updateEntries(r.id, { crabIds, result }))
  }

  async function setFood(crabIds: number[], itemId: number) {
    const r = round.value
    if (!r || !crabIds.length) return
    const set = new Set(crabIds)
    patchLocal((e) => set.has(e.crabId), { itemId })
    await enqueue(() => api.feed.updateEntries(r.id, { crabIds, itemId }))
    void load() // ของพอไหมคิดใหม่
  }

  /** ของไม่พอ → "ให้ปลาแทน" ทั้งรอบ */
  async function swapFood(fromItemId: number, itemId: number) {
    const r = round.value
    if (!r) return
    patchLocal((e) => e.itemId === fromItemId, { itemId })
    await enqueue(() => api.feed.updateEntries(r.id, { fromItemId, itemId }))
    void load()
  }

  async function afterChange() {
    await load()
    void useAttentionStore().load()
    void useRemindersStore().load(true)
  }

  async function start() {
    if (!systemId.value) return
    await api.feed.start(systemId.value)
    await afterChange()
  }
  async function fed() {
    if (!round.value) return
    await api.feed.fed(round.value.id)
    await afterChange()
  }
  async function close() {
    if (!round.value) return
    await queue // รอผลที่แตะค้างในคิวส่งให้หมดก่อนปิด
    await api.feed.close(round.value.id)
    await afterChange()
  }
  async function review(roundId: number, action: 'ok' | 'not_fed') {
    await api.feed.review(roundId, action)
    await afterChange()
  }

  function clear() {
    unsub?.()
    unsub = null
    data.value = null
    systemId.value = null
  }

  return { data, loading, error, round, items, entryByCrab, lastByCrab, phase, counts, roundFoods, load, setResult, setFood, swapFood, start, fed, close, review, afterChange, clear }
})
