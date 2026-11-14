<script setup lang="ts">
import { useToast } from 'primevue/usetoast'
import { useRouter } from 'vue-router'
import { setHttpHandlers } from '@/api/http/client'
import { useAuthStore } from '@/stores/auth'
import PhotoViewer from '@/components/PhotoViewer.vue'

const toast = useToast()
const router = useRouter()
const auth = useAuthStore()

// session หมด → ไปหน้าเข้าสู่ระบบ · ยังไม่มีสิทธิ์ใช้งาน (402) → ไปหน้าแพ็กเกจ
setHttpHandlers({
  authExpired: () => {
    auth.dropSession()
    toast.add({ severity: 'warn', summary: 'กรุณาเข้าสู่ระบบอีกครั้ง', life: 4000 })
    router.replace({ name: 'login' })
  },
  subscriptionRequired: () => {
    auth.fetchMe().catch(() => undefined)
    if (router.currentRoute.value.name !== 'subscription') router.replace({ name: 'subscription' })
  },
})
</script>

<template>
  <router-view />
  <!-- ตัวเดียวทั้งแอป (ถ้าแต่ละหน้ามีของตัวเอง popup จะเด้งซ้ำ) -->
  <Toast position="top-center" />
  <PhotoViewer />
  <ConfirmDialog />
</template>
