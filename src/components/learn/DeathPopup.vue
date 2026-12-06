<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { useRouter } from 'vue-router'
import { DEATH_ARTICLE, DEATH_STEPS, rankCauses } from '@/content/tips'
import { canReadArticle, loadLearn } from '@/lib/learn'
import { useAuthStore } from '@/stores/auth'
import { useFarmStore } from '@/stores/farm'
import { useTipsStore } from '@/stores/tips'

// ════════════════════════════════════════════════════════════════════
//  ป๊อปอัปปูตาย (L3 · ข้อ 6) — เด้งหลังกด "ปูตาย" ทุกครั้ง · mount ครั้งเดียวใน AppLayout
//  ครั้งแรกโชว์เต็ม · ครั้งต่อไปย่อ (ขั้นตอนเหลือบรรทัดเดียว · สาเหตุเฉพาะข้อที่ข้อมูลฟาร์มชี้)
//  ระบบเดียวกันตาย ≥ 2 ตัวใน 3 วัน = กล่องแดงด่วน "มักเป็นเรื่องน้ำ วัดทันที"
//  ปิดได้ตามปกติ (เป็นความรู้ ไม่ใช่งานค้าง)
// ════════════════════════════════════════════════════════════════════

const tips = useTipsStore()
const auth = useAuthStore()
const farm = useFarmStore()
const router = useRouter()

const f = computed(() => tips.death)
/** จับไว้ตอนเปิด (ปิดแล้วค่า "เคยเห็น" เปลี่ยน ห้ามให้เนื้อหาเปลี่ยนระหว่างกำลังปิด) */
const full = ref(true)
const showAll = ref(false)
watch(f, (d) => {
  if (!d) return
  full.value = !tips.deathSeen
  showAll.value = false
  void loadLearn()
})

const ranked = computed(() => (f.value ? rankCauses(f.value) : []))
const matched = computed(() => ranked.value.filter((c) => c.why))
const causes = computed(() => {
  if (full.value || showAll.value) return ranked.value
  return matched.value.length ? matched.value.slice(0, 3) : ranked.value.slice(0, 2)
})
const hidden = computed(() => ranked.value.length - causes.value.length)
const article = computed(() => canReadArticle(DEATH_ARTICLE, auth.isAdmin))
const cluster = computed(() => !!f.value?.flags.cluster)

const open = computed({
  get: () => !!f.value,
  set: (v: boolean) => {
    if (!v) tips.closeDeath()
  },
})

function goWater() {
  const sys = f.value?.systemId
  tips.closeDeath()
  if (sys && farm.current?.id !== sys) farm.select(sys, false)
  void router.push({ name: 'water', query: { action: 'record' } })
}
function goArticle() {
  tips.closeDeath()
  void router.push(`/learn/${DEATH_ARTICLE}`)
}
</script>

<template>
  <Dialog v-model:visible="open" modal :draggable="false" :style="{ width: '32rem' }" :breakpoints="{ '575px': '96vw' }" class="fd-death">
    <template #header>
      <div v-if="f" class="flex items-center gap-3 min-w-0">
        <span class="fd-death-icon" aria-hidden="true">🦀</span>
        <div class="min-w-0">
          <div class="text-xl font-semibold truncate">{{ f.crabName }} ตาย</div>
          <div class="text-sm text-muted-color truncate">{{ f.systemName }} · ทำอะไรต่อ</div>
        </div>
      </div>
    </template>

    <div v-if="f" class="flex flex-col gap-4">
      <!-- ตายหลายตัวพร้อมกัน -->
      <div v-if="cluster" class="fd-death-cluster" role="alert">
        <div class="fd-death-cluster-head"><i class="pi pi-exclamation-circle" /> ระบบนี้ตาย {{ f.deadInSystem3d }} ตัวใน {{ f.clusterDays }} วัน</div>
        <div>ตายหลายตัวพร้อมกันมักเป็นเรื่องน้ำ วัดน้ำทันที</div>
        <Button label="บันทึกค่าน้ำตอนนี้" icon="pi pi-arrow-right" icon-pos="right" severity="danger" class="w-full mt-1" @click="goWater" />
      </div>

      <!-- ต้องทำตอนนี้ -->
      <div>
        <div class="fd-death-sec">ต้องทำตอนนี้</div>
        <ol v-if="full" class="fd-death-steps">
          <li v-for="s in DEATH_STEPS" :key="s.short">
            {{ s.text }}
            <Button v-if="s.water && !cluster" label="บันทึกค่าน้ำ" size="small" icon="pi pi-arrow-right" icon-pos="right" outlined class="fd-death-water" @click="goWater" />
          </li>
        </ol>
        <div v-else class="flex flex-wrap items-center gap-2">
          <span class="fd-death-short">{{ DEATH_STEPS.map((s) => s.short).join(' · ') }}</span>
          <Button v-if="!cluster" label="บันทึกค่าน้ำ" size="small" icon="pi pi-arrow-right" icon-pos="right" outlined @click="goWater" />
        </div>
      </div>

      <!-- สาเหตุที่น่าจะเป็น -->
      <div>
        <div class="fd-death-sec">สาเหตุที่น่าจะเป็น</div>
        <ul class="fd-death-causes">
          <li v-for="c in causes" :key="c.key" :class="{ 'is-match': c.why }">
            <div class="font-semibold">{{ c.title }}</div>
            <div v-if="c.why" class="fd-death-why"><i class="pi pi-info-circle" /> {{ c.why }}</div>
            <div class="text-sm text-muted-color">{{ c.text }}</div>
          </li>
        </ul>
        <Button v-if="hidden > 0" :label="`ดูสาเหตุอื่นอีก ${hidden} ข้อ`" size="small" text class="mt-1" @click="showAll = true" />
      </div>
    </div>

    <template #footer>
      <div class="flex flex-col-reverse sm:flex-row gap-2 w-full">
        <Button v-if="article" label="อ่านต่อ: ปูตาย สาเหตุและวิธีป้องกัน" severity="secondary" text class="sm:flex-1" @click="goArticle" />
        <Button label="ปิด" class="sm:flex-1" @click="open = false" />
      </div>
    </template>
  </Dialog>
</template>

<style scoped lang="scss">
.fd-death-icon {
  font-size: 2rem;
  line-height: 1;
}
.fd-death-sec {
  font-weight: 700;
  font-size: 1.05rem;
  margin-bottom: 0.4rem;
}
.fd-death-cluster {
  display: flex;
  flex-direction: column;
  gap: 0.35rem;
  padding: 0.9rem 1rem;
  border-radius: 1rem;
  border: 2px solid #dc2626;
  background: color-mix(in srgb, #dc2626 12%, var(--surface-card));
}
.fd-death-cluster-head {
  font-weight: 700;
  font-size: 1.1rem;
  color: #dc2626;
}
:global(.app-dark .fd-death-cluster-head) {
  color: #f87171;
}
.fd-death-steps {
  margin: 0;
  padding-left: 1.3rem;
  list-style: decimal;
  li + li {
    margin-top: 0.35rem;
  }
}
.fd-death-water {
  margin-left: 0.4rem;
  vertical-align: middle;
}
.fd-death-short {
  font-weight: 600;
}
.fd-death-causes {
  margin: 0;
  padding: 0;
  list-style: none;
  display: flex;
  flex-direction: column;
  gap: 0.5rem;
  li {
    padding: 0.55rem 0.8rem;
    border-radius: 0.8rem;
    background: var(--surface-hover);
  }
  li.is-match {
    border-left: 4px solid #f59e0b;
    background: color-mix(in srgb, #f59e0b 10%, var(--surface-card));
  }
}
.fd-death-why {
  font-size: 0.9rem;
  font-weight: 600;
  color: #b45309;
  margin: 0.1rem 0;
}
:global(.app-dark .fd-death-why) {
  color: #fbbf24;
}
</style>
