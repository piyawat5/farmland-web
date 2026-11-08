<script setup lang="ts">
import { ref } from 'vue'
import { useRouter, useRoute } from 'vue-router'
import { useAuthStore } from '@/stores/auth'
import { useUiStore } from '@/stores/ui'

const auth = useAuthStore()
const ui = useUiStore()
const router = useRouter()
const route = useRoute()

const email = ref('')
const password = ref('')
const loading = ref(false)
const showPassword = ref(false)
const oauthLoading = ref<'google' | 'line' | null>(null)

async function submit() {
  if (!email.value || !password.value) {
    ui.notify('กรอกอีเมลและรหัสผ่าน', 'warning')
    return
  }
  loading.value = true
  try {
    await auth.login(email.value.trim(), password.value)
    const redirect = (route.query.redirect as string) || '/'
    router.replace(redirect)
  } catch (e) {
    ui.error(e)
  } finally {
    loading.value = false
  }
}

// OAuth: เด้งไป backend /auth/oauth/:provider/start → provider → callback → กลับมาที่ /oauth/callback
const apiBase = import.meta.env.VITE_API_BASE_URL ?? 'http://localhost:3000/api'
function oauthLogin(provider: 'google' | 'line') {
  // full-page redirect ไป backend → provider; โชว์ loading ทันทีกัน user คิดว่าค้าง
  oauthLoading.value = provider
  window.location.href = `${apiBase}/auth/oauth/${provider}/start`
}
</script>

<template>
  <v-container class="fill-height" fluid>
    <v-row justify="center" align="center">
      <v-col cols="12" sm="8" md="5" lg="4">
        <v-card class="pa-2" elevation="4">
          <v-card-title class="text-center text-h5 pt-6">🦀 ฟาร์มปูคอนโด</v-card-title>
          <v-card-subtitle class="text-center pb-2">เข้าสู่ระบบ</v-card-subtitle>
          <v-card-text>
            <v-form @submit.prevent="submit">
              <v-text-field
                v-model="email"
                label="อีเมล"
                type="email"
                variant="outlined"
                prepend-inner-icon="mdi-email"
                autocomplete="username"
              />
              <v-text-field
                v-model="password"
                :type="showPassword ? 'text' : 'password'"
                label="รหัสผ่าน"
                variant="outlined"
                prepend-inner-icon="mdi-lock"
                :append-inner-icon="showPassword ? 'mdi-eye-off' : 'mdi-eye'"
                autocomplete="current-password"
                @click:append-inner="showPassword = !showPassword"
              />
              <v-btn type="submit" color="primary" block size="large" :loading="loading">
                เข้าสู่ระบบ
              </v-btn>
            </v-form>

            <!-- OAuth -->
            <div class="text-center text-medium-emphasis my-3">หรือ</div>
            <v-btn
              block
              variant="outlined"
              class="mb-2"
              prepend-icon="mdi-google"
              :loading="oauthLoading === 'google'"
              :disabled="oauthLoading !== null"
              @click="oauthLogin('google')"
            >
              เข้าสู่ระบบด้วย Google
            </v-btn>
            <v-btn
              block
              variant="flat"
              color="#06C755"
              class="text-white"
              prepend-icon="mdi-chat"
              :loading="oauthLoading === 'line'"
              :disabled="oauthLoading !== null"
              @click="oauthLogin('line')"
            >
              เข้าสู่ระบบด้วย LINE
            </v-btn>

            <div class="text-center mt-4">
              ยังไม่มีบัญชี?
              <router-link to="/register">สมัครสมาชิก</router-link>
            </div>
          </v-card-text>
        </v-card>
      </v-col>
    </v-row>
  </v-container>
</template>
