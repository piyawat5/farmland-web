<script setup lang="ts">
import { computed, onBeforeUnmount, ref, watch } from 'vue'
import FarmAvatar from './FarmAvatar.vue'
import { avatarFromUserId } from '@/lib/village/avatarParts'
import { villageApi } from '@/services'
import { useAuthStore } from '@/stores/auth'
import { useVillageStore } from '@/stores/village'
import { useUiStore } from '@/stores/ui'
import { onRealtime, realtimeMode } from '@/lib/realtime'
import type { FarmAccess } from '@/types/api'

// ════════════════════════════════════════════════════════════════════
//  ป๊อปอัพ "มีคนขอเข้าชมฟาร์ม" (ข้อ 1.4)
//  mount ไว้ที่ App.vue → เด้งได้ทุกหน้า ไม่ว่าเจ้าของกำลังทำอะไรอยู่
//
//  ⚠️ ต้องลงทะเบียน onRealtime ใน watch(isAuthenticated) ไม่ใช่ onMounted:
//     stopRealtime() ตอน logout ล้าง handlers ทั้งหมด → ถ้าลงทะเบียนตอน mount
//     พอ login ใหม่ component นี้จะหูหนวกโดยไม่มี error อะไรเลย
// ════════════════════════════════════════════════════════════════════
const auth = useAuthStore()
const village = useVillageStore()
const ui = useUiStore()

const queue = ref<FarmAccess[]>([])
const busy = ref(false)
let off: (() => void) | null = null
let pollTimer: number | null = null

const current = computed(() => queue.value[0] ?? null)
const show = computed(() => !!current.value)

function push(a: FarmAccess) {
  if (queue.value.some((q) => q.id === a.id)) return
  queue.value = [...queue.value, a]
}

/** ดึงคำขอที่ค้างจาก server — ใช้ตอนเข้าแอป, ตอน WS ต่อกลับ, และตอน polling */
async function backfill() {
  await village.refreshInbox()
  for (const p of village.pending) push(p)
}

function attach() {
  off?.()
  off = onRealtime((e) => {
    if (e.t === 'village.request') {
      push(e.access as FarmAccess)
      village.refreshInbox()
    } else if (e.t === 'village.letter') {
      village.refreshInbox() // badge เด้งแม้ไม่ได้อยู่ในฟาร์ม
    } else if (e.t === 'realtime.open') {
      void backfill() // ต่อกลับแล้ว — เก็บของที่พลาดไปตอนสายหลุด
    }
  })
}

watch(
  () => auth.isAuthenticated,
  (ok) => {
    if (ok) {
      attach()
      void backfill()
    } else {
      off?.()
      off = null
      queue.value = []
    }
  },
  { immediate: true },
)

// WS ใช้ไม่ได้ → ถามเองทุก 20 วิ (ป๊อปอัพยังทำงาน แค่ช้ากว่าเดิม)
watch(
  realtimeMode,
  (m) => {
    if (pollTimer) window.clearInterval(pollTimer)
    pollTimer = null
    if (m === 'polling' && auth.isAuthenticated) {
      pollTimer = window.setInterval(backfill, 20000)
    }
  },
  { immediate: true },
)
onBeforeUnmount(() => {
  off?.()
  if (pollTimer) window.clearInterval(pollTimer)
})

async function decide(approve: boolean) {
  const a = current.value
  if (!a) return
  busy.value = true
  try {
    if (approve) await villageApi.approveAccess(a.id)
    else await villageApi.denyAccess(a.id)
    ui.success(
      approve ? `อนุญาตให้ ${a.visitor?.name ?? 'ผู้ขอ'} เข้าชมฟาร์มแล้ว` : 'ปฏิเสธคำขอแล้ว',
    )
    queue.value = queue.value.slice(1)
    village.refreshInbox()
  } catch (e) {
    ui.error(e)
  } finally {
    busy.value = false
  }
}

/** ปิดไว้ก่อน — คำขอยังอยู่ในกล่องขาเข้า ตัดสินทีหลังได้ที่หน้าหมู่บ้าน */
function later() {
  queue.value = queue.value.slice(1)
}
</script>

<template>
  <v-dialog :model-value="show" max-width="420" persistent>
    <v-card v-if="current" class="visit-card">
      <div class="visit-head">
        <v-icon icon="mdi-hand-wave" size="22" />
        <span class="text-subtitle-1 font-weight-medium">มีคนขอเข้าชมฟาร์มของคุณ</span>
      </div>

      <v-card-text class="text-center">
        <FarmAvatar
          :config="current.visitor?.farmAvatar ?? avatarFromUserId(current.visitor?.id ?? 1)"
          :size="110"
          walking
          class="mb-2"
        />
        <div class="d-flex align-center justify-center ga-2 mb-1">
          <v-avatar size="24">
            <v-img v-if="current.visitor?.avatarUrl" :src="current.visitor.avatarUrl" />
            <v-icon v-else icon="mdi-account-circle" size="24" />
          </v-avatar>
          <span class="text-h6">{{ current.visitor?.name ?? 'ผู้ใช้' }}</span>
        </div>
        <v-sheet v-if="current.message" class="msg pa-3 mt-2" rounded="lg">
          "{{ current.message }}"
        </v-sheet>
        <div class="text-caption text-medium-emphasis mt-3">
          อนุญาตครั้งเดียวเข้าได้ตลอด — ถอนสิทธิ์ทีหลังได้ที่เมนูหมู่บ้านฟาร์ม
        </div>
        <div v-if="queue.length > 1" class="text-caption text-medium-emphasis mt-1">
          มีคำขออื่นรออีก {{ queue.length - 1 }} รายการ
        </div>
      </v-card-text>

      <v-card-actions class="px-4 pb-4">
        <v-btn variant="text" :disabled="busy" @click="later">ไว้ก่อน</v-btn>
        <v-spacer />
        <v-btn variant="tonal" :loading="busy" @click="decide(false)">ปฏิเสธ</v-btn>
        <v-btn color="success" variant="flat" prepend-icon="mdi-check" :loading="busy" @click="decide(true)">
          อนุญาต
        </v-btn>
      </v-card-actions>
    </v-card>
  </v-dialog>
</template>

<style scoped>
.visit-card {
  border-radius: 16px !important;
  overflow: hidden;
}
.visit-head {
  display: flex;
  align-items: center;
  gap: 8px;
  padding: 12px 16px;
  background: rgb(var(--v-theme-primary));
  color: rgb(var(--v-theme-on-primary));
}
.msg {
  background: rgba(var(--v-theme-on-surface), 0.06);
  font-style: italic;
  white-space: pre-wrap;
  word-break: break-word;
}
</style>
