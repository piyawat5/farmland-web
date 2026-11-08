import { defineStore } from 'pinia'
import { computed, ref } from 'vue'
import { villageApi } from '@/services'
import { useAuthStore } from '@/stores/auth'
import type { FarmAccess, FarmAvatarConfig, VillageUser } from '@/types/api'

// ════════════════════════════════════════════════════════════════════
//  Store หมู่บ้านฟาร์ม (Phase 23)
//  เก็บ 3 อย่าง: สมุดรายชื่อ, กล่องขาเข้า (คำขอ+จดหมายที่ยังไม่อ่าน), หน้าตาตัวละครของเรา
//
//  ⚠️ กล่องขาเข้า derive จากข้อมูลจริงล้วน ไม่มีตาราง notification แยก —
//     WebSocket แค่ "เคาะ" ให้เรียก refreshInbox() ใหม่
// ════════════════════════════════════════════════════════════════════
export const useVillageStore = defineStore('village', () => {
  const users = ref<VillageUser[]>([])
  const usersLoading = ref(false)
  const pending = ref<FarmAccess[]>([]) // คำขอเข้าชมฟาร์มเราที่ยังไม่ตัดสิน
  const unreadLetters = ref(0)
  const unreadReplies = ref(0)
  const myAvatar = ref<FarmAvatarConfig | null>(null)

  /** ตัวเลขแดงบนเมนู "หมู่บ้านฟาร์ม" */
  const badgeCount = computed(() => pending.value.length + unreadLetters.value + unreadReplies.value)

  async function loadUsers(force = false) {
    if (usersLoading.value) return
    if (users.value.length && !force) return
    usersLoading.value = true
    try {
      users.value = await villageApi.users()
      // เก็บหน้าตาตัวละครของตัวเองไว้ใช้ตอน render avatar โดยไม่ต้องยิง API ซ้ำ
      const auth = useAuthStore()
      const me = users.value.find((u) => u.id === auth.user?.id)
      if (me) myAvatar.value = me.farmAvatar
    } finally {
      usersLoading.value = false
    }
  }

  async function refreshInbox() {
    try {
      const box = await villageApi.inbox()
      pending.value = box.pending
      unreadLetters.value = box.unreadLetters
      unreadReplies.value = box.unreadReplies
    } catch {
      /* เงียบ — badge ไม่ใช่เรื่องคอขาดบาดตาย */
    }
  }

  async function saveAvatar(config: FarmAvatarConfig) {
    const updated = await villageApi.saveAvatar(config)
    myAvatar.value = updated.farmAvatar
    const auth = useAuthStore()
    const me = users.value.find((u) => u.id === auth.user?.id)
    if (me) me.farmAvatar = updated.farmAvatar
    return updated
  }

  /** ล้างตอน logout (กันข้อมูลคนก่อนค้างให้คนถัดไปเห็น) */
  function reset() {
    users.value = []
    pending.value = []
    unreadLetters.value = 0
    unreadReplies.value = 0
    myAvatar.value = null
  }

  return {
    users,
    usersLoading,
    pending,
    unreadLetters,
    unreadReplies,
    myAvatar,
    badgeCount,
    loadUsers,
    refreshInbox,
    saveAvatar,
    reset,
  }
})
