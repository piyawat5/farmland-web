<script setup lang="ts">
import { ref } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { errorMessage, isDemo } from '@/api'
import AuthShell from '@/components/AuthShell.vue'
import OAuthButtons from '@/components/OAuthButtons.vue'
import { useAuthStore } from '@/stores/auth'

const auth = useAuthStore()
const router = useRouter()
const route = useRoute()

const email = ref('')
const password = ref('')
const busy = ref(false)
const error = ref('')

async function afterLogin() {
  const next = typeof route.query.next === 'string' ? route.query.next : null
  await router.replace(auth.canUseApp ? next || '/' : '/subscription')
}

async function submit() {
  error.value = ''
  busy.value = true
  try {
    await auth.login(email.value, password.value)
    await afterLogin()
  } catch (e) {
    error.value = errorMessage(e)
  } finally {
    busy.value = false
  }
}

async function enterDemo() {
  busy.value = true
  try {
    await auth.login('demo', 'demo')
    await afterLogin()
  } finally {
    busy.value = false
  }
}
</script>

<template>
  <AuthShell>
    <template v-if="isDemo">
      <Message severity="info" class="mb-4">นี่คือเดโม ข้อมูลเป็นฟาร์มตัวอย่าง กดเล่นได้ทุกอย่าง รีเฟรชแล้วกลับเป็นเหมือนเดิม</Message>
      <Button label="เข้าดูเดโม" icon="pi pi-play" class="w-full" size="large" :loading="busy" @click="enterDemo" />
    </template>

    <template v-else>
      <OAuthButtons divider-text="หรือใช้อีเมล" />

      <form class="flex flex-col gap-3" @submit.prevent="submit">
        <label class="flex flex-col gap-1">
          <span>อีเมล</span>
          <InputText v-model="email" type="email" autocomplete="email" required />
        </label>
        <label class="flex flex-col gap-1">
          <span>รหัสผ่าน</span>
          <Password v-model="password" :feedback="false" toggle-mask input-class="w-full" class="w-full" autocomplete="current-password" required />
        </label>
        <Message v-if="error" severity="error">{{ error }}</Message>
        <Button type="submit" label="เข้าสู่ระบบ" icon="pi pi-sign-in" :loading="busy" class="mt-1" />
      </form>

      <p class="text-center mt-5 mb-0">
        ยังไม่มีบัญชี?
        <router-link to="/register" class="font-semibold text-primary">สมัครใช้งาน</router-link>
      </p>
    </template>
  </AuthShell>
</template>
