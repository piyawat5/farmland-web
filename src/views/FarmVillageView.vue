<script setup lang="ts">
import { computed, onMounted, ref } from 'vue'
import { useRouter } from 'vue-router'
import { villageApi } from '@/services'
import { useVillageStore } from '@/stores/village'
import { useUiStore } from '@/stores/ui'
import FarmAvatar from '@/components/village/FarmAvatar.vue'
import AvatarEditor from '@/components/village/AvatarEditor.vue'
import { avatarFromUserId } from '@/lib/village/avatarParts'
import type { FarmAccess, MyVillage, VillageAccessState, VillageUser } from '@/types/api'

// ════════════════════════════════════════════════════════════════════
//  สมุดรายชื่อหมู่บ้าน (ข้อ 1.3) — เลือกคนที่อยากไปเยี่ยม แล้วกดขออนุญาต
//  + แผงจัดการสิทธิ์ (อนุมัติ/ปฏิเสธ/ถอน) สำหรับฟาร์มของเราเอง
// ════════════════════════════════════════════════════════════════════
const router = useRouter()
const village = useVillageStore()
const ui = useUiStore()

const loading = ref(true)
const mine = ref<MyVillage | null>(null)
const search = ref('')
const avatarDialog = ref(false)
const busyId = ref<number | null>(null)

// dialog ขอเข้าชม
const askDialog = ref(false)
const askTarget = ref<VillageUser | null>(null)
const askMessage = ref('')

const ACCESS_META: Record<VillageAccessState, { label: string; color: string; icon: string }> = {
  SELF: { label: 'ฟาร์มของฉัน', color: 'primary', icon: 'mdi-home-heart' },
  APPROVED: { label: 'เข้าชมได้', color: 'success', icon: 'mdi-door-open' },
  OPEN: { label: 'เปิดให้ทุกคน', color: 'teal', icon: 'mdi-earth' },
  PENDING: { label: 'รออนุมัติ', color: 'warning', icon: 'mdi-clock-outline' },
  DENIED: { label: 'ยังไม่ได้รับอนุญาต', color: 'grey', icon: 'mdi-door-closed-lock' },
  NONE: { label: 'ยังไม่ได้ขอ', color: 'grey', icon: 'mdi-account-question' },
}

const filtered = computed(() => {
  const q = search.value.trim().toLowerCase()
  const list = village.users.filter((u) => !q || (u.name ?? '').toLowerCase().includes(q))
  // เรียง: ฟาร์มที่เข้าได้ก่อน → รออนุมัติ → ที่เหลือ; ตัวเองอยู่บนสุดเสมอ
  const rank = (u: VillageUser) =>
    u.access === 'SELF' ? 0 : u.canVisit ? 1 : u.access === 'PENDING' ? 2 : 3
  return [...list].sort((a, b) => rank(a) - rank(b) || (a.name ?? '').localeCompare(b.name ?? '', 'th'))
})

/** คำขอที่รอเราตัดสิน (คนอื่นขอเข้าฟาร์มเรา) */
const pendingIn = computed(() => mine.value?.grantsGiven.filter((g) => g.status === 'PENDING') ?? [])
/** คนที่เราเคยอนุมัติไว้ (ถอนได้) */
const approvedIn = computed(
  () => mine.value?.grantsGiven.filter((g) => g.status === 'APPROVED' && !g.revokedAt) ?? [],
)

async function load() {
  loading.value = true
  try {
    const [, me] = await Promise.all([village.loadUsers(true), villageApi.me()])
    mine.value = me
    village.refreshInbox()
  } catch (e) {
    ui.error(e)
  } finally {
    loading.value = false
  }
}
onMounted(load)

/** หน้าตาที่จะโชว์ — ยังไม่เคยตั้ง = สุ่มตามไอดี (คนเดิมได้หน้าเดิมเสมอ ไม่ใช่คนไร้หน้า) */
const faceOf = (u: { id: number; farmAvatar: VillageUser['farmAvatar'] }) =>
  u.farmAvatar ?? avatarFromUserId(u.id)

function openAsk(u: VillageUser) {
  askTarget.value = u
  askMessage.value = ''
  askDialog.value = true
}

async function sendRequest() {
  const u = askTarget.value
  if (!u) return
  busyId.value = u.id
  try {
    const res = await villageApi.requestAccess(u.id, askMessage.value.trim() || null)
    askDialog.value = false
    if (res.alreadyApproved) {
      ui.success('คุณมีสิทธิ์เข้าฟาร์มนี้อยู่แล้ว')
    } else {
      ui.success(`ส่งคำขอไปหา ${u.name ?? 'เจ้าของฟาร์ม'} แล้ว — รอเขากดอนุญาต`)
    }
    await load()
  } catch (e) {
    ui.error(e)
  } finally {
    busyId.value = null
  }
}

async function decide(g: FarmAccess, approve: boolean) {
  busyId.value = g.id
  try {
    if (approve) await villageApi.approveAccess(g.id)
    else await villageApi.denyAccess(g.id)
    ui.success(approve ? `อนุญาตให้ ${g.visitor?.name ?? 'ผู้ขอ'} เข้าชมแล้ว` : 'ปฏิเสธคำขอแล้ว')
    await load()
  } catch (e) {
    ui.error(e)
  } finally {
    busyId.value = null
  }
}

async function revoke(g: FarmAccess) {
  busyId.value = g.id
  try {
    await villageApi.revokeAccess(g.id)
    ui.success('ถอนสิทธิ์แล้ว')
    await load()
  } catch (e) {
    ui.error(e)
  } finally {
    busyId.value = null
  }
}

function visit(u: VillageUser) {
  const sys = u.systems[0]
  if (!sys) return ui.notify('เจ้าของยังไม่มีฟาร์มให้เข้าชม', 'warning')
  router.push(`/village/farm/${sys.id}`)
}
</script>

<template>
  <div>
    <div class="d-flex align-center flex-wrap ga-2 mb-4">
      <v-icon icon="mdi-home-group" color="primary" size="28" />
      <h2 class="text-h6 mb-0">หมู่บ้านฟาร์ม</h2>
      <v-spacer />
      <v-btn
        data-tour="village-avatar"
        variant="tonal"
        color="primary"
        prepend-icon="mdi-account-edit"
        @click="avatarDialog = true"
      >
        แต่งตัวละคร
      </v-btn>
      <v-btn variant="tonal" prepend-icon="mdi-home-heart" to="/village/my-farm">ฟาร์มของฉัน</v-btn>
    </div>

    <!-- ── คำขอเข้าชมฟาร์มเรา (ข้อ 1.4) ── -->
    <v-card v-if="pendingIn.length" class="mb-4" color="warning" variant="tonal">
      <v-card-title class="text-subtitle-1 d-flex align-center ga-2">
        <v-icon icon="mdi-bell-ring" />
        มีคนขอเข้าชมฟาร์มของคุณ ({{ pendingIn.length }})
      </v-card-title>
      <v-card-text class="pt-0">
        <div v-for="g in pendingIn" :key="g.id" class="req-row">
          <FarmAvatar :config="faceOf({ id: g.visitor!.id, farmAvatar: g.visitor!.farmAvatar })" :size="44" />
          <div class="flex-grow-1 min-w-0">
            <div class="font-weight-medium">{{ g.visitor?.name ?? 'ผู้ใช้' }}</div>
            <div v-if="g.message" class="text-caption text-medium-emphasis">"{{ g.message }}"</div>
          </div>
          <v-btn
            size="small"
            color="success"
            variant="flat"
            prepend-icon="mdi-check"
            :loading="busyId === g.id"
            @click="decide(g, true)"
          >
            อนุญาต
          </v-btn>
          <v-btn size="small" variant="text" :loading="busyId === g.id" @click="decide(g, false)">ปฏิเสธ</v-btn>
        </div>
      </v-card-text>
    </v-card>

    <!-- ── สมุดรายชื่อ ── -->
    <v-card class="mb-4">
      <v-card-text>
        <v-text-field
          v-model="search"
          label="ค้นหาชื่อ"
          prepend-inner-icon="mdi-magnify"
          variant="outlined"
          density="comfortable"
          hide-details
          clearable
          class="mb-3"
        />

        <v-skeleton-loader v-if="loading" type="card@2" />
        <div v-else-if="!filtered.length" class="text-center text-medium-emphasis py-6">
          <v-icon icon="mdi-account-off-outline" size="42" class="mb-2" />
          <div>ไม่พบผู้ใช้</div>
        </div>

        <div v-else class="people-grid" data-tour="village-directory">
          <v-card
            v-for="u in filtered"
            :key="u.id"
            class="person-card"
            :class="{ 'person-me': u.access === 'SELF' }"
            variant="outlined"
          >
            <div class="person-top">
              <FarmAvatar :config="faceOf(u)" :size="72" :me="u.access === 'SELF'" />
              <div class="min-w-0 flex-grow-1">
                <div class="d-flex align-center ga-1">
                  <!-- รูปโปรไฟล์จริงจาก OAuth (ถ้ามี) วางคู่ตัวละคร -->
                  <v-avatar size="22">
                    <v-img v-if="u.avatarUrl" :src="u.avatarUrl" />
                    <v-icon v-else icon="mdi-account-circle" size="22" />
                  </v-avatar>
                  <span class="font-weight-medium text-truncate">{{ u.name ?? `ผู้ใช้ #${u.id}` }}</span>
                </div>
                <div class="text-caption text-medium-emphasis">
                  {{ u.systems.length ? `${u.systems.length} ฟาร์ม` : 'ยังไม่มีฟาร์ม' }}
                </div>
                <v-chip
                  size="x-small"
                  class="mt-1"
                  :color="ACCESS_META[u.access].color"
                  :prepend-icon="ACCESS_META[u.access].icon"
                  variant="tonal"
                >
                  {{ ACCESS_META[u.access].label }}
                </v-chip>
              </div>
            </div>

            <v-card-actions class="pt-0">
              <v-btn
                v-if="u.canVisit && u.systems.length"
                block
                size="small"
                color="primary"
                variant="flat"
                prepend-icon="mdi-walk"
                @click="visit(u)"
              >
                {{ u.access === 'SELF' ? 'เข้าฟาร์มของฉัน' : 'เข้าเยี่ยมชม' }}
              </v-btn>
              <v-btn
                v-else-if="u.access === 'PENDING'"
                block
                size="small"
                variant="tonal"
                prepend-icon="mdi-clock-outline"
                disabled
              >
                รอเจ้าของอนุมัติ
              </v-btn>
              <v-btn
                v-else-if="!u.systems.length"
                block
                size="small"
                variant="text"
                disabled
              >
                ยังไม่มีฟาร์ม
              </v-btn>
              <v-btn
                v-else
                block
                size="small"
                variant="tonal"
                color="primary"
                prepend-icon="mdi-hand-wave"
                :loading="busyId === u.id"
                @click="openAsk(u)"
              >
                ขอเข้าชมฟาร์ม
              </v-btn>
            </v-card-actions>
          </v-card>
        </div>
      </v-card-text>
    </v-card>

    <!-- ── สิทธิ์ที่ให้คนอื่นไว้ ── -->
    <v-card v-if="approvedIn.length">
      <v-card-title class="text-subtitle-1">คนที่เข้าชมฟาร์มของคุณได้</v-card-title>
      <v-card-text class="pt-0">
        <div v-for="g in approvedIn" :key="g.id" class="req-row">
          <FarmAvatar :config="faceOf({ id: g.visitor!.id, farmAvatar: g.visitor!.farmAvatar })" :size="38" />
          <span class="flex-grow-1">{{ g.visitor?.name ?? 'ผู้ใช้' }}</span>
          <v-btn
            size="small"
            variant="text"
            color="error"
            prepend-icon="mdi-account-cancel"
            :loading="busyId === g.id"
            @click="revoke(g)"
          >
            ถอนสิทธิ์
          </v-btn>
        </div>
      </v-card-text>
    </v-card>

    <!-- dialog ขอเข้าชม -->
    <v-dialog v-model="askDialog" max-width="440">
      <v-card>
        <v-card-title class="d-flex align-center ga-2">
          <v-icon icon="mdi-hand-wave" color="primary" />
          ขอเข้าชมฟาร์ม
        </v-card-title>
        <v-card-text>
          <div class="d-flex align-center ga-3 mb-3">
            <FarmAvatar v-if="askTarget" :config="faceOf(askTarget)" :size="60" />
            <div>
              <div class="font-weight-medium">{{ askTarget?.name ?? 'เจ้าของฟาร์ม' }}</div>
              <div class="text-caption text-medium-emphasis">
                เจ้าของจะเห็นป๊อปอัพเด้งขึ้นทันที — อนุญาตครั้งเดียวเข้าได้ตลอด
              </div>
            </div>
          </div>
          <v-textarea
            v-model="askMessage"
            label="ฝากข้อความถึงเจ้าของ (ไม่บังคับ)"
            placeholder="อยากไปดูฟาร์มหน่อยครับ 🦀"
            variant="outlined"
            density="comfortable"
            rows="2"
            counter="200"
            maxlength="200"
            prepend-inner-icon="mdi-message-text-outline"
          />
        </v-card-text>
        <v-card-actions>
          <v-btn variant="text" @click="askDialog = false">ยกเลิก</v-btn>
          <v-spacer />
          <v-btn
            color="primary"
            variant="flat"
            prepend-icon="mdi-send"
            :loading="busyId === askTarget?.id"
            @click="sendRequest"
          >
            ส่งคำขอ
          </v-btn>
        </v-card-actions>
      </v-card>
    </v-dialog>

    <AvatarEditor v-model="avatarDialog" />
  </div>
</template>

<style scoped>
.people-grid {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(230px, 1fr));
  gap: 12px;
}
.person-card {
  border-radius: 14px !important;
  transition: transform 0.15s ease, box-shadow 0.15s ease;
}
.person-card:hover {
  transform: translateY(-2px);
  box-shadow: 0 6px 18px rgba(0, 0, 0, 0.14) !important;
}
.person-me {
  border-color: rgb(var(--v-theme-primary)) !important;
}
.person-top {
  display: flex;
  align-items: center;
  gap: 10px;
  padding: 12px 12px 6px;
}
.req-row {
  display: flex;
  align-items: center;
  gap: 10px;
  padding: 6px 0;
}
.req-row + .req-row {
  border-top: 1px solid rgba(var(--v-theme-on-surface), 0.08);
}
.min-w-0 {
  min-width: 0;
}
@media (prefers-reduced-motion: reduce) {
  .person-card {
    transition: none;
  }
  .person-card:hover {
    transform: none;
  }
}
</style>
