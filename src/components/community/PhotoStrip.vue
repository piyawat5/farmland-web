<script setup lang="ts">
import { ref } from 'vue'
import { useToast } from 'primevue/usetoast'
import { api, errorMessage } from '@/api'
import type { BugPhoto } from '@/api/types'
import { MAX_PHOTOS } from '@/lib/community'
import { shrinkImage } from '@/lib/image'
import { openPhotos } from '@/lib/photoViewer'

// รูปแนบ (แจ้งปัญหา / ตอบกลับ) ไม่เกิน 3 รูป: ย่อ → อัป (kind=bug) · แตะดูใหญ่ · ✕ เอาออก
const photos = defineModel<BugPhoto[]>({ required: true })
/** true ระหว่างอัป — ฟอร์มต้องห้ามกดส่ง */
const busy = defineModel<boolean>('busy', { default: false })

const toast = useToast()
const input = ref<HTMLInputElement | null>(null)

async function onFile(e: Event) {
  const el = e.target as HTMLInputElement
  const files = [...(el.files ?? [])].slice(0, MAX_PHOTOS - photos.value.length)
  el.value = ''
  if (!files.length) return
  busy.value = true
  try {
    for (const f of files) {
      const img = await api.uploads.image(await shrinkImage(f), 'bug')
      photos.value = [...photos.value, { url: img.url, publicId: img.publicId }]
    }
  } catch (err) {
    toast.add({ severity: 'error', summary: 'อัปรูปไม่สำเร็จ', detail: errorMessage(err), life: 5000 })
  } finally {
    busy.value = false
  }
}

const view = (i: number) => openPhotos(photos.value.map((p, k) => ({ url: p.url, title: `รูปที่ ${k + 1}` })), i)
const remove = (i: number) => (photos.value = photos.value.filter((_, k) => k !== i))
</script>

<template>
  <div class="fd-strip">
    <input ref="input" type="file" accept="image/*" multiple class="hidden" @change="onFile" />
    <div v-for="(p, i) in photos" :key="p.url" class="fd-strip-item">
      <button type="button" class="fd-strip-img" :aria-label="`ดูรูปที่ ${i + 1}`" @click="view(i)">
        <img :src="p.url" alt="" />
      </button>
      <button type="button" class="fd-strip-x" aria-label="เอารูปออก" :disabled="busy" @click="remove(i)"><i class="pi pi-times" /></button>
    </div>
    <button v-if="photos.length < MAX_PHOTOS" type="button" class="fd-strip-add" :disabled="busy" @click="input?.click()">
      <ProgressSpinner v-if="busy" style="width: 1.6rem; height: 1.6rem" />
      <i v-else class="pi pi-image" />
      <span>{{ busy ? 'กำลังอัป…' : photos.length ? 'เพิ่มรูป' : 'แนบรูปหน้าจอ' }}</span>
    </button>
  </div>
</template>

<style scoped lang="scss">
.fd-strip {
  display: flex;
  flex-wrap: wrap;
  gap: 0.6rem;
}
.fd-strip-item {
  position: relative;
}
.fd-strip-img {
  display: block;
  width: 5.5rem;
  height: 5.5rem;
  padding: 0;
  border: 1px solid var(--surface-border);
  border-radius: 0.75rem;
  overflow: hidden;
  background: var(--surface-ground);
  cursor: zoom-in;
  img {
    width: 100%;
    height: 100%;
    object-fit: cover;
  }
}
.fd-strip-x {
  position: absolute;
  top: -0.45rem;
  right: -0.45rem;
  width: 1.75rem;
  height: 1.75rem;
  border-radius: 999px;
  border: 0;
  background: var(--p-red-500);
  color: #fff;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  cursor: pointer;
  i {
    font-size: 0.75rem;
  }
}
.fd-strip-add {
  display: inline-flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: 0.3rem;
  width: 5.5rem;
  height: 5.5rem;
  border: 2px dashed var(--surface-border);
  border-radius: 0.75rem;
  background: transparent;
  color: var(--text-color-secondary);
  font: inherit;
  font-size: 0.85rem;
  cursor: pointer;
  i {
    font-size: 1.3rem;
  }
  &:hover:not(:disabled) {
    border-color: var(--p-primary-color);
    color: var(--p-primary-color);
  }
}
</style>
