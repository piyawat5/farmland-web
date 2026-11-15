<script setup lang="ts">
import { computed, onMounted, ref } from 'vue'
import { useToast } from 'primevue/usetoast'
import { api, errorMessage } from '@/api'
import { TOURS } from '@/lib/tours'

// ════════════════════════════════════════════════════════════════════
//  หลังบ้าน: คลิปสอน (P8) — ลิงก์ YouTube/Facebook ต่อเรื่องในหน้า "สอนใช้งาน"
//  เรื่องทั้งหมดมาจาก lib/tours.ts · ว่าง = ไม่โชว์ปุ่ม "ดูคลิป" · บันทึกทีเดียวทั้งชุด
// ════════════════════════════════════════════════════════════════════

const toast = useToast()
const links = ref<Record<string, string>>({})
const saved = ref<Record<string, string>>({})
const loading = ref(true)
const saving = ref(false)

onMounted(async () => {
  try {
    const c = await api.admin.content()
    saved.value = { ...c.videos }
    links.value = Object.fromEntries(TOURS.map((t) => [t.key, c.videos[t.key] ?? '']))
  } catch (e) {
    toast.add({ severity: 'error', summary: errorMessage(e), life: 4000 })
  } finally {
    loading.value = false
  }
})

const bad = (u: string) => !!u.trim() && !/^https?:\/\/\S+$/i.test(u.trim())
const dirty = computed(() => TOURS.some((t) => (links.value[t.key] ?? '').trim() !== (saved.value[t.key] ?? '')))
const hasBad = computed(() => TOURS.some((t) => bad(links.value[t.key] ?? '')))
const filled = computed(() => TOURS.filter((t) => (links.value[t.key] ?? '').trim()).length)

async function save() {
  if (hasBad.value) return
  saving.value = true
  try {
    // ส่งทุกเรื่องที่หน้าเว็บรู้จัก + เก็บลิงก์ของเรื่องที่เลิกใช้ไว้ตามเดิม (ไม่ลบทิ้งเงียบๆ)
    const videos = { ...saved.value, ...Object.fromEntries(TOURS.map((t) => [t.key, (links.value[t.key] ?? '').trim()])) }
    const c = await api.admin.saveContent({ videos })
    saved.value = { ...c.videos }
    toast.add({ severity: 'success', summary: 'บันทึกแล้ว', life: 2000 })
  } catch (e) {
    toast.add({ severity: 'error', summary: errorMessage(e), life: 4000 })
  } finally {
    saving.value = false
  }
}
</script>

<template>
  <div class="card">
    <div class="flex flex-wrap items-start gap-3 mb-4">
      <div class="flex-1 min-w-0">
        <h1 class="page-title mb-1">คลิปสอน</h1>
        <p class="page-sub m-0">ลิงก์ YouTube / Facebook ต่อเรื่อง · ว่าง = ไม่โชว์ปุ่ม "ดูคลิป" · ใส่แล้ว {{ filled }}/{{ TOURS.length }} เรื่อง</p>
      </div>
      <Button label="บันทึก" icon="pi pi-check" :loading="saving" :disabled="!dirty || hasBad" class="fd-learn-save" @click="save" />
    </div>

    <div v-if="loading" class="flex justify-center py-6"><ProgressSpinner style="width: 2.5rem; height: 2.5rem" /></div>
    <div v-else class="flex flex-col gap-3">
      <label v-for="t in TOURS" :key="t.key" class="fd-clip" :data-topic="t.key">
        <span class="text-2xl" aria-hidden="true">{{ t.icon }}</span>
        <div class="flex flex-col gap-2 flex-1 min-w-0">
          <span class="font-medium">{{ t.title }}</span>
          <InputText v-model="links[t.key]" maxlength="500" placeholder="https://youtu.be/…" :invalid="bad(links[t.key] ?? '')" class="w-full" />
          <small v-if="bad(links[t.key] ?? '')" class="text-red-500">ลิงก์ต้องขึ้นต้นด้วย http:// หรือ https://</small>
        </div>
      </label>
    </div>
  </div>
</template>

<style scoped lang="scss">
.fd-clip {
  display: flex;
  align-items: flex-start;
  gap: 0.8rem;
  padding: 0.9rem 1rem;
  border-radius: 0.9rem;
  background: var(--surface-ground);
}
</style>
