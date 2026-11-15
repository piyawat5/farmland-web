<script setup lang="ts">
import { computed, onMounted, ref } from 'vue'
import { useRouter } from 'vue-router'
import { useToast } from 'primevue/usetoast'
import { useConfirm } from 'primevue/useconfirm'
import AttentionMark from '@/components/AttentionMark.vue'
import FarmAvatar from '@/components/village/FarmAvatar.vue'
import AvatarEditor from '@/components/village/AvatarEditor.vue'
import { api, errorMessage } from '@/api'
import type { MyVillage, VillageAccessState, VillagePerson, VillageUser } from '@/api/types'
import { avatarFromUserId } from '@/lib/village/avatarParts'
import { moodEmoji } from '@/lib/village/letters'
import { fmtDayWithRel } from '@/lib/date'
import { useAttentionStore } from '@/stores/attention'
import { useFarmStore } from '@/stores/farm'
import { useVillageStore } from '@/stores/village'

// ════════════════════════════════════════════════════════════════════
//  หมู่บ้านฟาร์ม (P9 — ย้ายจาก v1) — หน้าแรก: เข้าร่วม · คำขอเข้าชม · จดหมายใหม่ · สมุดรายชื่อ
//  ⚠️ ขายให้คนแปลกหน้า → ต้องกด "เข้าร่วม" เองก่อน ถึงจะเห็นคนอื่น/คนอื่นเห็นเรา (v1 ทุกคนเห็นทุกคน)
// ════════════════════════════════════════════════════════════════════
const router = useRouter()
const toast = useToast()
const confirm = useConfirm()
const village = useVillageStore()
const farm = useFarmStore()
const attention = useAttentionStore()

const users = ref<VillageUser[]>([])
const loadingUsers = ref(false)
const busy = ref<string | null>(null)
const avatarOpen = ref(false)
const search = ref('')

const mine = computed<MyVillage | null>(() => village.mine)
const joined = computed(() => village.joined)

async function loadAll() {
  try {
    await village.load()
    if (village.joined) {
      loadingUsers.value = true
      users.value = await api.village.users()
    }
  } catch (e) {
    toast.add({ severity: 'error', summary: errorMessage(e), life: 5000 })
  } finally {
    loadingUsers.value = false
  }
}
onMounted(() => {
  void loadAll()
  void farm.ensureLoaded().catch(() => undefined)
})

/** ทำแล้วโหลดใหม่ + ⚠ ที่เมนูอัปเดตตาม */
async function act(key: string, fn: () => Promise<unknown>, ok?: string) {
  busy.value = key
  try {
    await fn()
    if (ok) toast.add({ severity: 'success', summary: ok, life: 3000 })
    await loadAll()
    void attention.load()
  } catch (e) {
    toast.add({ severity: 'error', summary: errorMessage(e), life: 5000 })
  } finally {
    busy.value = null
  }
}

const join = () => act('join', () => village.setJoined(true), 'เข้าร่วมหมู่บ้านแล้ว ยินดีต้อนรับ 🏡')
function leave() {
  confirm.require({
    header: 'ออกจากหมู่บ้าน?',
    message: 'ชื่อและตัวละครของคุณจะหายจากสมุดรายชื่อ เพื่อนบ้านเข้าฟาร์มคุณไม่ได้ และคุณก็เข้าฟาร์มคนอื่นไม่ได้ (กลับมาเข้าร่วมใหม่ได้ สิทธิ์ที่อนุญาตไว้ยังอยู่)',
    acceptLabel: 'ออกจากหมู่บ้าน',
    rejectLabel: 'ยกเลิก',
    acceptProps: { severity: 'danger' },
    rejectProps: { severity: 'secondary', text: true },
    accept: () => void act('join', () => village.setJoined(false), 'ออกจากหมู่บ้านแล้ว'),
  })
}

// ── ฟาร์มของฉัน ──
const mySystems = computed(() => mine.value?.systems ?? [])
function goMyFarm(id?: number) {
  const target = id ?? farm.current?.id ?? mySystems.value[0]?.id
  if (target) void router.push(`/village/farm/${target}`)
}

// ── คำขอ / สิทธิ์ ──
const face = (p: VillagePerson) => p.farmAvatar ?? avatarFromUserId(p.id)
const decide = (id: number, ok: boolean) => act(`req${id}`, () => (ok ? api.village.approve(id) : api.village.deny(id)), ok ? 'อนุญาตแล้ว — เขาเข้าฟาร์มคุณได้ทุกระบบ' : 'ไม่อนุญาตแล้ว')
function revokeVisitor(id: number, name: string | null) {
  confirm.require({
    header: 'ถอนสิทธิ์?',
    message: `${name ?? 'คนนี้'} จะเข้าฟาร์มคุณไม่ได้อีก (ถ้ายืนอยู่ในฟาร์มตอนนี้จะถูกพาออกทันที)`,
    acceptLabel: 'ถอนสิทธิ์',
    rejectLabel: 'ยกเลิก',
    acceptProps: { severity: 'danger' },
    rejectProps: { severity: 'secondary', text: true },
    accept: () => void act(`vis${id}`, () => api.village.revoke(id), 'ถอนสิทธิ์แล้ว'),
  })
}

// ── จดหมาย ──
const replySeen = (id: number) => act(`rep${id}`, () => api.village.read(id))

// ── ขอเข้าชม ──
const askOpen = ref(false)
const askTarget = ref<VillageUser | null>(null)
const askMsg = ref('')
function openAsk(u: VillageUser) {
  askTarget.value = u
  askMsg.value = ''
  askOpen.value = true
}
async function sendAsk() {
  const u = askTarget.value
  if (!u) return
  await act(
    `ask${u.id}`,
    async () => {
      const r = await api.village.request(u.id, askMsg.value.trim() || null)
      askOpen.value = false
      toast.add({ severity: 'success', summary: r.alreadyApproved ? 'คุณเข้าฟาร์มนี้ได้อยู่แล้ว' : `ส่งคำขอไปหา ${u.name ?? 'เจ้าของฟาร์ม'} แล้ว — รอเขากดอนุญาต`, life: 3500 })
    },
  )
}
const cancelAsk = (u: VillageUser) => u.accessId && act(`ask${u.id}`, () => api.village.revoke(u.accessId!), 'ยกเลิกคำขอแล้ว')

const ACCESS: Record<VillageAccessState, { label: string; sev: string }> = {
  SELF: { label: 'ฟาร์มของฉัน', sev: 'info' },
  APPROVED: { label: 'เข้าชมได้', sev: 'success' },
  OPEN: { label: 'เปิดให้ทุกคน', sev: 'success' },
  PENDING: { label: 'รออนุญาต', sev: 'warn' },
  DENIED: { label: 'ยังไม่ได้รับอนุญาต', sev: 'secondary' },
  NONE: { label: 'ยังไม่ได้ขอ', sev: 'secondary' },
}
const people = computed(() => {
  const q = search.value.trim().toLowerCase()
  const rank = (u: VillageUser) => (u.access === 'SELF' ? 0 : u.systems.some((s) => s.canVisit) ? 1 : u.access === 'PENDING' ? 2 : 3)
  return users.value.filter((u) => !q || (u.name ?? '').toLowerCase().includes(q)).sort((a, b) => rank(a) - rank(b) || (a.name ?? '').localeCompare(b.name ?? '', 'th'))
})
const visitSystems = (u: VillageUser) => u.systems.filter((s) => s.canVisit)
</script>

<template>
  <div class="card">
    <div class="flex flex-wrap items-start gap-3 mb-4">
      <div class="vl-head-title">
        <h1 class="page-title mb-1">หมู่บ้านฟาร์ม</h1>
        <p class="page-sub m-0">เดินเยี่ยมฟาร์มเพื่อน ฝากจดหมาย และแต่งฟาร์มของตัวเอง</p>
      </div>
      <div class="flex flex-wrap gap-2">
        <Button label="แต่งตัวละคร" icon="pi pi-user-edit" severity="secondary" data-tour="village-avatar" @click="avatarOpen = true" />
        <Button label="ฟาร์มของฉัน" icon="pi pi-home" :disabled="!mySystems.length" data-tour="village-myfarm" class="fd-myfarm" @click="goMyFarm()" />
      </div>
    </div>

    <div v-if="village.loading && !mine" class="py-8 text-center"><ProgressSpinner style="width: 3rem; height: 3rem" /></div>

    <!-- ยังไม่เข้าร่วม -->
    <section v-else-if="mine && !joined" class="vl-join" data-tour="village-join">
      <FarmAvatar :config="village.myAvatar" :size="110" me />
      <div class="flex-1 min-w-0">
        <h2 class="text-xl font-semibold mt-0 mb-2">เข้าร่วมหมู่บ้านไหม?</h2>
        <ul class="vl-points">
          <li>เพื่อนบ้านจะเห็นแค่ <b>ชื่อกับตัวละคร</b> ของคุณ</li>
          <li>ฟาร์มคุณ <b>เข้าไม่ได้</b> จนกว่าคุณจะกดอนุญาตเป็นคน ๆ</li>
          <li>คนที่เข้ามาเห็นแค่กล่องปู น้ำหนัก % ไข่ และค่าน้ำ — <b>ไม่เห็นต้นทุน ราคา หรือลูกค้า</b></li>
          <li>ออกจากหมู่บ้านเมื่อไรก็ได้</li>
        </ul>
        <div class="flex flex-wrap gap-2">
          <Button label="เข้าร่วมหมู่บ้าน" icon="pi pi-check" :loading="busy === 'join'" class="fd-village-join" @click="join" />
          <Button v-if="mySystems.length" label="เดินดูฟาร์มตัวเองก่อน" severity="secondary" text @click="goMyFarm()" />
        </div>
      </div>
    </section>

    <template v-else-if="mine">
      <!-- คำขอเข้าชมฟาร์มเรา -->
      <section v-if="mine.requests.length" class="vl-box is-warn">
        <AttentionMark k="village-requests" block>
          <h2 class="vl-h">🙋 มีคนขอเข้าชมฟาร์มของคุณ</h2>
        </AttentionMark>
        <div v-for="r in mine.requests" :key="r.id" class="vl-row">
          <FarmAvatar :config="face(r.visitor)" :size="46" />
          <div class="vl-row-main">
            <div class="font-semibold truncate">{{ r.visitor.name ?? 'เพื่อนบ้าน' }}</div>
            <div v-if="r.message" class="text-muted-color vl-quote">“{{ r.message }}”</div>
            <div class="text-sm text-muted-color">{{ fmtDayWithRel(r.requestedAt) }}</div>
          </div>
          <div class="vl-row-acts">
            <Button label="อนุญาต" icon="pi pi-check" size="small" :loading="busy === `req${r.id}`" class="fd-req-approve" @click="decide(r.id, true)" />
            <Button label="ไม่อนุญาต" size="small" severity="secondary" text :disabled="busy === `req${r.id}`" @click="decide(r.id, false)" />
          </div>
        </div>
      </section>

      <!-- จดหมายใหม่ -->
      <section v-if="mine.letters.length || mine.replies.length" class="vl-box">
        <AttentionMark k="village-mail" block>
          <h2 class="vl-h">✉️ จดหมาย</h2>
        </AttentionMark>
        <div v-for="l in mine.letters" :key="`l${l.id}`" class="vl-row">
          <FarmAvatar :config="face(l.author)" :size="46" />
          <div class="vl-row-main">
            <div class="font-semibold">{{ moodEmoji(l.mood) }} {{ l.author.name ?? 'เพื่อนบ้าน' }} <span class="font-normal text-muted-color">ฝากไว้ที่ {{ l.systemName }}</span></div>
            <div class="vl-quote">{{ l.body }}</div>
          </div>
          <div class="vl-row-acts"><Button label="ไปอ่าน & ตอบ" size="small" severity="secondary" @click="goMyFarm(l.systemId)" /></div>
        </div>
        <div v-for="r in mine.replies" :key="`r${r.id}`" class="vl-row">
          <FarmAvatar :config="face(r.owner)" :size="46" />
          <div class="vl-row-main">
            <div class="font-semibold">💬 {{ r.owner.name ?? 'เจ้าของฟาร์ม' }} ตอบจดหมายของคุณ</div>
            <div class="text-sm text-muted-color vl-quote">คุณเขียน: {{ r.body }}</div>
            <div class="vl-reply">{{ r.reply }}</div>
          </div>
          <div class="vl-row-acts"><Button label="รับทราบ" size="small" severity="secondary" :loading="busy === `rep${r.id}`" class="fd-reply-seen" @click="replySeen(r.id)" /></div>
        </div>
      </section>

      <!-- สมุดรายชื่อ -->
      <section class="vl-dir">
        <div class="flex flex-wrap items-center gap-2 mb-3">
          <h2 class="vl-h m-0 flex-1 whitespace-nowrap">🏡 เพื่อนบ้าน</h2>
          <IconField>
            <InputIcon class="pi pi-search" />
            <InputText v-model="search" placeholder="ค้นหาชื่อ" class="w-48" />
          </IconField>
        </div>
        <div v-if="loadingUsers && !users.length" class="py-6 text-center"><ProgressSpinner style="width: 2.5rem; height: 2.5rem" /></div>
        <p v-else-if="!people.length" class="text-muted-color text-center py-6 m-0">ยังไม่มีเพื่อนบ้าน</p>
        <div v-else class="vl-grid" data-tour="village-directory">
          <div v-for="u in people" :key="u.id" class="vl-person" :class="{ 'is-me': u.access === 'SELF' }" :data-person="u.name">
            <div class="flex items-center gap-3">
              <FarmAvatar :config="face(u)" :size="64" :me="u.access === 'SELF'" />
              <div class="min-w-0 flex-1">
                <div class="font-semibold truncate">{{ u.name ?? `ผู้ใช้ #${u.id}` }}</div>
                <div class="text-sm text-muted-color">{{ u.systems.length ? `${u.systems.length} ระบบปู` : 'ยังไม่มีฟาร์ม' }}</div>
                <Tag :value="ACCESS[u.access].label" :severity="ACCESS[u.access].sev" class="mt-1" />
              </div>
            </div>
            <div class="flex flex-col gap-2 mt-3">
              <Button
                v-for="s in visitSystems(u)"
                :key="s.id"
:label="u.access === 'SELF' ? `เดินใน ${s.name}` : `เยี่ยม ${s.name}`"
                icon="pi pi-sign-in"
                size="small"
                class="w-full fd-visit"
                @click="router.push(`/village/farm/${s.id}`)"
              />
              <!-- ขอได้เฉพาะตอนยังมีระบบที่เข้าไม่ได้ (ระบบที่เปิดให้ทุกคน = เข้าได้อยู่แล้ว) -->
              <template v-if="u.access !== 'SELF' && u.access !== 'APPROVED' && u.systems.some((s) => !s.canVisit)">
                <Button v-if="u.access === 'PENDING'" label="ยกเลิกคำขอ" size="small" severity="secondary" text class="w-full" :loading="busy === `ask${u.id}`" @click="cancelAsk(u)" />
                <Button v-else :label="visitSystems(u).length ? 'ขอเข้าชมระบบอื่นด้วย' : 'ขอเข้าชมฟาร์ม'" icon="pi pi-send" size="small" severity="secondary" class="w-full fd-ask" @click="openAsk(u)" />
              </template>
              <span v-if="!u.systems.length && u.access !== 'SELF'" class="text-sm text-muted-color text-center">ยังไม่มีฟาร์มให้เข้าชม</span>
            </div>
          </div>
        </div>
      </section>

      <!-- คนที่เราอนุญาตไว้ -->
      <section v-if="mine.visitors.length" class="vl-box">
        <h2 class="vl-h">🔑 คนที่เข้าฟาร์มคุณได้</h2>
        <div v-for="v in mine.visitors" :key="v.id" class="vl-row">
          <FarmAvatar :config="face(v.visitor)" :size="40" />
          <span class="flex-1 min-w-0 truncate">{{ v.visitor.name ?? 'เพื่อนบ้าน' }}</span>
          <Button label="ถอนสิทธิ์" size="small" severity="danger" text :loading="busy === `vis${v.id}`" @click="revokeVisitor(v.id, v.visitor.name)" />
        </div>
      </section>

      <div class="text-right mt-4">
        <Button label="ออกจากหมู่บ้าน" size="small" severity="secondary" text :loading="busy === 'join'" @click="leave" />
      </div>
    </template>

    <Dialog v-model:visible="askOpen" modal header="ขอเข้าชมฟาร์ม" :style="{ width: '28rem' }" :breakpoints="{ '640px': '96vw' }" :draggable="false">
      <div v-if="askTarget" class="flex items-center gap-3 mb-3">
        <FarmAvatar :config="face(askTarget)" :size="56" />
        <div>
          <div class="font-semibold">{{ askTarget.name ?? 'เจ้าของฟาร์ม' }}</div>
          <div class="text-sm text-muted-color">เขาจะเห็น ⚠ ที่เมนูหมู่บ้าน — อนุญาตครั้งเดียวเข้าได้ทุกระบบตลอด</div>
        </div>
      </div>
      <Textarea v-model="askMsg" rows="2" auto-resize maxlength="200" placeholder="ฝากข้อความถึงเจ้าของ (ไม่ใส่ก็ได้) เช่น อยากดูวิธีจัดกล่องครับ" class="w-full fd-ask-msg" />
      <template #footer>
        <Button label="ยกเลิก" severity="secondary" text @click="askOpen = false" />
        <Button label="ส่งคำขอ" icon="pi pi-send" :loading="!!askTarget && busy === `ask${askTarget.id}`" class="fd-ask-send" @click="sendAsk" />
      </template>
    </Dialog>

    <AvatarEditor v-model:open="avatarOpen" />
  </div>
</template>

<style scoped>
.vl-join {
  display: flex;
  flex-wrap: wrap;
  gap: 20px;
  align-items: center;
  padding: 18px;
  border: 1px solid var(--p-content-border-color);
  border-radius: 14px;
  background: linear-gradient(135deg, color-mix(in srgb, #a8d3a0 35%, transparent), transparent);
}
.vl-points {
  margin: 0 0 14px;
  padding-left: 1.2rem;
  line-height: 1.8;
}
.vl-box {
  margin-bottom: 1rem;
  padding: 12px 14px;
  border: 1px solid var(--p-content-border-color);
  border-radius: 14px;
}
.vl-box.is-warn {
  border-color: color-mix(in srgb, var(--p-orange-500) 55%, transparent);
  background: color-mix(in srgb, var(--p-orange-500) 8%, transparent);
}
.vl-h {
  margin: 0 0 6px;
  font-size: 1.1rem;
  font-weight: 600;
}
.vl-row {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 10px;
  padding: 8px 0;
}
.vl-row + .vl-row {
  border-top: 1px solid var(--p-content-border-color);
}
.vl-head-title {
  flex: 1 1 16rem;
  min-width: 0;
}
/* ข้อความกินที่ก่อน ปุ่มขึ้นบรรทัดใหม่เองเมื่อจอแคบ (ไม่บีบข้อความจนเหลือคำละบรรทัด) */
.vl-row-main {
  flex: 1 1 12rem;
  min-width: 0;
}
.vl-row-acts {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
  margin-left: auto;
}
.vl-quote {
  overflow-wrap: anywhere;
  white-space: pre-line;
}
.vl-reply {
  margin-top: 4px;
  padding: 6px 10px;
  border-left: 3px solid var(--p-primary-color);
  border-radius: 6px;
  background: color-mix(in srgb, var(--p-primary-color) 10%, transparent);
  overflow-wrap: anywhere;
}
.vl-dir {
  margin: 1.25rem 0 1rem;
}
.vl-grid {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(240px, 1fr));
  gap: 12px;
}
.vl-person {
  display: flex;
  flex-direction: column;
  justify-content: space-between;
  padding: 12px;
  border: 1px solid var(--p-content-border-color);
  border-radius: 14px;
}
.vl-person.is-me {
  border-color: var(--p-primary-color);
}
</style>
