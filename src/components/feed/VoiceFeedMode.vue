<script setup lang="ts">
import { computed, onBeforeUnmount, ref, watch } from 'vue'
import type { EatResult } from '@/api/types'
import { RESULTS, resultOf, speakCode, type VoiceStop } from '@/lib/feed'
import { canSpeak, currentThaiVoice, keepScreenOn, releaseScreen, speak, stopSpeaking, thaiVoices } from '@/lib/speech'

// ════════════════════════════════════════════════════════════════════
//  โหมดเสียงนำทาง (ข้อ 4.6.8.2.1) — จอเต็ม ตัวใหญ่ ไม่ต้องจ้องจอ
//  feed    : "กล่อง เอ 1 ปลา 1 ชิ้น · รอบก่อนกินน้อย" → ไปกล่องถัดไปเองตามเวลาที่ตั้ง (หรือแตะตรงไหนก็ได้ = ถัดไป)
//  collect : "กล่อง เอ 1" + ปุ่มใหญ่ ไม่กิน / กินน้อย · ไม่แตะ = กินหมด
//  ข้ามกล่องว่างให้เอง (stops มีแต่กล่องที่มีปู) · เรียงตามผังจริง ด้านหน้าก่อน · จอไม่ดับ (Wake Lock)
//  ไม่พูด "ด้านหน้า/ด้านหลัง" แล้ว (เครื่องอ่านเพี้ยนเป็น "ด๊านน้า") — รหัสกล่องไม่ซ้ำกันแล้ว ด้านหลังเป็น E, F, … เอง
//  ค่าเริ่มต้น (ผู้ใช้ทดสอบ 2026-11-17): รอ 3 วิ · พูดช้าลงนิด 0.85 (1.0 ฟังรีบเกินไป)
//
//  ⚠️ เปิดด้วย ref.start(kind) "ในฟังก์ชันที่รับการแตะ" เท่านั้น (ไม่ใช่ v-model + watch) — ประโยคแรกต้องพูดในจังหวะแตะ
//     ไม่งั้นมือถือเงียบทั้งรอบ (ดู lib/speech.ts) · เครื่องที่ไม่ยอมให้พูดเองตอนเปลี่ยนกล่อง → หยุดเดินเอง + บอกให้แตะทีละกล่อง
// ════════════════════════════════════════════════════════════════════

const props = defineProps<{ stops: VoiceStop[]; double: boolean }>()
const emit = defineEmits<{ setResult: [number[], EatResult]; finish: [] }>()

const visible = ref(false)
const kind = ref<'feed' | 'collect'>('feed')

// เปลี่ยนชื่อคีย์ = ทุกคนได้ค่าเริ่มต้นใหม่ (ค่าเก่า 1.0 / 5 วิ ที่บันทึกไว้ในเครื่องไม่ทับ)
const PREF_KEY = 'farmland.v2.voicePrefs2'
const DEFAULT_PREFS = { rate: 0.85, delay: 3 }
function readPrefs(): { rate: number; delay: number } {
  try {
    return { ...DEFAULT_PREFS, ...JSON.parse(localStorage.getItem(PREF_KEY) ?? '{}') }
  } catch {
    return { ...DEFAULT_PREFS }
  }
}
const prefs = ref(readPrefs())
watch(
  prefs,
  (p) => {
    try {
      localStorage.setItem(PREF_KEY, JSON.stringify(p))
    } catch {
      /* ignore */
    }
  },
  { deep: true },
)

const idx = ref(0)
const playing = ref(false)
const finished = ref(false)
const showSettings = ref(false)
const voice = ref<SpeechSynthesisVoice | null>(null)
const voiceState = ref<'checking' | 'thai' | 'none' | 'unsupported'>('checking')
const screenLocked = ref<boolean | null>(null)
/** พูดเองตอนเปลี่ยนกล่องตามเวลาได้ไหม (ไม่ได้แตะ) — null = ยังไม่ได้ลอง · โชว์ในตั้งค่าไว้ถามผู้ใช้ตอนแก้บั๊ก */
const autoSpeech = ref<'ok' | 'blocked' | null>(null)
/** เครื่องไม่ยอมพูดเอง → หยุดเดินตามเวลา ให้แตะทีละกล่องแทน (ห้ามเดินต่อเงียบๆ) */
const needTap = ref(false)
let gen = 0
let timer: ReturnType<typeof setTimeout> | null = null

const stop = computed(() => props.stops[idx.value] ?? null)
const progress = computed(() => (props.stops.length ? Math.round(((idx.value + (finished.value ? 1 : 0)) / props.stops.length) * 100) : 0))
const sideLabel = (s: VoiceStop | null) => (props.double && s?.side ? (s.side === 'FRONT' ? 'ด้านหน้า' : 'ด้านหลัง') : '')

function textFor(i: number): string {
  const s = props.stops[i]
  if (!s) return ''
  if (kind.value === 'feed') return `กล่อง ${speakCode(s.code)} ${s.foodSpeak}${s.note ? `. ${s.note}` : ''}`
  const rec = s.result !== 'ATE' ? `. บันทึกไว้ว่า${resultOf(s.result).label}` : ''
  return `กล่อง ${speakCode(s.code)}${rec}`
}

function clearTimer() {
  if (timer) clearTimeout(timer)
  timer = null
}

/**
 * พูดกล่องปัจจุบัน — ⚠️ speak() ถูกเรียกแบบ sync ก่อน await แรก (ต้องอยู่ในจังหวะแตะ)
 * @param auto true = มาจากตัวจับเวลา (ไม่ได้แตะ) → ใช้วัดว่าเครื่องยอมพูดเองไหม
 */
async function sayCurrent(auto = false) {
  const my = ++gen
  clearTimer()
  const r = await speak(textFor(idx.value), { rate: prefs.value.rate, voice: voice.value ?? currentThaiVoice() })
  if (my !== gen) return
  if (r === 'blocked') {
    if (auto) autoSpeech.value = 'blocked'
    needTap.value = true
    return
  }
  if (r === 'done' && auto) autoSpeech.value = 'ok'
  if (!playing.value || finished.value || needTap.value) return
  if (prefs.value.delay > 0) timer = setTimeout(() => my === gen && autoNext(), prefs.value.delay * 1000)
}

/** ไปกล่องถัดไปตามเวลา (ไม่ได้แตะ) */
function autoNext() {
  if (finished.value) return
  if (idx.value >= props.stops.length - 1) return finish()
  idx.value++
  if (playing.value) void sayCurrent(true)
}

function next() {
  if (finished.value) return
  if (idx.value >= props.stops.length - 1) return finish()
  idx.value++
  if (playing.value) void sayCurrent()
}
function prev() {
  if (idx.value > 0) idx.value--
  finished.value = false
  if (playing.value) void sayCurrent()
}
function togglePlay() {
  if (finished.value) return restart()
  playing.value = !playing.value
  if (playing.value) {
    needTap.value = false // กดเล่นต่อ = ลองให้เดินเองอีกรอบ (ไม่ได้ก็กลับมาบอกให้แตะ)
    void sayCurrent()
  } else {
    gen++
    clearTimer()
    stopSpeaking()
  }
}
function restart() {
  finished.value = false
  idx.value = 0
  playing.value = true
  void sayCurrent()
}
function finish() {
  gen++
  clearTimer()
  finished.value = true
  playing.value = false
  void speak('ครบทุกกล่องแล้ว', { rate: prefs.value.rate, voice: voice.value })
}

/** เก็บเศษ: แตะผลการกิน → บันทึก แล้วไปกล่องถัดไปเลย */
function mark(result: EatResult) {
  const s = stop.value
  if (!s) return
  emit('setResult', s.crabIds, result)
  next()
}

function jumpTo(i: number) {
  idx.value = Math.max(0, Math.min(props.stops.length - 1, i))
  finished.value = false
  showSettings.value = false
  if (playing.value) void sayCurrent()
}

/**
 * เปิดโหมดเสียง — ⚠️ ต้องเรียกตรงๆ ในฟังก์ชันที่รับการแตะ (ก่อน await ใดๆ)
 * พูดประโยคแรกทันทีในจังหวะแตะ แล้วค่อยเช็คเสียงไทย/ล็อกจอทีหลัง
 */
function start(k: 'feed' | 'collect') {
  kind.value = k
  idx.value = 0
  finished.value = false
  showSettings.value = false
  needTap.value = false
  autoSpeech.value = null
  voice.value = currentThaiVoice()
  visible.value = true
  document.documentElement.style.overflow = 'hidden'
  playing.value = true
  void sayCurrent() // sync ถึง speechSynthesis.speak()
  void keepScreenOn().then((ok) => (screenLocked.value = ok))
  if (!canSpeak()) voiceState.value = 'unsupported'
  else {
    voiceState.value = 'checking'
    void thaiVoices().then((list) => {
      voice.value = list[0] ?? null
      voiceState.value = list.length ? 'thai' : 'none'
    })
  }
}
defineExpose({ start })

function close() {
  gen++
  clearTimer()
  stopSpeaking()
  releaseScreen()
  playing.value = false
  document.documentElement.style.overflow = ''
  visible.value = false
}

onBeforeUnmount(() => {
  if (visible.value) close()
})

function onKey(e: KeyboardEvent) {
  if (!visible.value) return
  if (e.key === 'Escape') close()
  else if (e.key === 'ArrowRight' || e.key === ' ') {
    e.preventDefault()
    next()
  } else if (e.key === 'ArrowLeft') prev()
}
watch(visible, (v) => (v ? window.addEventListener('keydown', onKey, true) : window.removeEventListener('keydown', onKey, true)), { immediate: true })
onBeforeUnmount(() => window.removeEventListener('keydown', onKey, true))
</script>

<template>
  <Teleport to="body">
    <div v-if="visible" class="fd-voice" role="dialog" aria-modal="true" :aria-label="kind === 'feed' ? 'เดินให้อาหารแบบเสียง' : 'เก็บเศษแบบเสียง'">
      <div class="fd-voice-top">
        <button type="button" class="fd-voice-btn" aria-label="ออก" @click="close"><i class="pi pi-times" /></button>
        <div class="fd-voice-title">
          {{ kind === 'feed' ? 'เดินให้อาหาร' : 'เก็บเศษ · บันทึกการกิน' }}
          <span>{{ Math.min(idx + 1, stops.length) }}/{{ stops.length }}</span>
        </div>
        <button type="button" class="fd-voice-btn" aria-label="ตั้งค่าเสียง" @click="showSettings = !showSettings"><i class="pi pi-sliders-h" /></button>
      </div>
      <div class="fd-voice-progress"><i :style="{ width: `${progress}%` }" /></div>

      <div v-if="voiceState === 'none' || voiceState === 'unsupported'" class="fd-voice-warn">
        <i class="pi pi-volume-off" />
        <span v-if="voiceState === 'unsupported'">เครื่อง/เบราว์เซอร์นี้พูดไม่ได้ ดูตัวหนังสือบนจอแทน</span>
        <span v-else>ไม่พบเสียงภาษาไทยในเครื่อง · Android: ตั้งค่า → ภาษา → เอาต์พุตการอ่านออกเสียง → ติดตั้งภาษาไทย · iPhone: การช่วยการเข้าถึง → เนื้อหาที่อ่านออกเสียง → เสียง → ไทย</span>
      </div>

      <!-- เครื่องไม่ยอมพูดเองตอนเปลี่ยนกล่อง → หยุดรอแตะ -->
      <div v-else-if="needTap && !finished" class="fd-voice-warn is-tap" role="status">
        <i class="pi pi-hand-pointer" />
        <span class="flex-1">เครื่องนี้ไม่ยอมให้พูดเองตอนเปลี่ยนกล่อง · แตะจอทีละกล่องแทน (แตะ = พูด + ไปกล่องถัดไป)</span>
        <button type="button" class="fd-voice-replay" @click="sayCurrent()"><i class="pi pi-volume-up" /> ฟังกล่องนี้</button>
      </div>

      <!-- ตั้งค่า -->
      <div v-if="showSettings" class="fd-voice-settings">
        <label>
          <span>ความเร็วพูด <b>{{ prefs.rate.toFixed(1) }}</b></span>
          <input v-model.number="prefs.rate" type="range" min="0.6" max="1.4" step="0.1" />
        </label>
        <label>
          <span>รอก่อนไปกล่องถัดไป <b>{{ prefs.delay ? `${prefs.delay} วินาที` : 'รอแตะจอ' }}</b></span>
          <input v-model.number="prefs.delay" type="range" min="0" max="15" step="1" />
        </label>
        <label>
          <span>เริ่มจากกล่อง</span>
          <select :value="idx" @change="jumpTo(Number(($event.target as HTMLSelectElement).value))">
            <option v-for="(s, i) in stops" :key="s.boxId" :value="i">{{ sideLabel(s) }} {{ s.code }}</option>
          </select>
        </label>
        <div class="text-sm">จอไม่ดับ: {{ screenLocked === null ? '…' : screenLocked ? 'เปิดอยู่ ✓' : 'เครื่องนี้ไม่รองรับ' }}</div>
        <div class="text-sm">เสียงที่ใช้: {{ voice ? `${voice.name} (${voice.lang})` : 'ค่าเริ่มต้นของเครื่อง' }}</div>
        <div class="text-sm">
          พูดเองตอนเปลี่ยนกล่อง:
          {{ autoSpeech === 'ok' ? 'ได้ ✓' : autoSpeech === 'blocked' ? 'เครื่องไม่ยอม ต้องแตะทีละกล่อง' : prefs.delay ? 'ยังไม่ได้ลอง' : 'ปิดอยู่ (รอแตะจอ)' }}
        </div>
      </div>

      <!-- ตัวใหญ่: แตะตรงไหนก็ได้ = ถัดไป -->
      <button v-if="!finished && stop" type="button" class="fd-voice-stage" @click="next">
        <span v-if="sideLabel(stop)" class="fd-voice-side">{{ sideLabel(stop) }}</span>
        <span class="fd-voice-code">{{ stop.code }}</span>
        <span v-if="kind === 'feed'" class="fd-voice-food">{{ stop.food }}</span>
        <span v-else-if="stop.result !== 'ATE'" class="fd-voice-rec" :style="{ color: resultOf(stop.result).color }">บันทึกไว้: {{ resultOf(stop.result).label }}</span>
        <span v-if="stop.note" class="fd-voice-note">{{ stop.note }}</span>
        <span v-if="stop.crabNames.length > 1 || (stop.crabNames[0] && stop.crabNames[0] !== stop.code)" class="fd-voice-names">{{ stop.crabNames.join(' · ') }}</span>
        <span class="fd-voice-hint">แตะจอ = กล่องถัดไป</span>
      </button>
      <div v-else class="fd-voice-stage is-done">
        <span class="fd-voice-code">ครบแล้ว</span>
        <span class="fd-voice-food">{{ stops.length }} กล่อง</span>
        <div class="flex flex-wrap gap-2 justify-center">
          <Button label="เริ่มใหม่" icon="pi pi-replay" severity="secondary" @click="restart" />
          <Button
            :label="kind === 'feed' ? 'ให้อาหารแล้ว ✓' : 'เสร็จแล้ว ✓'"
            size="large"
            @click="
              emit('finish');
              close()
            "
          />
        </div>
      </div>

      <!-- เก็บเศษ: ปุ่มใหญ่ -->
      <div v-if="kind === 'collect' && !finished && stop" class="fd-voice-marks">
        <button
          v-for="r in RESULTS.slice().reverse()"
          :key="r.value"
          type="button"
          class="fd-voice-mark"
          :class="{ 'is-on': stop.result === r.value }"
          :style="{ '--c': r.color }"
          @click="mark(r.value)"
        >
          {{ r.emoji }} {{ r.label }}
        </button>
      </div>

      <div class="fd-voice-controls">
        <button type="button" class="fd-voice-btn" aria-label="กล่องก่อนหน้า" :disabled="idx === 0" @click="prev"><i class="pi pi-step-backward" /></button>
        <button type="button" class="fd-voice-btn is-main" :aria-label="playing ? 'หยุดชั่วคราว' : 'เล่นต่อ'" @click="togglePlay">
          <i class="pi" :class="playing ? 'pi-pause' : 'pi-play'" />
        </button>
        <button type="button" class="fd-voice-btn" aria-label="กล่องถัดไป" :disabled="finished" @click="next"><i class="pi pi-step-forward" /></button>
      </div>
    </div>
  </Teleport>
</template>

<style scoped lang="scss">
.fd-voice {
  position: fixed;
  inset: 0;
  z-index: 1200;
  display: flex;
  flex-direction: column;
  gap: 0.75rem;
  padding: calc(env(safe-area-inset-top, 0px) + 0.75rem) max(1rem, env(safe-area-inset-right, 0px)) calc(env(safe-area-inset-bottom, 0px) + 1rem)
    max(1rem, env(safe-area-inset-left, 0px));
  background: #0b1514;
  color: #e6f2f0;
}
.fd-voice-top {
  display: flex;
  align-items: center;
  gap: 0.75rem;
}
.fd-voice-title {
  flex: 1;
  text-align: center;
  font-size: 1.1rem;
  font-weight: 600;

  span {
    display: block;
    font-size: 0.9rem;
    font-weight: 400;
    color: #8fb0ab;
  }
}
.fd-voice-btn {
  width: 3.25rem;
  height: 3.25rem;
  border-radius: 999px;
  border: 1px solid #24403c;
  background: #13211f;
  color: inherit;
  font-size: 1.2rem;
  cursor: pointer;

  &:disabled {
    opacity: 0.35;
  }
  &.is-main {
    width: 4.5rem;
    height: 4.5rem;
    background: #2dd4bf;
    color: #062320;
    font-size: 1.6rem;
  }
}
.fd-voice-progress {
  height: 0.4rem;
  border-radius: 999px;
  background: #24403c;
  overflow: hidden;

  i {
    display: block;
    height: 100%;
    background: #2dd4bf;
    transition: width 0.3s;
  }
}
.fd-voice-warn {
  display: flex;
  gap: 0.6rem;
  align-items: flex-start;
  padding: 0.6rem 0.8rem;
  border-radius: 0.75rem;
  background: rgba(251, 191, 36, 0.15);
  color: #fcd34d;
  font-size: 0.9rem;

  &.is-tap {
    align-items: center;
    flex-wrap: wrap;
    font-size: 1rem;
  }
}
.fd-voice-replay {
  min-height: 2.75rem;
  padding: 0 1rem;
  border-radius: 999px;
  border: 1px solid #fcd34d;
  background: transparent;
  color: inherit;
  font: inherit;
  font-weight: 600;
  cursor: pointer;
  white-space: nowrap;
}
.fd-voice-settings {
  display: flex;
  flex-direction: column;
  gap: 0.75rem;
  padding: 0.9rem;
  border-radius: 0.9rem;
  background: #13211f;

  label {
    display: flex;
    flex-direction: column;
    gap: 0.3rem;
  }
  input[type='range'] {
    accent-color: #2dd4bf;
  }
  select {
    font: inherit;
    padding: 0.5rem;
    border-radius: 0.6rem;
    background: #0b1514;
    color: inherit;
    border: 1px solid #24403c;
  }
}
.fd-voice-stage {
  flex: 1;
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: 0.6rem;
  min-height: 0;
  padding: 1rem;
  border-radius: 1.25rem;
  border: 2px solid #24403c;
  background: #13211f;
  color: inherit;
  font: inherit;
  text-align: center;
  cursor: pointer;

  &.is-done {
    cursor: default;
  }
}
.fd-voice-side {
  font-size: 1.3rem;
  color: #8fb0ab;
}
.fd-voice-code {
  font-size: clamp(4rem, 22vw, 8rem);
  font-weight: 700;
  line-height: 1;
  letter-spacing: 0.02em;
}
.fd-voice-food {
  font-size: clamp(1.6rem, 7vw, 2.4rem);
}
.fd-voice-rec {
  font-size: 1.4rem;
  font-weight: 600;
}
.fd-voice-note {
  font-size: 1.3rem;
  color: #fbbf24;
}
.fd-voice-names {
  color: #8fb0ab;
}
.fd-voice-hint {
  margin-top: 0.5rem;
  font-size: 0.85rem;
  color: #8fb0ab;
}
.fd-voice-marks {
  display: grid;
  grid-template-columns: repeat(3, 1fr);
  gap: 0.6rem;
}
.fd-voice-mark {
  min-height: 4.5rem;
  border-radius: 1rem;
  border: 3px solid color-mix(in srgb, var(--c) 60%, transparent);
  background: color-mix(in srgb, var(--c) 16%, #13211f);
  color: inherit;
  font: inherit;
  font-size: 1.15rem;
  font-weight: 600;
  cursor: pointer;

  &.is-on {
    border-color: var(--c);
    background: color-mix(in srgb, var(--c) 35%, #13211f);
  }
}
.fd-voice-controls {
  display: flex;
  align-items: center;
  justify-content: center;
  gap: 1.5rem;
}
@media (prefers-reduced-motion: reduce) {
  .fd-voice-progress i {
    transition: none;
  }
}
</style>
