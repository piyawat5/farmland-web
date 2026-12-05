<script setup lang="ts">
import { computed, onMounted, ref } from 'vue'
import { useToast } from 'primevue/usetoast'
import { api, errorMessage } from '@/api'
import { TOURS } from '@/lib/tours'
import { ARTICLES } from '@/content/learn'

// ════════════════════════════════════════════════════════════════════
//  หลังบ้าน: คลิป & บทความ (P8 + L1) — ลิงก์ YouTube/Facebook ต่อเรื่องในแท็บ "ใช้แอป" ของศูนย์การเรียนรู้
//  + รายการบทความพร้อมสถานะ (กดเผยแพร่ที่ท้ายบทความ หลังอ่านทวนแล้ว)
//  เรื่องทั้งหมดมาจาก lib/tours.ts · ว่าง = ไม่โชว์ปุ่ม "ดูคลิป" · บันทึกทีเดียวทั้งชุด
// ════════════════════════════════════════════════════════════════════

const toast = useToast()
const links = ref<Record<string, string>>({})
const saved = ref<Record<string, string>>({})
const published = ref<string[]>([])
const loading = ref(true)
const saving = ref(false)

onMounted(async () => {
  try {
    const c = await api.admin.content()
    saved.value = { ...c.videos }
    published.value = c.published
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
    <h1 class="page-title mb-1">บทความศูนย์การเรียนรู้</h1>
    <p class="page-sub mb-4">เนื้อหาอยู่ในโค้ดหน้าเว็บ · เปิดอ่านทวนแล้วกด "เผยแพร่" ท้ายบทความ · ร่าง = ลูกค้ายังไม่เห็น</p>
    <div v-if="loading" class="flex justify-center py-4"><ProgressSpinner style="width: 2.5rem; height: 2.5rem" /></div>
    <ul v-else class="fd-articles">
      <li v-for="a in ARTICLES" :key="a.key" :data-article="a.key">
        <router-link :to="`/learn/${a.key}`">
          <span class="text-xl" aria-hidden="true">{{ a.icon }}</span>
          <span class="flex-1 min-w-0">{{ a.title }}</span>
          <Tag v-if="published.includes(a.key)" value="เผยแพร่แล้ว" severity="success" />
          <Tag v-else value="ร่าง" severity="warn" icon="pi pi-eye-slash" />
          <i class="pi pi-chevron-right text-muted-color" />
        </router-link>
      </li>
    </ul>
  </div>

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
.fd-articles {
  list-style: none;
  margin: 0;
  padding: 0;

  a {
    display: flex;
    align-items: center;
    gap: 0.7rem;
    min-height: 3.2rem;
    padding: 0.4rem 0.2rem;
    color: inherit;
    border-bottom: 1px solid var(--surface-border);
  }
  li:last-child a {
    border-bottom: 0;
  }
}
.fd-clip {
  display: flex;
  align-items: flex-start;
  gap: 0.8rem;
  padding: 0.9rem 1rem;
  border-radius: 0.9rem;
  background: var(--surface-ground);
}
</style>
