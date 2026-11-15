<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { useToast } from 'primevue/usetoast'
import { api, errorMessage } from '@/api'
import type { Idea } from '@/api/types'

// เสนอไอเดียใหม่ / แก้ของตัวเอง (ตอนยังรอพิจารณา)
const props = defineProps<{ edit: Idea | null }>()
const open = defineModel<boolean>('open', { required: true })
const emit = defineEmits<{ saved: [Idea] }>()

const toast = useToast()
const title = ref('')
const body = ref('')
const saving = ref(false)

watch(open, (v) => {
  if (!v) return
  title.value = props.edit?.title ?? ''
  body.value = props.edit?.body ?? ''
})

const tooShort = computed(() => title.value.trim().length < 3)

async function save() {
  if (tooShort.value) return
  saving.value = true
  try {
    const input = { title: title.value.trim(), body: body.value.trim() || null }
    const idea = props.edit ? await api.ideas.update(props.edit.id, input) : await api.ideas.create(input)
    open.value = false
    emit('saved', idea)
    toast.add({ severity: 'success', summary: props.edit ? 'แก้แล้ว' : 'ส่งไอเดียแล้ว ขอบคุณครับ 💡', life: 3000 })
  } catch (e) {
    toast.add({ severity: 'error', summary: errorMessage(e), life: 5000 })
  } finally {
    saving.value = false
  }
}
</script>

<template>
  <Dialog v-model:visible="open" modal :header="edit ? 'แก้ไอเดีย' : 'เสนอไอเดีย'" :style="{ width: '32rem' }" :breakpoints="{ '640px': '96vw' }" :draggable="false">
    <div class="flex flex-col gap-4">
      <label class="flex flex-col gap-2">
        <span class="font-medium">อยากให้ระบบทำอะไรได้?</span>
        <InputText v-model="title" maxlength="120" placeholder="เช่น แจ้งเตือนผ่าน LINE" class="fd-idea-title" @keydown.enter="save" />
      </label>
      <label class="flex flex-col gap-2">
        <span class="font-medium">เล่าเพิ่ม <span class="text-muted-color font-normal">(ไม่ใส่ก็ได้)</span></span>
        <Textarea v-model="body" rows="4" auto-resize maxlength="3000" placeholder="ใช้ตอนไหน ช่วยเรื่องอะไร" class="w-full" />
      </label>
      <p class="m-0 text-sm text-muted-color">ทุกคนเห็นไอเดียนี้และกด ❤ ได้ · ทีมงานจะตอบใต้ไอเดีย</p>
    </div>
    <template #footer>
      <Button label="ยกเลิก" severity="secondary" text @click="open = false" />
      <Button :label="edit ? 'บันทึก' : 'ส่งไอเดีย'" icon="pi pi-check" :loading="saving" :disabled="tooShort" class="fd-idea-save" @click="save" />
    </template>
  </Dialog>
</template>
