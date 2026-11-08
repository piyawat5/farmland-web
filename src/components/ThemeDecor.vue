<script setup lang="ts">
import { computed } from 'vue'
import { useAppTheme } from '@/lib/theme'

// ════════════════════════════════════════════════════════════════════
//  ThemeDecor — ฉากตกแต่งพื้นหลัง + อนิเมชันตามธีมเทศกาล
//  วาดด้วย SVG/CSS ล้วน (ไม่เพิ่ม lib), pointer-events:none, อยู่หลังเนื้อหา
//  ปิดอนิเมชันเมื่อผู้ใช้ตั้ง prefers-reduced-motion
//
//  ⚠️ ตำแหน่ง (ข้อ 1.1/1.2): กล่องฉากเป็น position:fixed เกาะ "กรอบจอ" ใต้ navbar
//     (ไม่ใช่ absolute ในเพจ) — ของเดิมยึด bottom ของ v-main = ไปอยู่ก้นเพจ
//     ต้องเลื่อนสุดหน้าถึงจะเห็น และของที่แขวนบนก็โดน navbar ทับ
// ════════════════════════════════════════════════════════════════════
const { family } = useAppTheme()

// ชุดพารามิเตอร์คงที่ (ตำแหน่ง/ดีเลย์/ขนาด) — pseudo-random seed คงที่ ไม่กระพริบทุกเฟรม
type P = { left: number; top: number; delay: number; dur: number; size: number; drift: number }
function series(n: number, seed: number): P[] {
  let s = seed
  const rnd = () => ((s = (s * 9301 + 49297) % 233280) / 233280)
  return Array.from({ length: n }, () => ({
    left: Math.round(rnd() * 100),
    top: Math.round(rnd() * 100),
    delay: +(rnd() * 14).toFixed(2),
    dur: +(7 + rnd() * 9).toFixed(2),
    size: +(0.55 + rnd() * 1.25).toFixed(2),
    drift: Math.round((rnd() - 0.5) * 70),
  }))
}

const snow = series(24, 7) // คริสต์มาส: เกล็ดหิมะ
const balloons = series(9, 19) // วาเลนไทน์: ลูกโป่งหัวใจ
const heartsBg = series(16, 91) // วาเลนไทน์: หัวใจจางพื้นหลัง
const fireworks = series(6, 53) // ตรุษจีน: พลุ
// สงกรานต์ (ข้อ 1.3): เปลี่ยนจาก "หยดน้ำตกตรง ๆ 26 หยด" (ดูเป็นฝนตก) เป็นน้ำสาด/วงกระเซ็น/ดอกคูน
const splashes = series(12, 31) // เม็ดน้ำสาดเป็นโค้ง
const rings = series(5, 67) // วงน้ำกระเซ็น
const petals = series(8, 23) // ดอกราชพฤกษ์ (คูน) ร่วง

// กลีบแผงคอสิงโต (ตรุษจีน) — วงกลมรอบใบหน้า
const manePetals = computed(() =>
  Array.from({ length: 16 }, (_, i) => {
    const a = (i / 16) * Math.PI * 2
    return { cx: 70 + Math.cos(a) * 40, cy: 70 + Math.sin(a) * 40 }
  }),
)
const SPARKS = Array.from({ length: 12 }, (_, i) => i * 30) // มุมประกายพลุ
</script>

<template>
  <div class="theme-decor" aria-hidden="true">
    <!-- ❄️ คริสต์มาส: สโนว์แมน (ข้อ 1.2 — เดิมเป็นต้นคริสต์มาสยึดล่าง มองไม่เห็น) + หิมะตก -->
    <template v-if="family === 'christmas'">
      <svg class="decor-scene snowman snowman-a" viewBox="0 0 120 180">
        <g class="snowman-body">
          <!-- ก้อนตัว 3 ชั้น (ล่าง→บน) -->
          <ellipse cx="60" cy="146" rx="34" ry="30" fill="#f5f9ff" />
          <ellipse cx="60" cy="146" rx="34" ry="30" fill="#dbe6f2" opacity="0.35" clip-path="inset(0 0 0 60%)" />
          <ellipse cx="60" cy="102" rx="26" ry="24" fill="#f5f9ff" />
          <ellipse cx="60" cy="102" rx="26" ry="24" fill="#dbe6f2" opacity="0.3" clip-path="inset(0 0 0 62%)" />
          <circle cx="60" cy="62" r="21" fill="#f5f9ff" />
          <circle cx="60" cy="62" r="21" fill="#dbe6f2" opacity="0.28" clip-path="inset(0 0 0 64%)" />
          <!-- แขนกิ่งไม้ -->
          <g stroke="#795548" stroke-width="3" stroke-linecap="round" fill="none">
            <line x1="88" y1="98" x2="112" y2="80" /><line x1="102" y1="89" x2="110" y2="90" />
            <line x1="32" y1="98" x2="8" y2="82" /><line x1="18" y1="90" x2="10" y2="99" />
          </g>
          <!-- กระดุมถ่าน -->
          <circle cx="60" cy="94" r="3" fill="#37474f" />
          <circle cx="60" cy="108" r="3" fill="#37474f" />
          <circle cx="60" cy="138" r="3.4" fill="#37474f" />
          <circle cx="60" cy="152" r="3.4" fill="#37474f" />
          <!-- หน้า: ตา + จมูกแครอท + ปากจุดถ่าน -->
          <circle cx="52" cy="57" r="2.8" fill="#263238" />
          <circle cx="68" cy="57" r="2.8" fill="#263238" />
          <polygon points="60,64 82,69 60,71" fill="#fb8c00" />
          <g fill="#263238">
            <circle cx="50" cy="72" r="1.5" /><circle cx="55" cy="75" r="1.5" />
            <circle cx="60" cy="76" r="1.5" /><circle cx="65" cy="75" r="1.5" />
            <circle cx="70" cy="72" r="1.5" />
          </g>
          <!-- หมวกทรงสูง + ริบบิ้นแดง -->
          <rect x="34" y="41" width="52" height="6" rx="3" fill="#263238" />
          <rect x="45" y="14" width="30" height="28" rx="2" fill="#37474f" />
          <rect x="45" y="34" width="30" height="7" fill="#e53935" />
          <!-- ผ้าพันคอ: รอบคอ + ชายพลิ้ว (แยก g เพื่อ animate เฉพาะชาย) -->
          <path d="M40 80 q20 10 40 0 l0 8 q-20 10 -40 0z" fill="#e53935" />
          <g class="scarf-tail">
            <path d="M76 84 q10 10 6 26 l-9 -2 q4 -14 -3 -21z" fill="#c62828" />
          </g>
        </g>
      </svg>
      <svg class="decor-scene snowman snowman-b" viewBox="0 0 120 180">
        <g class="snowman-body">
          <ellipse cx="60" cy="150" rx="30" ry="26" fill="#f5f9ff" />
          <ellipse cx="60" cy="112" rx="22" ry="20" fill="#f5f9ff" />
          <circle cx="60" cy="78" r="17" fill="#f5f9ff" />
          <g stroke="#795548" stroke-width="2.6" stroke-linecap="round" fill="none">
            <line x1="82" y1="108" x2="103" y2="94" /><line x1="38" y1="108" x2="17" y2="94" />
          </g>
          <circle cx="53" cy="74" r="2.2" fill="#263238" /><circle cx="67" cy="74" r="2.2" fill="#263238" />
          <polygon points="60,80 78,84 60,86" fill="#fb8c00" />
          <circle cx="60" cy="106" r="2.6" fill="#37474f" /><circle cx="60" cy="118" r="2.6" fill="#37474f" />
          <path d="M43 95 q17 9 34 0 l0 7 q-17 9 -34 0z" fill="#42a5f5" />
        </g>
      </svg>
      <span
        v-for="(p, i) in snow"
        :key="'sn' + i"
        class="snowflake"
        :style="{
          left: p.left + '%',
          animationDelay: -p.delay + 's',
          animationDuration: p.dur + 's',
          '--drift': p.drift + 'px',
          fontSize: (p.size * 9 + 6).toFixed(0) + 'px',
        }"
        >❄</span
      >
    </template>

    <!-- 🧧 ตรุษจีน: เชิดสิงโต + โคมแดง + พลุ (ข้อ 1.1/1.4 — ย้ายสิงโตขึ้นบน โคมไม่โดน navbar ทับ) -->
    <template v-else-if="family === 'cny'">
      <svg class="decor-scene lion" viewBox="0 0 140 150">
        <g class="lion-head">
          <circle v-for="(m, i) in manePetals" :key="'mp' + i" :cx="m.cx" :cy="m.cy" r="14" fill="#c62828" />
          <circle v-for="(m, i) in manePetals" :key="'mp2' + i" :cx="m.cx" :cy="m.cy" r="7" fill="#ffb300" />
          <circle cx="70" cy="70" r="40" fill="#ffca28" />
          <circle cx="70" cy="46" r="9" fill="#fff" /><circle cx="70" cy="46" r="4" fill="#e53935" />
          <circle cx="55" cy="64" r="9" fill="#fff" /><circle cx="55" cy="65" r="4.5" fill="#212121" />
          <circle cx="85" cy="64" r="9" fill="#fff" /><circle cx="85" cy="65" r="4.5" fill="#212121" />
          <ellipse cx="70" cy="84" rx="11" ry="8" fill="#e53935" />
          <path d="M56 98 q14 12 28 0" stroke="#b71c1c" stroke-width="3" fill="none" stroke-linecap="round" />
        </g>
      </svg>
      <svg class="decor-scene lantern lantern-a" viewBox="0 0 60 90">
        <line x1="30" y1="0" x2="30" y2="14" stroke="#b8860b" stroke-width="2" />
        <rect x="26" y="10" width="8" height="6" fill="#8d6e00" />
        <ellipse cx="30" cy="44" rx="22" ry="27" fill="#d32f2f" />
        <rect x="12" y="40" width="36" height="8" fill="#b71c1c" opacity="0.5" />
        <rect x="26" y="70" width="8" height="6" fill="#8d6e00" />
        <line x1="30" y1="76" x2="30" y2="90" stroke="#ffd54f" stroke-width="2" />
      </svg>
      <svg class="decor-scene lantern lantern-b" viewBox="0 0 60 90">
        <line x1="30" y1="0" x2="30" y2="14" stroke="#b8860b" stroke-width="2" />
        <ellipse cx="30" cy="44" rx="20" ry="25" fill="#e53935" />
        <rect x="26" y="70" width="8" height="6" fill="#8d6e00" />
        <line x1="30" y1="76" x2="30" y2="90" stroke="#ffd54f" stroke-width="2" />
      </svg>
      <svg class="decor-scene lantern lantern-c" viewBox="0 0 60 90">
        <line x1="30" y1="0" x2="30" y2="18" stroke="#b8860b" stroke-width="2" />
        <rect x="26" y="14" width="8" height="6" fill="#8d6e00" />
        <ellipse cx="30" cy="48" rx="21" ry="26" fill="#d32f2f" />
        <rect x="13" y="44" width="34" height="8" fill="#b71c1c" opacity="0.5" />
        <rect x="26" y="72" width="8" height="6" fill="#8d6e00" />
        <line x1="30" y1="78" x2="30" y2="90" stroke="#ffd54f" stroke-width="2" />
      </svg>
      <div
        v-for="(p, i) in fireworks"
        :key="'fw' + i"
        class="firework"
        :style="{ left: p.left + '%', top: 12 + (i % 4) * 18 + '%', '--fw-delay': -p.delay + 's' }"
      >
        <span v-for="a in SPARKS" :key="a" class="spark" :style="{ '--a': a + 'deg' }" />
      </div>
    </template>

    <!-- 💗 วาเลนไทน์: หัวใจจางพื้นหลัง + ลูกโป่งหัวใจลอย (ผู้ใช้บอกว่าดีแล้ว — ไม่แก้) -->
    <template v-else-if="family === 'valentine'">
      <span
        v-for="(p, i) in heartsBg"
        :key="'hb' + i"
        class="heart-bg"
        :style="{ left: p.left + '%', top: p.top + '%', fontSize: (p.size * 14 + 10).toFixed(0) + 'px', animationDelay: -p.delay + 's' }"
        >♥</span
      >
      <span
        v-for="(p, i) in balloons"
        :key="'bl' + i"
        class="heart-balloon"
        :style="{
          left: p.left + '%',
          animationDelay: -p.delay + 's',
          animationDuration: p.dur + 4 + 's',
          '--drift': p.drift + 'px',
        }"
      >
        <svg viewBox="0 0 34 52">
          <path d="M17 20 C9 8 -2 14 4 24 C8 30 17 36 17 36 C17 36 26 30 30 24 C36 14 25 8 17 20z" :fill="i % 2 ? '#f06292' : '#e91e63'" />
          <path d="M17 36 q3 8 -1 15" stroke="#ad1457" stroke-width="1.2" fill="none" />
        </svg>
      </span>
    </template>

    <!-- 💦 สงกรานต์ (ข้อ 1.3 รื้อใหม่): เด็กสาดน้ำ + เจดีย์ทราย + ขันเงิน + ดอกคูน + น้ำกระเซ็น
         เดิมเป็นหยดน้ำตกลงตรง ๆ เต็มจอ → อ่านเป็น "ฝนตก" ไม่ใช่สงกรานต์ -->
    <template v-else-if="family === 'songkran'">
      <!-- เด็กเสื้อลายดอกถือปืนฉีดน้ำ -->
      <svg class="decor-scene songkran-kid" viewBox="0 0 210 180">
        <!-- หัว -->
        <circle cx="66" cy="40" r="24" fill="#ffcc9c" />
        <path d="M42 34 a24 20 0 0 1 48 0 q-24 -14 -48 0z" fill="#3e2723" />
        <circle cx="58" cy="42" r="3" fill="#3e2723" /><circle cx="76" cy="42" r="3" fill="#3e2723" />
        <path d="M58 52 q8 7 16 0" stroke="#c1694f" stroke-width="2" fill="none" stroke-linecap="round" />
        <!-- แป้งดินสอพองแต้มแก้ม (สัญลักษณ์สงกรานต์) -->
        <ellipse cx="49" cy="46" rx="5" ry="3.4" fill="#fff" opacity="0.85" />
        <ellipse cx="85" cy="46" rx="5" ry="3.4" fill="#fff" opacity="0.85" />
        <!-- ลำตัว เสื้อลายดอก -->
        <rect x="40" y="62" width="54" height="60" rx="14" fill="#26c6da" />
        <g fill="#fff59d">
          <circle cx="54" cy="82" r="5" /><circle cx="78" cy="78" r="5" /><circle cx="66" cy="100" r="5" />
          <circle cx="50" cy="108" r="5" /><circle cx="84" cy="104" r="5" />
        </g>
        <g fill="#ff8a80">
          <circle cx="54" cy="82" r="2" /><circle cx="78" cy="78" r="2" /><circle cx="66" cy="100" r="2" />
          <circle cx="50" cy="108" r="2" /><circle cx="84" cy="104" r="2" />
        </g>
        <!-- พวงมาลัยดอกมะลิคล้องคอ -->
        <g class="garland">
          <path d="M48 66 q18 22 36 0" stroke="#fff" stroke-width="3.4" fill="none" stroke-linecap="round" stroke-dasharray="1 5" />
          <circle cx="66" cy="80" r="4" fill="#fffde7" /><circle cx="66" cy="87" r="3" fill="#ffb300" />
        </g>
        <!-- ขา -->
        <rect x="48" y="120" width="14" height="34" rx="6" fill="#5d4037" />
        <rect x="72" y="120" width="14" height="34" rx="6" fill="#5d4037" />
        <!-- แขน + ปืนฉีดน้ำ -->
        <rect x="86" y="78" width="30" height="12" rx="6" fill="#ffcc9c" />
        <g class="watergun">
          <rect x="108" y="70" width="30" height="16" rx="3" fill="#fdd835" />
          <rect x="132" y="74" width="14" height="7" rx="2" fill="#039be5" />
          <rect x="112" y="86" width="9" height="16" rx="2" fill="#fbc02d" />
        </g>
        <!-- สายน้ำเป็นลำโค้ง (แทนจุด 3 จุดเดิม) — อ่านเป็น "ฉีดน้ำ" ชัด -->
        <path
          class="water-jet"
          d="M146 78 q28 -12 56 6"
          stroke="#4fc3f7"
          stroke-width="6"
          fill="none"
          stroke-linecap="round"
        />
        <g class="jet-drops" fill="#81d4fa">
          <circle cx="176" cy="72" r="3.4" /><circle cx="192" cy="76" r="2.6" /><circle cx="203" cy="86" r="2.2" />
        </g>
      </svg>

      <!-- เจดีย์ทราย + ธงสามเหลี่ยมหลากสี -->
      <svg class="decor-scene sand-pagoda" viewBox="0 0 140 130">
        <polygon points="70,18 100,60 40,60" fill="#e0b878" />
        <polygon points="70,44 112,86 28,86" fill="#d6a962" />
        <polygon points="70,70 130,116 10,116" fill="#c99b53" />
        <rect x="0" y="112" width="140" height="10" rx="5" fill="#e6c68f" />
        <g class="flags">
          <line x1="70" y1="4" x2="70" y2="22" stroke="#8d6e63" stroke-width="2.4" />
          <polygon points="70,4 92,10 70,16" fill="#e91e63" />
          <polygon points="46,52 64,57 46,62" fill="#43a047" />
          <polygon points="94,52 76,57 94,62" fill="#fb8c00" />
          <polygon points="34,78 54,84 34,90" fill="#1e88e5" />
          <polygon points="106,78 86,84 106,90" fill="#8e24aa" />
        </g>
      </svg>

      <!-- ขันเงินใส่น้ำ + ดอกไม้ลอย (รดน้ำดำหัว) -->
      <svg class="decor-scene water-bowl" viewBox="0 0 120 80">
        <ellipse cx="60" cy="30" rx="46" ry="14" fill="#cfd8dc" />
        <path d="M14 30 q6 40 46 40 q40 0 46 -40z" fill="#b0bec5" />
        <ellipse cx="60" cy="30" rx="40" ry="11" fill="#81d4fa" />
        <g class="bowl-flowers">
          <circle cx="44" cy="28" r="5" fill="#fff59d" /><circle cx="44" cy="28" r="2" fill="#ffb300" />
          <circle cx="66" cy="32" r="4.4" fill="#f8bbd0" /><circle cx="66" cy="32" r="1.8" fill="#ec407a" />
          <circle cx="79" cy="27" r="4" fill="#fffde7" /><circle cx="79" cy="27" r="1.6" fill="#ffb300" />
        </g>
      </svg>

      <!-- น้ำสาดเป็นโค้ง (ไม่ใช่ฝน) -->
      <span
        v-for="(p, i) in splashes"
        :key="'sp' + i"
        class="splash-drop"
        :style="{
          left: p.left + '%',
          top: 20 + ((p.top * 0.6) | 0) + '%',
          animationDelay: -p.delay + 's',
          animationDuration: (2.4 + p.size * 1.4).toFixed(2) + 's',
          '--drift': p.drift * 2 + 'px',
          '--sc': p.size,
        }"
      />
      <!-- วงน้ำกระเซ็น -->
      <span
        v-for="(p, i) in rings"
        :key="'rg' + i"
        class="splash-ring"
        :style="{
          left: p.left + '%',
          top: 30 + ((p.top * 0.55) | 0) + '%',
          animationDelay: -p.delay + 's',
          animationDuration: (2.6 + p.size).toFixed(2) + 's',
        }"
      />
      <!-- ดอกราชพฤกษ์ (คูน) สีเหลือง ร่วง -->
      <span
        v-for="(p, i) in petals"
        :key="'pt' + i"
        class="petal"
        :style="{
          left: p.left + '%',
          animationDelay: -p.delay + 's',
          animationDuration: (p.dur + 3).toFixed(2) + 's',
          '--drift': p.drift + 'px',
          width: (p.size * 12 + 10).toFixed(0) + 'px',
        }"
      >
        <svg viewBox="0 0 24 24">
          <g fill="#ffd54f">
            <ellipse cx="12" cy="5" rx="3.6" ry="5.4" />
            <ellipse cx="19" cy="10" rx="3.6" ry="5.4" transform="rotate(72 19 10)" />
            <ellipse cx="16" cy="19" rx="3.6" ry="5.4" transform="rotate(144 16 19)" />
            <ellipse cx="8" cy="19" rx="3.6" ry="5.4" transform="rotate(216 8 19)" />
            <ellipse cx="5" cy="10" rx="3.6" ry="5.4" transform="rotate(288 5 10)" />
          </g>
          <circle cx="12" cy="12" r="2.6" fill="#f9a825" />
        </svg>
      </span>
    </template>
  </div>
</template>

<style scoped>
/* ข้อ 1.1: ยึด "กรอบจอ" ใต้ navbar (ไม่ใช่กรอบเพจ)
   --v-layout-top/left/right/bottom = ตัวแปรที่ Vuetify ตั้งบน v-main ตาม app-bar/drawer
   → ฉากไม่โดน navbar ทับ และของที่ยึดล่างอยู่ก้นจอ เห็นตลอดโดยไม่ต้องเลื่อนสุดหน้า */
.theme-decor {
  position: fixed;
  top: var(--v-layout-top, 64px);
  left: var(--v-layout-left, 0px);
  right: var(--v-layout-right, 0px);
  bottom: var(--v-layout-bottom, 0px);
  z-index: 0;
  overflow: hidden;
  pointer-events: none;
}

/* ── ฉากพื้นหลัง (SVG) จาง ๆ ── */
.decor-scene {
  position: absolute;
  opacity: 0.18; /* ข้อ 1.2: เดิม 0.13–0.15 จางเกินไป มองแทบไม่เห็น */
}

/* ══ คริสต์มาส ══ */
.snowman {
  width: clamp(120px, 15vw, 210px);
  transform-origin: 50% 100%;
  animation: fd-snowman-bob 3.6s ease-in-out infinite;
}
.snowman-a {
  right: 2%;
  top: 8px;
}
.snowman-b {
  left: 2%;
  top: 26px;
  width: clamp(90px, 11vw, 150px);
  opacity: 0.12;
  animation-delay: -1.8s;
}
.snowman .scarf-tail {
  transform-origin: 76px 84px;
  animation: fd-scarf-wave 2.6s ease-in-out infinite;
}
@keyframes fd-snowman-bob {
  0%,
  100% {
    transform: translateY(0) rotate(-1deg);
  }
  50% {
    transform: translateY(-4px) rotate(1deg);
  }
}
@keyframes fd-scarf-wave {
  0%,
  100% {
    transform: rotate(-4deg);
  }
  50% {
    transform: rotate(6deg);
  }
}
.snowflake {
  position: absolute;
  top: -6%;
  color: #ffffff;
  opacity: 0.85;
  text-shadow: 0 0 4px rgba(180, 220, 255, 0.6);
  animation-name: fd-snow;
  animation-timing-function: linear;
  animation-iteration-count: infinite;
  will-change: transform;
}
@keyframes fd-snow {
  0% {
    transform: translate3d(0, 0, 0) rotate(0deg);
  }
  100% {
    transform: translate3d(var(--drift), 108vh, 0) rotate(360deg);
  }
}

/* ══ ตรุษจีน ══ */
.lion {
  width: clamp(150px, 20vw, 260px);
  right: 1%;
  top: 6px; /* ข้อ 1.2: เดิม bottom:0 = อยู่ก้นเพจ มองไม่เห็น */
  transform-origin: 50% 0;
  animation: fd-lion-bob 3.2s ease-in-out infinite;
}
.lantern {
  width: clamp(46px, 6vw, 74px);
  top: 0;
  opacity: 0.18;
  transform-origin: 50% 0;
  animation: fd-sway 4s ease-in-out infinite;
}
.lantern-a {
  left: 10%;
}
.lantern-b {
  left: 74%;
  animation-delay: -1.5s;
}
.lantern-c {
  left: 42%;
  animation-delay: -2.8s;
  opacity: 0.14;
}
@keyframes fd-lion-bob {
  0%,
  100% {
    transform: translateY(0) rotate(-2deg);
  }
  50% {
    transform: translateY(6px) rotate(2deg);
  }
}
@keyframes fd-sway {
  0%,
  100% {
    transform: rotate(-6deg);
  }
  50% {
    transform: rotate(6deg);
  }
}
.firework {
  position: absolute;
  width: 0;
  height: 0;
}
.firework .spark {
  position: absolute;
  width: 4px;
  height: 4px;
  border-radius: 50%;
  background: #ffd54f;
  box-shadow: 0 0 6px 1px rgba(255, 213, 79, 0.7);
  transform: rotate(var(--a)) translateY(0);
  opacity: 0;
  animation: fd-firework 2.8s ease-out infinite;
  animation-delay: var(--fw-delay);
}
.firework .spark:nth-child(even) {
  background: #ff8a65;
  box-shadow: 0 0 6px 1px rgba(255, 138, 101, 0.7);
}
@keyframes fd-firework {
  0% {
    transform: rotate(var(--a)) translateY(0) scale(1);
    opacity: 0;
  }
  8% {
    opacity: 1;
  }
  55% {
    transform: rotate(var(--a)) translateY(-40px) scale(0.7);
    opacity: 0.85;
  }
  80%,
  100% {
    transform: rotate(var(--a)) translateY(-56px) scale(0.15);
    opacity: 0;
  }
}

/* ══ วาเลนไทน์ ══ */
.heart-bg {
  position: absolute;
  color: #f06292;
  opacity: 0.12;
  animation: fd-heart-pulse 4s ease-in-out infinite;
}
@keyframes fd-heart-pulse {
  0%,
  100% {
    transform: scale(1);
    opacity: 0.1;
  }
  50% {
    transform: scale(1.18);
    opacity: 0.18;
  }
}
.heart-balloon {
  position: absolute;
  bottom: -60px;
  width: 34px;
  animation-name: fd-rise;
  animation-timing-function: ease-in;
  animation-iteration-count: infinite;
  will-change: transform;
}
@keyframes fd-rise {
  0% {
    transform: translate3d(0, 0, 0);
    opacity: 0;
  }
  12% {
    opacity: 0.9;
  }
  88% {
    opacity: 0.9;
  }
  100% {
    transform: translate3d(var(--drift), -112vh, 0);
    opacity: 0;
  }
}

/* ══ สงกรานต์ (ข้อ 1.3) ══ */
.songkran-kid {
  width: clamp(170px, 22vw, 300px);
  right: 1%;
  top: 8px; /* ย้ายขึ้นบน — เดิม bottom:-6px มองไม่เห็น */
  opacity: 0.2;
}
.songkran-kid .water-jet {
  stroke-dasharray: 14 12;
  animation: fd-water-jet 0.9s linear infinite;
}
.songkran-kid .jet-drops {
  animation: fd-jet-drops 1.2s ease-out infinite;
}
.songkran-kid .garland {
  transform-origin: 66px 66px;
  animation: fd-garland 3s ease-in-out infinite;
}
@keyframes fd-water-jet {
  0% {
    stroke-dashoffset: 52;
  }
  100% {
    stroke-dashoffset: 0;
  }
}
@keyframes fd-jet-drops {
  0% {
    opacity: 0;
    transform: translate(0, 0);
  }
  25% {
    opacity: 1;
  }
  100% {
    opacity: 0;
    transform: translate(18px, 10px);
  }
}
@keyframes fd-garland {
  0%,
  100% {
    transform: rotate(-2deg);
  }
  50% {
    transform: rotate(2deg);
  }
}
.sand-pagoda {
  width: clamp(110px, 14vw, 190px);
  right: 4%;
  bottom: 0;
  opacity: 0.16;
}
.sand-pagoda .flags {
  transform-origin: 70px 50px;
  animation: fd-flag-wave 2.8s ease-in-out infinite;
}
@keyframes fd-flag-wave {
  0%,
  100% {
    transform: skewX(-4deg);
  }
  50% {
    transform: skewX(5deg);
  }
}
.water-bowl {
  width: clamp(90px, 11vw, 150px);
  left: 2%;
  bottom: 4px;
  opacity: 0.17;
}
.water-bowl .bowl-flowers {
  transform-origin: 60px 30px;
  animation: fd-bowl-float 4.2s ease-in-out infinite;
}
@keyframes fd-bowl-float {
  0%,
  100% {
    transform: translateX(-3px);
  }
  50% {
    transform: translateX(3px);
  }
}
/* เม็ดน้ำ "สาด" เป็นโค้ง (พุ่งขึ้นแล้วตก) ไม่ใช่ฝนตกตรง ๆ */
.splash-drop {
  position: absolute;
  width: 9px;
  height: 9px;
  border-radius: 50% 50% 50% 0;
  background: radial-gradient(circle at 35% 35%, #b3e5fc, #039be5);
  opacity: 0;
  transform: scale(var(--sc, 1));
  animation-name: fd-splash-arc;
  animation-timing-function: cubic-bezier(0.35, 0, 0.65, 1);
  animation-iteration-count: infinite;
  will-change: transform, opacity;
}
@keyframes fd-splash-arc {
  0% {
    transform: translate3d(0, 0, 0) scale(var(--sc, 1)) rotate(0deg);
    opacity: 0;
  }
  12% {
    opacity: 0.75;
  }
  45% {
    transform: translate3d(calc(var(--drift) * 0.5), -70px, 0) scale(var(--sc, 1)) rotate(140deg);
    opacity: 0.7;
  }
  100% {
    transform: translate3d(var(--drift), 120px, 0) scale(calc(var(--sc, 1) * 0.7)) rotate(320deg);
    opacity: 0;
  }
}
/* วงน้ำกระเซ็น */
.splash-ring {
  position: absolute;
  width: 26px;
  height: 26px;
  border: 2px solid #4fc3f7;
  border-radius: 50%;
  opacity: 0;
  animation-name: fd-ring;
  animation-timing-function: ease-out;
  animation-iteration-count: infinite;
}
@keyframes fd-ring {
  0% {
    transform: scale(0.2);
    opacity: 0;
  }
  18% {
    opacity: 0.55;
  }
  100% {
    transform: scale(2.6);
    opacity: 0;
  }
}
/* ดอกราชพฤกษ์ (คูน) ร่วง — สีเหลือง+ฟ้า = คู่สีสงกรานต์ */
.petal {
  position: absolute;
  top: -8%;
  opacity: 0.5;
  animation-name: fd-petal-fall;
  animation-timing-function: linear;
  animation-iteration-count: infinite;
  will-change: transform;
}
@keyframes fd-petal-fall {
  0% {
    transform: translate3d(0, 0, 0) rotate(0deg);
  }
  100% {
    transform: translate3d(var(--drift), 112vh, 0) rotate(400deg);
  }
}

/* เคารพการปิดอนิเมชันของผู้ใช้ (ยังโชว์ฉากนิ่ง ๆ ได้) */
@media (prefers-reduced-motion: reduce) {
  .snowflake,
  .heart-balloon,
  .firework .spark,
  .splash-drop,
  .splash-ring,
  .petal {
    display: none;
  }
  .lion,
  .lantern,
  .heart-bg,
  .snowman,
  .snowman .scarf-tail,
  .songkran-kid .water-jet,
  .songkran-kid .jet-drops,
  .songkran-kid .garland,
  .sand-pagoda .flags,
  .water-bowl .bowl-flowers {
    animation: none;
  }
}
</style>
