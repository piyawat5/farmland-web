<script setup lang="ts">
import { ref } from 'vue'
import { useRouter } from 'vue-router'
import { errorMessage } from '@/api'
import AuthShell from '@/components/AuthShell.vue'
import OAuthButtons from '@/components/OAuthButtons.vue'
import { useAuthStore } from '@/stores/auth'

const auth = useAuthStore()
const router = useRouter()

const name = ref('')
const email = ref('')
const password = ref('')
const busy = ref(false)
const error = ref('')

async function submit() {
  error.value = ''
  if (password.value.length < 8) {
    error.value = 'รหัสผ่านอย่างน้อย 8 ตัวอักษร'
    return
  }
  busy.value = true
  try {
    await auth.register({ email: email.value, password: password.value, name: name.value || undefined })
    await router.replace(auth.canUseApp ? '/' : '/subscription')
  } catch (e) {
    error.value = errorMessage(e)
  } finally {
    busy.value = false
  }
}
</script>

<template>
  <AuthShell>
    <OAuthButtons divider-text="หรือสมัครด้วยอีเมล" />

    <form class="flex flex-col gap-3" @submit.prevent="submit">
      <label class="flex flex-col gap-1">
        <span>ชื่อฟาร์ม หรือชื่อของคุณ</span>
        <InputText v-model="name" autocomplete="name" placeholder="เช่น ฟาร์มปูบ้านสวน" />
      </label>
      <label class="flex flex-col gap-1">
        <span>อีเมล</span>
        <InputText v-model="email" type="email" autocomplete="email" required />
      </label>
      <label class="flex flex-col gap-1">
        <span>รหัสผ่าน (อย่างน้อย 8 ตัว)</span>
        <Password v-model="password" :feedback="false" toggle-mask input-class="w-full" class="w-full" autocomplete="new-password" required />
      </label>
      <Message v-if="error" severity="error">{{ error }}</Message>
      <Button type="submit" label="สมัครใช้งาน" icon="pi pi-user-plus" :loading="busy" class="mt-1" />
    </form>

    <p class="text-center mt-5 mb-0">
      มีบัญชีแล้ว?
      <router-link to="/login" class="font-semibold text-primary">เข้าสู่ระบบ</router-link>
    </p>
  </AuthShell>
</template>
