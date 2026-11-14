<script setup lang="ts">
import { ref } from 'vue'
import { useToast } from 'primevue/usetoast'
import { api, errorMessage } from '@/api'
import type { UploadedImage } from '@/api/types'
import { shrinkImage } from '@/lib/image'
import { openPhotos } from '@/lib/photoViewer'

// ช่องรูปปู: ถ่าย/เลือกรูป → ย่อ → อัปโหลด · มีรูปแล้วแตะดูใหญ่ เปลี่ยน หรือลบได้
const photo = defineModel<UploadedImage | null>({ required: true })
/** true ระหว่างอัปโหลด — ฟอร์มต้องห้ามกดบันทึก (บทเรียน v1: กดก่อนอัปเสร็จ = รูปไม่ติด) */
const busy = defineModel<boolean>('busy', { default: false })
const props = defineProps<{ viewerTitle?: string }>()
const emit = defineEmits<{ uploaded: [UploadedImage] }>()

const toast = useToast()
const input = ref<HTMLInputElement | null>(null)

function pick() {
  input.value?.click()
}

async function onFile(e: Event) {
  const el = e.target as HTMLInputElement
  const file = el.files?.[0]
  el.value = '' // เลือกรูปเดิมซ้ำได้
  if (!file) return
  busy.value = true
  try {
    const img = await api.uploads.image(await shrinkImage(file), 'crab')
    photo.value = img
    emit('uploaded', img)
  } catch (err) {
    toast.add({ severity: 'error', summary: 'อัปรูปไม่สำเร็จ', detail: errorMessage(err), life: 5000 })
  } finally {
    busy.value = false
  }
}

function view() {
  if (photo.value) openPhotos([{ url: photo.value.url, title: props.viewerTitle ?? 'รูปปู' }])
}
</script>

<template>
  <div>
    <input ref="input" type="file" accept="image/*" class="hidden" @change="onFile" />
    <div v-if="photo" class="fd-photo">
      <button type="button" class="fd-photo-img" aria-label="ดูรูปใหญ่" @click="view">
        <img :src="photo.url" alt="รูปปู" />
        <span class="fd-photo-zoom"><i class="pi pi-search-plus" /></span>
      </button>
      <div class="flex flex-col gap-2">
        <Button label="เปลี่ยนรูป" icon="pi pi-camera" severity="secondary" outlined :loading="busy" @click="pick" />
        <Button label="ลบรูป" icon="pi pi-trash" severity="danger" text :disabled="busy" @click="photo = null" />
      </div>
    </div>
    <button v-else type="button" class="fd-photo-add" :disabled="busy" @click="pick">
      <ProgressSpinner v-if="busy" style="width: 2rem; height: 2rem" />
      <i v-else class="pi pi-camera" />
      <span>{{ busy ? 'กำลังอัปรูป…' : 'ถ่ายรูป / เลือกรูป' }}</span>
    </button>
  </div>
</template>

<style scoped lang="scss">
.fd-photo {
  display: flex;
  gap: 0.75rem;
  align-items: center;
}

.fd-photo-img {
  position: relative;
  width: 8rem;
  height: 6rem;
  padding: 0;
  border: 0;
  border-radius: 0.75rem;
  overflow: hidden;
  cursor: zoom-in;
  background: #000;

  img {
    width: 100%;
    height: 100%;
    object-fit: cover;
  }
}

.fd-photo-zoom {
  position: absolute;
  right: 0.35rem;
  bottom: 0.35rem;
  width: 1.9rem;
  height: 1.9rem;
  border-radius: 999px;
  display: flex;
  align-items: center;
  justify-content: center;
  background: rgba(0, 0, 0, 0.6);
  color: #fff;
}

.fd-photo-add {
  display: flex;
  align-items: center;
  justify-content: center;
  gap: 0.6rem;
  width: 100%;
  min-height: 3.5rem;
  border-radius: 0.75rem;
  border: 2px dashed var(--surface-border);
  background: transparent;
  color: var(--text-color);
  font: inherit;
  font-size: 1.05rem;
  cursor: pointer;

  i {
    font-size: 1.4rem;
    color: var(--p-primary-color);
  }
}
</style>
