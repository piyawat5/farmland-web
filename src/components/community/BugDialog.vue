<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { useToast } from 'primevue/usetoast'
import { api, errorMessage } from '@/api'
import type { BugDetail, BugPhoto } from '@/api/types'
import { BUG_STATUS } from '@/lib/community'
import { useAttentionStore } from '@/stores/attention'
import BugThread from './BugThread.vue'
import PhotoStrip from './PhotoStrip.vue'

// เรื่องที่แจ้ง 1 เรื่อง (ฝั่งผู้ใช้): เธรด + ช่องตอบกลับ · เปิดอ่าน = ⚠ "ทีมงานตอบแล้ว" หาย
const props = defineProps<{ bugId: number | null }>()
const emit = defineEmits<{ close: []; changed: [] }>()

const toast = useToast()
const attention = useAttentionStore()
const bug = ref<BugDetail | null>(null)
const loading = ref(false)
const text = ref('')
const photos = ref<BugPhoto[]>([])
const uploading = ref(false)
const sending = ref(false)

const open = computed({
  get: () => props.bugId != null,
  set: (v) => {
    if (!v) emit('close')
  },
})

watch(
  () => props.bugId,
  async (id) => {
    bug.value = null
    text.value = ''
    photos.value = []
    if (id == null) return
    loading.value = true
    try {
      const b = await api.bugs.get(id)
      if (props.bugId !== id) return
      bug.value = b
      void attention.load()
      emit('changed')
    } catch (e) {
      toast.add({ severity: 'error', summary: errorMessage(e), life: 4000 })
      emit('close')
    } finally {
      loading.value = false
    }
  },
  { immediate: true },
)

const reopens = computed(() => bug.value?.status === 'FIXED')

async function send() {
  if (!bug.value || !text.value.trim() || uploading.value) return
  sending.value = true
  try {
    bug.value = await api.bugs.comment(bug.value.id, { body: text.value.trim(), photos: photos.value })
    text.value = ''
    photos.value = []
    emit('changed')
  } catch (e) {
    toast.add({ severity: 'error', summary: errorMessage(e), life: 4000 })
  } finally {
    sending.value = false
  }
}
</script>

<template>
  <Dialog v-model:visible="open" modal :style="{ width: '38rem' }" :breakpoints="{ '640px': '100vw' }" :draggable="false" class="fd-bug-dialog">
    <template #header>
      <div class="flex items-center gap-2 flex-wrap">
        <span class="text-xl font-semibold">เรื่องที่แจ้ง</span>
        <Tag v-if="bug" :value="BUG_STATUS[bug.status].label" :severity="BUG_STATUS[bug.status].severity" :icon="BUG_STATUS[bug.status].icon" />
      </div>
    </template>
    <div v-if="loading || !bug" class="flex justify-center py-6"><ProgressSpinner style="width: 2.5rem; height: 2.5rem" /></div>
    <div v-else class="flex flex-col gap-4">
      <Message v-if="bug.status === 'NEED_INFO'" severity="warn" icon="pi pi-question-circle">ทีมงานขอข้อมูลเพิ่ม — ตอบด้านล่างได้เลย</Message>
      <BugThread :bug="bug" side="user" />

      <div class="fd-reply">
        <Textarea v-model="text" rows="2" auto-resize maxlength="4000" :placeholder="reopens ? 'ยังเป็นอยู่? พิมพ์บอกได้ (เรื่องจะเปิดใหม่)' : 'พิมพ์ตอบ / เล่าเพิ่ม'" class="w-full" />
        <PhotoStrip v-model="photos" v-model:busy="uploading" />
        <Button label="ส่ง" icon="pi pi-send" class="self-end fd-reply-send" :loading="sending" :disabled="!text.trim() || uploading" @click="send" />
      </div>
    </div>
  </Dialog>
</template>

<style scoped lang="scss">
.fd-reply {
  display: flex;
  flex-direction: column;
  gap: 0.75rem;
  padding-top: 0.75rem;
  border-top: 1px solid var(--surface-border);
}
</style>
