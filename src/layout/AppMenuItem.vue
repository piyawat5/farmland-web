<script setup lang="ts">
import { computed } from 'vue'
import { useRoute } from 'vue-router'
import { useLayout } from './composables/layout'
import type { MenuItem } from './menu'

const props = defineProps<{ item: MenuItem; badge?: number; attention?: boolean }>()

const route = useRoute()
const { layoutState, onMenuToggle } = useLayout()

// หน้าย่อยนับเป็นเมนูเดียวกัน เช่น /admin/users/5 = ผู้ใช้ & สิทธิ์ (แต่ "/" กับ "/admin" ต้องตรงเป๊ะ)
const active = computed(() => {
  const to = props.item.to
  if (to === '/' || to === '/admin') return route.path === to
  return route.path === to || route.path.startsWith(to + '/')
})

function onClick() {
  // มือถือ: แตะเมนูแล้วปิดแถบเมนู
  if (layoutState.staticMenuMobileActive || layoutState.overlayMenuActive) onMenuToggle()
}
</script>

<template>
  <li>
    <router-link :to="item.to" :class="{ 'active-route': active }" @click="onClick">
      <i :class="item.icon" class="layout-menuitem-icon" />
      <span class="text-xl layout-menuitem-text">{{ item.label }}</span>
      <span v-if="badge" class="fd-menu-badge">{{ badge }}</span>
      <i v-else-if="attention" class="pi pi-exclamation-triangle fd-menu-attention" title="มีเรื่องที่ต้องทำ" />
    </router-link>
  </li>
</template>
