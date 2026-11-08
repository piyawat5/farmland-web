<script setup lang="ts">
import { onMounted, ref } from 'vue'
import { useRouter } from 'vue-router'
import { errorMessage } from '@/api'
import AuthShell from '@/components/AuthShell.vue'
import { useAuthStore } from '@/stores/auth'

// backend ส่ง token กลับมาทาง #hash (ไม่อยู่ใน log ของเซิร์ฟเวอร์) → เก็บแล้วเข้าแอป
const auth = useAuthStore()
const router = useRouter()
const error = ref('')

onMounted(async () => {
  const hash = new URLSearchParams(window.location.hash.slice(1))
  history.replaceState(null, '', window.location.pathname) // ลบ token ออกจากแถบที่อยู่
  const err = hash.get('error')
  const accessToken = hash.get('accessToken')
  const refreshToken = hash.get('refreshToken')
  if (err || !accessToken || !refreshToken) {
    error.value = err || 'เข้าสู่ระบบไม่สำเร็จ'
    return
  }
  try {
    await auth.acceptTokens(accessToken, refreshToken)
    await router.replace(auth.canUseApp ? '/' : '/subscription')
  } catch (e) {
    error.value = errorMessage(e)
  }
})
</script>

<template>
  <AuthShell>
    <div v-if="error" class="flex flex-col gap-4">
      <Message severity="error">{{ error }}</Message>
      <Button label="กลับไปหน้าเข้าสู่ระบบ" icon="pi pi-arrow-left" @click="router.replace('/login')" />
    </div>
    <div v-else class="flex flex-col items-center gap-3 py-4">
      <ProgressSpinner style="width: 3rem; height: 3rem" />
      <span>กำลังเข้าสู่ระบบ…</span>
    </div>
  </AuthShell>
</template>
