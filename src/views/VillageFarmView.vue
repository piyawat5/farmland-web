<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { useToast } from 'primevue/usetoast'
import FarmCanvas from '@/components/village/FarmCanvas.vue'
import DecorPalette from '@/components/village/DecorPalette.vue'
import LetterDialog from '@/components/village/LetterDialog.vue'
import AvatarEditor from '@/components/village/AvatarEditor.vue'
import FarmBoxDialog from '@/components/village/FarmBoxDialog.vue'
import FarmBookDialog from '@/components/village/FarmBookDialog.vue'
import { api, errorMessage } from '@/api'
import type { VillageRoom } from '@/api/contract'
import type { FarmBox, FarmDecorItem, FarmLetter, FarmSnapshot, PresenceUser, VillageEvent } from '@/api/types'
import { decorDef } from '@/lib/village/catalog'
import { normalizeAvatar } from '@/lib/village/avatarParts'
import { mountDef } from '@/lib/village/mounts'
import { useAuthStore } from '@/stores/auth'
import { useAttentionStore } from '@/stores/attention'
import { useVillageStore } from '@/stores/village'

// ════════════════════════════════════════════════════════════════════
//  ฟาร์มที่เดินได้ (หมู่บ้าน P9 — ย้ายจาก v1 FarmSpaceView) — ฟาร์มตัวเองและฟาร์มเพื่อนบ้าน
//  เจ้าของ: ตกแต่ง · อ่าน/ตอบจดหมาย · เปิดฟาร์มให้ทุกคน · แขก: เดินดู · ฝากจดหมาย · อ่านสมุดฟาร์ม
//  เห็นกันเดินผ่าน WebSocket (api.village.live) — ต่อไม่ได้ = เดินคนเดียวได้ปกติ (ชิป "ออฟไลน์")
// ════════════════════════════════════════════════════════════════════
const route = useRoute()
const router = useRouter()
const toast = useToast()
const auth = useAuthStore()
const attention = useAttentionStore()
const village = useVillageStore()

const systemId = computed(() => Number(route.params.systemId))

const loading = ref(true)
const error = ref<string | null>(null)
const snap = ref<FarmSnapshot | null>(null)
const letters = ref<FarmLetter[]>([])
const isOwner = computed(() => snap.value?.isOwner === true)

// ── ตกแต่ง ──
const mode = ref<'walk' | 'edit'>('walk')
const draft = ref<FarmDecorItem[]>([])
const saved = ref('')
const selectedIdx = ref<number | null>(null)
const placingKind = ref<string | null>(null)
const paletteOpen = ref(false)
const savingDecor = ref(false)
const dirty = computed(() => JSON.stringify(draft.value) !== saved.value)

// ── จดหมาย / กล่อง / สมุด / แต่งตัว ──
const letterOpen = ref(false)
const letterMode = ref<'write' | 'read'>('write')
const activeLetter = ref<FarmLetter | null>(null)
const letterSpot = ref({ x: 0, y: 0 })
const letterBusy = ref(false)
const boxOpen = ref(false)
const activeBox = ref<FarmBox | null>(null)
const bookOpen = ref(false)
const avatarOpen = ref(false)
const unread = computed(() => letters.value.filter((l) => !l.readAt).length)

// ── เห็นกันเดิน ──
const peers = ref<PresenceUser[]>([])
const live = ref(false)
const peerEmotes = ref<Record<number, string>>({})
const emoteTimers = new Map<number, number>()
let room: VillageRoom | null = null

const canvas = ref<InstanceType<typeof FarmCanvas> | null>(null)

function setDraft(d: FarmDecorItem[]) {
  draft.value = d.map((x) => ({ ...x }))
  saved.value = JSON.stringify(draft.value)
}

async function load(quiet = false) {
  if (!quiet) loading.value = true
  error.value = null
  try {
    const s = await api.village.farm(systemId.value)
    snap.value = s
    letters.value = s.letters
    // ⚠️ ผังเปลี่ยนจากอีกเครื่องระหว่างเรากำลังแต่ง → ไม่ทับของที่แก้ค้างอยู่
    if (mode.value !== 'edit') setDraft(s.decor)
    if (!s.isOwner) mode.value = 'walk'
  } catch (e) {
    error.value = errorMessage(e)
    snap.value = null
  } finally {
    loading.value = false
  }
}

async function reloadLetters() {
  try {
    letters.value = await api.village.letters(systemId.value)
  } catch {
    /* เงียบ — ข้อมูลหลักยังใช้ได้ */
  }
}

function onLiveEvent(e: VillageEvent) {
  switch (e.t) {
    case 'village.reconnected':
      void load(true)
      break
    case 'village.entered':
      // บัญชีเดียวกันอีกเครื่อง ≠ คนอื่น
      peers.value = e.peers.filter((p) => p.userId !== auth.me?.id)
      break
    case 'village.join':
      if (e.peer.userId === auth.me?.id) break
      peers.value = [...peers.value.filter((p) => p.userId !== e.peer.userId), e.peer]
      break
    case 'village.leave':
      peers.value = peers.value.filter((p) => p.userId !== e.userId)
      break
    case 'village.move': {
      const i = peers.value.findIndex((p) => p.userId === e.userId)
      if (i >= 0) peers.value[i] = { ...peers.value[i], x: e.x, y: e.y, f: e.f }
      break
    }
    case 'village.emote': {
      if (e.userId === auth.me?.id) break
      peerEmotes.value = { ...peerEmotes.value, [e.userId]: e.emote }
      const old = emoteTimers.get(e.userId)
      if (old) window.clearTimeout(old)
      emoteTimers.set(
        e.userId,
        window.setTimeout(() => {
          const next = { ...peerEmotes.value }
          delete next[e.userId]
          peerEmotes.value = next
          emoteTimers.delete(e.userId)
        }, 400),
      )
      break
    }
    case 'village.letter':
      void reloadLetters()
      break
    case 'village.decor':
      if (mode.value !== 'edit') void load(true)
      break
    case 'village.kicked':
      toast.add({ severity: 'warn', summary: 'เจ้าของฟาร์มปิดการเข้าชมแล้ว', life: 4000 })
      void router.replace('/village')
      break
  }
}

function startLive() {
  if (!api.village.live || !snap.value) return
  const pos = canvas.value ? { x: canvas.value.x, y: canvas.value.y, f: canvas.value.facing } : { x: 0, y: 0, f: 'd' as const }
  room = api.village.live.join(systemId.value, pos, onLiveEvent, (v) => (live.value = v))
}
function stopLive() {
  room?.leave()
  room = null
  peers.value = []
  live.value = false
}

async function enter() {
  await load()
  // รอให้โลกวาดเสร็จก่อน → ส่งตำแหน่งจุดเกิดจริงตอนเข้าห้อง (ไม่งั้นคนอื่นเห็นเรายืนมุม 0,0)
  await nextTick()
  if (snap.value) startLive()
}

onMounted(() => {
  void village.ensureLoaded().catch(() => undefined)
  void enter()
})
onBeforeUnmount(() => {
  stopLive()
  emoteTimers.forEach((t) => window.clearTimeout(t))
})

// สลับฟาร์มโดยไม่ unmount (กดลิงก์ฟาร์มอื่น) → ออกห้องเก่า เข้าห้องใหม่
watch(systemId, (n, o) => {
  if (!n || n === o) return
  stopLive()
  mode.value = 'walk'
  paletteOpen.value = false
  void enter()
})

const onMove = (x: number, y: number, f: string) => room?.move(x, y, f as PresenceUser['f'])
const onAction = () => room?.emote('punch')

// ── กล่อง ──
function openBox(id: number) {
  activeBox.value = snap.value?.boxes.find((b) => b.id === id) ?? null
  if (activeBox.value) boxOpen.value = true
}

// ── สัตว์ขี่ (เรียก/เก็บได้ทุกที่) ──
const myCfg = computed(() => normalizeAvatar(village.myAvatar))
const mountName = computed(() => mountDef(myCfg.value.mount)?.label ?? null)
const riding = ref(false)
async function toggleRide() {
  if (myCfg.value.mount === 'none') {
    avatarOpen.value = true
    return
  }
  riding.value = true
  try {
    const on = !myCfg.value.riding
    await village.saveAvatar({ ...myCfg.value, riding: on, hat: myCfg.value.hat === 'none' ? null : myCfg.value.hat, accessory: myCfg.value.accessory === 'none' ? null : myCfg.value.accessory, pet: myCfg.value.pet === 'none' ? null : myCfg.value.pet })
    toast.add({ severity: 'success', summary: on ? `ขึ้นหลัง${mountName.value}แล้ว — เดินเร็วขึ้น 2 เท่า` : 'ลงเดินเองแล้ว', life: 2500 })
  } catch (e) {
    toast.add({ severity: 'error', summary: errorMessage(e), life: 4000 })
  } finally {
    riding.value = false
  }
}

// ── ตกแต่ง ──
async function toggleEdit() {
  if (mode.value === 'edit') {
    // กด "เสร็จแล้ว" = บันทึกให้เลย ไม่ต้องหาปุ่มบันทึกในแผงอีกที
    if (dirty.value) await saveDecor()
    if (dirty.value) return // บันทึกไม่ผ่าน → อยู่ในโหมดแต่งต่อ ไม่ทิ้งงาน
    mode.value = 'walk'
    paletteOpen.value = false
  } else {
    mode.value = 'edit'
    paletteOpen.value = true
  }
  selectedIdx.value = null
  placingKind.value = null
}
function placeDecor(x: number, y: number) {
  if (!placingKind.value || !decorDef(placingKind.value)) return
  if (draft.value.length >= 300) {
    toast.add({ severity: 'warn', summary: 'วางของได้ไม่เกิน 300 ชิ้นต่อฟาร์ม', life: 3000 })
    return
  }
  draft.value.push({ kind: placingKind.value, x, y, z: 0, rot: 0, scale: 100, flip: false, variant: null })
  selectedIdx.value = draft.value.length - 1
}
const updateDecor = (i: number, p: Partial<FarmDecorItem>) => (draft.value[i] = { ...draft.value[i], ...p })
const moveDecor = (i: number, x: number, y: number) => draft.value[i] && (draft.value[i] = { ...draft.value[i], x, y })
function removeDecor(i: number) {
  draft.value.splice(i, 1)
  selectedIdx.value = null
}
function resetDecor() {
  setDraft(snap.value?.decor ?? [])
  selectedIdx.value = null
}
async function saveDecor() {
  savingDecor.value = true
  try {
    const items = await api.village.saveDecor(systemId.value, draft.value.map(({ id: _id, ...d }) => d))
    if (snap.value) snap.value.decor = items
    setDraft(items)
    toast.add({ severity: 'success', summary: `บันทึกการตกแต่งแล้ว (${items.length} ชิ้น)`, life: 2500 })
  } catch (e) {
    toast.add({ severity: 'error', summary: errorMessage(e), life: 5000 })
  } finally {
    savingDecor.value = false
  }
}

// ── เปิดฟาร์มให้ทุกคน ──
const openBusy = ref(false)
async function setOpen(v: boolean) {
  if (!snap.value) return
  openBusy.value = true
  try {
    await api.village.setOpen(systemId.value, v)
    snap.value.system.villageOpen = v
    toast.add({ severity: 'success', summary: v ? 'เปิดฟาร์มให้เพื่อนบ้านทุกคนแล้ว' : 'ปิดแล้ว — เข้าได้เฉพาะคนที่อนุญาต', life: 2500 })
  } catch (e) {
    toast.add({ severity: 'error', summary: errorMessage(e), life: 4000 })
  } finally {
    openBusy.value = false
  }
}

// ── จดหมาย ──
function openWrite(x: number, y: number) {
  if (isOwner.value) return
  letterSpot.value = { x, y }
  letterMode.value = 'write'
  activeLetter.value = null
  letterOpen.value = true
}
function openLetter(l: FarmLetter) {
  activeLetter.value = l
  letterMode.value = 'read'
  letterOpen.value = true
  // เปิดอ่าน = ล้าง ⚠ (เจ้าของ: จดหมายใหม่ · ผู้เขียน: คำตอบใหม่)
  const ownerUnread = isOwner.value && !l.readAt
  const replyUnread = !isOwner.value && !!l.reply
  if (ownerUnread || replyUnread) {
    void api.village.read(l.id).then(() => {
      if (ownerUnread) l.readAt = new Date().toISOString()
      void attention.load()
    })
  }
}
async function sendLetter(body: string, mood: string | null) {
  letterBusy.value = true
  try {
    const l = await api.village.writeLetter(systemId.value, { ...letterSpot.value, body, mood })
    letters.value = [...letters.value, l]
    letterOpen.value = false
    toast.add({ severity: 'success', summary: 'ฝากจดหมายไว้แล้ว — เจ้าของฟาร์มจะเห็น ⚠ ที่เมนูหมู่บ้าน', life: 3500 })
  } catch (e) {
    toast.add({ severity: 'error', summary: errorMessage(e), life: 5000 })
  } finally {
    letterBusy.value = false
  }
}
async function sendReply(id: number, reply: string) {
  letterBusy.value = true
  try {
    await api.village.reply(id, reply)
    await reloadLetters()
    letterOpen.value = false
    toast.add({ severity: 'success', summary: 'ส่งคำตอบแล้ว', life: 2500 })
  } catch (e) {
    toast.add({ severity: 'error', summary: errorMessage(e), life: 5000 })
  } finally {
    letterBusy.value = false
  }
}
async function removeLetter(id: number) {
  letterBusy.value = true
  try {
    await api.village.removeLetter(id)
    letters.value = letters.value.filter((l) => l.id !== id)
    letterOpen.value = false
    void attention.load()
  } catch (e) {
    toast.add({ severity: 'error', summary: errorMessage(e), life: 5000 })
  } finally {
    letterBusy.value = false
  }
}
async function readAll() {
  try {
    await api.village.readAll(systemId.value)
    letters.value = letters.value.map((l) => ({ ...l, readAt: l.readAt ?? new Date().toISOString() }))
    void attention.load()
    toast.add({ severity: 'success', summary: 'อ่านจดหมายทั้งหมดแล้ว', life: 2000 })
  } catch (e) {
    toast.add({ severity: 'error', summary: errorMessage(e), life: 4000 })
  }
}

const menu = ref()
const menuItems = computed(() => [
  { label: 'แต่งตัวละคร', icon: 'pi pi-user-edit', command: () => (avatarOpen.value = true) },
  { label: 'สมุดฟาร์ม (ค่าน้ำ)', icon: 'pi pi-book', command: () => (bookOpen.value = true) },
  ...(isOwner.value && unread.value ? [{ label: `อ่านจดหมายทั้งหมด (${unread.value})`, icon: 'pi pi-envelope', command: readAll }] : []),
  { label: 'กลับหมู่บ้าน', icon: 'pi pi-map', command: () => router.push('/village') },
])
</script>

<template>
  <div class="fs-page">
    <!-- ⚠️ จุดที่โหมดสอน (TourOverlay) ชี้ต้องอยู่นอกโลกที่ถูก transform -->
    <div class="fs-bar">
      <Button icon="pi pi-arrow-left" text rounded severity="secondary" aria-label="กลับหมู่บ้าน" @click="router.push('/village')" />
      <div class="min-w-0 flex-1">
        <div class="font-semibold truncate">{{ snap?.system.name ?? 'ฟาร์ม' }}</div>
        <div class="text-sm text-muted-color truncate">{{ isOwner ? 'ฟาร์มของคุณ' : `ของ ${snap?.system.owner.name ?? 'เพื่อนบ้าน'}` }}</div>
      </div>

      <span v-if="snap" class="fs-live" :class="{ on: live }" :title="live ? 'เห็นเพื่อนบ้านเดินแบบสด ๆ' : 'ต่อสายไม่ได้ — เดินคนเดียว คนอื่นมองไม่เห็นคุณ'">
        <i :class="live ? 'pi pi-users' : 'pi pi-wifi'" /> {{ live ? peers.length + 1 : '' }}<span class="fs-live-text">{{ live ? ' คน' : 'ออฟไลน์' }}</span>
      </span>

      <Button
        v-if="snap"
        :label="myCfg.riding ? 'ลง' : 'ขี่'"
        :icon="myCfg.riding ? 'pi pi-angle-double-down' : 'pi pi-bolt'"
        size="small"
        :severity="myCfg.riding ? undefined : 'secondary'"
        :loading="riding"
        :title="myCfg.mount === 'none' ? 'เลือกสัตว์ขี่' : myCfg.riding ? `ลงจาก${mountName}` : `ขี่${mountName} (เร็วขึ้น 2 เท่า)`"
        class="fs-icon-xs"
        @click="toggleRide"
      />

      <OverlayBadge v-if="isOwner && unread" :value="unread" severity="danger" size="small">
        <Button icon="pi pi-envelope" text rounded severity="secondary" aria-label="จดหมาย" title="อ่านจดหมายทั้งหมด" @click="readAll" />
      </OverlayBadge>

      <Button v-if="isOwner && mode === 'edit'" icon="pi pi-palette" :severity="paletteOpen ? undefined : 'secondary'" size="small" aria-label="คลังของตกแต่ง" title="คลังของตกแต่ง" @click="paletteOpen = !paletteOpen" />
      <Button
        v-if="isOwner"
        :label="mode === 'edit' ? (dirty ? 'บันทึก & ออก' : 'เสร็จแล้ว') : 'ตกแต่ง'"
        :icon="mode === 'edit' ? 'pi pi-check' : 'pi pi-pencil'"
        size="small"
        :severity="mode === 'edit' ? undefined : 'secondary'"
        :loading="savingDecor"
        class="fd-decor-toggle fs-icon-xs"
        data-tour="village-decor"
        @click="toggleEdit"
      />
      <Button icon="pi pi-ellipsis-v" text rounded severity="secondary" aria-label="เมนูฟาร์ม" class="fs-more" @click="menu.toggle($event)" />
      <Menu ref="menu" :model="menuItems" popup />
    </div>

    <div v-if="isOwner && snap" class="fs-open">
      <ToggleSwitch :model-value="snap.system.villageOpen" :disabled="openBusy" input-id="fs-open" @update:model-value="setOpen" />
      <label for="fs-open" class="cursor-pointer">เปิดให้เพื่อนบ้านทุกคนเข้าชมได้ (ไม่ต้องขอ)</label>
    </div>

    <Message v-if="error" severity="warn" class="m-4">
      {{ error }}
      <div class="mt-2"><Button label="กลับหมู่บ้าน" size="small" @click="router.push('/village')" /></div>
    </Message>
    <div v-else-if="loading" class="fs-loading"><ProgressSpinner style="width: 3rem; height: 3rem" /></div>

    <FarmCanvas
      v-else-if="snap"
      ref="canvas"
      v-model:selected="selectedIdx"
      :snapshot="snap"
      :mode="mode"
      :draft="draft"
      :placing-kind="placingKind"
      :peers="peers"
      :live-enabled="live"
      :letters="letters"
      :bottom-panel="mode === 'edit' && paletteOpen"
      :emotes="peerEmotes"
      :can-write="!isOwner"
      class="fs-stage"
      @move="onMove"
      @action="onAction"
      @place="placeDecor"
      @move-decor="moveDecor"
      @open-letter="openLetter"
      @write-letter="openWrite"
      @open-box="openBox"
      @open-book="bookOpen = true"
    />

    <DecorPalette
      v-if="isOwner"
      v-model:open="paletteOpen"
      v-model:placing-kind="placingKind"
      :draft="draft"
      :selected="selectedIdx"
      :saving="savingDecor"
      :dirty="dirty"
      @update="updateDecor"
      @remove="removeDecor"
      @save="saveDecor"
      @reset="resetDecor"
    />

    <LetterDialog
      v-model:open="letterOpen"
      :mode="letterMode"
      :letter="activeLetter"
      :is-owner="isOwner"
      :busy="letterBusy"
      :owner-name="snap?.system.owner.name"
      @send="sendLetter"
      @reply="sendReply"
      @remove="removeLetter"
    />
    <AvatarEditor v-model:open="avatarOpen" />
    <FarmBoxDialog v-if="snap" v-model:open="boxOpen" :box="activeBox" :layout="snap.system.layout" :is-owner="isOwner" :system-id="systemId" />
    <FarmBookDialog v-model:open="bookOpen" :system-id="systemId" :farm-name="snap?.system.name" />
  </div>
</template>

<style scoped>
.fs-page {
  position: relative; /* แผงคลังของลอยอยู่ในนี้ */
  display: flex;
  flex-direction: column;
  height: calc(100dvh - 6.5rem);
  min-height: 440px;
  overflow: hidden;
  border: 1px solid var(--p-content-border-color);
  border-radius: 14px;
  background: var(--p-content-background);
}
.fs-bar {
  display: flex;
  align-items: center;
  gap: 6px;
  padding: 6px 8px;
  border-bottom: 1px solid var(--p-content-border-color);
  position: relative;
  z-index: 7;
  background: var(--p-content-background);
}
.fs-live {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  padding: 2px 10px;
  border-radius: 999px;
  background: color-mix(in srgb, var(--p-text-color) 10%, transparent);
  font-size: 0.85rem;
  white-space: nowrap;
}
.fs-live.on {
  background: color-mix(in srgb, var(--p-green-500) 22%, transparent);
}
.fs-open {
  display: flex;
  align-items: center;
  gap: 8px;
  padding: 6px 12px;
  border-bottom: 1px solid var(--p-content-border-color);
  font-size: 0.95rem;
}
.fs-stage {
  flex: 1 1 auto;
  min-height: 0;
  border-radius: 0;
}
.fs-loading {
  flex: 1;
  display: flex;
  align-items: center;
  justify-content: center;
}
/* มือถือ: ปุ่มเหลือแค่ไอคอน ชื่อฟาร์มจะได้ไม่ถูกบีบจนอ่านไม่ออก */
@media (max-width: 575px) {
  .fs-icon-xs :deep(.p-button-label) {
    display: none;
  }
  .fs-live .fs-live-text {
    display: none;
  }
  .fs-bar .min-w-0 {
    min-width: 6.5rem;
  }
}
</style>
