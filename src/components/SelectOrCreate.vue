<script setup lang="ts">
import { computed, onMounted, ref, watch } from 'vue'
import { useToast } from 'primevue/usetoast'
import { api, errorMessage } from '@/api'
import type { Contact, ContactType } from '@/api/types'

// ════════════════════════════════════════════════════════════════════
//  เลือกคู่ค้า + "เพิ่มใหม่" ได้ตรงนั้นเลย (ข้อ 4.14.5) — ไม่ต้องไปเมนูอื่นก่อน
//  ใช้กับคนขายปู (รับปูเข้า) และลูกค้า (ขายปู P6)
//  ชิปรายชื่อล่าสุดใต้ช่อง: เห็นคนที่เคยเพิ่มไว้ทันทีไม่ต้องกดเปิดรายการ
//  (เจอจริง: เพิ่มคนขายไว้ตอนล็อตแรก ล็อตถัดไปหาไม่เจอ เลยเพิ่มซ้ำอีกคน)
// ════════════════════════════════════════════════════════════════════

const model = defineModel<number | null>({ required: true })
const props = defineProps<{ type: ContactType; placeholder?: string }>()
/** คู่ค้าที่เลือกอยู่ (ทั้งก้อน — เช่น ใบเสร็จต้องใช้ชื่อ + เบอร์) */
const emit = defineEmits<{ change: [Contact | null] }>()

const toast = useToast()
const options = ref<Contact[]>([])
const loadFailed = ref(false)
const word = computed(() => (props.type === 'SELLER' ? 'คนขาย' : 'ลูกค้า'))
/** ล่าสุดก่อน (backend เรียงตามที่แก้ล่าสุด) */
const recent = computed(() => options.value.slice(0, 4))

async function load() {
  loadFailed.value = false
  try {
    options.value = await api.contacts.list(props.type)
  } catch {
    loadFailed.value = true
  }
  if (model.value != null) emit('change', options.value.find((o) => o.id === model.value) ?? null)
}
onMounted(load)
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

const norm = (s: string) => s.trim().replace(/\s+/g, ' ').toLowerCase()

async function create() {
  if (!name.value.trim() || saving.value) return
  // ชื่อซ้ำกับที่มีอยู่ = เลือกคนเดิมให้ ไม่สร้างซ้ำ
  const same = options.value.find((o) => norm(o.name) === norm(name.value))
  if (same) {
    model.value = same.id
    dialog.value = false
    toast.add({ severity: 'info', summary: `มี "${same.name}" อยู่แล้ว เลือกให้แล้ว`, life: 3000 })
    return
  }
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
  <div class="flex flex-col gap-2">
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
        :empty-message="`ยังไม่มี${word} กดปุ่ม + ข้างๆ เพื่อเพิ่ม`"
      >
        <template #option="{ option }">
          <div>
            <div>{{ option.name }}</div>
            <div v-if="option.phone" class="text-sm text-muted-color">{{ option.phone }}</div>
          </div>
        </template>
      </Select>
      <Button icon="pi pi-plus" severity="secondary" outlined :aria-label="`เพิ่ม${word}ใหม่`" v-tooltip.top="`เพิ่ม${word}ใหม่`" @click="openNew" />
    </div>

    <!-- รายชื่อล่าสุด แตะเลือกได้เลย -->
    <div v-if="recent.length" class="fd-recent" :aria-label="`${word}ล่าสุด`">
      <span class="text-sm text-muted-color">ล่าสุด:</span>
      <button v-for="c in recent" :key="c.id" type="button" class="fd-recent-chip" :class="{ 'is-on': model === c.id }" @click="model = model === c.id ? null : c.id">
        {{ c.name }}
      </button>
    </div>
    <button v-else-if="loadFailed" type="button" class="fd-retry" @click="load"><i class="pi pi-refresh" /> โหลดรายชื่อ{{ word }}ไม่ได้ แตะเพื่อลองใหม่</button>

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

<style scoped lang="scss">
.fd-recent {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 0.4rem;
}
.fd-recent-chip {
  min-height: 2.4rem;
  padding: 0 0.85rem;
  border-radius: 999px;
  border: 2px solid var(--surface-border);
  background: transparent;
  color: inherit;
  font: inherit;
  cursor: pointer;

  &.is-on {
    border-color: var(--p-primary-color);
    background: color-mix(in srgb, var(--p-primary-500) 16%, transparent);
    font-weight: 600;
  }
}
.fd-retry {
  align-self: flex-start;
  border: 0;
  background: none;
  padding: 0;
  color: var(--p-primary-color);
  font: inherit;
  cursor: pointer;
}
</style>
