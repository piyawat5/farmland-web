<script setup lang="ts">
import { computed, ref } from 'vue'
import { useToast } from 'primevue/usetoast'
import { api, errorMessage } from '@/api'
import type { WaterAdvice, WaterState } from '@/api/types'
import WaterBottle from './WaterBottle.vue'
import { fmtDayLong, fmtTime, relDay } from '@/lib/date'
import { STATUS_TEXT, ammoniaNote, offText, rangeText, shortName } from '@/lib/water'

// ════════════════════════════════════════════════════════════════════
//  ค่าที่หลุดเกณฑ์ + ต้องทำอะไร (ข้อ 4.10.3) — "⚠ Mg ต่ำ → ใส่แมกนีเซียม 4 ช้อนแกง [ใส่แล้ว ✓]"
//  ใช้ที่หน้าน้ำ และหน้าผลหลังบันทึกค่าน้ำ
//  ค่าน้ำแบบใหม่ (state.v2): แอมโมเนียบอกค่าที่อ่าน + pH ทำให้เป็นพิษขึ้นกี่เท่า · อันตราย = กรอบแดง
//    ทุกใบจบด้วยลิงก์ "ปรับเกณฑ์ของฉัน" (ไปหน้าเกณฑ์ + สิ่งที่ต้องทำของค่านั้น · ข้อ 5.3)
// ════════════════════════════════════════════════════════════════════

const props = defineProps<{ state: WaterState }>()
const emit = defineEmits<{ changed: []; rule: [paramId: number] }>()
const toast = useToast()

const rows = computed(() => {
  const order = new Map(props.state.params.map((p, i) => [p.id, i]))
  return [...props.state.advice]
    .sort((a, b) => (order.get(a.paramId) ?? 0) - (order.get(b.paramId) ?? 0))
    .map((a) => ({
      a,
      p: props.state.params.find((x) => x.id === a.paramId)!,
      l: props.state.latest.find((x) => x.paramId === a.paramId)!,
    }))
})

const busy = ref<number | null>(null)
/** แก้จำนวนที่ใส่จริงก่อนกด "ใส่แล้ว" */
const custom = ref<{ paramId: number; amount: number | null } | null>(null)

async function act(a: WaterAdvice, amount?: number | null) {
  busy.value = a.paramId
  try {
    await api.water.act({ testId: a.testId, paramId: a.paramId, amount: amount ?? null })
    custom.value = null
    emit('changed')
  } catch (e) {
    toast.add({ severity: 'error', summary: errorMessage(e), life: 4000 })
  } finally {
    busy.value = null
  }
}
async function undo(a: WaterAdvice) {
  if (!a.done) return
  busy.value = a.paramId
  try {
    await api.water.undoAct(a.done.id)
    emit('changed')
  } catch (e) {
    toast.add({ severity: 'error', summary: errorMessage(e), life: 4000 })
  } finally {
    busy.value = null
  }
}
/** หัวการ์ด: แอมโมเนียแบบใหม่ = "แอมโมเนีย สูง" + บรรทัดอธิบาย pH (ตัวเลขเทียบเกณฑ์คือค่าที่ปรับแล้ว ไม่ใช่ค่าที่อ่าน) */
function headText(r: (typeof rows.value)[number]) {
  if (!r.l.ammonia) return offText(r.p, r.l.value, r.a.when)
  return `${shortName(r.p)} ${STATUS_TEXT[r.a.when]} (เกณฑ์ ${rangeText({ ...r.p, unit: '' })} เทียบที่ pH 8.0)`
}
const doneWord = (a: WaterAdvice) => (a.action === 'DOSE' ? 'ใส่แล้ว' : a.action ? 'ทำแล้ว' : 'รับทราบ')
</script>

<template>
  <ul class="fd-advice">
    <li v-for="r in rows" :key="r.a.paramId" :class="{ 'is-done': !!r.a.done, 'is-retest': r.a.action === 'RETEST' && !r.a.note, 'is-danger': !r.a.done && r.l.zone === 'danger' }">
      <div class="fd-advice-head">
        <WaterBottle :color="r.p.color" size="2.2rem" />
        <div class="min-w-0 flex-1">
          <div class="fd-advice-off">
            <i v-if="!r.a.done" class="pi pi-exclamation-triangle" />
            {{ headText(r) }}
          </div>
          <div v-if="r.l.ammonia" class="text-sm text-muted-color">{{ ammoniaNote(r.l.ammonia) }}</div>
          <div v-if="r.l.stale" class="text-sm text-muted-color">ค่าเดิม วัดเมื่อ{{ relDay(r.l.testedAt) === 'วันนี้' ? 'วันนี้' : fmtDayLong(r.l.testedAt) }} (ครั้งล่าสุดไม่ได้วัด)</div>
        </div>
      </div>

      <!-- ทำแล้ว -->
      <div v-if="r.a.done" class="fd-advice-done">
        <i class="pi pi-check-circle" />
        <span class="flex-1">{{ r.a.done.label }}{{ r.a.done.label === 'รับทราบแล้ว' ? '' : ' แล้ว' }} · {{ fmtTime(r.a.done.at) }}</span>
        <Button label="ยกเลิก" size="small" severity="secondary" text :loading="busy === r.a.paramId" @click="undo(r.a)" />
      </div>

      <!-- วัดซ้ำพรุ่งนี้ (ไม่มีอะไรให้ทำก่อน) -->
      <div v-else-if="r.a.action === 'RETEST' && !r.a.note" class="fd-advice-do">
        <span class="fd-advice-arrow">→</span>
        <span class="flex-1">{{ r.a.label }} <small class="text-muted-color">· ตั้งแจ้งเตือนวัดค่าน้ำให้แล้ว</small></span>
      </div>

      <!-- ยังไม่ได้ตั้งว่าต้องทำอะไร -->
      <div v-else-if="!r.a.action" class="fd-advice-do">
        <span class="flex-1 text-muted-color">ยังไม่ได้ตั้งว่าต้องทำอะไรเมื่อค่านี้{{ r.a.when === 'LOW' ? 'ต่ำ' : 'สูง' }}</span>
        <Button label="ตั้งเลย" size="small" severity="secondary" outlined @click="emit('rule', r.a.paramId)" />
        <Button label="รับทราบ" icon="pi pi-check" size="small" :loading="busy === r.a.paramId" @click="act(r.a)" />
      </div>

      <!-- ใส่สาร / แค่เตือน / ทำตามข้อความแล้ววัดซ้ำ -->
      <template v-else>
        <div class="fd-advice-do">
          <span class="fd-advice-arrow">→</span>
          <b class="flex-1 fd-advice-label">{{ r.a.label }}</b>
          <Button :label="`${doneWord(r.a)} ✓`" :loading="busy === r.a.paramId" @click="act(r.a)" />
        </div>
        <small v-if="r.a.action === 'RETEST'" class="text-muted-color">ตั้งแจ้งเตือนวัดค่าน้ำพรุ่งนี้ให้แล้ว</small>
        <div v-if="r.a.action === 'DOSE' && r.a.amount != null" class="fd-advice-custom">
          <template v-if="custom?.paramId === r.a.paramId">
            <span>ใส่จริง</span>
            <InputNumber v-model="custom.amount" :min="0" :max-fraction-digits="2" input-class="w-20" />
            <span>{{ r.a.unit }}</span>
            <Button label="บันทึก" size="small" :disabled="!custom.amount" :loading="busy === r.a.paramId" @click="act(r.a, custom.amount)" />
            <Button label="ยกเลิก" size="small" severity="secondary" text @click="custom = null" />
          </template>
          <button v-else type="button" class="fd-link" @click="custom = { paramId: r.a.paramId, amount: r.a.amount }">ใส่ไม่เท่านี้?</button>
        </div>
      </template>
      <button v-if="state.v2 && r.a.action" type="button" class="fd-link fd-advice-edit" @click="emit('rule', r.a.paramId)"><i class="pi pi-sliders-h" /> ปรับเกณฑ์ของฉัน</button>
    </li>
  </ul>
</template>

<style scoped lang="scss">
.fd-advice {
  list-style: none;
  margin: 0;
  padding: 0;
  display: flex;
  flex-direction: column;
  gap: 0.6rem;

  li {
    display: flex;
    flex-direction: column;
    gap: 0.55rem;
    padding: 0.85rem 1rem;
    border-radius: 1rem;
    border: 1px solid color-mix(in srgb, #f59e0b 45%, var(--surface-border));
    border-left: 6px solid #f59e0b;
    background: color-mix(in srgb, #f59e0b 7%, var(--surface-card));

    &.is-done {
      border-color: var(--surface-border);
      border-left-color: #22c55e;
      background: var(--surface-card);
    }
    &.is-retest {
      border-left-color: #0ea5e9;
      background: color-mix(in srgb, #0ea5e9 6%, var(--surface-card));
    }
    &.is-danger {
      border-color: #dc2626;
      border-left-color: #dc2626;
      background: color-mix(in srgb, #dc2626 8%, var(--surface-card));
      .fd-advice-off .pi {
        color: #dc2626;
      }
    }
  }
}
.fd-advice-head {
  display: flex;
  align-items: center;
  gap: 0.7rem;
}
.fd-advice-off {
  font-weight: 600;
  font-size: 1.05rem;
  .pi {
    color: #d97706;
    margin-right: 0.2rem;
  }
}
.fd-advice-do {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 0.5rem;
}
.fd-advice-arrow {
  font-size: 1.2rem;
  color: var(--text-color-secondary);
}
.fd-advice-label {
  font-size: 1.15rem;
}
.fd-advice-done {
  display: flex;
  align-items: center;
  gap: 0.5rem;
  color: #16a34a;
  font-weight: 600;
}
.fd-advice-custom {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 0.5rem;
  font-size: 0.95rem;
}
.fd-advice-edit {
  align-self: flex-end;
  font-size: 0.88rem;
}
.fd-link {
  background: none;
  border: 0;
  padding: 0;
  color: var(--p-primary-color);
  font: inherit;
  text-decoration: underline;
  cursor: pointer;
}
</style>
