<script setup lang="ts">
import { computed, onMounted, watch } from 'vue'
import { useRouter } from 'vue-router'
import { useSystemStore } from '@/stores/system'
import { useAuthStore } from '@/stores/auth'

// ════════════════════════════════════════════════════════════════════
//  /village/my-farm — ตัวห่อบาง ๆ ให้เมนู "ฟาร์มของฉัน" มี path คงที่
//  (route จริงที่ render ฟาร์มคือ /village/farm/:systemId ซึ่งมี param
//   จึงอยู่ใน hiddenRoutes ไม่ใช่ navRoutes — ไม่งั้นเมนูจะขึ้นรายการที่คลิกแล้วพัง)
// ════════════════════════════════════════════════════════════════════
const router = useRouter()
const systemStore = useSystemStore()
const auth = useAuthStore()

/** ระบบที่เราเป็นเจ้าของ — ใช้ระบบที่เลือกอยู่ก่อน ถ้าไม่ใช่ของเราค่อยหาอันแรกที่เป็นของเรา */
const target = computed(() => {
  const list = systemStore.systems ?? []
  const active = list.find((s) => s.id === systemStore.activeId)
  if (active && auth.canEditSystem(active)) return active
  return list.find((s) => auth.canEditSystem(s)) ?? active ?? list[0] ?? null
})

function go() {
  const t = target.value
  if (t) router.replace(`/village/farm/${t.id}`)
}

onMounted(async () => {
  if (!systemStore.systems?.length) await systemStore.load()
  go()
})
watch(target, go)
</script>

<template>
  <div class="pa-6 text-center">
    <template v-if="target">
      <v-progress-circular indeterminate color="primary" class="mb-3" />
      <div class="text-medium-emphasis">กำลังเข้าฟาร์ม…</div>
    </template>
    <template v-else>
      <v-icon icon="mdi-home-alert" size="48" class="mb-2 text-medium-emphasis" />
      <div class="text-h6 mb-1">ยังไม่มีฟาร์ม</div>
      <div class="text-medium-emphasis mb-4">สร้างระบบปูก่อน แล้วค่อยกลับมาเดินเล่นในฟาร์มของคุณ</div>
      <v-btn color="primary" variant="flat" prepend-icon="mdi-plus" to="/crabs">ไปสร้างระบบปู</v-btn>
    </template>
  </div>
</template>
