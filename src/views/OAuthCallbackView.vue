<script setup lang="ts">
import { onMounted, ref } from 'vue'
import { useRouter } from 'vue-router'
import { tokenStore } from '@/lib/token'
import { useAuthStore } from '@/stores/auth'

// ปลายทาง redirect จาก backend OAuth (Phase 2):
//   <FRONTEND_URL>/oauth/callback#accessToken=...&refreshToken=...
// อ่าน token จาก hash → เก็บ → ดึงโปรไฟล์ → เข้าหน้าแรก
const router = useRouter()
const auth = useAuthStore()
const error = ref<string | null>(null)

onMounted(async () => {
  const hash = window.location.hash.replace(/^#/, '')
  const params = new URLSearchParams(hash)
  const accessToken = params.get('accessToken')
  const refreshToken = params.get('refreshToken')
  const err = params.get('error')

  if (err) {
    error.value = decodeURIComponent(err)
    return
  }
  if (!accessToken || !refreshToken) {
    error.value = 'ไม่พบ token จากการเข้าสู่ระบบ'
    return
  }
  tokenStore.setAccess(accessToken, refreshToken)
  await auth.fetchMe()
  router.replace('/')
})
</script>

<template>
  <v-container class="fill-height" fluid>
    <v-row justify="center" align="center">
      <v-col cols="12" sm="6" md="4" class="text-center">
        <template v-if="error">
          <v-icon icon="mdi-alert-circle" color="error" size="48" />
          <div class="text-h6 mt-2">เข้าสู่ระบบไม่สำเร็จ</div>
          <div class="text-medium-emphasis mb-4">{{ error }}</div>
          <v-btn color="primary" to="/login">กลับไปหน้าเข้าสู่ระบบ</v-btn>
        </template>
        <template v-else>
          <v-progress-circular indeterminate color="primary" size="48" />
          <div class="text-h6 mt-3">กำลังเข้าสู่ระบบ…</div>
        </template>
      </v-col>
    </v-row>
  </v-container>
</template>
