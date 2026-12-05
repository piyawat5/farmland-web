<script setup lang="ts">
import { computed } from 'vue'

// ════════════════════════════════════════════════════════════════════
//  ข้อความบทความแบบง่าย (ไม่ใช้ v-html):
//    เว้นบรรทัดว่าง = ย่อหน้าใหม่ · บรรทัดขึ้นต้น "- " = หัวข้อย่อย · **ตัวหนา**
// ════════════════════════════════════════════════════════════════════

const props = defineProps<{ text: string }>()

type Inline = { t: string; b: boolean }
type Block = { kind: 'p'; parts: Inline[] } | { kind: 'ul'; items: Inline[][] }

function inline(s: string): Inline[] {
  // split ด้วยกลุ่มจับ → คี่ = อยู่ใน ** **
  return s
    .split(/\*\*(.+?)\*\*/)
    .map((t, i) => ({ t, b: i % 2 === 1 }))
    .filter((x) => x.t)
}

const blocks = computed<Block[]>(() => {
  const out: Block[] = []
  for (const chunk of props.text.split(/\n\s*\n/)) {
    let para: string[] = []
    let list: Inline[][] | null = null
    const flushPara = () => {
      if (para.length) out.push({ kind: 'p', parts: inline(para.join(' ')) })
      para = []
    }
    const flushList = () => {
      if (list?.length) out.push({ kind: 'ul', items: list })
      list = null
    }
    for (const raw of chunk.split('\n')) {
      const line = raw.trim()
      if (!line) continue
      if (line.startsWith('- ')) {
        flushPara()
        ;(list ??= []).push(inline(line.slice(2)))
      } else {
        flushList()
        para.push(line)
      }
    }
    flushPara()
    flushList()
  }
  return out
})
</script>

<template>
  <div class="fd-article-body">
    <template v-for="(blk, i) in blocks" :key="i">
      <p v-if="blk.kind === 'p'">
        <template v-for="(x, j) in blk.parts" :key="j"><b v-if="x.b">{{ x.t }}</b><template v-else>{{ x.t }}</template></template>
      </p>
      <ul v-else>
        <li v-for="(item, j) in blk.items" :key="j">
          <template v-for="(x, k) in item" :key="k"><b v-if="x.b">{{ x.t }}</b><template v-else>{{ x.t }}</template></template>
        </li>
      </ul>
    </template>
  </div>
</template>

<style scoped lang="scss">
.fd-article-body {
  font-size: 1.05rem;
  line-height: 1.75;

  p {
    margin: 0 0 0.75rem;
  }
  /* Tailwind preflight ล้างจุดหน้ารายการ → ใส่กลับเฉพาะในบทความ */
  ul {
    margin: 0 0 0.75rem;
    padding-left: 1.3rem;
    list-style: disc;
  }
  li {
    margin-bottom: 0.35rem;
  }
  li::marker {
    color: var(--p-primary-color);
  }
  > :last-child {
    margin-bottom: 0;
  }
}
</style>
