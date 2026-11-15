<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import FarmAvatar from './FarmAvatar.vue'
import { avatarFromUserId } from '@/lib/village/avatarParts'
import { MOODS, moodEmoji } from '@/lib/village/letters'
import { fmtDayWithRel, fmtTime } from '@/lib/date'
import { useAuthStore } from '@/stores/auth'
import type { FarmLetter } from '@/api/types'

// ════════════════════════════════════════════════════════════════════
//  จดหมายในฟาร์ม — 'write' แขกฝากไว้ตรงจุดที่แตะ · 'read' อ่าน + เจ้าของตอบกลับ / ลบ
// ════════════════════════════════════════════════════════════════════
const open = defineModel<boolean>('open', { required: true })
const props = defineProps<{ mode: 'write' | 'read'; letter?: FarmLetter | null; isOwner?: boolean; busy?: boolean; ownerName?: string | null }>()
const emit = defineEmits<{ send: [body: string, mood: string | null]; reply: [id: number, reply: string]; remove: [id: number] }>()

const auth = useAuthStore()
const body = ref('')
const replyText = ref('')
const mood = ref<string | null>('heart')

watch(open, (v) => {
  if (!v) return
  body.value = ''
  replyText.value = props.letter?.reply ?? ''
  mood.value = 'heart'
})

const canDelete = computed(() => props.isOwner || (props.letter && props.letter.authorId === auth.me?.id))
const when = (iso: string) => `${fmtDayWithRel(iso)} ${fmtTime(iso)}`
</script>

<template>
  <Dialog v-model:visible="open" modal :style="{ width: '30rem' }" :breakpoints="{ '640px': '96vw' }" :draggable="false" class="fd-letter-dialog">
    <template #header>
      <div class="flex items-center gap-2 text-lg font-semibold">
        <span aria-hidden="true">{{ mode === 'write' ? '✉️' : moodEmoji(letter?.mood) }}</span>
        <span>{{ mode === 'write' ? 'ฝากจดหมายไว้ตรงนี้' : 'จดหมาย' }}</span>
      </div>
    </template>

    <!-- เขียนใหม่ -->
    <div v-if="mode === 'write'" class="flex flex-col gap-3">
      <p class="m-0 text-muted-color">{{ ownerName ? `${ownerName} จะเห็น` : 'เจ้าของฟาร์มจะเห็น' }}หมุดจดหมายตรงจุดที่คุณแตะ และตอบกลับได้</p>
      <div class="flex flex-wrap gap-2">
        <button v-for="m in MOODS" :key="m.key" type="button" class="fd-mood" :class="{ on: mood === m.key }" @click="mood = mood === m.key ? null : m.key">
          {{ m.emoji }} {{ m.label }}
        </button>
      </div>
      <Textarea v-model="body" rows="4" auto-resize maxlength="500" placeholder="เขียนอะไรถึงเจ้าของฟาร์มดี 🦀" class="w-full fd-letter-body" />
      <div class="text-sm text-muted-color text-right">{{ body.length }}/500</div>
    </div>

    <!-- อ่าน -->
    <div v-else-if="letter" class="flex flex-col gap-3">
      <div class="flex items-center gap-3">
        <FarmAvatar :config="letter.author.farmAvatar ?? avatarFromUserId(letter.author.id)" :size="48" />
        <div class="min-w-0">
          <div class="font-semibold truncate">{{ letter.author.name ?? 'ผู้มาเยือน' }}</div>
          <div class="text-sm text-muted-color">{{ when(letter.createdAt) }}</div>
        </div>
      </div>
      <p class="fd-letter-text">{{ letter.body }}</p>
      <div v-if="letter.reply && !isOwner" class="fd-letter-reply">
        <div class="text-sm font-semibold mb-1">💬 เจ้าของฟาร์มตอบ</div>
        <div class="whitespace-pre-line">{{ letter.reply }}</div>
      </div>
      <template v-if="isOwner">
        <label class="flex flex-col gap-2">
          <span class="font-medium">{{ letter.reply ? 'แก้คำตอบ' : 'ตอบกลับ' }}</span>
          <Textarea v-model="replyText" rows="3" auto-resize maxlength="500" placeholder="ขอบคุณที่แวะมานะ…" class="w-full fd-letter-reply-input" />
        </label>
      </template>
    </div>

    <template #footer>
      <Button v-if="mode === 'read' && letter && canDelete" label="ลบ" icon="pi pi-trash" severity="danger" text :disabled="busy" class="mr-auto" @click="emit('remove', letter.id)" />
      <Button label="ปิด" severity="secondary" text @click="open = false" />
      <Button v-if="mode === 'write'" label="ฝากไว้" icon="pi pi-send" :loading="busy" :disabled="!body.trim()" class="fd-letter-send" @click="emit('send', body.trim(), mood)" />
      <Button
        v-else-if="isOwner && letter"
        label="ส่งคำตอบ"
        icon="pi pi-send"
        :loading="busy"
        :disabled="!replyText.trim() || replyText.trim() === letter.reply"
        class="fd-letter-reply-send"
        @click="emit('reply', letter.id, replyText.trim())"
      />
    </template>
  </Dialog>
</template>

<style scoped>
.fd-mood {
  min-height: 2.5rem;
  padding: 0 0.85rem;
  border: 1px solid var(--p-content-border-color);
  border-radius: 999px;
  background: var(--p-content-background);
  color: var(--p-text-color);
  font: inherit;
  cursor: pointer;
}
.fd-mood.on {
  border-color: var(--p-primary-color);
  background: color-mix(in srgb, var(--p-primary-color) 18%, transparent);
  font-weight: 600;
}
.fd-letter-text {
  margin: 0;
  padding: 0.85rem 1rem;
  border-radius: 12px;
  background: color-mix(in srgb, #ffe0b2 55%, var(--p-content-background));
  color: var(--p-text-color);
  white-space: pre-line;
  overflow-wrap: anywhere;
  font-size: 1.05rem;
  line-height: 1.6;
}
.fd-letter-reply {
  padding: 0.75rem 1rem;
  border-left: 4px solid var(--p-primary-color);
  border-radius: 8px;
  background: color-mix(in srgb, var(--p-primary-color) 10%, transparent);
  overflow-wrap: anywhere;
}
</style>
