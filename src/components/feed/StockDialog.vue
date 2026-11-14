<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { useToast } from 'primevue/usetoast'
import { api, errorMessage } from '@/api'
import type { FeedItem, StockMove } from '@/api/types'
import { fmtDayShort, fmtTime } from '@/lib/date'
import { EMOJIS } from '@/lib/feed'

// ════════════════════════════════════════════════════════════════════
//  สต็อกอาหาร 1 อย่าง: + ซื้อ (ราคาไม่ใส่ก็ได้) · นับใหม่ (มีจริงเท่านี้) · ประวัติ · เพิ่มอาหารใหม่
// ════════════════════════════════════════════════════════════════════

export type StockAction = 'buy' | 'count' | 'history' | 'new'
const props = defineProps<{ item: FeedItem | null; action: StockAction | null }>()
const emit = defineEmits<{ close: []; saved: [] }>()
const toast = useToast()

const qty = ref<number | null>(null)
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
    qty.value = props.action === 'count' ? (props.item?.stockSet ? props.item.qty : null) : null
    price.value = null
    name.value = ''
    emoji.value = '🐟'
    unit.value = 'ชิ้น'
    moves.value = []
    if (props.action === 'history' && props.item) {
      try {
        moves.value = await api.feed.moves(props.item.id)
      } catch (e) {
        toast.add({ severity: 'error', summary: errorMessage(e), life: 4000 })
      }
    }
  },
)

const header = computed(() => {
  const n = props.item ? `${props.item.emoji ?? ''} ${props.item.name}` : ''
  return { buy: `ซื้อ${n}`, count: `นับ${n}ใหม่`, history: `ประวัติ${n}`, new: 'เพิ่มอาหาร' }[props.action ?? 'buy']
})

const QUICK = [10, 50, 100, 200]
async function save() {
  saving.value = true
  try {
    if (props.action === 'new') {
      if (!name.value.trim()) throw new Error('ตั้งชื่ออาหาร')
      await api.feed.createItem({ name: name.value.trim(), emoji: emoji.value, unit: unit.value.trim() || 'ชิ้น' })
      toast.add({ severity: 'success', summary: `เพิ่ม${name.value.trim()}แล้ว`, life: 2500 })
    } else if (props.item && props.action === 'buy') {
      if (!qty.value || qty.value <= 0) throw new Error('ใส่จำนวนที่ซื้อ')
      await api.feed.buy(props.item.id, { qty: qty.value, priceTHB: price.value ?? null })
      toast.add({ severity: 'success', summary: `เพิ่ม${props.item.name} ${qty.value} ${props.item.unit}`, life: 2500 })
    } else if (props.item && props.action === 'count') {
      if (qty.value == null || qty.value < 0) throw new Error('ใส่จำนวนที่มีอยู่จริง')
      await api.feed.recount(props.item.id, qty.value)
      toast.add({ severity: 'success', summary: `${props.item.name}เหลือ ${qty.value} ${props.item.unit}`, life: 2500 })
    }
    emit('saved')
    emit('close')
  } catch (e) {
    toast.add({ severity: 'error', summary: errorMessage(e), life: 4000 })
  } finally {
    saving.value = false
  }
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
              {{ KIND[m.kind] }}<template v-if="m.round"> · รอบ{{ fmtDayShort(m.round.feedDate) }}</template>
            </div>
            <div class="text-sm text-muted-color">{{ fmtDayShort(m.at) }} {{ fmtTime(m.at) }}<template v-if="m.priceTHB != null"> · ฿{{ m.priceTHB.toLocaleString() }}</template></div>
          </div>
          <b :class="m.qty >= 0 ? 'text-green-600' : 'text-red-500'">{{ m.qty > 0 ? '+' : '' }}{{ m.qty }}</b>
        </li>
      </ul>
    </div>

    <!-- เพิ่มอาหาร -->
    <div v-else-if="action === 'new'" class="flex flex-col gap-3">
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
      <p v-if="action === 'count'" class="m-0 text-muted-color">นับดูว่าตอนนี้มีอยู่จริงเท่าไร ระบบจะแก้ยอดให้ตรง</p>
      <p v-else-if="item.stockSet" class="m-0 text-muted-color">ตอนนี้มี {{ item.qty }} {{ item.unit }}</p>
      <label class="flex flex-col gap-1">
        <span>{{ action === 'count' ? 'มีอยู่จริง' : 'ซื้อมา' }} ({{ item.unit }})</span>
        <InputNumber v-model="qty" :min="0" :max-fraction-digits="1" input-class="text-2xl" autofocus />
      </label>
      <div v-if="action === 'buy'" class="flex flex-wrap gap-2">
        <Button v-for="q in QUICK" :key="q" :label="`+${q}`" severity="secondary" outlined @click="qty = (qty ?? 0) + q" />
      </div>
      <label v-if="action === 'buy'" class="flex flex-col gap-1">
        <span>ราคาที่จ่าย (บาท) <small class="text-muted-color">ไม่ใส่ก็ได้</small></span>
        <InputNumber v-model="price" :min="0" placeholder="เช่น 250" />
      </label>
    </div>

    <template v-if="action !== 'history'" #footer>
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
</style>
