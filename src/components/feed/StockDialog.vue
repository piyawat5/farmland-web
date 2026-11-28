<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { useConfirm } from 'primevue/useconfirm'
import { useToast } from 'primevue/usetoast'
import { api, errorMessage } from '@/api'
import type { FeedItem, StockMove } from '@/api/types'
import { fmtDayShort, fmtTime } from '@/lib/date'
import { EMOJIS, fmtKgNum, guessPiecesPerKg } from '@/lib/feed'
import { inputNum } from '@/lib/format'

// ════════════════════════════════════════════════════════════════════
//  สต็อกอาหาร 1 อย่าง: + ซื้อ (ราคาไม่ใส่ก็ได้) · นับใหม่ (มีจริงเท่านี้) · ประวัติ · เพิ่มอาหารใหม่ · แก้/ลบ
//  ซื้อ/นับ "เป็นกิโล" ได้ (คนส่วนใหญ่ไม่ได้นับหอยทีละตัว): กก. × "1 กก. ได้กี่ชิ้น" = ชิ้น
//  ค่าชิ้นต่อกิโลเดาจากชื่อให้ก่อน (หอย ~30) แก้ได้ · ระบบจำค่าที่ใช้ล่าสุดไว้ที่อาหารนั้น
// ════════════════════════════════════════════════════════════════════

export type StockAction = 'buy' | 'count' | 'history' | 'new' | 'edit'
const props = defineProps<{ item: FeedItem | null; action: StockAction | null }>()
const emit = defineEmits<{ close: []; saved: [] }>()
const toast = useToast()
const confirm = useConfirm()

const BY_KEY = 'farmland.v2.feedBuyBy'
type By = 'piece' | 'kg'
function readBy(): Record<string, By> {
  try {
    return JSON.parse(localStorage.getItem(BY_KEY) ?? '{}')
  } catch {
    return {}
  }
}

const qty = ref<number | null>(null)
const kg = ref<number | null>(null)
const perKg = ref<number | null>(null)
const by = ref<By>('piece')
const price = ref<number | null>(null)
const name = ref('')
const emoji = ref('🐟')
const unit = ref('ชิ้น')
const saving = ref(false)
const moves = ref<StockMove[]>([])

const open = computed(() => props.action != null)
watch(
  () => [props.action, props.item?.id],
  async () => {
    const it = props.item
    qty.value = props.action === 'count' ? (it?.stockSet ? it.qty : null) : null
    kg.value = null
    perKg.value = it ? (it.piecesPerKg ?? guessPiecesPerKg(it.name)) : null
    // เคยซื้อเป็นกิโล = เปิดมาเป็นกิโลเลย (จำต่ออาหารในเครื่อง)
    by.value = it ? (readBy()[it.id] ?? (it.piecesPerKg ? 'kg' : 'piece')) : 'piece'
    price.value = null
    name.value = props.action === 'edit' && it ? it.name : ''
    emoji.value = props.action === 'edit' && it ? (it.emoji ?? '🐟') : '🐟'
    unit.value = props.action === 'edit' && it ? it.unit : 'ชิ้น'
    moves.value = []
    if (props.action === 'history' && it) {
      try {
        moves.value = await api.feed.moves(it.id)
      } catch (e) {
        toast.add({ severity: 'error', summary: errorMessage(e), life: 4000 })
      }
    }
  },
)
watch(by, (v) => {
  const it = props.item
  if (!it) return
  try {
    localStorage.setItem(BY_KEY, JSON.stringify({ ...readBy(), [it.id]: v }))
  } catch {
    /* ignore */
  }
})

const header = computed(() => {
  const n = props.item ? `${props.item.emoji ?? ''} ${props.item.name}` : ''
  return { buy: `ซื้อ${n}`, count: `นับ${n}ใหม่`, history: `ประวัติ${n}`, new: 'เพิ่มอาหาร', edit: `แก้${n}` }[props.action ?? 'buy']
})

/** ใส่เป็นกิโล → ได้ประมาณกี่ชิ้น */
const kgPieces = computed(() => (kg.value != null && perKg.value ? Math.round(kg.value * perKg.value) : null))
const unitWord = computed(() => props.item?.unit ?? 'ชิ้น')

const QUICK = [10, 50, 100, 200]
const QUICK_KG = [0.5, 1, 2, 5]

async function save() {
  if (saving.value) return
  saving.value = true
  try {
    const it = props.item
    if (props.action === 'new') {
      if (!name.value.trim()) throw new Error('ตั้งชื่ออาหาร')
      await api.feed.createItem({ name: name.value.trim(), emoji: emoji.value, unit: unit.value.trim() || 'ชิ้น' })
      toast.add({ severity: 'success', summary: `เพิ่ม${name.value.trim()}แล้ว`, life: 2500 })
    } else if (it && props.action === 'edit') {
      if (!name.value.trim()) throw new Error('ตั้งชื่ออาหาร')
      await api.feed.updateItem(it.id, { name: name.value.trim(), emoji: emoji.value, unit: unit.value.trim() || 'ชิ้น' })
      toast.add({ severity: 'success', summary: 'บันทึกแล้ว', life: 2000 })
    } else if (it && (props.action === 'buy' || props.action === 'count')) {
      const input =
        by.value === 'kg'
          ? (() => {
              if (kg.value == null || (props.action === 'buy' && kg.value <= 0)) throw new Error(props.action === 'buy' ? 'ใส่จำนวนกิโลที่ซื้อ' : 'ใส่จำนวนกิโลที่เหลือ')
              if (!perKg.value || perKg.value <= 0) throw new Error('1 กก. ได้ประมาณกี่ชิ้น')
              return { kg: kg.value, piecesPerKg: perKg.value }
            })()
          : (() => {
              if (qty.value == null || (props.action === 'buy' && qty.value <= 0)) throw new Error(props.action === 'buy' ? 'ใส่จำนวนที่ซื้อ' : 'ใส่จำนวนที่มีอยู่จริง')
              return { qty: qty.value }
            })()
      const pieces = 'kg' in input ? Math.round(input.kg * input.piecesPerKg) : input.qty
      if (props.action === 'buy') {
        await api.feed.buy(it.id, { ...input, priceTHB: price.value ?? null })
        toast.add({ severity: 'success', summary: `เพิ่ม${it.name} ${'kg' in input ? `${fmtKgNum(input.kg)} กก. (≈ ${pieces} ${it.unit})` : `${pieces} ${it.unit}`}`, life: 2500 })
      } else {
        await api.feed.recount(it.id, input)
        toast.add({ severity: 'success', summary: `${it.name}เหลือ ${pieces} ${it.unit}`, life: 2500 })
      }
    }
    emit('saved')
    emit('close')
  } catch (e) {
    toast.add({ severity: 'error', summary: errorMessage(e), life: 4000 })
  } finally {
    saving.value = false
  }
}

/** ลบ = ซ่อน (ประวัติการให้อาหารยังอ้างถึง) · อาหารที่อยู่ในแผน backend ไม่ให้ลบ */
function remove() {
  const it = props.item
  if (!it) return
  confirm.require({
    header: `ลบ${it.name}?`,
    message: 'ประวัติที่เคยให้ยังอยู่ · ถ้าอยู่ในแผนให้อาหาร ต้องเปลี่ยนแผนก่อน',
    acceptLabel: 'ลบ',
    rejectLabel: 'ไม่',
    acceptProps: { severity: 'danger' },
    accept: async () => {
      try {
        await api.feed.updateItem(it.id, { active: false })
        toast.add({ severity: 'success', summary: `ลบ${it.name}แล้ว`, life: 2500 })
        emit('saved')
        emit('close')
      } catch (e) {
        toast.add({ severity: 'error', summary: errorMessage(e), life: 5000 })
      }
    },
  })
}

const KIND = { BUY: 'ซื้อ', USE: 'ใช้', ADJUST: 'นับใหม่' } as const
</script>

<template>
  <Dialog :visible="open" modal :header="header" :style="{ width: '30rem' }" :breakpoints="{ '575px': '100vw' }" :dismissable-mask="!saving" @update:visible="(v: boolean) => !v && emit('close')">
    <!-- ประวัติ -->
    <div v-if="action === 'history'" class="flex flex-col gap-2">
      <div v-if="!moves.length" class="text-muted-color">ยังไม่มีประวัติ</div>
      <ul class="fd-moves">
        <li v-for="m in moves" :key="m.id">
          <div class="min-w-0 flex-1">
            <div class="font-semibold">
              {{ KIND[m.kind] }}<template v-if="m.kg != null"> {{ fmtKgNum(m.kg) }} กก.</template><template v-if="m.round"> · รอบ{{ fmtDayShort(m.round.feedDate) }}</template>
            </div>
            <div class="text-sm text-muted-color">{{ fmtDayShort(m.at) }} {{ fmtTime(m.at) }}<template v-if="m.priceTHB != null"> · ฿{{ m.priceTHB.toLocaleString() }}</template></div>
          </div>
          <b :class="m.qty >= 0 ? 'text-green-600' : 'text-red-500'">{{ m.qty > 0 ? '+' : '' }}{{ m.qty }}</b>
        </li>
      </ul>
    </div>

    <!-- เพิ่มอาหาร / แก้ -->
    <div v-else-if="action === 'new' || action === 'edit'" class="flex flex-col gap-3">
      <label class="flex flex-col gap-1">
        <span>ชื่ออาหาร</span>
        <InputText v-model="name" maxlength="40" placeholder="เช่น กุ้งฝอย" />
      </label>
      <div class="flex flex-wrap gap-2">
        <button v-for="e in EMOJIS" :key="e" type="button" class="fd-emoji" :class="{ 'is-on': emoji === e }" @click="emoji = e">{{ e }}</button>
      </div>
      <label class="flex flex-col gap-1">
        <span>หน่วย</span>
        <InputText v-model="unit" maxlength="16" placeholder="ชิ้น" />
      </label>
    </div>

    <!-- ซื้อ / นับใหม่ -->
    <div v-else-if="item" class="flex flex-col gap-3">
      <p v-if="action === 'count'" class="m-0 text-muted-color">ดูว่าตอนนี้มีอยู่จริงเท่าไร ระบบจะแก้ยอดให้ตรง</p>
      <p v-else-if="item.stockSet" class="m-0 text-muted-color">ตอนนี้มี {{ item.qty }} {{ item.unit }}</p>

      <SelectButton
        v-model="by"
        :options="[
          { v: 'piece', l: action === 'count' ? `นับเป็น${unitWord}` : `ซื้อเป็น${unitWord}` },
          { v: 'kg', l: action === 'count' ? 'ชั่งเป็นกิโล' : 'ซื้อเป็นกิโล' },
        ]"
        option-label="l"
        option-value="v"
        :allow-empty="false"
        class="fd-by"
      />

      <template v-if="by === 'piece'">
        <label class="flex flex-col gap-1">
          <span>{{ action === 'count' ? 'มีอยู่จริง' : 'ซื้อมา' }} ({{ item.unit }})</span>
          <InputNumber v-model="qty" :min="0" :max-fraction-digits="1" input-class="text-2xl" autofocus @input="(e) => (qty = inputNum(e.value))" />
        </label>
        <div v-if="action === 'buy'" class="flex flex-wrap gap-2">
          <Button v-for="q in QUICK" :key="q" :label="`+${q}`" severity="secondary" outlined @click="qty = (qty ?? 0) + q" />
        </div>
      </template>

      <template v-else>
        <label class="flex flex-col gap-1">
          <span>{{ action === 'count' ? 'เหลืออยู่ประมาณ' : 'ซื้อมา' }} (กิโลกรัม)</span>
          <InputNumber v-model="kg" :min="0" :max-fraction-digits="2" placeholder="เช่น 2" input-class="text-2xl" autofocus @input="(e) => (kg = inputNum(e.value))" />
        </label>
        <div v-if="action === 'buy'" class="flex flex-wrap gap-2">
          <Button v-for="q in QUICK_KG" :key="q" :label="`+${q} กก.`" severity="secondary" outlined @click="kg = Math.round(((kg ?? 0) + q) * 100) / 100" />
        </div>
        <label class="fd-perkg">
          <span>1 กก. ได้ประมาณ</span>
          <InputNumber v-model="perKg" :min="1" :max="10000" :max-fraction-digits="0" input-class="fd-perkg-input" aria-label="1 กิโลได้กี่ชิ้น" @input="(e) => (perKg = inputNum(e.value))" />
          <span>{{ item.unit }}</span>
        </label>
        <small class="text-muted-color">
          {{ item.piecesPerKg ? 'ใช้ค่าที่คุณใส่ครั้งก่อน' : 'ค่าประมาณที่ระบบเดาให้' }} แก้ได้ ระบบจำไว้ใช้ครั้งหน้า · อยากแม่น: นับในถุง 1 กก. สักครั้ง
        </small>
        <div class="fd-pieces">
          <span>ได้ประมาณ</span>
          <b>{{ kgPieces ?? '-' }}</b>
          <span>{{ item.unit }}</span>
        </div>
      </template>

      <label v-if="action === 'buy'" class="flex flex-col gap-1">
        <span>ราคาที่จ่าย (บาท) <small class="text-muted-color">ไม่ใส่ก็ได้</small></span>
        <InputNumber v-model="price" :min="0" placeholder="เช่น 250" :max-fraction-digits="2" @input="(e) => (price = inputNum(e.value))" />
      </label>
    </div>

    <template v-if="action !== 'history'" #footer>
      <Button v-if="action === 'edit'" label="ลบอาหารนี้" icon="pi pi-trash" severity="danger" text class="mr-auto" :disabled="saving" @click="remove" />
      <Button label="ยกเลิก" severity="secondary" text :disabled="saving" @click="emit('close')" />
      <Button label="บันทึก" icon="pi pi-check" :loading="saving" @click="save" />
    </template>
  </Dialog>
</template>

<style scoped lang="scss">
.fd-moves {
  list-style: none;
  margin: 0;
  padding: 0;
  display: flex;
  flex-direction: column;
  gap: 0.4rem;

  li {
    display: flex;
    align-items: center;
    gap: 0.75rem;
    padding: 0.5rem 0.75rem;
    border-radius: 0.6rem;
    background: var(--surface-ground, rgba(127, 127, 127, 0.06));
  }
}
.fd-emoji {
  width: 2.75rem;
  height: 2.75rem;
  border-radius: 0.75rem;
  border: 2px solid transparent;
  background: var(--surface-ground, rgba(127, 127, 127, 0.08));
  font-size: 1.35rem;
  cursor: pointer;

  &.is-on {
    border-color: var(--p-primary-color);
  }
}
.fd-by {
  display: flex;
  :deep(.p-togglebutton) {
    flex: 1;
    min-height: 2.75rem;
  }
}
.fd-perkg {
  display: flex;
  align-items: center;
  gap: 0.5rem;
  flex-wrap: wrap;

  :deep(.fd-perkg-input) {
    width: 5.5rem;
    text-align: center;
    font-size: 1.15rem;
  }
}
.fd-pieces {
  display: flex;
  align-items: baseline;
  gap: 0.5rem;
  padding: 0.7rem 0.9rem;
  border-radius: 0.8rem;
  background: color-mix(in srgb, var(--p-primary-500) 12%, transparent);

  b {
    font-size: 1.8rem;
    color: var(--p-primary-color);
  }
}
</style>
