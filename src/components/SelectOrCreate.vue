<script setup lang="ts">
import { computed, onMounted, ref, watch } from 'vue'
import { useToast } from 'primevue/usetoast'
import { api, errorMessage } from '@/api'
import type { Contact, ContactType } from '@/api/types'

// ════════════════════════════════════════════════════════════════════
//  เลือกคู่ค้า + "เพิ่มใหม่" ได้ตรงนั้นเลย (ข้อ 4.14.5) — ไม่ต้องไปเมนูอื่นก่อน
//  ใช้กับคนขายปู (รับปูเข้า) และลูกค้า (ขายปู P6)
// ════════════════════════════════════════════════════════════════════

const model = defineModel<number | null>({ required: true })
const props = defineProps<{ type: ContactType; placeholder?: string }>()
/** คู่ค้าที่เลือกอยู่ (ทั้งก้อน — เช่น ใบเสร็จต้องใช้ชื่อ + เบอร์) */
const emit = defineEmits<{ change: [Contact | null] }>()

const toast = useToast()
const options = ref<Contact[]>([])
const word = computed(() => (props.type === 'SELLER' ? 'คนขาย' : 'ลูกค้า'))

onMounted(async () => {
  options.value = await api.contacts.list(props.type).catch(() => [])
  if (model.value != null) emit('change', options.value.find((o) => o.id === model.value) ?? null)
})
watch(model, (id) => emit('change', options.value.find((o) => o.id === id) ?? null))

const dialog = ref(false)
const name = ref('')
const phone = ref('')
const saving = ref(false)

function openNew() {
  name.value = ''
  phone.value = ''
  dialog.value = true
}

async function create() {
  if (!name.value.trim()) return
  saving.value = true
  try {
    const c = await api.contacts.create({ type: props.type, name: name.value, phone: phone.value || null })
    options.value = [c, ...options.value]
    model.value = c.id
    dialog.value = false
  } catch (e) {
    toast.add({ severity: 'error', summary: errorMessage(e), life: 4000 })
  } finally {
    saving.value = false
  }
}
</script>

<template>
  <div class="flex gap-2">
    <Select
      v-model="model"
      :options="options"
      option-label="name"
      option-value="id"
      :placeholder="placeholder ?? `เลือก${word}`"
      show-clear
      :filter="options.length > 8"
      filter-placeholder="ค้นหาชื่อ"
      class="flex-1 min-w-0"
      empty-message="ยังไม่มี — กดปุ่ม + ข้างๆ เพื่อเพิ่ม"
    >
      <template #option="{ option }">
        <div>
          <div>{{ option.name }}</div>
          <div v-if="option.phone" class="text-sm text-muted-color">{{ option.phone }}</div>
        </div>
      </template>
    </Select>
    <Button icon="pi pi-plus" severity="secondary" outlined :aria-label="`เพิ่ม${word}ใหม่`" v-tooltip.top="`เพิ่ม${word}ใหม่`" @click="openNew" />

    <Dialog v-model:visible="dialog" modal :header="`เพิ่ม${word}ใหม่`" :style="{ width: '24rem' }" :breakpoints="{ '480px': '94vw' }">
      <form class="flex flex-col gap-3" @submit.prevent="create">
        <label class="flex flex-col gap-1">
          <span>ชื่อ</span>
          <InputText v-model="name" autofocus :placeholder="type === 'SELLER' ? 'เช่น พี่หนึ่ง ตลาดมหาชัย' : 'เช่น คุณสมชาย ร้านอาหารทะเล'" />
        </label>
        <label class="flex flex-col gap-1">
          <span>เบอร์โทร (ไม่ใส่ก็ได้)</span>
          <InputText v-model="phone" inputmode="tel" />
        </label>
        <Button type="submit" label="เพิ่ม" icon="pi pi-check" :loading="saving" :disabled="!name.trim()" />
      </form>
    </Dialog>
  </div>
</template>
