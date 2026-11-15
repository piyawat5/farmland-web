<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { api, errorMessage } from '@/api'
import type { FarmLogbook } from '@/api/types'
import { fmtDayWithRel, fmtTime } from '@/lib/date'

// ════════════════════════════════════════════════════════════════════
//  สมุดฟาร์ม (แท่นหนังสือในฟาร์ม) — ค่าน้ำ 10 ครั้งล่าสุด + เกณฑ์ของฟาร์มนั้น
//  แขกอ่านได้เพราะเป็น "ข้อมูลการเลี้ยง" (เรียนรู้จากเพื่อนบ้าน) — ไม่มีโน้ตที่เจ้าของพิมพ์
// ════════════════════════════════════════════════════════════════════
const open = defineModel<boolean>('open', { required: true })
const props = defineProps<{ systemId: number; farmName?: string | null }>()

const book = ref<FarmLogbook | null>(null)
const error = ref<string | null>(null)
const loading = ref(false)

watch(open, async (v) => {
  if (!v) return
  loading.value = true
  error.value = null
  try {
    book.value = await api.village.logbook(props.systemId)
  } catch (e) {
    error.value = errorMessage(e)
  } finally {
    loading.value = false
  }
})

const params = computed(() => book.value?.params ?? [])
const fmt = (n: number) => n.toLocaleString('th-TH', { maximumFractionDigits: 2 })
const range = (p: FarmLogbook['params'][number]) =>
  p.min == null && p.max == null ? 'ยังไม่ตั้งเกณฑ์' : p.min != null && p.max != null ? `${fmt(p.min)}–${fmt(p.max)}` : p.min != null ? `≥ ${fmt(p.min)}` : `≤ ${fmt(p.max!)}`
const valueOf = (t: FarmLogbook['tests'][number], id: number) => t.values.find((v) => v.paramId === id)
</script>

<template>
  <Dialog v-model:visible="open" modal :header="`📖 สมุดฟาร์ม${farmName ? ` · ${farmName}` : ''}`" :style="{ width: '44rem' }" :breakpoints="{ '760px': '98vw' }" :draggable="false" class="fd-book-dialog">
    <div v-if="loading" class="py-6 text-center"><ProgressSpinner style="width: 2.5rem; height: 2.5rem" /></div>
    <Message v-else-if="error" severity="warn">{{ error }}</Message>
    <template v-else-if="book">
      <p v-if="!params.length" class="m-0 py-4 text-center text-muted-color">ฟาร์มนี้ยังไม่ได้ตั้งค่าน้ำ</p>
      <template v-else>
        <div class="font-semibold mb-2">เกณฑ์ค่าน้ำของฟาร์มนี้</div>
        <div class="bk-params">
          <div v-for="p in params" :key="p.id" class="bk-param">
            <span class="bk-dot" :style="{ background: p.color }" />
            <span class="font-medium">{{ p.name }}</span>
            <span class="text-muted-color text-sm">{{ range(p) }} {{ p.unit }}</span>
          </div>
        </div>

        <div class="font-semibold mt-4 mb-2">วัดค่าน้ำ {{ book.tests.length }} ครั้งล่าสุด</div>
        <p v-if="!book.tests.length" class="m-0 text-muted-color">ยังไม่เคยบันทึกค่าน้ำ</p>
        <div v-for="t in book.tests" :key="t.id" class="bk-test">
          <div class="text-sm text-muted-color mb-1">{{ fmtDayWithRel(t.testedAt) }} {{ fmtTime(t.testedAt) }}</div>
          <div class="flex flex-wrap gap-2">
            <template v-for="p in params" :key="p.id">
              <span v-if="valueOf(t, p.id)" class="bk-chip" :class="`is-${valueOf(t, p.id)!.status.toLowerCase()}`">
                {{ p.name }} {{ fmt(valueOf(t, p.id)!.value) }}
                <template v-if="valueOf(t, p.id)!.status === 'LOW'"> ↓</template>
                <template v-else-if="valueOf(t, p.id)!.status === 'HIGH'"> ↑</template>
              </span>
            </template>
          </div>
        </div>
      </template>
    </template>
    <template #footer>
      <Button label="ปิด" @click="open = false" />
    </template>
  </Dialog>
</template>

<style scoped>
.bk-params {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(180px, 1fr));
  gap: 6px 14px;
}
.bk-param {
  display: flex;
  align-items: center;
  gap: 6px;
}
.bk-dot {
  width: 12px;
  height: 12px;
  flex: 0 0 auto;
  border-radius: 50%;
}
.bk-test {
  padding: 8px 0;
  border-top: 1px solid var(--p-content-border-color);
}
.bk-chip {
  padding: 2px 10px;
  border-radius: 999px;
  border: 1px solid var(--p-content-border-color);
  font-size: 0.9rem;
}
.bk-chip.is-ok {
  border-color: color-mix(in srgb, var(--p-green-500) 60%, transparent);
  background: color-mix(in srgb, var(--p-green-500) 14%, transparent);
}
.bk-chip.is-low,
.bk-chip.is-high {
  border-color: color-mix(in srgb, var(--p-red-500) 60%, transparent);
  background: color-mix(in srgb, var(--p-red-500) 14%, transparent);
  font-weight: 600;
}
</style>
