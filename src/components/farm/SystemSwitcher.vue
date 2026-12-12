<script setup lang="ts">
import { computed, ref } from 'vue'
import { useRouter } from 'vue-router'
import { useAttentionStore } from '@/stores/attention'
import { useFarmStore } from '@/stores/farm'
import { layoutOf } from '@/lib/farm'

// ตัวเลือกระบบปูบนแถบบน (ข้อ 4.6.6: ปุ่ม "เพิ่มระบบปู" อยู่ในนี้ ไม่ปนกับปุ่มในหน้ากล่องปู)
const farm = useFarmStore()
const attention = useAttentionStore()
const router = useRouter()
/** ระบบที่ยังมีเรื่องค้าง (ตั้งเกณฑ์น้ำ/แผนอาหาร …) → ⚠ ข้างชื่อ ให้รู้ว่าต้องสลับไประบบไหน */
const needs = computed(() => new Set(attention.items.flatMap((i) => i.systemIds ?? [])))
const otherNeeds = computed(() => farm.systems.some((s) => s.id !== farm.current?.id && needs.value.has(s.id)))
const pop = ref<{ toggle: (e: Event) => void; hide: () => void } | null>(null)

function choose(id: number) {
  pop.value?.hide()
  farm.select(id)
  if (router.currentRoute.value.name !== 'crabs') router.push('/crabs')
}
function addNew() {
  pop.value?.hide()
  farm.openSystemDialog()
}
</script>

<template>
  <div v-if="farm.current">
    <button type="button" class="fd-switch" aria-label="เลือกระบบปู" @click="pop?.toggle($event)">
      <span class="truncate">{{ farm.current.name }}</span>
      <i v-if="otherNeeds" class="pi pi-exclamation-triangle fd-switch-warn" aria-label="ระบบอื่นมีเรื่องค้าง" />
      <i class="pi pi-chevron-down text-xs" />
    </button>
    <Popover ref="pop">
      <div class="fd-switch-menu">
        <div class="text-sm text-muted-color px-2 pb-1">ระบบปูของฉัน</div>
        <button v-for="s in farm.systems" :key="s.id" type="button" class="fd-switch-row" :class="{ 'is-active': s.id === farm.current.id }" @click="choose(s.id)">
          <i class="pi" :class="s.id === farm.current.id ? 'pi-check-circle' : 'pi-circle'" />
          <span class="flex-1 min-w-0 text-left">
            <span class="block truncate font-medium">{{ s.name }} <i v-if="needs.has(s.id)" class="pi pi-exclamation-triangle fd-switch-warn" /></span>
            <span class="block text-sm text-muted-color">{{ layoutOf(s.layout).label }} · ปู {{ s.aliveCrabs }} ตัว</span>
          </span>
        </button>
        <button type="button" class="fd-switch-row fd-add" @click="addNew">
          <i class="pi pi-plus" />
          <span>เพิ่มระบบปู</span>
        </button>
      </div>
    </Popover>
  </div>
</template>

<style scoped lang="scss">
.fd-switch {
  display: inline-flex;
  align-items: center;
  gap: 0.4rem;
  max-width: 11rem;
  min-height: 2.5rem;
  padding: 0 0.85rem;
  border-radius: 999px;
  border: 1px solid var(--fd-on-bar-line);
  background: var(--fd-on-bar-soft);
  color: var(--fd-on-bar);
  font: inherit;
  cursor: pointer;

  @media (max-width: 576px) {
    max-width: 7.5rem;
    padding: 0 0.6rem;
  }
}

.fd-switch-warn {
  color: var(--fd-on-bar-warn);
  font-size: 0.85rem;
}
/* ในเมนูที่เปิดลงมา (พื้นการ์ด ไม่ใช่แถบบน) */
.fd-switch-menu .fd-switch-warn,
.fd-switch-row.is-active .pi.fd-switch-warn {
  color: #f59e0b;
  font-size: 0.85rem;
}

.fd-switch-menu {
  min-width: 16rem;
  display: flex;
  flex-direction: column;
  gap: 0.15rem;
}

.fd-switch-row {
  display: flex;
  align-items: center;
  gap: 0.7rem;
  min-height: 3rem;
  padding: 0.45rem 0.6rem;
  border: 0;
  border-radius: 0.6rem;
  background: transparent;
  color: inherit;
  font: inherit;
  cursor: pointer;

  &:hover {
    background: var(--surface-hover);
  }
  &.is-active .pi {
    color: var(--p-primary-color);
  }
}

.fd-add {
  margin-top: 0.25rem;
  border-top: 1px solid var(--surface-border);
  border-radius: 0 0 0.6rem 0.6rem;
  color: var(--p-primary-color);
  font-weight: 500;
}
</style>
