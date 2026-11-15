<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { useRouter } from 'vue-router'
import { useToast } from 'primevue/usetoast'
import { api, errorMessage } from '@/api'
import type { BugPhoto } from '@/api/types'
import { bugReport, deviceInfo, deviceLabel } from '@/lib/community'
import PhotoStrip from './PhotoStrip.vue'

// ════════════════════════════════════════════════════════════════════
//  แจ้งปัญหา (ตัวเดียวทั้งแอป · mount ใน AppLayout · เปิดด้วย openBugReport())
//  ผู้ใช้แค่เล่า + แนบรูป — หน้า/เครื่องที่ใช้ แนบให้เอง (โชว์ให้เห็นว่าแนบอะไรไป)
// ════════════════════════════════════════════════════════════════════

const toast = useToast()
const router = useRouter()

const body = ref('')
const photos = ref<BugPhoto[]>([])
const uploading = ref(false)
const sending = ref(false)
const device = ref(deviceInfo())

watch(
  () => bugReport.open,
  (open) => {
    if (!open) return
    device.value = deviceInfo()
  },
)

const canSend = computed(() => body.value.trim().length > 0 && !uploading.value && !sending.value)

async function send() {
  if (!canSend.value) return
  sending.value = true
  try {
    const b = await api.bugs.create({
      body: body.value.trim(),
      photos: photos.value,
      page: bugReport.page,
      pageTitle: bugReport.pageTitle,
      device: device.value,
    })
    bugReport.open = false
    bugReport.sent++
    body.value = ''
    photos.value = []
    toast.add({ severity: 'success', summary: 'ส่งเรื่องแล้ว ขอบคุณครับ 🙏', detail: 'ทีมงานจะตอบในเรื่องนี้ — ดูได้ที่เมนู ไอเดีย & แจ้งปัญหา', life: 5000 })
    if (router.currentRoute.value.name !== 'community') return
    await router.replace({ name: 'community', query: { tab: 'bugs', bug: String(b.id) } })
  } catch (e) {
    toast.add({ severity: 'error', summary: errorMessage(e), life: 5000 })
  } finally {
    sending.value = false
  }
}
</script>

<template>
  <Dialog v-model:visible="bugReport.open" modal header="แจ้งปัญหา" :style="{ width: '34rem' }" :breakpoints="{ '640px': '96vw' }" :draggable="false">
    <div class="flex flex-col gap-4">
      <label class="flex flex-col gap-2">
        <span class="font-medium">เกิดอะไรขึ้น?</span>
        <Textarea v-model="body" rows="5" auto-resize maxlength="4000" placeholder="เช่น กดบันทึกเช็คปูแล้วหมุนค้าง ไม่ยอมปิด" class="fd-bug-text" />
      </label>

      <div class="flex flex-col gap-2">
        <span class="font-medium">รูปหน้าจอ <span class="text-muted-color font-normal">(ถ้ามี ไม่เกิน 3 รูป)</span></span>
        <PhotoStrip v-model="photos" v-model:busy="uploading" />
      </div>

      <div class="fd-bug-auto">
        <i class="pi pi-info-circle" />
        <div class="flex flex-col gap-1 min-w-0">
          <span>ระบบแนบให้เองเพื่อช่วยหาสาเหตุ:</span>
          <span v-if="bugReport.pageTitle || bugReport.page">หน้า: <b>{{ bugReport.pageTitle || bugReport.page }}</b></span>
          <span>เครื่อง: {{ deviceLabel(device) }}</span>
        </div>
      </div>
    </div>
    <template #footer>
      <Button label="ยกเลิก" severity="secondary" text @click="bugReport.open = false" />
      <Button label="ส่งเรื่อง" icon="pi pi-send" :loading="sending" :disabled="!canSend" class="fd-bug-send" @click="send" />
    </template>
  </Dialog>
</template>

<style scoped lang="scss">
.fd-bug-text {
  width: 100%;
  font-size: 1rem;
}
.fd-bug-auto {
  display: flex;
  gap: 0.6rem;
  padding: 0.75rem;
  border-radius: 0.75rem;
  background: var(--surface-ground);
  color: var(--text-color-secondary);
  font-size: 0.9rem;
  i {
    margin-top: 0.15rem;
  }
}
</style>
