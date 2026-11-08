<script setup lang="ts">
import { onMounted, ref } from 'vue'
import { api } from '@/api'
import type { ShopInfo } from '@/api/types'

// ช่องทางติดต่อแอดมิน (จากหลังบ้าน → ตั้งค่าร้าน) — ใช้ได้โดยไม่ต้องล็อกอิน
const shop = ref<ShopInfo | null>(null)
onMounted(async () => {
  shop.value = await api.billing.shop().catch(() => null)
})
</script>

<template>
  <ul v-if="shop" class="m-0 pl-5 flex flex-col gap-1">
    <li v-if="shop.facebookName || shop.facebookUrl">
      Facebook:
      <a v-if="shop.facebookUrl" :href="shop.facebookUrl" target="_blank" rel="noopener" class="text-primary underline">
        {{ shop.facebookName || shop.facebookUrl }}
      </a>
      <span v-else>{{ shop.facebookName }}</span>
    </li>
    <li v-if="shop.lineOaUrl">
      LINE: <a :href="shop.lineOaUrl" target="_blank" rel="noopener" class="text-primary underline">{{ shop.lineOaUrl }}</a>
    </li>
    <li v-if="shop.phone">โทร: {{ shop.phone }}</li>
  </ul>
</template>
