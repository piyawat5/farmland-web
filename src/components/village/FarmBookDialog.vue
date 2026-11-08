<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { useDisplay } from 'vuetify'
import CrabCompare from '@/components/CrabCompare.vue'
import { villageApi } from '@/services'
import { useUiStore } from '@/stores/ui'
import { waterParamIcon } from '@/plugins/waterBottleIcons'
import type { CrabType, FarmLogbook, WaterParam, WaterTest } from '@/types/api'

// ════════════════════════════════════════════════════════════════════
//  สมุดบันทึกฟาร์ม (ข้อ 9 ฟีดแบ็ค 2026-08-13)
//  หนังสือบนแท่นกลางฟาร์ม — แขกที่เข้าชมได้เปิดดู "ค่าน้ำ" + "พัฒนาการปู"
//  ของเจ้าของฟาร์มนั้นได้ (ข้อมูลการเลี้ยง ไม่ใช่ข้อมูลการค้า)
// ════════════════════════════════════════════════════════════════════
const model = defineModel<boolean>({ required: true })

const props = defineProps<{ systemId: number; farmName?: string | null }>()

const ui = useUiStore()
const { mobile } = useDisplay()

const loading = ref(false)
const book = ref<FarmLogbook | null>(null)
const tab = ref<'water' | 'progress'>('water')

const PARAMS: { param: WaterParam; key: keyof WaterTest; label: string }[] = [
  { param: 'PH', key: 'ph', label: 'pH' },
  { param: 'ALKALINITY', key: 'alkalinity', label: 'ด่าง' },
  { param: 'MAGNESIUM', key: 'magnesium', label: 'Mg' },
  { param: 'CALCIUM', key: 'calcium', label: 'Ca' },
  { param: 'POTASSIUM', key: 'potassium', label: 'K' },
  { param: 'SALINITY', key: 'salinity', label: 'เค็ม' },
  { param: 'AMMONIA', key: 'ammonia', label: 'NH₃' },
  { param: 'NITRITE', key: 'nitrite', label: 'NO₂' },
]

watch(model, async (open) => {
  if (!open || book.value) return
  await load()
})

async function load() {
  loading.value = true
  try {
    book.value = await villageApi.logbook(props.systemId)
  } catch (e) {
    ui.error(e)
  } finally {
    loading.value = false
  }
}

// ฟาร์มเปลี่ยน → ทิ้ง cache (เดินไปฟาร์มอื่นแล้วเปิดสมุดต้องได้ของฟาร์มนั้น)
watch(
  () => props.systemId,
  () => (book.value = null),
)

const tests = computed(() => book.value?.tests ?? [])
const targetMap = computed(() => new Map((book.value?.targets ?? []).map((t) => [t.parameter, t])))

/** ค่าล่าสุดของแต่ละพารามิเตอร์ (ยกจากรอบที่ "วัดจริง" — รอบล่าสุดอาจไม่ได้วัดครบ) */
const latest = computed(() =>
  PARAMS.map((p) => {
    const found = tests.value.find((t) => (t[p.key] as number | null) != null)
    const value = found ? (found[p.key] as number | null) : null
    const tg = targetMap.value.get(p.param)
    const min = tg?.minTarget ?? null
    const max = tg?.maxTarget ?? null
    let state: 'ok' | 'out' | 'none' = 'none'
    if (value != null && (min != null || max != null)) {
      state = (min != null && value < min) || (max != null && value > max) ? 'out' : 'ok'
    }
    return { ...p, value, min, max, unit: tg?.unit ?? null, state, at: found?.testedAt ?? null }
  }),
)

const progress = computed(() => book.value?.progress ?? [])
const dt = (iso: string) =>
  new Date(iso).toLocaleDateString('th-TH', { day: '2-digit', month: 'short', year: '2-digit' })
const cell = (t: WaterTest, k: keyof WaterTest) => {
  const v = t[k] as number | null
  return v == null ? '—' : v
}
</script>

<template>
  <v-dialog v-model="model" :max-width="920" :fullscreen="mobile" scrollable>
    <v-card class="d-flex flex-column">
      <v-card-title class="d-flex align-center ga-2">
        <v-icon icon="mdi-book-open-page-variant" color="brown" />
        <span class="text-truncate">สมุดบันทึกฟาร์ม{{ farmName ? ` · ${farmName}` : '' }}</span>
        <v-spacer />
        <v-btn icon="mdi-refresh" variant="text" density="comfortable" :loading="loading" @click="load" />
        <v-btn icon="mdi-close" variant="text" density="comfortable" @click="model = false" />
      </v-card-title>

      <v-tabs v-model="tab" density="compact">
        <v-tab value="water" prepend-icon="mdi-water">ค่าน้ำ</v-tab>
        <v-tab value="progress" prepend-icon="mdi-chart-line">พัฒนาการปู ({{ progress.length }})</v-tab>
      </v-tabs>
      <v-divider />

      <v-card-text class="flex-grow-1">
        <v-progress-linear v-if="loading" indeterminate color="primary" class="mb-3" />

        <!-- ── ค่าน้ำ ── -->
        <template v-if="tab === 'water'">
          <div v-if="!tests.length && !loading" class="text-center text-medium-emphasis pa-6">
            <v-icon icon="mdi-water-off" size="42" class="mb-2" />
            <div>ฟาร์มนี้ยังไม่มีการบันทึกค่าน้ำ</div>
          </div>

          <template v-else>
            <div class="text-caption text-medium-emphasis mb-2">ค่าล่าสุดของแต่ละพารามิเตอร์</div>
            <div class="wgrid mb-4">
              <div v-for="p in latest" :key="p.param" class="wcard" :class="`w-${p.state}`">
                <v-icon :icon="waterParamIcon(p.param)" size="26" />
                <div class="wname">{{ p.label }}</div>
                <div class="wval">{{ p.value ?? '—' }}<span v-if="p.unit" class="wunit">{{ p.unit }}</span></div>
                <div v-if="p.min != null || p.max != null" class="wrange">
                  เป้า {{ p.min ?? '—' }}–{{ p.max ?? '—' }}
                </div>
                <div v-if="p.at" class="wat">{{ dt(p.at) }}</div>
              </div>
            </div>

            <div class="text-caption text-medium-emphasis mb-1">ประวัติการวัด {{ tests.length }} รอบล่าสุด</div>
            <v-table density="compact" class="freeze-first">
              <thead>
                <tr>
                  <th>วันที่</th>
                  <th v-for="p in PARAMS" :key="p.param" class="text-center">{{ p.label }}</th>
                </tr>
              </thead>
              <tbody>
                <tr v-for="t in tests" :key="t.id">
                  <td>{{ dt(t.testedAt) }}</td>
                  <td v-for="p in PARAMS" :key="p.param" class="text-center">{{ cell(t, p.key) }}</td>
                </tr>
              </tbody>
            </v-table>
          </template>
        </template>

        <!-- ── พัฒนาการปู ── -->
        <template v-else>
          <div v-if="!progress.length && !loading" class="text-center text-medium-emphasis pa-6">
            <v-icon icon="mdi-crab" size="42" class="mb-2" />
            <div>ฟาร์มนี้ยังไม่มีรอบวัดปู</div>
          </div>
          <v-row v-else dense>
            <v-col v-for="c in progress" :key="c.id" cols="12" md="6">
              <v-card variant="outlined" class="pa-2 h-100">
                <div class="d-flex align-center ga-2 mb-1">
                  <span class="crab-dot" :style="{ background: c.cableTieColor || '#90a4ae' }" />
                  <span class="text-body-2 font-weight-medium">
                    {{ c.boxLabel || c.boxCode || 'ไม่ระบุกล่อง' }}
                  </span>
                  <span class="text-caption text-medium-emphasis">{{ c.code || `#${c.id}` }}</span>
                </div>
                <CrabCompare :before="c.before" :after="c.after" :type="c.type as CrabType" />
              </v-card>
            </v-col>
          </v-row>
        </template>
      </v-card-text>

      <v-divider />
      <v-card-actions>
        <span class="text-caption text-medium-emphasis ps-2">
          ข้อมูลการเลี้ยงของฟาร์มนี้ — ไม่มีข้อมูลต้นทุน/ราคา
        </span>
        <v-spacer />
        <v-btn variant="text" @click="model = false">ปิด</v-btn>
      </v-card-actions>
    </v-card>
  </v-dialog>
</template>

<style scoped>
.wgrid {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(104px, 1fr));
  gap: 8px;
}
.wcard {
  padding: 8px 6px;
  border-radius: 10px;
  text-align: center;
  border: 1px solid rgba(var(--v-theme-on-surface), 0.12);
  background: rgba(var(--v-theme-on-surface), 0.03);
}
.w-ok {
  border-color: rgba(var(--v-theme-success), 0.6);
}
.w-out {
  border-color: rgb(var(--v-theme-error));
  background: rgba(var(--v-theme-error), 0.08);
}
.wname {
  font-size: 11px;
  opacity: 0.75;
}
.wval {
  font-size: 18px;
  font-weight: 700;
  line-height: 1.2;
}
.wunit {
  font-size: 10px;
  opacity: 0.6;
  margin-left: 2px;
}
.wrange,
.wat {
  font-size: 10px;
  opacity: 0.6;
}
.crab-dot {
  width: 10px;
  height: 10px;
  border-radius: 50%;
  box-shadow: 0 0 0 1px rgba(0, 0, 0, 0.2);
}
</style>
