<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { useDisplay } from 'vuetify'
import FarmAvatar from './FarmAvatar.vue'
import { avatarFromUserId } from '@/lib/village/avatarParts'
import { useAuthStore } from '@/stores/auth'
import type { FarmLetter } from '@/types/api'

// ════════════════════════════════════════════════════════════════════
//  จดหมายในฟาร์ม (ข้อ 1.5.2 – 1.5.3)
//  โหมด 'write' = ผู้มาเยือนฝากจดหมายไว้ตรงจุดที่แตะ
//  โหมด 'read'  = อ่านจดหมาย + เจ้าของตอบกลับได้
// ════════════════════════════════════════════════════════════════════
const model = defineModel<boolean>({ required: true })
const props = defineProps<{
  mode: 'write' | 'read'
  letter?: FarmLetter | null
  /** เราเป็นเจ้าของฟาร์มนี้ไหม (ตอบจดหมายได้) */
  isOwner?: boolean
  busy?: boolean
}>()
const emit = defineEmits<{
  send: [body: string, mood: string | null]
  reply: [letterId: number, reply: string]
  remove: [letterId: number]
}>()

const auth = useAuthStore()
const { mobile } = useDisplay()

const body = ref('')
const replyText = ref('')
const mood = ref<string | null>('heart')

const MOODS = [
  { key: 'heart', emoji: '❤️', label: 'ชอบมาก' },
  { key: 'crab', emoji: '🦀', label: 'ปูสวย' },
  { key: 'star', emoji: '⭐', label: 'สุดยอด' },
  { key: 'wave', emoji: '👋', label: 'ทักทาย' },
  { key: 'idea', emoji: '💡', label: 'มีไอเดีย' },
]
const moodEmoji = (k?: string | null) => MOODS.find((m) => m.key === k)?.emoji ?? '✉️'

watch(model, (open) => {
  if (!open) return
  body.value = ''
  replyText.value = props.letter?.reply ?? ''
  mood.value = 'heart'
})

const canDelete = computed(
  () => props.isOwner || (props.letter && props.letter.authorId === auth.user?.id),
)
const dateText = (iso?: string) =>
  iso ? new Date(iso).toLocaleString('th-TH', { dateStyle: 'medium', timeStyle: 'short' }) : ''
</script>

<template>
  <v-dialog v-model="model" :fullscreen="mobile" :max-width="mobile ? undefined : 480">
    <v-card>
      <!-- ── เขียนจดหมายใหม่ ── -->
      <template v-if="mode === 'write'">
        <v-card-title class="d-flex align-center ga-2">
          <v-icon icon="mdi-email-edit-outline" color="primary" />
          ฝากจดหมายไว้ตรงนี้
        </v-card-title>
        <v-card-text>
          <div class="text-caption text-medium-emphasis mb-3">
            เจ้าของฟาร์มจะเห็นหมุดจดหมายตรงจุดที่คุณแตะ และตอบกลับได้
          </div>
          <div class="d-flex flex-wrap ga-2 mb-3">
            <v-chip
              v-for="m in MOODS"
              :key="m.key"
              size="small"
              :variant="mood === m.key ? 'flat' : 'tonal'"
              :color="mood === m.key ? 'primary' : undefined"
              @click="mood = mood === m.key ? null : m.key"
            >
              {{ m.emoji }} {{ m.label }}
            </v-chip>
          </div>
          <v-textarea
            v-model="body"
            label="ข้อความ"
            placeholder="ฟาร์มสวยมากครับ ปูแน่นน่ากินสุด ๆ 🦀"
            variant="outlined"
            rows="4"
            counter="500"
            maxlength="500"
            autofocus
            prepend-inner-icon="mdi-message-text-outline"
          />
        </v-card-text>
        <v-card-actions>
          <v-btn variant="text" @click="model = false">ยกเลิก</v-btn>
          <v-spacer />
          <v-btn
            color="primary"
            variant="flat"
            prepend-icon="mdi-send"
            :loading="busy"
            :disabled="!body.trim()"
            @click="emit('send', body.trim(), mood)"
          >
            ฝากจดหมาย
          </v-btn>
        </v-card-actions>
      </template>

      <!-- ── อ่าน / ตอบ ── -->
      <template v-else-if="letter">
        <v-card-title class="d-flex align-center ga-2">
          <span class="letter-mood">{{ moodEmoji(letter.mood) }}</span>
          <span>จดหมายจากผู้มาเยือน</span>
          <v-spacer />
          <v-btn icon="mdi-close" size="small" variant="text" @click="model = false" />
        </v-card-title>
        <v-card-text>
          <div class="d-flex align-center ga-3 mb-3">
            <FarmAvatar
              :config="letter.author?.farmAvatar ?? avatarFromUserId(letter.authorId)"
              :size="52"
            />
            <div>
              <div class="font-weight-medium">{{ letter.author?.name ?? 'ผู้มาเยือน' }}</div>
              <div class="text-caption text-medium-emphasis">{{ dateText(letter.createdAt) }}</div>
            </div>
          </div>

          <v-sheet class="letter-body pa-3 mb-3" rounded="lg">{{ letter.body }}</v-sheet>

          <div v-if="letter.reply" class="reply-block">
            <div class="text-caption font-weight-medium mb-1">
              <v-icon icon="mdi-reply" size="14" /> คำตอบจากเจ้าของฟาร์ม
              <span class="text-medium-emphasis">· {{ dateText(letter.repliedAt ?? undefined) }}</span>
            </div>
            <v-sheet class="letter-body pa-3" rounded="lg" color="primary" variant="tonal">
              {{ letter.reply }}
            </v-sheet>
          </div>

          <v-textarea
            v-if="isOwner"
            v-model="replyText"
            class="mt-3"
            :label="letter.reply ? 'แก้ไขคำตอบ' : 'ตอบกลับ'"
            variant="outlined"
            rows="3"
            counter="500"
            maxlength="500"
            prepend-inner-icon="mdi-reply"
          />
        </v-card-text>
        <v-card-actions>
          <v-btn
            v-if="canDelete"
            variant="text"
            color="error"
            prepend-icon="mdi-delete"
            :loading="busy"
            @click="emit('remove', letter.id)"
          >
            ลบ
          </v-btn>
          <v-spacer />
          <v-btn
            v-if="isOwner"
            color="primary"
            variant="flat"
            prepend-icon="mdi-send"
            :loading="busy"
            :disabled="!replyText.trim()"
            @click="emit('reply', letter.id, replyText.trim())"
          >
            {{ letter.reply ? 'อัปเดตคำตอบ' : 'ส่งคำตอบ' }}
          </v-btn>
          <v-btn v-else variant="text" @click="model = false">ปิด</v-btn>
        </v-card-actions>
      </template>
    </v-card>
  </v-dialog>
</template>

<style scoped>
.letter-mood {
  font-size: 22px;
}
.letter-body {
  background: rgba(var(--v-theme-on-surface), 0.05);
  white-space: pre-wrap;
  word-break: break-word;
  line-height: 1.6;
}
.reply-block {
  border-left: 3px solid rgb(var(--v-theme-primary));
  padding-left: 10px;
}
</style>
