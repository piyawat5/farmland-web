<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import FarmCanvas from '@/components/village/FarmCanvas.vue'
import DecorPalette from '@/components/village/DecorPalette.vue'
import LetterDialog from '@/components/village/LetterDialog.vue'
import AvatarEditor from '@/components/village/AvatarEditor.vue'
import FarmBoxDialog from '@/components/village/FarmBoxDialog.vue'
import FarmBookDialog from '@/components/village/FarmBookDialog.vue'
import { villageApi, systemApi } from '@/services'
import { useAuthStore } from '@/stores/auth'
import { useUiStore } from '@/stores/ui'
import { useVillageStore } from '@/stores/village'
import {
  enterFarm,
  leaveFarm,
  onRealtime,
  realtimeMode,
  sendEmote,
  sendMove,
  startRealtime,
} from '@/lib/realtime'
import { decorDef } from '@/lib/village/catalog'
import { normalizeAvatar } from '@/lib/village/avatarParts'
import { mountDef } from '@/lib/village/mounts'
import type { FarmBox, FarmDecorItem, FarmLetter, FarmSnapshot, PresenceUser } from '@/types/api'

// ════════════════════════════════════════════════════════════════════
//  หน้าฟาร์มที่เดินได้ (Phase 23) — ใช้ทั้งฟาร์มตัวเองและฟาร์มคนอื่น
//  โหมดแก้ไข (ตกแต่ง) เปิดได้เฉพาะเจ้าของ (canEdit จาก snapshot ฝั่ง server)
// ════════════════════════════════════════════════════════════════════
const route = useRoute()
const router = useRouter()
const auth = useAuthStore()
const ui = useUiStore()
const village = useVillageStore()

const systemId = computed(() => Number(route.params.systemId))

const loading = ref(true)
const error = ref<string | null>(null)
const snapshot = ref<FarmSnapshot | null>(null)
const letters = ref<FarmLetter[]>([])

// โหมดตกแต่ง
const mode = ref<'walk' | 'edit'>('walk')
const draft = ref<FarmDecorItem[]>([])
const savedDraft = ref('') // JSON ของผังที่บันทึกไว้ล่าสุด — ใช้เทียบว่ามีอะไรเปลี่ยนไหม
const selectedIdx = ref<number | null>(null)
const placingKind = ref<string | null>(null)
const paletteOpen = ref(false)
const savingDecor = ref(false)

// จดหมาย
const letterDialog = ref(false)
const letterMode = ref<'write' | 'read'>('write')
const activeLetter = ref<FarmLetter | null>(null)
const letterSpot = ref({ x: 0, y: 0 })
const letterBusy = ref(false)

const avatarDialog = ref(false)
const villageOpenSwitch = ref(false)

// กล่องปู (ข้อ 1/7) + สมุดบันทึกฟาร์ม (ข้อ 9)
const boxDialog = ref(false)
const activeBox = ref<FarmBox | null>(null)
const bookDialog = ref(false)

/** ท่าทางของคนอื่นที่กำลังเล่นอยู่ (userId → emote) — ข้อ 2 */
const peerEmotes = ref<Record<number, string>>({})
const emoteTimers = new Map<number, number>()

// ── ตัวละครคนอื่น (realtime) ──
const peers = ref<PresenceUser[]>([])
const liveEnabled = computed(() => realtimeMode.value === 'ws')
let offRealtime: (() => void) | null = null

const isOwner = computed(() => snapshot.value?.canEdit === true)
const dirty = computed(() => JSON.stringify(draft.value) !== savedDraft.value)
const unreadCount = computed(() => letters.value.filter((l) => !l.readAt).length)

async function load() {
  loading.value = true
  error.value = null
  try {
    const snap = await villageApi.farm(systemId.value)
    snapshot.value = snap
    letters.value = snap.letters
    draft.value = snap.decor.map((d) => ({ ...d }))
    savedDraft.value = JSON.stringify(draft.value)
    villageOpenSwitch.value = snap.system.villageOpen
    if (!snap.canEdit) mode.value = 'walk'
  } catch (e) {
    error.value =
      (e as { response?: { data?: { error?: string } } })?.response?.data?.error ??
      'เข้าชมฟาร์มนี้ไม่ได้'
  } finally {
    loading.value = false
  }
}

// ── realtime: เข้าห้องหมู่บ้าน + รับ event ──
function startSync() {
  startRealtime()
  enterFarm(systemId.value)
  offRealtime = onRealtime((e) => {
    // ต่อกลับหลังสายหลุด → server ส่ง village.entered ให้ใหม่เอง แต่ข้อมูลฟาร์มอาจเปลี่ยนไปแล้ว
    if (e.t === 'realtime.open') return void load()
    if (e.systemId !== systemId.value) return
    switch (e.t) {
      // ⚠️ กรองตัวเราเองออกทุกทาง — ล็อกอินบัญชีเดียวกัน 2 เครื่องคือ 2 socket ที่ userId เดียวกัน
      // (ไม่กรอง = เห็น avatar ตัวเองซ้อนอยู่กับตัวเอง + ตัวเลข "กี่คน" นับเกิน)
      case 'village.entered':
        peers.value = ((e.peers as PresenceUser[]) ?? []).filter(
          (p) => p.userId !== auth.user?.id,
        )
        break
      case 'village.join': {
        const p = e.peer as PresenceUser
        if (p.userId === auth.user?.id) break
        peers.value = [...peers.value.filter((x) => x.userId !== p.userId), p]
        break
      }
      case 'village.leave':
        peers.value = peers.value.filter((x) => x.userId !== e.userId)
        break
      case 'village.move': {
        const id = e.userId as number
        const i = peers.value.findIndex((x) => x.userId === id)
        if (i >= 0) {
          peers.value[i] = {
            ...peers.value[i],
            x: e.x as number,
            y: e.y as number,
            f: e.f as PresenceUser['f'],
          }
        }
        break
      }
      case 'village.emote': {
        // โชว์เอฟเฟกต์ท่าทางของคนอื่นสั้น ๆ แล้วเคลียร์เอง (ข้อ 2)
        const uid = e.userId as number
        if (uid === auth.user?.id) break
        peerEmotes.value = { ...peerEmotes.value, [uid]: String(e.emote) }
        const old = emoteTimers.get(uid)
        if (old) window.clearTimeout(old)
        emoteTimers.set(
          uid,
          window.setTimeout(() => {
            const next = { ...peerEmotes.value }
            delete next[uid]
            peerEmotes.value = next
            emoteTimers.delete(uid)
          }, 400),
        )
        break
      }
      case 'village.letter':
        void reloadLetters()
        break
      case 'village.decor':
        // ผังเปลี่ยนจากอีกเครื่อง — อย่าทับของที่เรากำลังแก้ค้างอยู่
        if (mode.value !== 'edit') void load()
        break
      case 'village.access':
        if (e.granted === false) {
          ui.notify('เจ้าของฟาร์มถอนสิทธิ์เข้าชมแล้ว', 'warning')
          router.replace('/village')
        }
        break
    }
  })
}

function stopSync() {
  offRealtime?.()
  offRealtime = null
  leaveFarm(systemId.value)
  peers.value = []
}

async function reloadLetters() {
  try {
    letters.value = await villageApi.letters(systemId.value)
  } catch {
    /* เงียบ */
  }
}

onMounted(async () => {
  await load()
  if (!error.value) startSync()
  village.loadUsers() // ให้ myAvatar พร้อมใช้ตอน render ตัวเรา
})
onBeforeUnmount(stopSync)

// สลับฟาร์มโดยไม่ unmount (กดจากลิงก์อื่น) → ออกห้องเก่าเข้าห้องใหม่
watch(systemId, async (nid, old) => {
  if (!nid || nid === old) return
  stopSync()
  leaveFarm(old)
  await load()
  if (!error.value) startSync()
})

function onMove(x: number, y: number, f: string) {
  if (liveEnabled.value) sendMove(systemId.value, x, y, f)
}

/** ตีไปข้างหน้า (ข้อ 2) — คนอื่นเห็นผ่าน village.emote */
function onAction() {
  if (liveEnabled.value) sendEmote(systemId.value, 'punch')
}

// ── กล่องปู (ข้อ 1/7) ──
function openBox(boxId: number) {
  activeBox.value = snapshot.value?.boxes.find((b) => b.id === boxId) ?? null
  if (activeBox.value) boxDialog.value = true
}
/** เจ้าของบันทึกข้อมูลปูในกล่อง → โหลด snapshot ใหม่ให้หน้ากล่องอัปเดตตาม */
async function onBoxSaved() {
  await load()
  activeBox.value = activeBox.value
    ? (snapshot.value?.boxes.find((b) => b.id === activeBox.value!.id) ?? null)
    : null
}

// ── สัตว์ขี่ (ข้อ 8) — เรียก/เก็บได้ตลอด แม้อยู่ในฟาร์มคนอื่น ──
const myMount = computed(() => normalizeAvatar(village.myAvatar))
const mountLabel = computed(() => mountDef(myMount.value.mount)?.label ?? null)
const ridingBusy = ref(false)

async function toggleRide() {
  const cfg = { ...myMount.value }
  if (cfg.mount === 'none') {
    // ยังไม่เคยเลือกสัตว์ → พาไปหน้าเลือกเลย
    avatarDialog.value = true
    return
  }
  ridingBusy.value = true
  try {
    await village.saveAvatar({ ...cfg, riding: !cfg.riding })
    ui.success(cfg.riding ? 'ลงจากหลังแล้ว' : `ขึ้นหลัง${mountLabel.value} แล้ว — เดินเร็วขึ้น 2 เท่า`)
  } catch (e) {
    ui.error(e)
  } finally {
    ridingBusy.value = false
  }
}

// ── ตกแต่ง ──
async function toggleEdit() {
  if (mode.value === 'edit') {
    // กด "เสร็จแล้ว" = ตั้งใจเก็บงานแล้ว → บันทึกให้เลย ไม่ต้องไปหาปุ่มบันทึกในแผงอีกที
    if (dirty.value) await saveDecor()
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
  if (!placingKind.value) return
  const def = decorDef(placingKind.value)
  if (!def) return
  draft.value.push({
    kind: placingKind.value,
    x,
    y,
    z: 0,
    rot: 0,
    scale: 100,
    flip: false,
    variant: null,
  })
  selectedIdx.value = draft.value.length - 1
}

function updateDecor(i: number, patch: Partial<FarmDecorItem>) {
  draft.value[i] = { ...draft.value[i], ...patch }
}
/** ลากของที่วางแล้วไปช่องใหม่ (ข้อ 4) */
function moveDecor(i: number, x: number, y: number) {
  if (!draft.value[i]) return
  draft.value[i] = { ...draft.value[i], x, y }
}
function removeDecor(i: number) {
  draft.value.splice(i, 1)
  selectedIdx.value = null
}
function resetDecor() {
  draft.value = (snapshot.value?.decor ?? []).map((d) => ({ ...d }))
  savedDraft.value = JSON.stringify(draft.value)
  selectedIdx.value = null
}

async function saveDecor() {
  savingDecor.value = true
  try {
    const saved = await villageApi.saveDecor(systemId.value, draft.value)
    if (snapshot.value) snapshot.value.decor = saved
    draft.value = saved.map((d) => ({ ...d }))
    savedDraft.value = JSON.stringify(draft.value)
    ui.success(`บันทึกการตกแต่งแล้ว (${saved.length} ชิ้น)`)
  } catch (e) {
    ui.error(e)
  } finally {
    savingDecor.value = false
  }
}

// ── จดหมาย ──
function openWrite(x: number, y: number) {
  if (isOwner.value) return // เจ้าของไม่ต้องฝากจดหมายในฟาร์มตัวเอง
  letterSpot.value = { x, y }
  letterMode.value = 'write'
  activeLetter.value = null
  letterDialog.value = true
}

function openLetter(l: FarmLetter) {
  activeLetter.value = l
  letterMode.value = 'read'
  letterDialog.value = true
}

async function sendLetter(body: string, mood: string | null) {
  letterBusy.value = true
  try {
    const l = await villageApi.writeLetter(systemId.value, { ...letterSpot.value, body, mood })
    letters.value = [...letters.value, l]
    letterDialog.value = false
    ui.success('ฝากจดหมายไว้แล้ว — เจ้าของฟาร์มจะเห็นแจ้งเตือน')
  } catch (e) {
    ui.error(e)
  } finally {
    letterBusy.value = false
  }
}

async function sendReply(letterId: number, reply: string) {
  letterBusy.value = true
  try {
    await villageApi.replyLetter(letterId, reply)
    await reloadLetters()
    letterDialog.value = false
    ui.success('ส่งคำตอบแล้ว')
    village.refreshInbox()
  } catch (e) {
    ui.error(e)
  } finally {
    letterBusy.value = false
  }
}

async function removeLetter(letterId: number) {
  letterBusy.value = true
  try {
    await villageApi.removeLetter(letterId)
    letters.value = letters.value.filter((l) => l.id !== letterId)
    letterDialog.value = false
    village.refreshInbox()
  } catch (e) {
    ui.error(e)
  } finally {
    letterBusy.value = false
  }
}

async function markAllRead() {
  try {
    await villageApi.readAllLetters(systemId.value)
    await reloadLetters()
    village.refreshInbox()
    ui.success('ทำเครื่องหมายว่าอ่านแล้วทั้งหมด')
  } catch (e) {
    ui.error(e)
  }
}

// ── สวิตช์เปิดฟาร์มให้ทุกคน ──
async function toggleVillageOpen(v: boolean | null) {
  const val = !!v
  try {
    await systemApi.update(systemId.value, { villageOpen: val })
    if (snapshot.value) snapshot.value.system.villageOpen = val
    ui.success(val ? 'เปิดฟาร์มให้ทุกคนเข้าชมแล้ว' : 'ปิดฟาร์ม — เฉพาะคนที่อนุญาตไว้เท่านั้น')
  } catch (e) {
    villageOpenSwitch.value = !val // rollback สวิตช์
    ui.error(e)
  }
}

function goCrabs() {
  router.push('/crabs')
}
</script>

<template>
  <div class="farm-page">
    <!-- ── แถบเครื่องมือ (⚠️ tour anchor ต้องอยู่ตรงนี้เท่านั้น ห้ามอยู่ในโลกที่ถูก transform) ── -->
    <div class="farm-toolbar">
      <v-btn icon="mdi-arrow-left" variant="text" density="comfortable" @click="router.back()" />
      <div class="min-w-0">
        <div class="text-subtitle-1 font-weight-medium text-truncate">
          {{ snapshot?.system.name ?? 'ฟาร์ม' }}
        </div>
        <div class="text-caption text-medium-emphasis text-truncate">
          {{ isOwner ? 'ฟาร์มของคุณ' : `ของ ${snapshot?.system.owner?.name ?? 'เพื่อนบ้าน'}` }}
        </div>
      </div>
      <v-spacer />

      <!-- สถานะการเห็นกันสด -->
      <v-chip
        v-if="!loading && !error"
        size="small"
        :color="liveEnabled ? 'success' : 'grey'"
        :prepend-icon="liveEnabled ? 'mdi-account-multiple' : 'mdi-account-off-outline'"
        variant="tonal"
        :title="liveEnabled ? 'เห็นคนอื่นเดินแบบเรียลไทม์' : 'โหมดออฟไลน์ — คนอื่นมองไม่เห็นคุณ'"
      >
        {{ liveEnabled ? `${peers.length + 1} คน` : 'ออฟไลน์' }}
      </v-chip>

      <!-- เรียก/เก็บสัตว์ขี่ได้ทุกที่ แม้อยู่ในฟาร์มคนอื่น (ข้อ 8) -->
      <v-btn
        :icon="myMount.riding ? 'mdi-horse-variant' : 'mdi-horse-variant-fast'"
        variant="text"
        density="comfortable"
        :color="myMount.riding ? 'primary' : undefined"
        :loading="ridingBusy"
        :title="myMount.mount === 'none' ? 'เลือกสัตว์ขี่' : myMount.riding ? `ลงจาก${mountLabel}` : `ขี่${mountLabel} (เร็วขึ้น 2 เท่า)`"
        @click="toggleRide"
      />

      <v-btn
        data-tour="village-avatar"
        icon="mdi-account-edit"
        variant="text"
        density="comfortable"
        title="แต่งตัวละคร / สัตว์ขี่ / สัตว์เลี้ยง"
        @click="avatarDialog = true"
      />

      <v-badge
        v-if="isOwner"
        :model-value="unreadCount > 0"
        :content="unreadCount"
        color="error"
        offset-x="4"
        offset-y="4"
      >
        <v-btn
          data-tour="village-letters"
          icon="mdi-mailbox"
          variant="text"
          density="comfortable"
          title="จดหมายจากผู้มาเยือน"
          @click="markAllRead"
        />
      </v-badge>

      <!-- เปิด/ปิดคลังของได้ตลอดในโหมดตกแต่ง (แผงไม่มี scrim แล้ว แผนที่จึงคลิกวางของได้) -->
      <v-btn
        v-if="isOwner && mode === 'edit'"
        icon="mdi-dresser"
        variant="text"
        density="comfortable"
        :color="paletteOpen ? 'primary' : undefined"
        title="คลังของตกแต่ง"
        @click="paletteOpen = !paletteOpen"
      />

      <v-btn
        v-if="isOwner"
        data-tour="village-decor"
        :color="mode === 'edit' ? 'primary' : undefined"
        :variant="mode === 'edit' ? 'flat' : 'tonal'"
        :prepend-icon="mode === 'edit' ? 'mdi-check' : 'mdi-shape-plus'"
        :loading="savingDecor"
        size="small"
        @click="toggleEdit"
      >
        {{ mode === 'edit' ? (dirty ? 'บันทึก & ออก' : 'เสร็จแล้ว') : 'โหมดตกแต่ง' }}
      </v-btn>

      <v-menu v-if="isOwner">
        <template #activator="{ props: p }">
          <v-btn icon="mdi-dots-vertical" variant="text" density="comfortable" v-bind="p" />
        </template>
        <v-list density="compact">
          <v-list-item>
            <v-switch
              v-model="villageOpenSwitch"
              color="primary"
              density="compact"
              hide-details
              label="เปิดฟาร์มให้ทุกคนเข้าชม"
              @update:model-value="toggleVillageOpen"
            />
          </v-list-item>
          <v-divider />
          <v-list-item prepend-icon="mdi-fishbowl" title="ไปหน้าจัดการปู" @click="goCrabs" />
          <v-list-item prepend-icon="mdi-map-marker-radius" title="เยี่ยมชมฟาร์มเพื่อน" to="/village" />
        </v-list>
      </v-menu>
    </div>

    <!-- ── เนื้อหา ── -->
    <v-alert v-if="error" type="warning" variant="tonal" class="ma-4">
      {{ error }}
      <template #append>
        <v-btn size="small" variant="text" to="/village">กลับไปหมู่บ้าน</v-btn>
      </template>
    </v-alert>

    <div v-else-if="loading" class="pa-6">
      <v-skeleton-loader type="image" height="320" />
    </div>

    <FarmCanvas
      v-else-if="snapshot"
      v-model:selected="selectedIdx"
      :snapshot="snapshot"
      :mode="mode"
      :draft="draft"
      :placing-kind="placingKind"
      :peers="peers"
      :live-enabled="liveEnabled"
      :letters="letters"
      :bottom-panel="mode === 'edit' && paletteOpen"
      :emotes="peerEmotes"
      class="farm-stage"
      @move="onMove"
      @action="onAction"
      @place="placeDecor"
      @move-decor="moveDecor"
      @open-letter="openLetter"
      @write-letter="openWrite"
      @open-box="openBox"
      @open-book="bookDialog = true"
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
      v-model="letterDialog"
      :mode="letterMode"
      :letter="activeLetter"
      :is-owner="isOwner"
      :busy="letterBusy"
      @send="sendLetter"
      @reply="sendReply"
      @remove="removeLetter"
    />

    <AvatarEditor v-model="avatarDialog" />

    <!-- กล่องปู: เหมือนหน้าปู แต่แขตแก้ไม่ได้ (ข้อ 1) -->
    <FarmBoxDialog
      v-model="boxDialog"
      :system-id="systemId"
      :box="activeBox"
      :can-edit="isOwner"
      @saved="onBoxSaved"
    />

    <!-- สมุดบันทึกฟาร์ม: ค่าน้ำ + พัฒนาการปู (ข้อ 9) -->
    <FarmBookDialog
      v-model="bookDialog"
      :system-id="systemId"
      :farm-name="snapshot?.system.name"
    />
  </div>
</template>

<style scoped>
/* หน้านี้ต้องเต็มจอ แต่ App.vue ห่อ router-view ด้วย v-container ที่มี padding
   → ดึงกลับด้วย negative margin แล้วคำนวณความสูงจาก dvh (มือถือมีแถบเบราว์เซอร์ยุบ/ขยาย) */
.farm-page {
  position: relative; /* แผงคลังของลอยอยู่ในนี้ (position:absolute) */
  margin: -16px;
  height: calc(100dvh - var(--v-layout-top, 64px) - 32px);
  display: flex;
  flex-direction: column;
  min-height: 420px;
}
@media (min-width: 960px) {
  .farm-page {
    margin: -24px;
    height: calc(100dvh - var(--v-layout-top, 64px) - 48px);
  }
}
.farm-toolbar {
  display: flex;
  align-items: center;
  gap: 6px;
  padding: 8px 10px;
  flex: 0 0 auto;
  background: rgb(var(--v-theme-surface));
  border-bottom: 1px solid rgba(var(--v-theme-on-surface), 0.1);
  position: relative;
  z-index: 2;
}
.farm-stage {
  flex: 1 1 auto;
  min-height: 0;
  border-radius: 0 !important;
}
.min-w-0 {
  min-width: 0;
}
</style>
