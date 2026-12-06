<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { useConfirm } from 'primevue/useconfirm'
import { useToast } from 'primevue/usetoast'
import { api, errorMessage } from '@/api'
import type { WaterState } from '@/api/types'
import ComboSelect from '@/components/ComboSelect.vue'
import WaterBottle from './WaterBottle.vue'
import { PARAM_UNITS, targetHint } from '@/lib/water'
import { WATER_HELP } from '@/content/starter'
import { useAuthStore } from '@/stores/auth'

// ════════════════════════════════════════════════════════════════════
//  ตั้งเกณฑ์ค่าน้ำทีเดียวทุกค่า (ครั้งแรก · ⚠ water_targets_missing)
//  หน่วยแล้วแต่ชุดทดสอบของฟาร์ม (หยด / ppm …) — ค่าไหนไม่ได้วัด ปิดสวิตช์ไว้ (ไม่ขึ้นตอนบันทึก ไม่เตือน)
//  ระบบใหม่ได้ค่ามาตรฐาน (mg/L) อยู่แล้ว · "ใช้ค่ามาตรฐาน" = เกณฑ์ + กฎของ 8 ค่าหลักกลับเป็นค่ามาตรฐาน
//  L4 (สวิตช์ starter): เกณฑ์ที่ระบบตั้งให้ตอนสร้างระบบ (state.confirmNeeded) = โหมด "ตรวจเกณฑ์" มีคำอธิบายทีละค่า
//  ปุ่ม "ใช้เกณฑ์นี้" = บันทึกเกณฑ์ (backend จดว่าตรวจแล้ว)
// ════════════════════════════════════════════════════════════════════

const visible = defineModel<boolean>('visible', { required: true })
const props = defineProps<{ systemId: number; state: WaterState }>()
const emit = defineEmits<{ saved: [state: WaterState] }>()
const toast = useToast()
const confirm = useConfirm()
const auth = useAuthStore()
/** ตรวจเกณฑ์ที่ระบบตั้งไว้ให้ */
const confirming = computed(() => auth.has('starter') && !!props.state.confirmNeeded)
const resetting = ref(false)

type Row = { id: number; key: string | null; name: string; color: string; min: number | null; max: number | null; unit: string; active: boolean }
const rows = ref<Row[]>([])
const saving = ref(false)

watch(visible, (v) => {
  if (v) rows.value = props.state.params.map((p) => ({ id: p.id, key: p.key, name: p.name, color: p.color, min: p.min, max: p.max, unit: p.unit, active: p.active }))
})

/** ค่ามาตรฐาน (ตัวอย่างจางๆ ในช่องว่าง) · ค่าน้ำแบบใหม่ = เกณฑ์ใหม่ + อุณหภูมิ */
const hint = computed(() => targetHint(!!props.state.v2))
const coreCount = computed(() => (props.state.v2 ? 9 : 8))

const bad = (r: Row) => r.active && r.min != null && r.max != null && r.min > r.max
const missing = computed(() => rows.value.filter((r) => r.active && r.min == null && r.max == null).length)

function useDefaults() {
  confirm.require({
    header: 'ใช้ค่ามาตรฐาน?',
    message: `เกณฑ์และสิ่งที่ต้องทำเมื่อค่าต่ำ/สูง ของ ${coreCount.value} ค่าหลักจะเปลี่ยนเป็นค่ามาตรฐาน (หน่วย mg/L) · ค่าที่เพิ่มเองไม่เปลี่ยน · ผลวัดเดิมจะถูกเทียบกับเกณฑ์ใหม่`,
    acceptLabel: 'ใช้ค่ามาตรฐาน',
    rejectLabel: 'ไม่',
    accept: async () => {
      if (resetting.value) return
      resetting.value = true
      try {
        const st = await api.water.resetDefaults(props.systemId)
        toast.add({ severity: 'success', summary: 'ใช้ค่ามาตรฐานแล้ว', life: 2500 })
        visible.value = false
        emit('saved', st)
      } catch (e) {
        toast.add({ severity: 'error', summary: errorMessage(e), life: 4000 })
      } finally {
        resetting.value = false
      }
    },
  })
}

async function save() {
  if (rows.value.some(bad)) return
  saving.value = true
  try {
    const st = await api.water.saveTargets({
      systemId: props.systemId,
      items: rows.value.map((r) => ({ id: r.id, min: r.min, max: r.max, unit: r.unit ?? '', active: r.active })),
    })
    toast.add({ severity: 'success', summary: confirming.value ? 'ใช้เกณฑ์นี้แล้ว' : 'บันทึกเกณฑ์ค่าน้ำแล้ว', life: 2500 })
    visible.value = false
    emit('saved', st)
  } catch (e) {
    toast.add({ severity: 'error', summary: errorMessage(e), life: 4000 })
  } finally {
    saving.value = false
  }
}
</script>

<template>
  <Dialog v-model:visible="visible" modal :header="confirming ? 'ตรวจเกณฑ์ค่าน้ำ' : 'ตั้งเกณฑ์ค่าน้ำ'" :style="{ width: '40rem' }" :breakpoints="{ '640px': '100vw' }">
    <div class="flex flex-col gap-3">
      <div v-if="confirming" class="fd-intro"><i class="pi pi-info-circle" /> {{ WATER_HELP.intro }}</div>
      <p v-else class="m-0 text-muted-color">ใส่ช่วงที่ต้องการของแต่ละค่า ตามหน่วยของชุดทดสอบที่ใช้ · ค่าไหนไม่ได้วัด ปิดสวิตช์ไว้</p>
      <!-- ตรวจเกณฑ์ที่ตั้งให้ = เป็นค่ามาตรฐานอยู่แล้ว (คำอธิบายบนสุดบอกเรื่องหน่วยแล้ว) -->
      <div v-if="!confirming" class="fd-std">
        <span class="flex-1 text-sm text-muted-color">ค่ามาตรฐานใช้หน่วย mg/L · ชุดตรวจแบบนับหยดหรือหน่วยอื่น แก้ตัวเลขได้เลย</span>
        <Button label="ใช้ค่ามาตรฐาน" icon="pi pi-refresh" size="small" severity="secondary" outlined :loading="resetting" :disabled="saving" @click="useDefaults" />
      </div>
      <div v-for="r in rows" :key="r.id" class="fd-trow" :class="{ 'is-off': !r.active, 'is-bad': bad(r) }">
        <div class="fd-trow-head">
          <WaterBottle :color="r.color" size="2rem" />
          <span class="fd-trow-name">{{ r.name }}</span>
          <label class="fd-trow-switch">
            <span class="text-sm text-muted-color">{{ r.active ? 'วัด' : 'ไม่ได้วัด' }}</span>
            <ToggleSwitch v-model="r.active" :aria-label="`วัด${r.name}`" />
          </label>
        </div>
        <div v-if="confirming && r.key && WATER_HELP.params[r.key]" class="fd-trow-note">{{ WATER_HELP.params[r.key] }}</div>
        <div v-if="r.active" class="fd-trow-fields">
          <label class="fd-tfield">
            <span>ต่ำสุด</span>
            <InputNumber v-model="r.min" :min-fraction-digits="0" :max-fraction-digits="3" :use-grouping="false" locale="en-US" inputmode="decimal" :placeholder="(r.key && hint[r.key]?.min) || '-'" input-class="w-full" />
          </label>
          <span class="fd-tdash">-</span>
          <label class="fd-tfield">
            <span>สูงสุด</span>
            <InputNumber v-model="r.max" :min-fraction-digits="0" :max-fraction-digits="3" :use-grouping="false" locale="en-US" inputmode="decimal" :placeholder="(r.key && hint[r.key]?.max) || '-'" input-class="w-full" />
          </label>
          <label class="fd-tfield fd-tunit">
            <span>หน่วย</span>
            <ComboSelect v-model="r.unit" :options="PARAM_UNITS" placeholder="หน่วย" class="w-full" />
          </label>
        </div>
        <small v-if="bad(r)" class="text-red-500">ต่ำสุดต้องไม่มากกว่าสูงสุด</small>
      </div>
      <p v-if="missing" class="m-0 text-sm text-amber-600"><i class="pi pi-info-circle" /> ยังเว้นว่าง {{ missing }} ค่า บันทึกไว้ก่อนได้ เติมทีหลังก็ได้</p>
    </div>
    <template #footer>
      <Button label="ยกเลิก" severity="secondary" text :disabled="saving || resetting" @click="visible = false" />
      <Button :label="confirming ? 'ใช้เกณฑ์นี้' : 'บันทึกเกณฑ์'" icon="pi pi-check" :disabled="rows.some(bad)" :loading="saving" @click="save" />
    </template>
  </Dialog>
</template>

<style scoped lang="scss">
.fd-intro {
  padding: 0.7rem 0.9rem;
  border-radius: 0.9rem;
  border-left: 4px solid var(--p-primary-color);
  background: color-mix(in srgb, var(--p-primary-500) 10%, transparent);
}
.fd-trow-note {
  margin-top: -0.2rem;
  font-size: 0.9rem;
  color: var(--text-color-secondary);
}
.fd-std {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 0.5rem;
  padding: 0.6rem 0.8rem;
  border-radius: 0.9rem;
  background: color-mix(in srgb, var(--p-primary-500) 8%, transparent);
}
.fd-trow {
  display: flex;
  flex-direction: column;
  gap: 0.5rem;
  padding: 0.7rem 0.8rem;
  border-radius: 0.9rem;
  border: 1px solid var(--surface-border);
  &.is-off {
    opacity: 0.6;
  }
  &.is-bad {
    border-color: #ef4444;
  }
}
.fd-trow-head {
  display: flex;
  align-items: center;
  gap: 0.6rem;
}
.fd-trow-name {
  flex: 1;
  font-weight: 600;
  font-size: 1.05rem;
}
.fd-trow-switch {
  display: flex;
  align-items: center;
  gap: 0.45rem;
  cursor: pointer;
}
.fd-trow-fields {
  display: grid;
  grid-template-columns: minmax(0, 1fr) auto minmax(0, 1fr) minmax(0, 1.1fr);
  align-items: end;
  gap: 0.45rem;
}
.fd-tfield {
  display: flex;
  flex-direction: column;
  gap: 0.2rem;
  min-width: 0;
  > span {
    font-size: 0.8rem;
    color: var(--text-color-secondary);
  }
}
.fd-tdash {
  padding-bottom: 0.6rem;
  color: var(--text-color-secondary);
}
@media (max-width: 420px) {
  .fd-trow-fields {
    grid-template-columns: minmax(0, 1fr) auto minmax(0, 1fr);
  }
  .fd-tunit {
    grid-column: 1 / -1;
  }
}
</style>
