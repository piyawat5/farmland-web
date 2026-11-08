<script setup lang="ts">
import { ref } from 'vue'
import { useRouter } from 'vue-router'
import { useAuthStore } from '@/stores/auth'
import { useUiStore } from '@/stores/ui'

const auth = useAuthStore()
const ui = useUiStore()
const router = useRouter()

const name = ref('')
const email = ref('')
const password = ref('')
const loading = ref(false)
const showPassword = ref(false)

async function submit() {
  if (!email.value || !password.value) {
    ui.notify('กรอกอีเมลและรหัสผ่าน', 'warning')
    return
  }
  if (password.value.length < 8) {
    ui.notify('รหัสผ่านอย่างน้อย 8 ตัวอักษร', 'warning')
    return
  }
  loading.value = true
  try {
    await auth.register(email.value.trim(), password.value, name.value.trim() || undefined)
    ui.success('สมัครสมาชิกสำเร็จ')
    router.replace('/')
  } catch (e) {
    ui.error(e)
  } finally {
    loading.value = false
  }
}
</script>

<template>
  <v-container class="fill-height" fluid>
    <v-row justify="center" align="center">
      <v-col cols="12" sm="8" md="5" lg="4">
        <v-card class="pa-2" elevation="4">
          <v-card-title class="text-center text-h5 pt-6">🦀 ฟาร์มปูคอนโด</v-card-title>
          <v-card-subtitle class="text-center pb-2">สมัครสมาชิก (เจ้าของฟาร์ม)</v-card-subtitle>
          <v-card-text>
            <v-form @submit.prevent="submit">
              <v-text-field
                v-model="name"
                label="ชื่อ (ไม่บังคับ)"
                variant="outlined"
                prepend-inner-icon="mdi-account"
              />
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
                label="รหัสผ่าน (อย่างน้อย 8 ตัว)"
                variant="outlined"
                prepend-inner-icon="mdi-lock"
                :append-inner-icon="showPassword ? 'mdi-eye-off' : 'mdi-eye'"
                autocomplete="new-password"
                @click:append-inner="showPassword = !showPassword"
              />
              <v-btn type="submit" color="primary" block size="large" :loading="loading">
                สมัครสมาชิก
              </v-btn>
            </v-form>
            <div class="text-center mt-4">
              มีบัญชีอยู่แล้ว?
              <router-link to="/login">เข้าสู่ระบบ</router-link>
            </div>
          </v-card-text>
        </v-card>
      </v-col>
    </v-row>
  </v-container>
</template>
