import { computed, ref } from 'vue'
import { defineStore } from 'pinia'
import { api } from '@/api'
import type { CrabGrade, CrabSex, CrabSystem, CrabType, SystemGrid, SystemLayout } from '@/api/types'
import { useAttentionStore } from './attention'

// ════════════════════════════════════════════════════════════════════
//  ฟาร์ม: รายการระบบปู + ระบบที่กำลังดู (เลือกจากแถบบน) + ผังกล่องของระบบนั้น
//  จำระบบที่เลือกและ "ชนิด/เพศ/เกรดล่าสุด" ไว้ในเครื่อง (ข้อ 4.6.13.7: ปูตัวถัดไปใช้ค่าเดิม)
// ════════════════════════════════════════════════════════════════════

const SYSTEM_KEY = 'farmland.v2.systemId'
const PICK_KEY = 'farmland.v2.lastCrabPick'

export type CrabPick = { type: CrabType; sex: CrabSex | null; grade: CrabGrade | null }

function readJson<T>(key: string, fallback: T): T {
  try {
    const raw = localStorage.getItem(key)
    return raw ? (JSON.parse(raw) as T) : fallback
  } catch {
    return fallback
  }
}
function writeJson(key: string, value: unknown) {
  try {
    localStorage.setItem(key, JSON.stringify(value))
  } catch {
    /* ignore */
  }
}

export const useFarmStore = defineStore('farm', () => {
  const systems = ref<CrabSystem[]>([])
  const loaded = ref(false)
  const selectedId = ref<number | null>(readJson<number | null>(SYSTEM_KEY, null))
  const grid = ref<SystemGrid | null>(null)
  const gridLoading = ref(false)
  const lastPick = ref<CrabPick>(readJson<CrabPick>(PICK_KEY, { type: 'EGG', sex: 'FEMALE', grade: null }))
  /** หน้าต่างสร้าง/แก้ระบบปู (มีตัวเดียวใน AppLayout — เปิดได้จากแถบบน หน้ากล่องปู และหน้าแรก) */
  const systemDialog = ref<{ open: boolean; edit: CrabSystem | null }>({ open: false, edit: null })
  function openSystemDialog(edit: CrabSystem | null = null) {
    systemDialog.value = { open: true, edit }
  }

  const current = computed(() => systems.value.find((s) => s.id === selectedId.value) ?? systems.value[0] ?? null)

  async function loadSystems() {
    systems.value = await api.systems.list()
    loaded.value = true
    if (current.value && current.value.id !== selectedId.value) select(current.value.id, false)
  }

  /** โหลดครั้งแรก (ถ้ายังไม่เคยโหลด) */
  async function ensureLoaded() {
    if (!loaded.value) await loadSystems()
  }

  function select(id: number, reload = true) {
    selectedId.value = id
    writeJson(SYSTEM_KEY, id)
    if (reload) {
      grid.value = null
      void loadGrid()
    }
  }

  let gridReq = 0
  async function loadGrid() {
    const sys = current.value
    if (!sys) {
      grid.value = null
      return
    }
    const mine = ++gridReq
    gridLoading.value = true
    try {
      const g = await api.systems.grid(sys.id)
      // สลับระบบเร็วๆ → คำตอบเก่าที่มาช้าต้องไม่ทับของใหม่
      if (mine === gridReq) grid.value = g
    } finally {
      if (mine === gridReq) gridLoading.value = false
    }
  }

  /** หลังแก้ข้อมูลปู/ล็อต: โหลดผัง + จำนวนปู + ป้าย ⚠ ใหม่ */
  async function refresh() {
    await Promise.all([loadGrid(), loadSystems(), useAttentionStore().load()])
  }

  async function createSystem(input: { name: string; layout: SystemLayout; rows: number; cols: number; waterLiters?: number | null }) {
    const s = await api.systems.create(input)
    systems.value = [...systems.value, s]
    select(s.id)
    void useAttentionStore().load()
    return s
  }

  async function updateSystem(id: number, input: { name?: string; rows?: number; cols?: number; waterLiters?: number | null }) {
    await api.systems.update(id, input)
    await refresh()
  }

  /** ออกจากระบบ → ล้างข้อมูลฟาร์มของคนเดิม */
  function clear() {
    systems.value = []
    loaded.value = false
    grid.value = null
  }

  function rememberPick(p: CrabPick) {
    lastPick.value = p
    writeJson(PICK_KEY, p)
  }

  return {
    systems,
    loaded,
    current,
    grid,
    gridLoading,
    lastPick,
    systemDialog,
    openSystemDialog,
    loadSystems,
    ensureLoaded,
    select,
    loadGrid,
    refresh,
    createSystem,
    updateSystem,
    rememberPick,
    clear,
  }
})
