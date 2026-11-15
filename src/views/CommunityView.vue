<script setup lang="ts">
import { computed } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import BugsTab from '@/components/community/BugsTab.vue'
import IdeasTab from '@/components/community/IdeasTab.vue'
import { useAttentionStore } from '@/stores/attention'

// ════════════════════════════════════════════════════════════════════
//  ไอเดีย & แจ้งปัญหา (P8 · ข้อ 5.12) — 2 แท็บ · ?tab=bugs
//  ⚠ "ทีมงานตอบแล้ว" (bug_reply) ขึ้นที่แท็บแจ้งปัญหา
// ════════════════════════════════════════════════════════════════════

const route = useRoute()
const router = useRouter()
const attention = useAttentionStore()

const tab = computed({
  get: () => (route.query.tab === 'bugs' ? 'bugs' : 'ideas'),
  set: (v: string) => void router.replace({ query: v === 'bugs' ? { tab: 'bugs' } : {} }),
})
const tabs = [
  { value: 'ideas', label: 'ไอเดีย', icon: 'pi pi-lightbulb' },
  { value: 'bugs', label: 'แจ้งปัญหา', icon: 'pi pi-exclamation-circle' },
]
const bugAttention = computed(() => attention.byTarget.get('community-bugs'))
</script>

<template>
  <div class="card">
    <h1 class="page-title mb-1">ไอเดีย & แจ้งปัญหา</h1>
    <p class="page-sub mb-4">อยากให้ระบบทำอะไรเพิ่ม หรือเจออะไรใช้ไม่ได้ บอกทีมงานได้ที่นี่</p>

    <SelectButton v-model="tab" :options="tabs" option-value="value" :allow-empty="false" class="fd-tabs mb-4" data-tour="community-tabs">
      <template #option="{ option }">
        <span class="inline-flex items-center gap-2">
          <i :class="option.icon" />
          <span>{{ option.label }}</span>
          <i v-if="option.value === 'bugs' && bugAttention" class="pi pi-exclamation-triangle fd-tab-attn" :title="bugAttention.title" />
        </span>
      </template>
    </SelectButton>

    <Message v-if="tab === 'ideas' && bugAttention" severity="warn" class="mb-4" icon="pi pi-exclamation-triangle">
      <button type="button" class="fd-msg-link" @click="tab = 'bugs'">{{ bugAttention.title }} — แตะเพื่ออ่าน</button>
    </Message>

    <IdeasTab v-if="tab === 'ideas'" />
    <BugsTab v-else />
  </div>
</template>

<style scoped lang="scss">
.card {
  margin-bottom: 0;
}
.fd-tabs :deep(.p-togglebutton) {
  min-height: 2.75rem;
}
.fd-tab-attn {
  color: var(--p-orange-500);
}
.fd-msg-link {
  padding: 0;
  border: 0;
  background: none;
  color: inherit;
  font: inherit;
  text-align: left;
  cursor: pointer;
  text-decoration: underline;
}
</style>
