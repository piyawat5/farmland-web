<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { navRoutes } from '@/router'
import { useSystemStore } from '@/stores/system'
import { useUiStore } from '@/stores/ui'
import { useTaskStore } from '@/stores/tasks'
import { useAuthStore } from '@/stores/auth'
import { useVillageStore } from '@/stores/village'
import { useAppTheme } from '@/lib/theme'
import { THEME_FAMILIES } from '@/plugins/themes'
import { dashboardApi } from '@/services'
import ImageZoomOverlay from '@/components/ImageZoomOverlay.vue'
import ThemeDecor from '@/components/ThemeDecor.vue'
import TourOverlay from '@/components/TourOverlay.vue'
import VisitRequestPopup from '@/components/village/VisitRequestPopup.vue'
import { maybeAutoStart, startTour } from '@/lib/tour'
import { startRealtime, stopRealtime } from '@/lib/realtime'

const drawer = ref(true)
const systemStore = useSystemStore()
const ui = useUiStore()
const taskStore = useTaskStore()
const auth = useAuthStore()
const villageStore = useVillageStore()
const route = useRoute()
const router = useRouter()

// ── กำไรสุทธิ (ข้อ 3: เปลี่ยนจากรายได้รวม → กำไรสุทธิ) — แสดงถุงเงินขวาบน ──
const netProfit = ref<number | null>(null)
async function refreshIncome() {
  try {
    netProfit.value = (await dashboardApi.finance()).net
  } catch {
    // เงียบไว้ — ตัวเลขบน nav bar ไม่ใช่เรื่องคอขาดบาดตาย
  }
}
const incomeLabel = computed(() =>
  netProfit.value == null
    ? '—'
    : `${Math.round(netProfit.value).toLocaleString('th-TH')} ฿`,
)
// กำไรติดลบ → ตัวเลขแดง (ขาดทุน)
const netNegative = computed(() => (netProfit.value ?? 0) < 0)

// หน้า login/register/oauth = ไม่มี shell (app bar + เมนู)
const isPublic = computed(() => route.meta.public === true)

const roleLabel = computed(() => (auth.user?.role === 'ADMIN' ? 'ผู้ดูแลระบบ' : 'เจ้าของฟาร์ม'))

// ── ธีมเทศกาล + light/dark (ข้อ 1.2) ──
const { isDark, family, appbarGradient, setFamily, toggleMode } = useAppTheme()

// ── เมนูจัดกลุ่ม (ข้อ 4.1) — ขยาย/หดได้ทีละกลุ่ม ──
const NAV_GROUPS = [
  { key: 'overview', label: 'ภาพรวม', icon: 'mdi-view-dashboard-outline' },
  { key: 'care', label: 'การเลี้ยงปู', icon: 'mdi-fishbowl-outline' },
  { key: 'village', label: 'หมู่บ้านฟาร์ม', icon: 'mdi-home-group' },
  { key: 'stock', label: 'การตั้งค่า', icon: 'mdi-cog-outline' },
  { key: 'commerce', label: 'การเงิน & ซื้อขาย', icon: 'mdi-cash-multiple' },
]
const groupedRoutes = computed(() =>
  NAV_GROUPS.map((g) => ({
    ...g,
    routes: navRoutes.filter((r) => r.meta?.group === g.key),
  })).filter((g) => g.routes.length),
)

// กลุ่มที่กางอยู่ — `open-strategy="single"` ของ v-list บังคับให้กางได้ทีละกลุ่มอยู่แล้ว
const NAV_GROUP_KEY = 'navGroup'
const openedGroups = ref<string[]>([])
/** กลุ่มของหน้าที่เปิดอยู่ตอนนี้ (route ที่ซ่อนจากเมนู เช่น /village/farm/:id จะไม่เจอ → คืน null) */
function groupOfCurrentRoute(): string | null {
  const g = route.meta?.group
  return typeof g === 'string' ? g : null
}
// เข้าหน้าไหนอยู่ กลุ่มนั้นต้องกาง (ชนะค่าที่จำไว้เสมอ) — ไม่งั้นกดจาก badge/ทัวร์แล้วเมนูหุบทิ้งไว้
watch(
  () => route.name,
  () => {
    const g = groupOfCurrentRoute()
    if (g) openedGroups.value = [g]
  },
  { immediate: true },
)
// ครั้งแรกที่ยังหาไม่เจอ (หน้า public / route ซ่อน) → ใช้กลุ่มล่าสุดที่จำไว้
if (!openedGroups.value.length) {
  const saved = localStorage.getItem(NAV_GROUP_KEY)
  openedGroups.value = [saved && NAV_GROUPS.some((g) => g.key === saved) ? saved : NAV_GROUPS[0].key]
}
watch(
  openedGroups,
  (v) => {
    if (v.length) localStorage.setItem(NAV_GROUP_KEY, v[0])
  },
  { deep: true }, // Vuetify อาจแก้ array ในตัวแทนที่จะแทนทั้งก้อน
)

/** เลขแจ้งเตือนรวมของลูกในกลุ่ม — โชว์ที่หัวกลุ่มตอนหุบ ไม่งั้นเลขงานค้างหายไปเลย */
function groupBadge(key: string): number {
  const names = new Set(groupedRoutes.value.find((g) => g.key === key)?.routes.map((r) => r.name))
  return (
    (names.has('tasks') ? taskStore.pendingCount : 0) +
    (names.has('my-farm') ? villageStore.badgeCount : 0)
  )
}

// โหลดข้อมูลเมื่อ login แล้วเท่านั้น (กันยิง API ตอนอยู่หน้า login → 401)
watch(
  () => auth.isAuthenticated,
  (ok) => {
    if (ok) {
      // fetchMe ต้องเสร็จก่อนค่อยเช็คทัวร์ — uiPrefs.tourDoneAt อยู่ในนั้น (ข้อ 3.1)
      auth.fetchMe().then(() => maybeAutoStart())
      systemStore.load()
      taskStore.refresh()
      refreshIncome()
      villageStore.refreshInbox() // คำขอเยี่ยมชม + จดหมายที่ยังไม่อ่าน (Phase 23)
      startRealtime() // ซิงค์รอบให้อาหารระหว่างเครื่อง (Phase 21)
    } else {
      stopRealtime()
      villageStore.reset() // กันข้อมูลคนก่อนค้างให้คนถัดไปเห็น
    }
  },
  { immediate: true },
)

// อัปเดตรายได้รวมเมื่อสลับหน้า (หลังปิดการขาย ฯลฯ) — เฉพาะตอน login แล้ว
watch(
  () => route.name,
  () => {
    if (auth.isAuthenticated) refreshIncome()
  },
)

async function logout() {
  await auth.logout()
  router.replace({ name: 'login' })
}
</script>

<template>
  <!-- หน้า public: แสดงเฉพาะเนื้อหา (ไม่มีเมนู) -->
  <v-app v-if="isPublic">
    <v-main class="bg-background">
      <router-view />
    </v-main>
    <v-snackbar v-model="ui.show" :color="ui.color" location="top right" timeout="4000">
      {{ ui.text }}
      <template #actions>
        <v-btn icon="mdi-close" size="small" variant="text" @click="ui.show = false" />
      </template>
    </v-snackbar>
  </v-app>

  <!-- แอปหลัก (ต้อง login) -->
  <v-app v-else>
    <v-app-bar flat class="app-bar-gradient" :style="{ '--fd-bar': appbarGradient }">
      <v-app-bar-nav-icon @click="drawer = !drawer" />
      <!-- โลโก้ปูแบบเรียบ (เอาวงกลมพื้นจางออก — contrast ไม่พอบน nav bar) · ข้อ 2: ซ่อนบนมือถือ -->
      <v-app-bar-title class="brand-title font-weight-bold d-none d-sm-block">🦀 ฟาร์มปูคอนโด</v-app-bar-title>
      <v-spacer />
      <!-- ข้อ 4.6: บีบ dropdown เลือกระบบให้สั้นลง -->
      <v-select
        v-if="systemStore.systems.length"
        v-model="systemStore.activeId"
        :items="systemStore.systems"
        item-title="name"
        item-value="id"
        density="compact"
        variant="solo-filled"
        flat
        hide-details
        prepend-inner-icon="mdi-fishbowl-outline"
        class="system-select me-1"
      />
      <!-- ข้อ 3: กำไรสุทธิ (ถุงเงิน) ก่อนรูปโปรไฟล์ — แดงถ้าขาดทุน -->
      <div class="income-pill me-1" title="กำไรสุทธิ (รายรับ − รายจ่าย)">
        <v-icon :icon="netNegative ? 'mdi-sack-outline' : 'mdi-sack'" size="18" :color="netNegative ? '#ff5252' : '#ffc107'" class="me-1" />
        <span class="font-weight-bold" :class="{ 'text-red-lighten-2': netNegative }">{{ incomeLabel }}</span>
      </div>
      <!-- ข้อ 4.5 / 8.2: รูปโปรไฟล์ + ตั้งค่าธีมทั้งหมดอยู่ใน popover นี้ -->
      <v-menu :close-on-content-click="false">
        <template #activator="{ props }">
          <v-btn icon v-bind="props" class="ms-1">
            <v-avatar size="34" color="surface-bright">
              <v-img v-if="auth.user?.avatarUrl" :src="auth.user.avatarUrl" :alt="auth.user?.name ?? 'profile'" />
              <v-icon v-else icon="mdi-account-circle" size="30" />
            </v-avatar>
          </v-btn>
        </template>
        <v-list density="compact" min-width="240">
          <v-list-item :title="auth.user?.name || auth.user?.email" :subtitle="roleLabel">
            <template #prepend>
              <v-avatar size="40" color="surface-bright">
                <v-img v-if="auth.user?.avatarUrl" :src="auth.user.avatarUrl" />
                <v-icon v-else icon="mdi-account" />
              </v-avatar>
            </template>
          </v-list-item>
          <v-divider />
          <!-- ข้อ 8.2: ธีมเทศกาล -->
          <v-list-subheader class="font-weight-bold">🎨 ธีมเทศกาล</v-list-subheader>
          <v-list-item
            v-for="t in THEME_FAMILIES"
            :key="t.value"
            :active="family === t.value"
            @click="setFamily(t.value)"
          >
            <template #prepend>
              <span class="theme-swatch" :style="{ background: t.swatch }" />
            </template>
            <v-list-item-title>{{ t.emoji }} {{ t.label }}</v-list-item-title>
            <template v-if="family === t.value" #append>
              <v-icon icon="mdi-check" size="small" color="primary" />
            </template>
          </v-list-item>
          <v-divider />
          <!-- ข้อ 8.2: สลับโหมดสว่าง/มืด -->
          <v-list-item @click="toggleMode">
            <template #prepend>
              <v-icon :icon="isDark ? 'mdi-weather-sunny' : 'mdi-weather-night'" />
            </template>
            <v-list-item-title>{{ isDark ? 'โหมดสว่าง' : 'โหมดมืด' }}</v-list-item-title>
          </v-list-item>
          <v-divider />
          <!-- ข้อ 3.2: เล่นโหมดสอนใหม่เมื่อไรก็ได้ -->
          <v-list-item title="โหมดสอน / วิธีใช้งาน" @click="startTour(0)">
            <template #prepend><v-icon icon="mdi-school-outline" /></template>
          </v-list-item>
          <v-divider />
          <v-list-item title="ออกจากระบบ" @click="logout">
            <template #prepend><v-icon icon="mdi-logout" /></template>
          </v-list-item>
        </v-list>
      </v-menu>
    </v-app-bar>

    <v-navigation-drawer v-model="drawer">
      <!-- ข้อ 2: เมนูจัดกลุ่มแบบขยาย/หดได้ — open-strategy="single" = กางได้ทีละกลุ่ม,
           v-list-group ใช้ v-expand-transition ในตัวอยู่แล้วจึงมีอนิเมชันตอนกาง -->
      <v-list v-model:opened="openedGroups" nav open-strategy="single" class="nav-list">
        <v-list-group v-for="g in groupedRoutes" :key="g.key" :value="g.key">
          <template #activator="{ props }">
            <v-list-item
              v-bind="props"
              :prepend-icon="g.icon"
              :title="g.label"
              color="primary"
              rounded="lg"
              class="font-weight-bold"
            >
              <!-- กลุ่มหุบอยู่ → ยกเลขแจ้งเตือนของลูกมาโชว์ที่หัวกลุ่ม -->
              <template v-if="!openedGroups.includes(g.key) && groupBadge(g.key) > 0" #append>
                <v-badge class="badge-pulse mr-2" color="error" :content="groupBadge(g.key)" inline />
              </template>
            </v-list-item>
          </template>

          <v-list-item
            v-for="r in g.routes"
            :key="r.name as string"
            :to="r.path"
            :prepend-icon="(r.meta?.icon as string)"
            :title="(r.meta?.title as string)"
            color="primary"
            rounded="lg"
          >
            <template v-if="r.name === 'tasks' && taskStore.pendingCount > 0" #append>
              <v-badge class="badge-pulse" color="error" :content="taskStore.pendingCount" inline />
            </template>
            <!-- Phase 23: คำขอเยี่ยมชม + จดหมายที่ยังไม่อ่าน -->
            <template v-else-if="r.name === 'my-farm' && villageStore.badgeCount > 0" #append>
              <v-badge class="badge-pulse" color="error" :content="villageStore.badgeCount" inline />
            </template>
          </v-list-item>
        </v-list-group>
      </v-list>
    </v-navigation-drawer>

    <v-main class="bg-background app-main">
      <!-- ข้อ 5: ฉากตกแต่งพื้นหลังตามธีมเทศกาล (อยู่หลังเนื้อหา) -->
      <ThemeDecor />
      <v-container fluid class="pa-4 pa-md-6 app-content">
        <router-view />
      </v-container>
    </v-main>

    <!-- toast กลาง — แจ้งเตือน error/success ให้เห็นชัด -->
    <v-snackbar v-model="ui.show" :color="ui.color" location="top right" timeout="4000">
      {{ ui.text }}
      <template #actions>
        <v-btn icon="mdi-close" size="small" variant="text" @click="ui.show = false" />
      </template>
    </v-snackbar>

    <!-- overlay ซูมรูปกลาง (ข้อ 1) — รูปทุกหน้าเรียก openZoom() ได้ -->
    <ImageZoomOverlay />

    <!-- โหมดสอน (ข้อ 3) — ไฮไลต์ปุ่มจริงทีละขั้น ข้ามหน้าให้เอง -->
    <TourOverlay />

    <!-- ป๊อปอัพ "มีคนขอเข้าชมฟาร์ม" (Phase 23 ข้อ 1.4) — ต้องอยู่ตรงนี้เพื่อให้เด้งได้ทุกหน้า -->
    <VisitRequestPopup />
  </v-app>
</template>

<style scoped>
/* ข้อ 5: ให้ฉากตกแต่ง (absolute) วางอิงกับ v-main และเนื้อหาลอยอยู่เหนือฉาก */
.app-main {
  position: relative;
}
.app-content {
  position: relative;
  z-index: 1;
}
.system-select {
  max-width: 168px;
}
/* ข้อ 2: เมนูกลุ่มขยาย/หด — ลดย่อหน้าของลูกในกลุ่ม (ดีฟอลต์ Vuetify ดันเข้าไปไกลจนชื่อเมนูยาวถูกตัด) */
.nav-list :deep(.v-list-group__items .v-list-item) {
  padding-inline-start: 20px !important;
}
.brand-title {
  letter-spacing: 0.3px;
}
.theme-swatch {
  display: inline-block;
  width: 18px;
  height: 18px;
  border-radius: 50%;
  border: 2px solid rgba(255, 255, 255, 0.7);
  box-shadow: 0 0 0 1px rgba(0, 0, 0, 0.15);
}
/* ข้อ 8.3: ป้ายรายได้รวม (ถุงเงิน) บน nav bar */
.income-pill {
  display: inline-flex;
  align-items: center;
  padding: 4px 10px;
  border-radius: 999px;
  background: rgba(255, 255, 255, 0.18);
  color: #fff;
  font-size: 0.85rem;
  white-space: nowrap;
}
</style>
