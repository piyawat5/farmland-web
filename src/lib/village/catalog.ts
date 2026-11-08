// ════════════════════════════════════════════════════════════════════
//  แคตตาล็อกของตกแต่งฟาร์ม (Phase 23, ข้อ 1.6 + ขยายรอบ 2026-08-13 ข้อ 3/5)
//
//  วาดเป็น SVG string ล้วน — ไอดิออมเดียวกับ ThemeDecor.vue / waterBottleIcons.ts
//  (โปรเจกต์นี้ไม่มี dep รูปภาพ/เกม และ inline SVG ทำให้ธีมมืด/สว่างคุมสีได้เอง)
//
//  พิกัด: ทุกชิ้นวาดในกรอบ w × h "ช่อง" โดย 1 ช่อง = 100 หน่วยใน viewBox
//   → ของขนาด 2×1 มี viewBox "0 0 200 100"
//  เท้า/ฐานของวัตถุอยู่ล่างสุดของกรอบเสมอ (ให้ z-index ตาม y ทำงานถูก)
//
//  ⚠️ kind เป็น string อิสระ (ไม่ใช่ enum ใน DB) → เพิ่มของใหม่ที่ไฟล์นี้ได้เลย ไม่ต้อง migrate
//  ⚠️ ห้ามใช้ <defs>/gradient ที่มี id ซ้ำกัน — ของชิ้นเดียวกันถูกวางหลายที่ในหน้าเดียว
//     id จะชนกันแล้วเบราว์เซอร์หยิบตัวแรกเสมอ (ใช้สีทึบ/opacity แทน)
//
//  หมวด "พื้น" (floor) ต่างจากหมวดอื่น 3 อย่าง:
//   1. fill: true → ยืดเต็มช่องแบบไม่รักษาสัดส่วน (ไม่งั้นพื้นต่อกันไม่สนิท มีรอยต่อ)
//   2. solid: false เสมอ (เดินทับได้)
//   3. FarmCanvas วาดไว้ "ชั้นล่างสุด" แยกจากของตกแต่งอื่น (ไม่ยุ่งกับ z-index ตาม y)
// ════════════════════════════════════════════════════════════════════

export type DecorCategory = 'floor' | 'equipment' | 'water' | 'furniture' | 'nature' | 'deco'

export type DecorDef = {
  key: string
  label: string
  category: DecorCategory
  /** ขนาดเป็นช่อง */
  w: number
  h: number
  /** เดินทะลุไม่ได้ */
  solid: boolean
  /** เนื้อใน SVG (ไม่รวมแท็ก <svg>) */
  svg: string
  /** ยืดเต็มกรอบแทนการรักษาสัดส่วน (ใช้กับพื้น) */
  fill?: boolean
}

export const DECOR_CATEGORIES: { key: DecorCategory; label: string; icon: string }[] = [
  { key: 'floor', label: 'พื้น', icon: 'mdi-grid' },
  { key: 'equipment', label: 'อุปกรณ์ฟาร์ม', icon: 'mdi-water-pump' },
  { key: 'water', label: 'น้ำ & บ่อ', icon: 'mdi-waves' },
  { key: 'furniture', label: 'เฟอร์นิเจอร์', icon: 'mdi-table-furniture' },
  { key: 'nature', label: 'ต้นไม้ & ธรรมชาติ', icon: 'mdi-tree' },
  { key: 'deco', label: 'ของประดับ', icon: 'mdi-party-popper' },
]

// ── helper สั้น ๆ ให้ path อ่านง่าย ────────────────────────────────
const shadow = (cx: number, cy: number, rx: number, ry = rx * 0.32) =>
  `<ellipse cx="${cx}" cy="${cy}" rx="${rx}" ry="${ry}" fill="#000" opacity="0.16"/>`

/** สุ่มแบบกำหนดผลได้ (LCG) — ลายพื้น/ก้อนหินต้องออกมาเหมือนกันทุกครั้ง ไม่ใช้ Math.random */
function seeded(seed: number) {
  let s = seed * 9301 + 49297
  return () => {
    s = (s * 9301 + 49297) % 233280
    return s / 233280
  }
}

const rect = (x: number, y: number, w: number, h: number, fill: string, extra = '') =>
  `<rect x="${x}" y="${y}" width="${w}" height="${h}" fill="${fill}" ${extra}/>`

// ════════════════════════════════════════════════════════════════════
//  1. พื้น (floor) — ข้อ 5
//  ทุกชิ้น 2×2 ช่อง (วางทีเดียวได้พื้นที่ 4 ช่อง) ยกเว้นทางเดินที่เป็นแถบ 3×1
// ════════════════════════════════════════════════════════════════════

const F = 200 // ขนาด viewBox ของพื้น 2×2

/** พื้นกระเบื้องตาราง — cell = ขนาดแผ่น */
function floorTiles(base: string, line: string, cell = 50): string {
  let out = rect(0, 0, F, F, base)
  for (let i = 1; i * cell < F; i++) {
    out += rect(i * cell - 1, 0, 2, F, line, 'opacity="0.55"')
    out += rect(0, i * cell - 1, F, 2, line, 'opacity="0.55"')
  }
  return out
}

/** พื้นสลับสีแบบหมากรุก */
function floorChecker(a: string, b: string, cell = 50): string {
  let out = rect(0, 0, F, F, a)
  const n = F / cell
  for (let r = 0; r < n; r++) {
    for (let c = 0; c < n; c++) {
      if ((r + c) % 2 === 1) out += rect(c * cell, r * cell, cell, cell, b)
    }
  }
  return out
}

/** พื้นไม้ระแนง */
function floorPlank(base: string, seam: string, rows = 5): string {
  const h = F / rows
  let out = rect(0, 0, F, F, base)
  for (let i = 0; i < rows; i++) {
    out += rect(0, i * h, F, h * 0.9, base, `opacity="${i % 2 ? 0.55 : 1}"`)
    out += rect(0, i * h + h - 2, F, 2, seam, 'opacity="0.7"')
    // รอยต่อปลายไม้สลับตำแหน่ง
    out += rect(i % 2 ? 70 : 130, i * h, 2, h, seam, 'opacity="0.5"')
  }
  return out
}

/** พื้นอิฐเรียงสลับ */
function floorBrick(brick: string, mortar: string): string {
  let out = rect(0, 0, F, F, mortar)
  const bw = 50
  const bh = 25
  for (let r = 0; r * bh < F; r++) {
    const off = r % 2 ? -bw / 2 : 0
    for (let c = -1; c * bw + off < F; c++) {
      out += `<rect x="${c * bw + off + 2}" y="${r * bh + 2}" width="${bw - 4}" height="${bh - 4}" rx="3" fill="${brick}"/>`
    }
  }
  return out
}

/** พื้นหินปูไม่เท่ากัน */
function floorStone(base: string, stone: string, seed = 3): string {
  const rnd = seeded(seed)
  let out = rect(0, 0, F, F, base)
  for (let r = 0; r < 4; r++) {
    for (let c = 0; c < 4; c++) {
      const x = c * 50 + 3 + rnd() * 4
      const y = r * 50 + 3 + rnd() * 4
      const w = 40 + rnd() * 6
      const h = 40 + rnd() * 6
      out += `<rect x="${x.toFixed(1)}" y="${y.toFixed(1)}" width="${w.toFixed(1)}" height="${h.toFixed(1)}" rx="${(6 + rnd() * 8).toFixed(1)}" fill="${stone}" opacity="${(0.75 + rnd() * 0.25).toFixed(2)}"/>`
    }
  }
  return out
}

/** พื้นเม็ด (ทราย/กรวด/ปูน)
 *  ⚠️ count คือจำนวน DOM node ต่อการวาง 1 ครั้ง — ผู้ใช้ปูได้ถึง 300 ชิ้น
 *     เลขเยอะ ๆ = มือถือหน่วงทันที (บทเรียนเดียวกับรอบ backdrop-filter 2026-08-02) */
function floorSpeckle(base: string, dot: string, count = 44, r = 3): string {
  const rnd = seeded(count + base.length)
  let out = rect(0, 0, F, F, base)
  for (let i = 0; i < count; i++) {
    out += `<circle cx="${(rnd() * F).toFixed(1)}" cy="${(rnd() * F).toFixed(1)}" r="${(r * (0.5 + rnd())).toFixed(1)}" fill="${dot}" opacity="${(0.25 + rnd() * 0.5).toFixed(2)}"/>`
  }
  return out
}

/** พื้นหญ้า (มีกอหญ้าเล็ก ๆ กระจาย) */
function floorGrass(base: string, blade: string, seed = 7): string {
  const rnd = seeded(seed)
  let out = rect(0, 0, F, F, base)
  for (let i = 0; i < 20; i++) {
    const x = rnd() * F
    const y = rnd() * F
    out += `<path d="M${x.toFixed(1)} ${y.toFixed(1)} q2-8 0-13 q4 5 3 13 z" fill="${blade}" opacity="${(0.5 + rnd() * 0.5).toFixed(2)}"/>`
  }
  return out
}

/** ทางเดิน 3×1 ช่อง — หินก้าว/แผ่นทางเดิน */
function pathStrip(base: string, slab: string, round = false): string {
  let out = rect(0, 0, 300, 100, base)
  for (let i = 0; i < 6; i++) {
    out += round
      ? `<ellipse cx="${25 + i * 50}" cy="50" rx="21" ry="17" fill="${slab}"/>`
      : `<rect x="${6 + i * 50}" y="14" width="38" height="72" rx="5" fill="${slab}"/>`
  }
  return out
}

type FloorSpec = [key: string, label: string, svg: string, w?: number, h?: number]

const FLOOR_SPECS: FloorSpec[] = [
  // กระเบื้อง
  ['floor_tile_white', 'กระเบื้องขาว', floorTiles('#eceff1', '#b0bec5')],
  ['floor_tile_grey', 'กระเบื้องเทา', floorTiles('#b0bec5', '#78909c')],
  ['floor_tile_blue', 'กระเบื้องฟ้า', floorTiles('#b3e5fc', '#4fc3f7')],
  ['floor_tile_green', 'กระเบื้องเขียว', floorTiles('#c8e6c9', '#66bb6a')],
  ['floor_tile_terra', 'กระเบื้องดินเผา', floorTiles('#e6a17a', '#bf6b45')],
  ['floor_tile_small', 'กระเบื้องแผ่นเล็ก', floorTiles('#cfd8dc', '#90a4ae', 25)],
  // หมากรุก
  ['floor_check_bw', 'หมากรุกดำ-ขาว', floorChecker('#fafafa', '#37474f')],
  ['floor_check_red', 'หมากรุกแดง-ขาว', floorChecker('#fff3e0', '#e57373')],
  ['floor_check_teal', 'หมากรุกเขียวน้ำทะเล', floorChecker('#e0f2f1', '#4db6ac')],
  ['floor_check_sand', 'หมากรุกทราย', floorChecker('#fff8e1', '#d7c08a', 25)],
  // ไม้
  ['floor_wood_light', 'พื้นไม้อ่อน', floorPlank('#d7b899', '#a1887f')],
  ['floor_wood_dark', 'พื้นไม้เข้ม', floorPlank('#8d6e63', '#4e342e')],
  ['floor_wood_teak', 'พื้นไม้สัก', floorPlank('#b5793f', '#6d4c41', 4)],
  ['floor_deck', 'พื้นระเบียงไม้', floorPlank('#a1887f', '#5d4037', 7)],
  // อิฐ
  ['floor_brick_red', 'อิฐแดง', floorBrick('#c1502e', '#e0d7c8')],
  ['floor_brick_grey', 'อิฐบล็อกเทา', floorBrick('#90a4ae', '#cfd8dc')],
  ['floor_brick_sand', 'อิฐทราย', floorBrick('#d7b899', '#efebe9')],
  // หิน
  ['floor_stone_grey', 'หินปูเทา', floorStone('#78909c', '#b0bec5')],
  ['floor_stone_warm', 'หินปูอุ่น', floorStone('#a1887f', '#d7ccc8', 11)],
  ['floor_stone_slate', 'หินสเลท', floorStone('#455a64', '#607d8b', 5)],
  // เม็ด
  ['floor_sand', 'ทราย', floorSpeckle('#f2e2b8', '#d7c08a')],
  ['floor_gravel', 'กรวด', floorSpeckle('#b0bec5', '#546e7a', 56, 4)],
  ['floor_dirt', 'ดิน', floorSpeckle('#8d6e63', '#5d4037', 50)],
  ['floor_concrete', 'พื้นปูนขัดมัน', floorSpeckle('#cfd8dc', '#90a4ae', 30, 2)],
  ['floor_shell', 'พื้นเปลือกหอย', floorSpeckle('#fff8e1', '#bcaaa4', 40, 4)],
  // หญ้า
  ['floor_grass', 'หญ้าเขียว', floorGrass('#7cb342', '#558b2f')],
  ['floor_grass_dark', 'หญ้าเข้ม', floorGrass('#558b2f', '#33691e', 13)],
  ['floor_grass_dry', 'หญ้าแห้ง', floorGrass('#c0ca33', '#9e9d24', 17)],
  // ทางเดิน (แถบ 3×1)
  ['path_stone', 'ทางเดินหินก้าว', pathStrip('#8d6e63', '#b0bec5', true), 3, 1],
  ['path_slab', 'ทางเดินแผ่นปูน', pathStrip('#a1887f', '#cfd8dc'), 3, 1],
  ['path_wood', 'ทางเดินไม้', pathStrip('#6d4c41', '#a1887f'), 3, 1],
  ['path_sand', 'ทางเดินทราย', pathStrip('#7cb342', '#f2e2b8', true), 3, 1],
]

const FLOOR_ITEMS: DecorDef[] = FLOOR_SPECS.map(([key, label, svg, w = 2, h = 2]) => ({
  key,
  label,
  category: 'floor' as const,
  w,
  h,
  solid: false,
  fill: true,
  svg,
}))

// ════════════════════════════════════════════════════════════════════
//  2. อุปกรณ์ฟาร์ม
// ════════════════════════════════════════════════════════════════════

/** ขวดสารเคมี 1 ขวด (ใช้ซ้ำในชั้นวาง/โต๊ะแล็บ) — ทรงเดียวกับ waterBottleIcons */
const bottle = (x: number, y: number, color: string, h = 30) =>
  `<rect x="${x}" y="${y}" width="15" height="${h}" rx="2" fill="${color}" stroke="#6d4c41" stroke-width="1"/>
   <rect x="${x + 3}" y="${y - 6}" width="9" height="7" rx="1.5" fill="#4e342e"/>
   <rect x="${x}" y="${y + h * 0.4}" width="15" height="7" fill="#fff" opacity="0.85"/>`

const EQUIPMENT_ITEMS: DecorDef[] = [
  {
    key: 'filter_tank',
    label: 'ถังกรอง',
    category: 'equipment',
    w: 1,
    h: 2,
    solid: true,
    svg: `${shadow(50, 192, 34)}
      <rect x="18" y="60" width="64" height="130" rx="8" fill="#5c6bc0"/>
      <rect x="18" y="60" width="20" height="130" rx="8" fill="#7986cb" opacity="0.6"/>
      <rect x="24" y="96" width="52" height="60" rx="4" fill="#26c6da" opacity="0.75"/>
      <rect x="24" y="96" width="52" height="8" fill="#80deea" opacity="0.9"/>
      <ellipse cx="50" cy="62" rx="32" ry="9" fill="#7986cb"/>
      <rect x="42" y="40" width="16" height="24" rx="3" fill="#455a64"/>
      <circle cx="50" cy="38" r="9" fill="#607d8b"/>
      <rect x="30" y="166" width="40" height="8" rx="3" fill="#3949ab"/>`,
  },
  {
    key: 'crab_shelf',
    label: 'ชั้นวางกล่องปู',
    category: 'equipment',
    w: 2,
    h: 1,
    solid: true,
    svg: `${shadow(100, 94, 78)}
      <rect x="8" y="34" width="184" height="56" rx="5" fill="#8d6e63"/>
      <rect x="8" y="34" width="184" height="10" fill="#a1887f"/>
      ${[0, 1, 2, 3].map((i) => `<rect x="${18 + i * 44}" y="46" width="36" height="36" rx="4" fill="#1565c0"/>
        <rect x="${22 + i * 44}" y="50" width="28" height="10" rx="2" fill="#42a5f5" opacity="0.7"/>`).join('')}
      <rect x="8" y="86" width="184" height="8" rx="3" fill="#6d4c41"/>`,
  },
  {
    key: 'crab_shelf_tall',
    label: 'ชั้นวางกล่อง 2 ชั้น',
    category: 'equipment',
    w: 2,
    h: 2,
    solid: true,
    svg: `${shadow(100, 190, 80)}
      <rect x="8" y="40" width="184" height="150" rx="5" fill="#795548"/>
      ${[0, 1].map((r) => [0, 1, 2, 3].map((i) => `<rect x="${18 + i * 44}" y="${52 + r * 70}" width="36" height="52" rx="4" fill="${r ? '#1976d2' : '#1565c0'}"/>
        <rect x="${22 + i * 44}" y="${56 + r * 70}" width="28" height="12" rx="2" fill="#64b5f6" opacity="0.7"/>`).join('')).join('')}
      <rect x="8" y="108" width="184" height="8" fill="#5d4037"/>
      <rect x="8" y="182" width="184" height="8" fill="#4e342e"/>`,
  },
  {
    key: 'air_pump',
    label: 'ปั๊มลม',
    category: 'equipment',
    w: 1,
    h: 1,
    solid: true,
    svg: `${shadow(50, 92, 26)}
      <rect x="22" y="46" width="56" height="44" rx="6" fill="#455a64"/>
      <rect x="28" y="52" width="44" height="16" rx="3" fill="#78909c"/>
      <circle cx="40" cy="78" r="6" fill="#26c6da"/><circle cx="60" cy="78" r="6" fill="#ef5350"/>
      <path d="M78 60 q14 -6 16 -22" stroke="#90a4ae" stroke-width="5" fill="none" stroke-linecap="round"/>`,
  },
  {
    key: 'oxygen_tank',
    label: 'ถังออกซิเจน',
    category: 'equipment',
    w: 1,
    h: 2,
    solid: true,
    svg: `${shadow(50, 192, 26)}
      <rect x="30" y="66" width="40" height="124" rx="18" fill="#26a69a"/>
      <rect x="30" y="66" width="14" height="124" rx="7" fill="#4db6ac" opacity="0.7"/>
      <rect x="40" y="44" width="20" height="24" rx="4" fill="#607d8b"/>
      <circle cx="50" cy="42" r="11" fill="#90a4ae"/><circle cx="50" cy="42" r="4" fill="#455a64"/>
      <rect x="34" y="118" width="32" height="16" rx="3" fill="#00695c"/>`,
  },
  {
    key: 'medicine_shelf',
    label: 'ชั้นวางขวดยา',
    category: 'equipment',
    w: 2,
    h: 1,
    solid: true,
    svg: `${shadow(100, 94, 74)}
      <rect x="12" y="40" width="176" height="52" rx="5" fill="#a1887f"/>
      <rect x="12" y="40" width="176" height="8" fill="#bcaaa4"/>
      ${['#8e24aa', '#43a047', '#1e88e5', '#9e9e9e', '#e53935', '#fafafa'].map((c, i) => bottle(22 + i * 27, 52, c)).join('')}`,
  },
  {
    key: 'lab_table',
    label: 'โต๊ะวัดค่าน้ำ',
    category: 'equipment',
    w: 2,
    h: 1,
    solid: true,
    svg: `${shadow(100, 94, 74)}
      <rect x="14" y="46" width="172" height="16" rx="4" fill="#eceff1"/>
      <rect x="24" y="62" width="12" height="30" fill="#b0bec5"/>
      <rect x="164" y="62" width="12" height="30" fill="#b0bec5"/>
      ${bottle(40, 16, '#8e24aa', 28)}${bottle(64, 20, '#1e88e5', 24)}
      <rect x="96" y="24" width="34" height="22" rx="3" fill="#37474f"/>
      <text x="113" y="39" font-size="11" fill="#4caf50" text-anchor="middle" font-family="monospace">7.9</text>
      <rect x="140" y="26" width="26" height="20" rx="3" fill="#cfd8dc"/>`,
  },
  {
    key: 'feed_bucket',
    label: 'ถังอาหารปู',
    category: 'equipment',
    w: 1,
    h: 1,
    solid: true,
    svg: `${shadow(50, 92, 24)}
      <path d="M28 52 h44 l-6 38 h-32 z" fill="#ff8f00"/>
      <ellipse cx="50" cy="52" rx="22" ry="6" fill="#ffb300"/>
      <path d="M30 50 q20-22 40 0" stroke="#e65100" stroke-width="4" fill="none"/>
      <ellipse cx="50" cy="53" rx="15" ry="4" fill="#8d6e63"/>
      <circle cx="45" cy="52" r="3" fill="#a1887f"/><circle cx="55" cy="54" r="2.6" fill="#a1887f"/>`,
  },
  {
    key: 'scale',
    label: 'เครื่องชั่ง',
    category: 'equipment',
    w: 1,
    h: 1,
    solid: true,
    svg: `${shadow(50, 90, 26)}
      <rect x="20" y="66" width="60" height="22" rx="5" fill="#eceff1"/>
      <rect x="20" y="66" width="60" height="7" rx="3" fill="#cfd8dc"/>
      <rect x="30" y="74" width="26" height="10" rx="2" fill="#263238"/>
      <text x="43" y="82" font-size="8" fill="#4caf50" text-anchor="middle" font-family="monospace">1.6</text>
      <rect x="26" y="56" width="48" height="12" rx="3" fill="#b0bec5"/>`,
  },
  {
    key: 'hose_reel',
    label: 'ม้วนสายยาง',
    category: 'equipment',
    w: 1,
    h: 1,
    solid: true,
    svg: `${shadow(50, 92, 26)}
      <circle cx="50" cy="66" r="26" fill="none" stroke="#43a047" stroke-width="9"/>
      <circle cx="50" cy="66" r="16" fill="none" stroke="#2e7d32" stroke-width="7"/>
      <circle cx="50" cy="66" r="6" fill="#616161"/>
      <path d="M74 74 q14 8 12 18" stroke="#43a047" stroke-width="6" fill="none" stroke-linecap="round"/>`,
  },
  {
    key: 'net',
    label: 'สวิงช้อนปู',
    category: 'equipment',
    w: 1,
    h: 2,
    solid: false,
    svg: `<rect x="46" y="60" width="9" height="130" rx="4" fill="#8d6e63"/>
      <ellipse cx="50" cy="52" rx="28" ry="20" fill="none" stroke="#546e7a" stroke-width="5"/>
      <path d="M25 50 q25 34 50 0" fill="#90a4ae" opacity="0.5"/>`,
  },
  {
    key: 'sump_tank',
    label: 'ถังพักน้ำ',
    category: 'equipment',
    w: 2,
    h: 2,
    solid: true,
    svg: `${shadow(100, 190, 74)}
      <rect x="20" y="70" width="160" height="118" rx="10" fill="#455a64"/>
      <rect x="28" y="96" width="144" height="80" rx="6" fill="#0288d1" opacity="0.8"/>
      <rect x="28" y="96" width="144" height="10" fill="#4fc3f7"/>
      <ellipse cx="100" cy="72" rx="80" ry="14" fill="#546e7a"/>
      <rect x="60" y="44" width="18" height="28" rx="4" fill="#90a4ae"/>
      <rect x="126" y="44" width="18" height="28" rx="4" fill="#90a4ae"/>`,
  },
  {
    key: 'protein_skimmer',
    label: 'สกิมเมอร์',
    category: 'equipment',
    w: 1,
    h: 3,
    solid: true,
    svg: `${shadow(50, 288, 28)}
      <rect x="30" y="90" width="40" height="198" rx="14" fill="#37474f"/>
      <rect x="36" y="110" width="28" height="160" rx="10" fill="#4fc3f7" opacity="0.55"/>
      ${[0, 1, 2, 3, 4].map((i) => `<circle cx="${44 + (i % 2) * 12}" cy="${130 + i * 28}" r="5" fill="#e1f5fe" opacity="0.85"/>`).join('')}
      <rect x="26" y="66" width="48" height="26" rx="6" fill="#263238"/>
      <circle cx="50" cy="60" r="9" fill="#607d8b"/>`,
  },
  {
    key: 'uv_sterilizer',
    label: 'หลอด UV ฆ่าเชื้อ',
    category: 'equipment',
    w: 2,
    h: 1,
    solid: true,
    svg: `${shadow(100, 94, 70)}
      <rect x="14" y="52" width="172" height="30" rx="15" fill="#546e7a"/>
      <rect x="30" y="60" width="140" height="14" rx="7" fill="#b39ddb" opacity="0.9"/>
      <rect x="30" y="60" width="140" height="5" rx="3" fill="#ede7f6" opacity="0.8"/>
      <rect x="10" y="46" width="16" height="42" rx="4" fill="#37474f"/>
      <rect x="174" y="46" width="16" height="42" rx="4" fill="#37474f"/>
      <circle cx="100" cy="42" r="6" fill="#7e57c2"/>`,
  },
  {
    key: 'chiller',
    label: 'เครื่องทำความเย็น',
    category: 'equipment',
    w: 2,
    h: 2,
    solid: true,
    svg: `${shadow(100, 190, 72)}
      <rect x="24" y="76" width="152" height="112" rx="8" fill="#cfd8dc"/>
      <rect x="24" y="76" width="152" height="22" rx="8" fill="#eceff1"/>
      <circle cx="72" cy="140" r="32" fill="#90a4ae"/>
      <circle cx="72" cy="140" r="8" fill="#546e7a"/>
      ${[0, 1, 2, 3].map((i) => `<path d="M72 140 l${26 * Math.cos((i * Math.PI) / 2)} ${26 * Math.sin((i * Math.PI) / 2)}" stroke="#607d8b" stroke-width="9" stroke-linecap="round"/>`).join('')}
      <rect x="118" y="110" width="46" height="30" rx="4" fill="#263238"/>
      <text x="141" y="131" font-size="15" fill="#4fc3f7" text-anchor="middle" font-family="monospace">26°</text>
      <rect x="118" y="152" width="46" height="10" rx="4" fill="#b0bec5"/>`,
  },
  {
    key: 'blower',
    label: 'เครื่องเป่าลม',
    category: 'equipment',
    w: 1,
    h: 1,
    solid: true,
    svg: `${shadow(50, 92, 28)}
      <circle cx="46" cy="64" r="26" fill="#607d8b"/>
      <circle cx="46" cy="64" r="14" fill="#37474f"/>
      <circle cx="46" cy="64" r="5" fill="#b0bec5"/>
      <rect x="66" y="44" width="24" height="16" rx="4" fill="#455a64"/>
      <rect x="30" y="88" width="34" height="6" rx="3" fill="#263238"/>`,
  },
  {
    key: 'control_panel',
    label: 'ตู้ควบคุมไฟ',
    category: 'equipment',
    w: 1,
    h: 2,
    solid: true,
    svg: `${shadow(50, 190, 28)}
      <rect x="18" y="60" width="64" height="128" rx="6" fill="#eceff1"/>
      <rect x="24" y="68" width="52" height="40" rx="4" fill="#263238"/>
      <circle cx="36" cy="82" r="5" fill="#66bb6a"/><circle cx="52" cy="82" r="5" fill="#ffca28"/>
      <circle cx="68" cy="82" r="5" fill="#ef5350"/>
      <text x="50" y="102" font-size="11" fill="#4fc3f7" text-anchor="middle" font-family="monospace">ON</text>
      ${[0, 1, 2].map((i) => `<rect x="28" y="${118 + i * 22}" width="44" height="14" rx="3" fill="#b0bec5"/>
        <rect x="${i % 2 ? 52 : 30}" y="${120 + i * 22}" width="18" height="10" rx="2" fill="#546e7a"/>`).join('')}`,
  },
  {
    key: 'test_kit',
    label: 'ชุดวัดค่าน้ำ',
    category: 'equipment',
    w: 1,
    h: 1,
    solid: true,
    svg: `${shadow(50, 92, 26)}
      <rect x="18" y="58" width="64" height="34" rx="4" fill="#fff8e1"/>
      <rect x="18" y="58" width="64" height="8" fill="#ffe082"/>
      ${['#e53935', '#1e88e5', '#43a047'].map((c, i) => `<rect x="${24 + i * 20}" y="68" width="12" height="20" rx="2" fill="${c}" opacity="0.85"/>`).join('')}
      <rect x="20" y="48" width="24" height="10" rx="3" fill="#bcaaa4"/>`,
  },
  {
    key: 'microscope',
    label: 'กล้องจุลทรรศน์',
    category: 'equipment',
    w: 1,
    h: 1,
    solid: true,
    svg: `${shadow(50, 92, 24)}
      <path d="M30 90 h40 l-6-10 h-28 z" fill="#455a64"/>
      <rect x="44" y="52" width="12" height="30" rx="3" fill="#607d8b"/>
      <path d="M48 52 q16-22 4-34 l10-4 q14 20 -2 40 z" fill="#37474f"/>
      <rect x="34" y="72" width="34" height="6" rx="2" fill="#90a4ae"/>
      <circle cx="58" cy="14" r="6" fill="#b0bec5"/>`,
  },
  {
    key: 'refractometer',
    label: 'เครื่องวัดความเค็ม',
    category: 'equipment',
    w: 1,
    h: 1,
    solid: true,
    svg: `${shadow(50, 92, 22)}
      <rect x="22" y="70" width="56" height="20" rx="8" fill="#cfd8dc"/>
      <rect x="30" y="56" width="40" height="18" rx="6" fill="#90a4ae"/>
      <circle cx="70" cy="66" r="9" fill="#4fc3f7" opacity="0.9"/>
      <rect x="26" y="76" width="34" height="8" rx="3" fill="#78909c"/>`,
  },
  {
    key: 'dosing_pump',
    label: 'ปั๊มเติมสารอัตโนมัติ',
    category: 'equipment',
    w: 1,
    h: 1,
    solid: true,
    svg: `${shadow(50, 92, 26)}
      <rect x="20" y="50" width="60" height="40" rx="5" fill="#eceff1"/>
      <rect x="26" y="56" width="48" height="14" rx="3" fill="#263238"/>
      <text x="50" y="67" font-size="10" fill="#4fc3f7" text-anchor="middle" font-family="monospace">2.5</text>
      ${[0, 1, 2].map((i) => `<circle cx="${32 + i * 18}" cy="80" r="6" fill="#90a4ae"/>
        <circle cx="${32 + i * 18}" cy="80" r="2.5" fill="#455a64"/>`).join('')}
      <path d="M80 60 q14 4 12 26" stroke="#b0bec5" stroke-width="4" fill="none"/>`,
  },
  {
    key: 'salt_sack',
    label: 'กระสอบเกลือ',
    category: 'equipment',
    w: 1,
    h: 1,
    solid: true,
    svg: `${shadow(50, 92, 28)}
      <path d="M24 54 q26-12 52 0 l4 36 h-60 z" fill="#f5f5f5"/>
      <path d="M24 54 q26-12 52 0" stroke="#bdbdbd" stroke-width="3" fill="none"/>
      <rect x="34" y="64" width="32" height="16" rx="3" fill="#e3f2fd"/>
      <text x="50" y="77" font-size="12" fill="#1565c0" text-anchor="middle" font-family="sans-serif">เกลือ</text>`,
  },
  {
    key: 'mineral_sack',
    label: 'กระสอบแร่ธาตุ',
    category: 'equipment',
    w: 1,
    h: 1,
    solid: true,
    svg: `${shadow(50, 92, 28)}
      <path d="M24 54 q26-12 52 0 l4 36 h-60 z" fill="#d7ccc8"/>
      <path d="M24 54 q26-12 52 0" stroke="#8d6e63" stroke-width="3" fill="none"/>
      <rect x="32" y="64" width="36" height="16" rx="3" fill="#ede7f6"/>
      <text x="50" y="77" font-size="11" fill="#6a1b9a" text-anchor="middle" font-family="sans-serif">Mg/Ca</text>`,
  },
  {
    key: 'feed_freezer',
    label: 'ตู้แช่อาหารปู',
    category: 'equipment',
    w: 2,
    h: 2,
    solid: true,
    svg: `${shadow(100, 190, 74)}
      <rect x="22" y="66" width="156" height="122" rx="8" fill="#e3f2fd"/>
      <rect x="22" y="66" width="156" height="14" rx="6" fill="#bbdefb"/>
      <rect x="30" y="86" width="140" height="46" rx="5" fill="#90caf9" opacity="0.7"/>
      <rect x="30" y="138" width="140" height="42" rx="5" fill="#64b5f6" opacity="0.6"/>
      <rect x="86" y="126" width="28" height="8" rx="4" fill="#546e7a"/>
      <circle cx="160" cy="106" r="7" fill="#0288d1"/>`,
  },
  {
    key: 'cutting_board',
    label: 'เขียงหั่นอาหาร',
    category: 'equipment',
    w: 1,
    h: 1,
    solid: false,
    svg: `${shadow(50, 90, 28)}
      <rect x="14" y="58" width="72" height="30" rx="5" fill="#c69c6d"/>
      <rect x="14" y="58" width="72" height="6" fill="#d7b899"/>
      <path d="M24 74 h30" stroke="#8d6e63" stroke-width="2"/>
      <path d="M58 66 l20 6 l-20 6 z" fill="#ef9a9a"/>
      <rect x="60" y="52" width="26" height="5" rx="2" fill="#90a4ae"/>`,
  },
  {
    key: 'fish_tray',
    label: 'ถาดปลาสับ',
    category: 'equipment',
    w: 1,
    h: 1,
    solid: false,
    svg: `${shadow(50, 90, 26)}
      <rect x="16" y="62" width="68" height="26" rx="5" fill="#b0bec5"/>
      <rect x="20" y="66" width="60" height="18" rx="4" fill="#eceff1"/>
      ${[0, 1, 2].map((i) => `<ellipse cx="${32 + i * 18}" cy="75" rx="8" ry="5" fill="#90a4ae"/>
        <path d="M${26 + i * 18} 75 l-5-4 v8 z" fill="#78909c"/>`).join('')}`,
  },
  {
    key: 'shell_tray',
    label: 'ถาดหอย',
    category: 'equipment',
    w: 1,
    h: 1,
    solid: false,
    svg: `${shadow(50, 90, 26)}
      <rect x="16" y="62" width="68" height="26" rx="5" fill="#a1887f"/>
      <rect x="20" y="66" width="60" height="18" rx="4" fill="#efebe9"/>
      ${[0, 1, 2, 3].map((i) => `<path d="M${28 + i * 15} 80 q-7-10 0-13 q7 3 0 13 z" fill="#8d6e63" opacity="${0.6 + i * 0.1}"/>`).join('')}`,
  },
  {
    key: 'water_tap',
    label: 'ก๊อกน้ำ',
    category: 'equipment',
    w: 1,
    h: 1,
    solid: true,
    svg: `${shadow(50, 92, 18)}
      <rect x="44" y="40" width="12" height="52" fill="#90a4ae"/>
      <path d="M50 46 h20 v14" stroke="#b0bec5" stroke-width="8" fill="none" stroke-linecap="round"/>
      <circle cx="42" cy="46" r="8" fill="#ef5350"/>
      <path d="M70 64 v10" stroke="#4fc3f7" stroke-width="3" opacity="0.8"/>
      <ellipse cx="70" cy="86" rx="14" ry="5" fill="#4fc3f7" opacity="0.5"/>`,
  },
  {
    key: 'pipe_manifold',
    label: 'ชุดวาล์วน้ำ',
    category: 'equipment',
    w: 2,
    h: 1,
    solid: false,
    svg: `<rect x="0" y="58" width="200" height="22" rx="11" fill="#90a4ae"/>
      <rect x="0" y="58" width="200" height="7" rx="4" fill="#cfd8dc" opacity="0.8"/>
      ${[40, 100, 160].map((x) => `<rect x="${x - 7}" y="46" width="14" height="34" rx="3" fill="#607d8b"/>
        <circle cx="${x}" cy="42" r="9" fill="#ef5350"/><circle cx="${x}" cy="42" r="3" fill="#b71c1c"/>`).join('')}`,
  },
  {
    key: 'box_stack',
    label: 'กองกล่องเปล่า',
    category: 'equipment',
    w: 1,
    h: 1,
    solid: true,
    svg: `${shadow(50, 92, 28)}
      <rect x="20" y="66" width="60" height="24" rx="4" fill="#1565c0"/>
      <rect x="24" y="48" width="52" height="22" rx="4" fill="#1976d2"/>
      <rect x="28" y="32" width="44" height="20" rx="4" fill="#42a5f5"/>
      <rect x="32" y="36" width="34" height="7" rx="2" fill="#bbdefb" opacity="0.8"/>`,
  },
  {
    key: 'trolley',
    label: 'รถเข็น',
    category: 'equipment',
    w: 2,
    h: 1,
    solid: true,
    svg: `${shadow(100, 94, 62)}
      <rect x="26" y="52" width="140" height="14" rx="4" fill="#78909c"/>
      <rect x="150" y="18" width="12" height="48" rx="4" fill="#546e7a"/>
      <path d="M150 22 h22" stroke="#546e7a" stroke-width="9" stroke-linecap="round"/>
      <circle cx="52" cy="80" r="12" fill="#37474f"/><circle cx="52" cy="80" r="4" fill="#b0bec5"/>
      <circle cx="140" cy="80" r="12" fill="#37474f"/><circle cx="140" cy="80" r="4" fill="#b0bec5"/>
      <rect x="44" y="34" width="60" height="20" rx="3" fill="#1565c0"/>`,
  },
  {
    key: 'generator',
    label: 'เครื่องปั่นไฟ',
    category: 'equipment',
    w: 2,
    h: 1,
    solid: true,
    svg: `${shadow(100, 94, 66)}
      <rect x="30" y="44" width="140" height="46" rx="8" fill="#e53935"/>
      <rect x="30" y="44" width="140" height="12" rx="6" fill="#ef5350"/>
      <rect x="44" y="60" width="46" height="24" rx="4" fill="#37474f"/>
      <circle cx="130" cy="70" r="16" fill="#b0bec5"/><circle cx="130" cy="70" r="6" fill="#607d8b"/>
      <rect x="60" y="30" width="70" height="14" rx="6" fill="#455a64"/>
      <path d="M160 40 q6-16 -4-22" stroke="#90a4ae" stroke-width="4" fill="none"/>`,
  },
  {
    key: 'aerator_stone',
    label: 'หัวทรายพ่นอากาศ',
    category: 'equipment',
    w: 1,
    h: 1,
    solid: false,
    svg: `<rect x="34" y="76" width="32" height="14" rx="4" fill="#607d8b"/>
      ${[0, 1, 2, 3, 4, 5].map((i) => `<circle cx="${34 + (i % 3) * 16}" cy="${64 - Math.floor(i / 3) * 18}" r="${4 + (i % 2) * 2}" fill="#e1f5fe" opacity="0.75"/>`).join('')}`,
  },
  {
    key: 'thermometer_board',
    label: 'บอร์ดอุณหภูมิ',
    category: 'equipment',
    w: 1,
    h: 2,
    solid: false,
    svg: `<rect x="46" y="80" width="8" height="110" fill="#8d6e63"/>
      <rect x="22" y="34" width="56" height="50" rx="6" fill="#fff8e1"/>
      <rect x="30" y="42" width="40" height="16" rx="3" fill="#263238"/>
      <text x="50" y="55" font-size="12" fill="#4fc3f7" text-anchor="middle" font-family="monospace">27°</text>
      <rect x="46" y="62" width="8" height="18" rx="4" fill="#ef5350"/>`,
  },
]

// ════════════════════════════════════════════════════════════════════
//  3. น้ำ & บ่อ
// ════════════════════════════════════════════════════════════════════

/** ผิวน้ำวงรี (ใช้ซ้ำหลายบ่อ) */
const waterOval = (cx: number, cy: number, rx: number, ry: number, deep: string, shallow: string) =>
  `<ellipse cx="${cx}" cy="${cy}" rx="${rx}" ry="${ry}" fill="${deep}"/>
   <ellipse cx="${cx}" cy="${cy - ry * 0.08}" rx="${rx * 0.86}" ry="${ry * 0.78}" fill="${shallow}"/>
   <ellipse cx="${cx - rx * 0.28}" cy="${cy - ry * 0.36}" rx="${rx * 0.26}" ry="${ry * 0.16}" fill="#e1f5fe" opacity="0.6"/>`

const WATER_ITEMS: DecorDef[] = [
  {
    key: 'pond',
    label: 'บ่อน้ำ',
    category: 'water',
    w: 3,
    h: 2,
    solid: true,
    svg: `<ellipse cx="150" cy="112" rx="140" ry="76" fill="#4e342e"/>
      ${waterOval(150, 104, 130, 66, '#0288d1', '#29b6f6')}
      <circle cx="88" cy="120" r="12" fill="#66bb6a"/><circle cx="212" cy="76" r="10" fill="#66bb6a"/>
      <circle cx="120" cy="132" r="7" fill="#43a047"/>`,
  },
  {
    key: 'koi_pond',
    label: 'บ่อปลาคาร์ป',
    category: 'water',
    w: 3,
    h: 2,
    solid: true,
    svg: `<ellipse cx="150" cy="112" rx="140" ry="76" fill="#607d8b"/>
      ${waterOval(150, 104, 128, 64, '#01579b', '#0288d1')}
      ${[
        [110, 90, '#ff7043'],
        [180, 120, '#fafafa'],
        [150, 78, '#ffb74d'],
      ].map(([x, y, c]) => `<ellipse cx="${x}" cy="${y}" rx="16" ry="7" fill="${c}"/>
        <path d="M${(x as number) - 16} ${y} l-10-6 v12 z" fill="${c}"/>`).join('')}`,
  },
  {
    key: 'lotus_pond',
    label: 'บ่อบัว',
    category: 'water',
    w: 3,
    h: 2,
    solid: true,
    svg: `<ellipse cx="150" cy="112" rx="140" ry="76" fill="#33691e"/>
      ${waterOval(150, 104, 128, 64, '#00695c', '#00897b')}
      ${[[100, 96], [190, 116], [150, 84]].map(([x, y]) => `<circle cx="${x}" cy="${y}" r="20" fill="#43a047"/>
        <path d="M${x} ${y} l0-20" stroke="#2e7d32" stroke-width="3"/>`).join('')}
      <circle cx="130" cy="120" r="9" fill="#f8bbd0"/><circle cx="130" cy="120" r="4" fill="#fff59d"/>
      <circle cx="200" cy="90" r="7" fill="#f48fb1"/>`,
  },
  {
    key: 'crab_pool',
    label: 'บ่อปูซีเมนต์',
    category: 'water',
    w: 3,
    h: 2,
    solid: true,
    svg: `${shadow(150, 190, 130)}
      <rect x="16" y="52" width="268" height="134" rx="12" fill="#90a4ae"/>
      <rect x="30" y="66" width="240" height="106" rx="8" fill="#0277bd"/>
      <rect x="30" y="66" width="240" height="14" fill="#4fc3f7" opacity="0.7"/>
      ${[[80, 120], [160, 140], [220, 110]].map(([x, y]) => `<ellipse cx="${x}" cy="${y}" rx="16" ry="11" fill="#ef5350"/>
        <circle cx="${(x as number) - 14}" cy="${(y as number) - 8}" r="6" fill="#e53935"/>
        <circle cx="${(x as number) + 14}" cy="${(y as number) - 8}" r="6" fill="#e53935"/>`).join('')}`,
  },
  {
    key: 'shrimp_pond',
    label: 'บ่อกุ้ง',
    category: 'water',
    w: 3,
    h: 2,
    solid: true,
    svg: `<ellipse cx="150" cy="112" rx="140" ry="74" fill="#5d4037"/>
      ${waterOval(150, 106, 130, 64, '#00838f', '#26c6da')}
      ${[[110, 100], [170, 122], [200, 92]].map(([x, y]) => `<path d="M${x} ${y} q14-8 22 2 q-10 8 -22-2 z" fill="#ff8a65"/>`).join('')}`,
  },
  {
    key: 'puddle',
    label: 'แอ่งน้ำ',
    category: 'water',
    w: 1,
    h: 1,
    solid: false,
    svg: `<ellipse cx="50" cy="72" rx="42" ry="20" fill="#4fc3f7" opacity="0.65"/>
      <ellipse cx="50" cy="70" rx="30" ry="13" fill="#81d4fa" opacity="0.8"/>
      <ellipse cx="40" cy="66" rx="11" ry="4" fill="#e1f5fe" opacity="0.9"/>`,
  },
  {
    key: 'water_tank',
    label: 'ถังเก็บน้ำ',
    category: 'water',
    w: 2,
    h: 2,
    solid: true,
    svg: `${shadow(100, 190, 72)}
      <rect x="26" y="52" width="148" height="136" rx="14" fill="#1e88e5"/>
      <rect x="26" y="52" width="46" height="136" rx="14" fill="#42a5f5" opacity="0.6"/>
      <ellipse cx="100" cy="54" rx="74" ry="16" fill="#64b5f6"/>
      <rect x="26" y="96" width="148" height="8" fill="#1565c0" opacity="0.5"/>
      <rect x="26" y="140" width="148" height="8" fill="#1565c0" opacity="0.5"/>
      <rect x="84" y="26" width="32" height="28" rx="5" fill="#546e7a"/>
      <rect x="150" y="158" width="34" height="14" rx="4" fill="#455a64"/>`,
  },
  {
    key: 'water_tower',
    label: 'หอเก็บน้ำ',
    category: 'water',
    w: 2,
    h: 3,
    solid: true,
    svg: `${shadow(100, 288, 60)}
      <path d="M40 288 l24-140 h72 l24 140 h-18 l-22-124 h-40 l-22 124 z" fill="#78909c"/>
      <rect x="34" y="60" width="132" height="92" rx="10" fill="#0288d1"/>
      <rect x="34" y="60" width="40" height="92" rx="10" fill="#4fc3f7" opacity="0.6"/>
      <ellipse cx="100" cy="62" rx="66" ry="14" fill="#4fc3f7"/>
      <path d="M34 40 l66-24 l66 24 z" fill="#546e7a"/>
      <rect x="52" y="196" width="96" height="8" fill="#607d8b"/>`,
  },
  {
    key: 'water_pipe',
    label: 'ท่อน้ำ',
    category: 'water',
    w: 2,
    h: 1,
    solid: false,
    svg: `<rect x="0" y="56" width="200" height="26" rx="13" fill="#90a4ae"/>
      <rect x="0" y="56" width="200" height="9" rx="5" fill="#cfd8dc" opacity="0.8"/>
      <rect x="52" y="50" width="14" height="38" rx="3" fill="#607d8b"/>
      <rect x="140" y="50" width="14" height="38" rx="3" fill="#607d8b"/>`,
  },
  {
    key: 'pipe_corner',
    label: 'ท่อน้ำหักมุม',
    category: 'water',
    w: 1,
    h: 1,
    solid: false,
    svg: `<path d="M50 100 v-32 q0-18 18-18 h32" stroke="#90a4ae" stroke-width="26" fill="none"/>
      <path d="M50 100 v-32 q0-18 18-18 h32" stroke="#cfd8dc" stroke-width="8" fill="none" opacity="0.7"/>`,
  },
  {
    key: 'fountain',
    label: 'น้ำพุ',
    category: 'water',
    w: 2,
    h: 2,
    solid: true,
    svg: `${shadow(100, 186, 80)}
      <ellipse cx="100" cy="160" rx="86" ry="34" fill="#b0bec5"/>
      <ellipse cx="100" cy="154" rx="76" ry="28" fill="#4fc3f7"/>
      <rect x="88" y="86" width="24" height="70" fill="#cfd8dc"/>
      <ellipse cx="100" cy="88" rx="34" ry="12" fill="#eceff1"/>
      <ellipse cx="100" cy="84" rx="26" ry="8" fill="#81d4fa"/>
      <path d="M100 60 q-18 16 -22 30 M100 60 q18 16 22 30" stroke="#81d4fa" stroke-width="5" fill="none" stroke-linecap="round" opacity="0.85"/>
      <circle cx="100" cy="56" r="7" fill="#b3e5fc"/>`,
  },
  {
    key: 'waterfall',
    label: 'น้ำตกหิน',
    category: 'water',
    w: 2,
    h: 3,
    solid: true,
    svg: `${shadow(100, 288, 78)}
      <path d="M20 288 q-6-160 40-220 q50-56 122 0 q44 62 38 220 z" fill="#607d8b"/>
      <path d="M60 60 q40-20 80 0 l-8 200 h-64 z" fill="#4fc3f7" opacity="0.85"/>
      <path d="M74 80 v170 M100 74 v176 M126 82 v168" stroke="#e1f5fe" stroke-width="6" opacity="0.5"/>
      <ellipse cx="100" cy="266" rx="70" ry="22" fill="#0288d1"/>
      <ellipse cx="100" cy="262" rx="52" ry="14" fill="#81d4fa" opacity="0.8"/>
      <path d="M40 130 q22-14 34 4 q-20 6 -34-4 z" fill="#78909c"/>`,
  },
  {
    key: 'stream',
    label: 'ลำธาร',
    category: 'water',
    w: 3,
    h: 1,
    solid: false,
    fill: true,
    svg: `<rect width="300" height="100" fill="#7cb342"/>
      <path d="M0 18 q75 22 150 0 q75-22 150 0 v64 q-75 22 -150 0 q-75-22 -150 0 z" fill="#0288d1"/>
      <path d="M0 30 q75 22 150 0 q75-22 150 0" stroke="#81d4fa" stroke-width="5" fill="none" opacity="0.75"/>
      <path d="M0 62 q75 22 150 0 q75-22 150 0" stroke="#4fc3f7" stroke-width="4" fill="none" opacity="0.6"/>`,
  },
  {
    key: 'bridge',
    label: 'สะพานไม้',
    category: 'water',
    w: 2,
    h: 1,
    solid: false,
    svg: `<rect x="0" y="46" width="200" height="34" rx="4" fill="#a1887f"/>
      ${[0, 1, 2, 3, 4, 5, 6, 7].map((i) => `<rect x="${6 + i * 24}" y="46" width="18" height="34" fill="#8d6e63"/>`).join('')}
      <rect x="0" y="34" width="200" height="7" rx="3" fill="#6d4c41"/>
      <rect x="0" y="80" width="200" height="7" rx="3" fill="#6d4c41"/>
      ${[10, 96, 182].map((x) => `<rect x="${x}" y="20" width="9" height="26" rx="3" fill="#5d4037"/>`).join('')}`,
  },
  {
    key: 'jetty',
    label: 'ท่าไม้ยื่นน้ำ',
    category: 'water',
    w: 3,
    h: 1,
    solid: false,
    svg: `<rect x="0" y="40" width="300" height="30" rx="4" fill="#8d6e63"/>
      ${[0, 1, 2, 3, 4, 5, 6, 7, 8, 9].map((i) => `<rect x="${4 + i * 30}" y="40" width="22" height="30" fill="#a1887f"/>`).join('')}
      ${[30, 150, 268].map((x) => `<rect x="${x}" y="70" width="10" height="28" fill="#6d4c41"/>`).join('')}
      <ellipse cx="150" cy="96" rx="140" ry="8" fill="#4fc3f7" opacity="0.4"/>`,
  },
  {
    key: 'water_wheel',
    label: 'กังหันน้ำ',
    category: 'water',
    w: 2,
    h: 2,
    solid: true,
    svg: `${shadow(100, 188, 58)}
      <circle cx="100" cy="110" r="72" fill="none" stroke="#8d6e63" stroke-width="10"/>
      ${[0, 1, 2, 3, 4, 5, 6, 7].map((i) => {
        const a = (i * Math.PI) / 4
        return `<path d="M100 110 l${(72 * Math.cos(a)).toFixed(1)} ${(72 * Math.sin(a)).toFixed(1)}" stroke="#a1887f" stroke-width="7"/>
          <rect x="${(100 + 60 * Math.cos(a) - 9).toFixed(1)}" y="${(110 + 60 * Math.sin(a) - 9).toFixed(1)}" width="18" height="18" rx="3" fill="#6d4c41"/>`
      }).join('')}
      <circle cx="100" cy="110" r="12" fill="#5d4037"/>
      <ellipse cx="100" cy="180" rx="80" ry="14" fill="#4fc3f7" opacity="0.6"/>`,
  },
  {
    key: 'windmill_pump',
    label: 'กังหันวิดน้ำ',
    category: 'water',
    w: 2,
    h: 3,
    solid: true,
    svg: `${shadow(100, 288, 48)}
      <path d="M74 288 l14-190 h24 l14 190 h-16 l-10-172 h-10 l-10 172 z" fill="#78909c"/>
      ${[0, 1, 2, 3, 4, 5].map((i) => {
        const a = (i * Math.PI) / 3
        return `<path d="M100 70 l${(52 * Math.cos(a)).toFixed(1)} ${(52 * Math.sin(a)).toFixed(1)}" stroke="#cfd8dc" stroke-width="10" stroke-linecap="round"/>`
      }).join('')}
      <circle cx="100" cy="70" r="10" fill="#546e7a"/>`,
  },
  {
    key: 'rain_barrel',
    label: 'ถังรับน้ำฝน',
    category: 'water',
    w: 1,
    h: 2,
    solid: true,
    svg: `${shadow(50, 190, 30)}
      <path d="M22 74 q-6 58 0 116 h56 q6-58 0-116 z" fill="#5d4037"/>
      <ellipse cx="50" cy="74" rx="28" ry="10" fill="#8d6e63"/>
      <ellipse cx="50" cy="74" rx="21" ry="7" fill="#0288d1"/>
      <rect x="20" y="104" width="60" height="7" fill="#3e2723"/>
      <rect x="20" y="150" width="60" height="7" fill="#3e2723"/>`,
  },
  {
    key: 'water_jar',
    label: 'โอ่งน้ำ',
    category: 'water',
    w: 1,
    h: 1,
    solid: true,
    svg: `${shadow(50, 92, 28)}
      <path d="M26 60 q-10 18 2 30 q10 10 22 10 q12 0 22-10 q12-12 2-30 z" fill="#5d4037"/>
      <ellipse cx="50" cy="58" rx="24" ry="8" fill="#795548"/>
      <ellipse cx="50" cy="58" rx="17" ry="5" fill="#0288d1"/>
      <path d="M32 74 q18 8 36 0" stroke="#4e342e" stroke-width="3" fill="none"/>`,
  },
  {
    key: 'jar_row',
    label: 'แถวโอ่งน้ำ',
    category: 'water',
    w: 2,
    h: 1,
    solid: true,
    svg: `${shadow(100, 94, 76)}
      ${[46, 100, 154].map((cx, i) => `<path d="M${cx - 24} 56 q-9 20 2 32 q9 10 22 10 q13 0 22-10 q11-12 2-32 z" fill="${['#5d4037', '#6d4c41', '#4e342e'][i]}"/>
        <ellipse cx="${cx}" cy="54" rx="23" ry="8" fill="#795548"/>
        <ellipse cx="${cx}" cy="54" rx="16" ry="5" fill="#0288d1"/>`).join('')}`,
  },
  {
    key: 'bucket_water',
    label: 'ถังน้ำหิ้ว',
    category: 'water',
    w: 1,
    h: 1,
    solid: false,
    svg: `${shadow(50, 92, 22)}
      <path d="M30 58 h40 l-5 32 h-30 z" fill="#42a5f5"/>
      <ellipse cx="50" cy="58" rx="20" ry="6" fill="#64b5f6"/>
      <ellipse cx="50" cy="58" rx="14" ry="4" fill="#0288d1"/>
      <path d="M31 56 q19-20 38 0" stroke="#1565c0" stroke-width="4" fill="none"/>`,
  },
  {
    key: 'sprinkler',
    label: 'สปริงเกลอร์',
    category: 'water',
    w: 1,
    h: 1,
    solid: false,
    svg: `<rect x="46" y="58" width="8" height="32" fill="#607d8b"/>
      <circle cx="50" cy="56" r="8" fill="#90a4ae"/>
      ${[-1, 1].map((s) => `<path d="M50 52 q${18 * s} -6 ${26 * s} 14" stroke="#4fc3f7" stroke-width="3" fill="none" opacity="0.8"/>`).join('')}
      ${[24, 50, 76].map((x, i) => `<circle cx="${x}" cy="${34 + i * 4}" r="3" fill="#81d4fa" opacity="0.8"/>`).join('')}`,
  },
  {
    key: 'birdbath',
    label: 'อ่างน้ำนก',
    category: 'water',
    w: 1,
    h: 2,
    solid: true,
    svg: `${shadow(50, 190, 26)}
      <rect x="42" y="110" width="16" height="80" fill="#b0bec5"/>
      <rect x="30" y="180" width="40" height="10" rx="4" fill="#90a4ae"/>
      <ellipse cx="50" cy="108" rx="34" ry="12" fill="#cfd8dc"/>
      <ellipse cx="50" cy="104" rx="26" ry="8" fill="#4fc3f7"/>
      <ellipse cx="42" cy="102" rx="8" ry="3" fill="#e1f5fe"/>`,
  },
  {
    key: 'aquarium',
    label: 'ตู้ปลา',
    category: 'water',
    w: 2,
    h: 1,
    solid: true,
    svg: `${shadow(100, 94, 70)}
      <rect x="20" y="34" width="160" height="56" rx="5" fill="#0277bd" opacity="0.75"/>
      <rect x="20" y="34" width="160" height="56" rx="5" fill="none" stroke="#546e7a" stroke-width="5"/>
      <rect x="20" y="34" width="160" height="9" fill="#4fc3f7" opacity="0.7"/>
      <ellipse cx="70" cy="60" rx="14" ry="7" fill="#ff8a65"/><path d="M56 60 l-9-6 v12 z" fill="#ff7043"/>
      <ellipse cx="128" cy="74" rx="10" ry="5" fill="#fff176"/>
      <path d="M40 90 q8-24 16 0 M150 90 q8-20 14 0" fill="#43a047"/>`,
  },
  {
    key: 'water_lily',
    label: 'บัวลอยน้ำ',
    category: 'water',
    w: 1,
    h: 1,
    solid: false,
    svg: `<ellipse cx="50" cy="72" rx="40" ry="18" fill="#4fc3f7" opacity="0.55"/>
      <circle cx="38" cy="70" r="16" fill="#43a047"/>
      <path d="M38 70 l0-16" stroke="#2e7d32" stroke-width="3"/>
      <circle cx="66" cy="76" r="11" fill="#388e3c"/>
      <circle cx="58" cy="62" r="8" fill="#f8bbd0"/><circle cx="58" cy="62" r="3.5" fill="#fff59d"/>`,
  },
  {
    key: 'reeds',
    label: 'ต้นอ้อริมน้ำ',
    category: 'water',
    w: 1,
    h: 2,
    solid: false,
    svg: `${[30, 46, 62, 74].map((x, i) => `<path d="M${x} 190 q${i % 2 ? 6 : -6} -80 ${i % 2 ? 2 : -2} -${110 + i * 8}" stroke="#7cb342" stroke-width="5" fill="none"/>
      <ellipse cx="${x + (i % 2 ? 2 : -2)}" cy="${76 - i * 8}" rx="5" ry="14" fill="#8d6e63"/>`).join('')}
      <ellipse cx="50" cy="188" rx="34" ry="8" fill="#4fc3f7" opacity="0.45"/>`,
  },
  {
    key: 'pond_duck',
    label: 'เป็ดยางในบ่อ',
    category: 'water',
    w: 1,
    h: 1,
    solid: false,
    svg: `<ellipse cx="50" cy="78" rx="38" ry="16" fill="#4fc3f7" opacity="0.55"/>
      <ellipse cx="50" cy="70" rx="22" ry="14" fill="#ffeb3b"/>
      <circle cx="66" cy="56" r="11" fill="#fdd835"/>
      <path d="M74 56 l12 4 l-12 4 z" fill="#fb8c00"/>
      <circle cx="69" cy="53" r="2" fill="#212121"/>`,
  },
  {
    key: 'stepping_water',
    label: 'หินข้ามน้ำ',
    category: 'water',
    w: 2,
    h: 1,
    solid: false,
    svg: `<rect x="0" y="34" width="200" height="56" rx="8" fill="#0288d1" opacity="0.7"/>
      ${[28, 70, 112, 158].map((x, i) => `<ellipse cx="${x}" cy="${52 + (i % 2) * 20}" rx="20" ry="14" fill="#78909c"/>
        <ellipse cx="${x}" cy="${48 + (i % 2) * 20}" rx="15" ry="9" fill="#b0bec5"/>`).join('')}`,
  },
  {
    key: 'drain_grate',
    label: 'ฝาท่อระบายน้ำ',
    category: 'water',
    w: 1,
    h: 1,
    solid: false,
    svg: `<rect x="18" y="56" width="64" height="34" rx="5" fill="#546e7a"/>
      <rect x="22" y="60" width="56" height="26" rx="3" fill="#37474f"/>
      ${[0, 1, 2, 3, 4].map((i) => `<rect x="${26 + i * 10}" y="63" width="5" height="20" rx="2" fill="#78909c"/>`).join('')}`,
  },
  {
    key: 'mist_maker',
    label: 'เครื่องพ่นหมอก',
    category: 'water',
    w: 1,
    h: 1,
    solid: true,
    svg: `${shadow(50, 92, 22)}
      <rect x="32" y="64" width="36" height="26" rx="5" fill="#455a64"/>
      <circle cx="50" cy="62" r="9" fill="#90a4ae"/>
      ${[0, 1, 2, 3].map((i) => `<circle cx="${34 + i * 12}" cy="${44 - (i % 2) * 10}" r="${7 - i}" fill="#e1f5fe" opacity="0.6"/>`).join('')}`,
  },
  {
    key: 'buoy',
    label: 'ทุ่นลอยน้ำ',
    category: 'water',
    w: 1,
    h: 1,
    solid: false,
    svg: `<ellipse cx="50" cy="80" rx="34" ry="14" fill="#4fc3f7" opacity="0.55"/>
      <circle cx="50" cy="66" r="20" fill="#ef5350"/>
      <path d="M30 66 h40" stroke="#fafafa" stroke-width="7"/>
      <rect x="46" y="34" width="8" height="16" fill="#607d8b"/>
      <circle cx="50" cy="32" r="5" fill="#ffca28"/>`,
  },
  {
    key: 'hot_spring',
    label: 'บ่อน้ำอุ่น',
    category: 'water',
    w: 2,
    h: 2,
    solid: true,
    svg: `<ellipse cx="100" cy="140" rx="92" ry="48" fill="#8d6e63"/>
      ${waterOval(100, 134, 80, 40, '#00838f', '#4dd0e1')}
      ${[60, 100, 142].map((x, i) => `<path d="M${x} ${110 - i * 4} q10-22 -2-38" stroke="#e0f7fa" stroke-width="6" fill="none" opacity="0.55"/>`).join('')}
      <path d="M22 120 q16-16 30 2 q-18 6 -30-2 z" fill="#a1887f"/>`,
  },
]

// ════════════════════════════════════════════════════════════════════
//  4. เฟอร์นิเจอร์
// ════════════════════════════════════════════════════════════════════

const FURNITURE_ITEMS: DecorDef[] = [
  {
    key: 'table',
    label: 'โต๊ะไม้',
    category: 'furniture',
    w: 2,
    h: 1,
    solid: true,
    svg: `${shadow(100, 94, 74)}
      <rect x="14" y="44" width="172" height="18" rx="5" fill="#a1887f"/>
      <rect x="14" y="44" width="172" height="6" rx="3" fill="#bcaaa4"/>
      <rect x="26" y="62" width="12" height="30" rx="3" fill="#6d4c41"/>
      <rect x="162" y="62" width="12" height="30" rx="3" fill="#6d4c41"/>`,
  },
  {
    key: 'chair',
    label: 'เก้าอี้',
    category: 'furniture',
    w: 1,
    h: 1,
    solid: true,
    svg: `${shadow(50, 92, 24)}
      <rect x="26" y="60" width="48" height="12" rx="3" fill="#8d6e63"/>
      <rect x="26" y="30" width="10" height="32" rx="3" fill="#6d4c41"/>
      <rect x="36" y="32" width="34" height="8" rx="3" fill="#a1887f"/>
      <rect x="30" y="72" width="8" height="18" rx="2" fill="#6d4c41"/>
      <rect x="62" y="72" width="8" height="18" rx="2" fill="#6d4c41"/>`,
  },
  {
    key: 'stool',
    label: 'ม้านั่งเตี้ย',
    category: 'furniture',
    w: 1,
    h: 1,
    solid: true,
    svg: `${shadow(50, 92, 22)}
      <ellipse cx="50" cy="64" rx="26" ry="9" fill="#ef6c00"/>
      <rect x="24" y="64" width="52" height="8" fill="#e65100"/>
      <rect x="30" y="72" width="7" height="18" rx="2" fill="#bf360c"/>
      <rect x="63" y="72" width="7" height="18" rx="2" fill="#bf360c"/>`,
  },
  {
    key: 'bench',
    label: 'ม้านั่งยาว',
    category: 'furniture',
    w: 2,
    h: 1,
    solid: true,
    svg: `${shadow(100, 94, 76)}
      <rect x="12" y="54" width="176" height="14" rx="4" fill="#8d6e63"/>
      <rect x="12" y="30" width="176" height="10" rx="4" fill="#a1887f"/>
      <rect x="20" y="30" width="9" height="38" fill="#6d4c41"/>
      <rect x="171" y="30" width="9" height="38" fill="#6d4c41"/>
      <rect x="24" y="68" width="9" height="24" rx="2" fill="#5d4037"/>
      <rect x="167" y="68" width="9" height="24" rx="2" fill="#5d4037"/>`,
  },
  {
    key: 'shelf',
    label: 'ชั้นวางของ',
    category: 'furniture',
    w: 1,
    h: 2,
    solid: true,
    svg: `${shadow(50, 192, 32)}
      <rect x="16" y="50" width="68" height="140" rx="4" fill="#8d6e63"/>
      <rect x="20" y="70" width="60" height="6" fill="#5d4037"/>
      <rect x="20" y="112" width="60" height="6" fill="#5d4037"/>
      <rect x="20" y="154" width="60" height="6" fill="#5d4037"/>
      <rect x="26" y="54" width="16" height="16" rx="2" fill="#ef5350"/>
      <rect x="48" y="58" width="14" height="12" rx="2" fill="#42a5f5"/>
      <rect x="28" y="96" width="18" height="16" rx="2" fill="#66bb6a"/>
      <rect x="54" y="100" width="12" height="12" rx="2" fill="#ffca28"/>
      <rect x="30" y="138" width="34" height="16" rx="2" fill="#ab47bc"/>`,
  },
  {
    key: 'crate',
    label: 'ลังไม้',
    category: 'furniture',
    w: 1,
    h: 1,
    solid: true,
    svg: `${shadow(50, 92, 26)}
      <rect x="22" y="52" width="56" height="38" rx="3" fill="#a1887f"/>
      <rect x="22" y="52" width="56" height="6" fill="#bcaaa4"/>
      <path d="M22 58 l56 32 M78 58 l-56 32" stroke="#8d6e63" stroke-width="4"/>
      <rect x="22" y="84" width="56" height="6" fill="#6d4c41"/>`,
  },
  {
    key: 'barrel',
    label: 'ถังไม้',
    category: 'furniture',
    w: 1,
    h: 1,
    solid: true,
    svg: `${shadow(50, 92, 24)}
      <path d="M30 52 q-6 20 0 38 h40 q6-18 0-38 z" fill="#a1887f"/>
      <ellipse cx="50" cy="52" rx="20" ry="7" fill="#bcaaa4"/>
      <rect x="26" y="62" width="48" height="5" fill="#6d4c41"/>
      <rect x="26" y="78" width="48" height="5" fill="#6d4c41"/>`,
  },
  {
    key: 'rug',
    label: 'พรม',
    category: 'furniture',
    w: 2,
    h: 1,
    solid: false,
    svg: `<rect x="10" y="24" width="180" height="66" rx="8" fill="#ad1457"/>
      <rect x="22" y="34" width="156" height="46" rx="5" fill="#d81b60"/>
      <rect x="36" y="44" width="128" height="26" rx="4" fill="#f06292"/>
      <rect x="56" y="52" width="88" height="10" rx="3" fill="#fce4ec" opacity="0.7"/>`,
  },
  {
    key: 'umbrella',
    label: 'ร่มสนาม',
    category: 'furniture',
    w: 2,
    h: 2,
    solid: false,
    svg: `${shadow(100, 188, 26)}
      <rect x="94" y="66" width="12" height="122" rx="4" fill="#8d6e63"/>
      <path d="M14 68 q86-70 172 0 z" fill="#ef5350"/>
      <path d="M100 12 q-30 22 -42 56 h28 z" fill="#fff" opacity="0.85"/>
      <path d="M100 12 q30 22 42 56 h-28 z" fill="#fff" opacity="0.85"/>
      <ellipse cx="100" cy="186" rx="30" ry="10" fill="#616161"/>`,
  },
  {
    key: 'sofa',
    label: 'โซฟา',
    category: 'furniture',
    w: 2,
    h: 1,
    solid: true,
    svg: `${shadow(100, 94, 78)}
      <rect x="14" y="46" width="172" height="34" rx="8" fill="#5c6bc0"/>
      <rect x="14" y="24" width="172" height="26" rx="8" fill="#7986cb"/>
      <rect x="10" y="34" width="22" height="46" rx="8" fill="#3f51b5"/>
      <rect x="168" y="34" width="22" height="46" rx="8" fill="#3f51b5"/>
      <rect x="42" y="48" width="52" height="18" rx="5" fill="#9fa8da"/>
      <rect x="106" y="48" width="52" height="18" rx="5" fill="#9fa8da"/>
      <rect x="26" y="80" width="10" height="12" fill="#283593"/>
      <rect x="164" y="80" width="10" height="12" fill="#283593"/>`,
  },
  {
    key: 'armchair',
    label: 'เก้าอี้นวม',
    category: 'furniture',
    w: 1,
    h: 1,
    solid: true,
    svg: `${shadow(50, 92, 28)}
      <rect x="20" y="50" width="60" height="32" rx="8" fill="#8d6e63"/>
      <rect x="20" y="30" width="60" height="24" rx="8" fill="#a1887f"/>
      <rect x="16" y="40" width="14" height="42" rx="6" fill="#6d4c41"/>
      <rect x="70" y="40" width="14" height="42" rx="6" fill="#6d4c41"/>
      <rect x="34" y="54" width="32" height="16" rx="5" fill="#bcaaa4"/>
      <rect x="26" y="82" width="8" height="10" fill="#5d4037"/>
      <rect x="66" y="82" width="8" height="10" fill="#5d4037"/>`,
  },
  {
    key: 'bed',
    label: 'เตียงนอน',
    category: 'furniture',
    w: 2,
    h: 2,
    solid: true,
    svg: `${shadow(100, 190, 82)}
      <rect x="18" y="60" width="164" height="128" rx="8" fill="#8d6e63"/>
      <rect x="24" y="72" width="152" height="110" rx="6" fill="#e8eaf6"/>
      <rect x="24" y="72" width="152" height="36" rx="6" fill="#fafafa"/>
      <rect x="42" y="80" width="52" height="22" rx="8" fill="#fff"/>
      <rect x="106" y="80" width="52" height="22" rx="8" fill="#fff"/>
      <rect x="24" y="118" width="152" height="64" rx="6" fill="#7986cb"/>
      <rect x="24" y="118" width="152" height="10" fill="#9fa8da"/>
      <rect x="18" y="44" width="164" height="18" rx="6" fill="#6d4c41"/>`,
  },
  {
    key: 'wardrobe',
    label: 'ตู้เสื้อผ้า',
    category: 'furniture',
    w: 2,
    h: 2,
    solid: true,
    svg: `${shadow(100, 190, 76)}
      <rect x="26" y="34" width="148" height="154" rx="6" fill="#795548"/>
      <rect x="34" y="42" width="64" height="138" rx="4" fill="#8d6e63"/>
      <rect x="102" y="42" width="64" height="138" rx="4" fill="#8d6e63"/>
      <circle cx="92" cy="112" r="5" fill="#ffca28"/><circle cx="108" cy="112" r="5" fill="#ffca28"/>
      <rect x="26" y="34" width="148" height="10" rx="4" fill="#5d4037"/>`,
  },
  {
    key: 'bookshelf',
    label: 'ชั้นหนังสือ',
    category: 'furniture',
    w: 2,
    h: 2,
    solid: true,
    svg: `${shadow(100, 190, 76)}
      <rect x="24" y="40" width="152" height="148" rx="5" fill="#6d4c41"/>
      ${[0, 1, 2].map((r) => `<rect x="32" y="${52 + r * 46}" width="136" height="36" fill="#4e342e"/>
        ${[0, 1, 2, 3, 4, 5, 6].map((i) => `<rect x="${36 + i * 19}" y="${54 + r * 46}" width="14" height="32" rx="2" fill="${['#ef5350', '#42a5f5', '#66bb6a', '#ffca28', '#ab47bc', '#26c6da', '#ff7043'][(i + r) % 7]}"/>`).join('')}`).join('')}`,
  },
  {
    key: 'desk',
    label: 'โต๊ะทำงาน',
    category: 'furniture',
    w: 2,
    h: 1,
    solid: true,
    svg: `${shadow(100, 94, 74)}
      <rect x="14" y="42" width="172" height="16" rx="4" fill="#a1887f"/>
      <rect x="20" y="58" width="60" height="34" rx="3" fill="#8d6e63"/>
      <rect x="26" y="64" width="48" height="6" rx="2" fill="#6d4c41"/>
      <rect x="26" y="76" width="48" height="6" rx="2" fill="#6d4c41"/>
      <rect x="168" y="58" width="12" height="34" fill="#6d4c41"/>
      <rect x="104" y="18" width="52" height="26" rx="3" fill="#37474f"/>
      <rect x="108" y="22" width="44" height="18" fill="#4fc3f7" opacity="0.8"/>`,
  },
  {
    key: 'dining_set',
    label: 'ชุดโต๊ะกินข้าว',
    category: 'furniture',
    w: 2,
    h: 2,
    solid: true,
    svg: `${shadow(100, 188, 82)}
      <ellipse cx="100" cy="112" rx="66" ry="34" fill="#a1887f"/>
      <ellipse cx="100" cy="106" rx="60" ry="28" fill="#bcaaa4"/>
      <rect x="92" y="130" width="16" height="52" fill="#6d4c41"/>
      <ellipse cx="100" cy="182" rx="30" ry="9" fill="#5d4037"/>
      <ellipse cx="100" cy="102" rx="22" ry="10" fill="#eceff1"/>
      ${[[26, 120], [174, 120]].map(([x, y]) => `<rect x="${(x as number) - 14}" y="${y}" width="28" height="10" rx="3" fill="#8d6e63"/>
        <rect x="${(x as number) - 14}" y="${(y as number) - 26}" width="28" height="8" rx="3" fill="#a1887f"/>
        <rect x="${(x as number) - 12}" y="${(y as number) - 26}" width="6" height="30" fill="#6d4c41"/>`).join('')}`,
  },
  {
    key: 'kitchen_counter',
    label: 'เคาน์เตอร์ครัว',
    category: 'furniture',
    w: 2,
    h: 1,
    solid: true,
    svg: `${shadow(100, 94, 78)}
      <rect x="12" y="40" width="176" height="52" rx="4" fill="#cfd8dc"/>
      <rect x="12" y="40" width="176" height="12" rx="4" fill="#eceff1"/>
      <rect x="24" y="58" width="70" height="30" rx="3" fill="#b0bec5"/>
      <rect x="106" y="58" width="70" height="30" rx="3" fill="#b0bec5"/>
      <rect x="46" y="70" width="26" height="5" rx="2" fill="#78909c"/>
      <rect x="128" y="70" width="26" height="5" rx="2" fill="#78909c"/>`,
  },
  {
    key: 'stove',
    label: 'เตาแก๊ส',
    category: 'furniture',
    w: 1,
    h: 1,
    solid: true,
    svg: `${shadow(50, 92, 28)}
      <rect x="18" y="56" width="64" height="34" rx="4" fill="#455a64"/>
      <rect x="18" y="56" width="64" height="10" rx="4" fill="#607d8b"/>
      <circle cx="36" cy="76" r="9" fill="#263238"/><circle cx="36" cy="76" r="4" fill="#ff7043"/>
      <circle cx="64" cy="76" r="9" fill="#263238"/>
      <rect x="24" y="46" width="52" height="10" rx="4" fill="#37474f"/>`,
  },
  {
    key: 'fridge',
    label: 'ตู้เย็น',
    category: 'furniture',
    w: 1,
    h: 2,
    solid: true,
    svg: `${shadow(50, 190, 30)}
      <rect x="20" y="44" width="60" height="144" rx="7" fill="#eceff1"/>
      <rect x="20" y="44" width="60" height="52" rx="7" fill="#e0e0e0"/>
      <rect x="70" y="60" width="5" height="24" rx="2" fill="#90a4ae"/>
      <rect x="70" y="110" width="5" height="30" rx="2" fill="#90a4ae"/>
      <rect x="26" y="52" width="18" height="10" rx="3" fill="#4fc3f7" opacity="0.7"/>`,
  },
  {
    key: 'sink',
    label: 'อ่างล้าง',
    category: 'furniture',
    w: 1,
    h: 1,
    solid: true,
    svg: `${shadow(50, 92, 28)}
      <rect x="18" y="58" width="64" height="32" rx="4" fill="#cfd8dc"/>
      <rect x="24" y="62" width="52" height="18" rx="4" fill="#90a4ae"/>
      <ellipse cx="50" cy="71" rx="14" ry="6" fill="#607d8b"/>
      <path d="M50 58 v-12 h14" stroke="#b0bec5" stroke-width="5" fill="none"/>`,
  },
  {
    key: 'tv',
    label: 'ทีวี',
    category: 'furniture',
    w: 2,
    h: 1,
    solid: true,
    svg: `${shadow(100, 94, 62)}
      <rect x="30" y="26" width="140" height="52" rx="5" fill="#263238"/>
      <rect x="36" y="32" width="128" height="40" rx="3" fill="#0288d1" opacity="0.7"/>
      <rect x="86" y="78" width="28" height="8" fill="#455a64"/>
      <rect x="62" y="86" width="76" height="7" rx="3" fill="#37474f"/>`,
  },
  {
    key: 'floor_lamp',
    label: 'โคมไฟตั้งพื้น',
    category: 'furniture',
    w: 1,
    h: 2,
    solid: false,
    svg: `${shadow(50, 190, 22)}
      <rect x="46" y="70" width="8" height="118" fill="#607d8b"/>
      <ellipse cx="50" cy="188" rx="22" ry="7" fill="#455a64"/>
      <path d="M28 68 h44 l-8-34 h-28 z" fill="#fff59d"/>
      <ellipse cx="50" cy="70" rx="22" ry="6" fill="#fff9c4"/>
      <ellipse cx="50" cy="84" rx="30" ry="12" fill="#fff59d" opacity="0.22"/>`,
  },
  {
    key: 'side_table',
    label: 'โต๊ะข้างเตียง',
    category: 'furniture',
    w: 1,
    h: 1,
    solid: true,
    svg: `${shadow(50, 92, 24)}
      <rect x="20" y="52" width="60" height="12" rx="3" fill="#a1887f"/>
      <rect x="24" y="64" width="52" height="26" rx="3" fill="#8d6e63"/>
      <rect x="32" y="70" width="36" height="6" rx="2" fill="#6d4c41"/>
      <rect x="38" y="38" width="24" height="14" rx="3" fill="#fff59d"/>`,
  },
  {
    key: 'cushion',
    label: 'เบาะรองนั่ง',
    category: 'furniture',
    w: 1,
    h: 1,
    solid: false,
    svg: `${shadow(50, 90, 26)}
      <rect x="20" y="60" width="60" height="28" rx="10" fill="#ec407a"/>
      <rect x="26" y="64" width="48" height="12" rx="6" fill="#f48fb1"/>
      <circle cx="50" cy="74" r="4" fill="#ad1457"/>`,
  },
  {
    key: 'low_table',
    label: 'โต๊ะญี่ปุ่นเตี้ย',
    category: 'furniture',
    w: 2,
    h: 1,
    solid: false,
    svg: `${shadow(100, 94, 70)}
      <rect x="18" y="56" width="164" height="14" rx="6" fill="#c69c6d"/>
      <rect x="18" y="56" width="164" height="5" rx="3" fill="#d7b899"/>
      <rect x="30" y="70" width="10" height="20" rx="3" fill="#8d6e63"/>
      <rect x="160" y="70" width="10" height="20" rx="3" fill="#8d6e63"/>`,
  },
  {
    key: 'picnic_table',
    label: 'โต๊ะปิกนิก',
    category: 'furniture',
    w: 2,
    h: 2,
    solid: true,
    svg: `${shadow(100, 188, 84)}
      <rect x="24" y="86" width="152" height="16" rx="4" fill="#a1887f"/>
      <rect x="14" y="126" width="172" height="12" rx="4" fill="#8d6e63"/>
      <rect x="14" y="60" width="172" height="12" rx="4" fill="#8d6e63"/>
      <path d="M46 102 l-14 78 M154 102 l14 78" stroke="#6d4c41" stroke-width="10"/>
      <ellipse cx="100" cy="80" rx="18" ry="7" fill="#ef5350"/>`,
  },
  {
    key: 'swing_bench',
    label: 'ม้านั่งชิงช้า',
    category: 'furniture',
    w: 2,
    h: 2,
    solid: true,
    svg: `${shadow(100, 188, 76)}
      <path d="M20 188 l24-150 M180 188 l-24-150" stroke="#8d6e63" stroke-width="10"/>
      <rect x="34" y="34" width="132" height="10" rx="4" fill="#6d4c41"/>
      <path d="M60 44 v56 M140 44 v56" stroke="#a1887f" stroke-width="4"/>
      <rect x="46" y="100" width="108" height="14" rx="5" fill="#ef6c00"/>
      <rect x="46" y="74" width="108" height="10" rx="4" fill="#f57c00"/>`,
  },
  {
    key: 'deck_chair',
    label: 'เก้าอี้ชายหาด',
    category: 'furniture',
    w: 2,
    h: 1,
    solid: false,
    svg: `${shadow(100, 94, 66)}
      <path d="M30 88 l40-58 h20 l-30 58 z" fill="#26c6da"/>
      <rect x="60" y="72" width="110" height="14" rx="5" fill="#4dd0e1"/>
      <path d="M60 86 l-12 8 M164 86 l12 8" stroke="#8d6e63" stroke-width="6"/>
      <rect x="70" y="30" width="22" height="44" rx="4" fill="#00acc1" opacity="0.7"/>`,
  },
  {
    key: 'cabinet',
    label: 'ตู้ลิ้นชัก',
    category: 'furniture',
    w: 1,
    h: 1,
    solid: true,
    svg: `${shadow(50, 92, 28)}
      <rect x="18" y="46" width="64" height="44" rx="4" fill="#8d6e63"/>
      ${[0, 1, 2].map((i) => `<rect x="24" y="${50 + i * 14}" width="52" height="11" rx="2" fill="#a1887f"/>
        <rect x="44" y="${54 + i * 14}" width="12" height="3" rx="1.5" fill="#5d4037"/>`).join('')}`,
  },
  {
    key: 'mirror_stand',
    label: 'กระจกยืน',
    category: 'furniture',
    w: 1,
    h: 2,
    solid: false,
    svg: `${shadow(50, 190, 26)}
      <rect x="20" y="40" width="60" height="130" rx="28" fill="#8d6e63"/>
      <rect x="27" y="48" width="46" height="114" rx="23" fill="#b3e5fc" opacity="0.85"/>
      <path d="M34 140 l30-70" stroke="#fff" stroke-width="6" opacity="0.5"/>
      <rect x="34" y="170" width="32" height="18" rx="5" fill="#6d4c41"/>`,
  },
  {
    key: 'fan_stand',
    label: 'พัดลมตั้งพื้น',
    category: 'furniture',
    w: 1,
    h: 2,
    solid: false,
    svg: `${shadow(50, 190, 26)}
      <rect x="46" y="96" width="8" height="86" fill="#cfd8dc"/>
      <ellipse cx="50" cy="184" rx="24" ry="8" fill="#b0bec5"/>
      <circle cx="50" cy="66" r="32" fill="#eceff1" opacity="0.9"/>
      <circle cx="50" cy="66" r="26" fill="none" stroke="#90a4ae" stroke-width="3"/>
      ${[0, 1, 2].map((i) => {
        const a = (i * 2 * Math.PI) / 3
        return `<ellipse cx="${(50 + 13 * Math.cos(a)).toFixed(1)}" cy="${(66 + 13 * Math.sin(a)).toFixed(1)}" rx="12" ry="7" fill="#b0bec5" transform="rotate(${((i * 120) % 360).toFixed(0)} 50 66)"/>`
      }).join('')}
      <circle cx="50" cy="66" r="6" fill="#607d8b"/>`,
  },
  {
    key: 'coat_rack',
    label: 'ที่แขวนเสื้อ',
    category: 'furniture',
    w: 1,
    h: 2,
    solid: false,
    svg: `${shadow(50, 190, 24)}
      <rect x="46" y="40" width="8" height="142" fill="#6d4c41"/>
      <path d="M50 46 l-20 10 M50 46 l20 10 M50 62 l-16 8 M50 62 l16 8" stroke="#8d6e63" stroke-width="5" stroke-linecap="round"/>
      <path d="M28 58 q-10 26 4 34 h18 q-12-16 -4-34 z" fill="#ef5350"/>
      <ellipse cx="50" cy="182" rx="22" ry="7" fill="#5d4037"/>`,
  },
]

// ════════════════════════════════════════════════════════════════════
//  5. ต้นไม้ & ธรรมชาติ
// ════════════════════════════════════════════════════════════════════

/** ต้นไม้พุ่มกลม 2×3 ช่อง — เปลี่ยนสีใบ/ลำต้นได้ */
function roundTree(trunk: string, leaves: [string, string, string, string], fruit?: string): string {
  return `${shadow(100, 288, 48)}
    <rect x="88" y="170" width="26" height="120" rx="6" fill="${trunk}"/>
    <path d="M88 216 q-24-14 -32-36 q22 12 32 22 z" fill="${trunk}" opacity="0.8"/>
    <circle cx="100" cy="120" r="72" fill="${leaves[0]}"/>
    <circle cx="58" cy="150" r="46" fill="${leaves[1]}"/>
    <circle cx="146" cy="148" r="44" fill="${leaves[2]}"/>
    <circle cx="100" cy="82" r="44" fill="${leaves[3]}"/>
    ${fruit ? [[70, 110], [128, 96], [104, 152], [148, 132]].map(([x, y]) => `<circle cx="${x}" cy="${y}" r="8" fill="${fruit}"/>`).join('') : ''}`
}

/** ต้นไม้ทรงกรวย (สน) */
function coneTree(trunk: string, leaf: string, leafDark: string): string {
  return `${shadow(100, 288, 40)}
    <rect x="90" y="230" width="22" height="60" rx="5" fill="${trunk}"/>
    <path d="M100 20 l58 100 h-116 z" fill="${leaf}"/>
    <path d="M100 76 l66 108 h-132 z" fill="${leafDark}"/>
    <path d="M100 132 l74 106 h-148 z" fill="${leaf}"/>`
}

/** กอดอกไม้ 2×1 ช่อง */
function flowerPatch(petal: string, center: string, leaf = '#43a047'): string {
  return `${[24, 62, 100, 138, 172].map((x, i) => {
    const y = 54 + (i % 2) * 10
    return `<rect x="${x - 2}" y="${y}" width="4" height="${34 - (i % 2) * 8}" fill="${leaf}"/>
      ${[0, 1, 2, 3, 4].map((k) => {
        const a = (k * 2 * Math.PI) / 5
        return `<circle cx="${(x + 9 * Math.cos(a)).toFixed(1)}" cy="${(y + 9 * Math.sin(a)).toFixed(1)}" r="7" fill="${petal}"/>`
      }).join('')}
      <circle cx="${x}" cy="${y}" r="5" fill="${center}"/>`
  }).join('')}`
}

const NATURE_ITEMS: DecorDef[] = [
  {
    key: 'palm',
    label: 'ต้นมะพร้าว',
    category: 'nature',
    w: 2,
    h: 3,
    solid: true,
    svg: `${shadow(100, 288, 46)}
      <path d="M92 288 q-8-120 12-190 l14 4 q-18 70 -8 186 z" fill="#8d6e63"/>
      <path d="M110 100 q-58-34 -92-10 q42-6 88 26 z" fill="#2e7d32"/>
      <path d="M110 100 q58-34 92-10 q-42-6 -88 26 z" fill="#388e3c"/>
      <path d="M110 96 q-24-58 -66-70 q28 32 52 84 z" fill="#43a047"/>
      <path d="M110 96 q24-58 66-70 q-28 32 -52 84 z" fill="#2e7d32"/>
      <circle cx="102" cy="112" r="10" fill="#795548"/><circle cx="120" cy="118" r="9" fill="#6d4c41"/>`,
  },
  { key: 'tree', label: 'ต้นไม้ใหญ่', category: 'nature', w: 2, h: 3, solid: true, svg: roundTree('#6d4c41', ['#2e7d32', '#388e3c', '#43a047', '#4caf50']) },
  { key: 'tree_maple', label: 'ต้นเมเปิลแดง', category: 'nature', w: 2, h: 3, solid: true, svg: roundTree('#5d4037', ['#c62828', '#d32f2f', '#e53935', '#ef5350']) },
  { key: 'tree_sakura', label: 'ต้นซากุระ', category: 'nature', w: 2, h: 3, solid: true, svg: roundTree('#6d4c41', ['#f06292', '#f48fb1', '#f8bbd0', '#fce4ec']) },
  { key: 'tree_autumn', label: 'ต้นไม้ใบเหลือง', category: 'nature', w: 2, h: 3, solid: true, svg: roundTree('#5d4037', ['#ef6c00', '#f57c00', '#ffa726', '#ffb74d']) },
  { key: 'tree_mango', label: 'ต้นมะม่วง', category: 'nature', w: 2, h: 3, solid: true, svg: roundTree('#6d4c41', ['#1b5e20', '#2e7d32', '#388e3c', '#43a047'], '#fdd835') },
  { key: 'tree_apple', label: 'ต้นแอปเปิล', category: 'nature', w: 2, h: 3, solid: true, svg: roundTree('#795548', ['#2e7d32', '#43a047', '#4caf50', '#66bb6a'], '#e53935') },
  { key: 'tree_pine', label: 'ต้นสน', category: 'nature', w: 2, h: 3, solid: true, svg: coneTree('#5d4037', '#2e7d32', '#1b5e20') },
  { key: 'tree_pine_snow', label: 'ต้นสนหิมะ', category: 'nature', w: 2, h: 3, solid: true, svg: coneTree('#4e342e', '#e8f5e9', '#c8e6c9') },
  {
    key: 'tree_willow',
    label: 'ต้นหลิว',
    category: 'nature',
    w: 2,
    h: 3,
    solid: true,
    svg: `${shadow(100, 288, 44)}
      <rect x="90" y="180" width="22" height="110" rx="5" fill="#6d4c41"/>
      <circle cx="100" cy="110" r="66" fill="#7cb342"/>
      ${[40, 62, 84, 116, 138, 160].map((x, i) => `<path d="M${x} 130 q${i % 2 ? 8 : -8} 44 ${i % 2 ? 2 : -2} 66" stroke="#8bc34a" stroke-width="6" fill="none" stroke-linecap="round"/>`).join('')}`,
  },
  {
    key: 'tree_banana',
    label: 'ต้นกล้วย',
    category: 'nature',
    w: 2,
    h: 3,
    solid: true,
    svg: `${shadow(100, 288, 42)}
      <rect x="90" y="150" width="22" height="140" rx="8" fill="#7cb342"/>
      ${[[-1, 30], [1, 40], [-1, 70], [1, 80]].map(([s, y]) => `<path d="M100 ${y + 60} q${70 * (s as number)} -30 ${86 * (s as number)} 26 q-${46 * (s as number)} -6 -${86 * (s as number)} -26 z" fill="${(s as number) > 0 ? '#388e3c' : '#43a047'}"/>`).join('')}
      ${[0, 1, 2].map((i) => `<path d="M${94 + i * 6} 176 q14 12 4 26" stroke="#fdd835" stroke-width="8" fill="none" stroke-linecap="round"/>`).join('')}`,
  },
  {
    key: 'tree_dead',
    label: 'ต้นไม้แห้ง',
    category: 'nature',
    w: 2,
    h: 3,
    solid: true,
    svg: `${shadow(100, 288, 38)}
      <path d="M92 288 q-4-130 6-180 l16 2 q-12 54 -6 178 z" fill="#6d4c41"/>
      <path d="M104 160 q-40-20 -52-52 q30 22 52 34 z" fill="#5d4037"/>
      <path d="M108 130 q40-24 50-58 q-26 26 -50 44 z" fill="#5d4037"/>
      <path d="M100 96 q-16-40 -8-70 q14 34 14 66 z" fill="#4e342e"/>`,
  },
  {
    key: 'topiary',
    label: 'ต้นไม้ดัดกลม',
    category: 'nature',
    w: 1,
    h: 2,
    solid: true,
    svg: `${shadow(50, 190, 28)}
      <path d="M36 190 h28 l-4-32 h-20 z" fill="#bf360c"/>
      <rect x="46" y="120" width="8" height="42" fill="#6d4c41"/>
      <circle cx="50" cy="98" r="26" fill="#2e7d32"/>
      <circle cx="50" cy="56" r="20" fill="#43a047"/>
      <circle cx="42" cy="92" r="6" fill="#66bb6a" opacity="0.7"/>`,
  },
  {
    key: 'bush',
    label: 'พุ่มไม้',
    category: 'nature',
    w: 1,
    h: 1,
    solid: true,
    svg: `${shadow(50, 92, 28)}
      <circle cx="34" cy="70" r="20" fill="#388e3c"/>
      <circle cx="66" cy="70" r="19" fill="#2e7d32"/>
      <circle cx="50" cy="56" r="22" fill="#43a047"/>
      <circle cx="42" cy="60" r="5" fill="#81c784" opacity="0.7"/>`,
  },
  {
    key: 'bush_flower',
    label: 'พุ่มมีดอก',
    category: 'nature',
    w: 1,
    h: 1,
    solid: true,
    svg: `${shadow(50, 92, 28)}
      <circle cx="34" cy="70" r="20" fill="#2e7d32"/>
      <circle cx="66" cy="70" r="19" fill="#388e3c"/>
      <circle cx="50" cy="56" r="22" fill="#43a047"/>
      ${[[34, 58], [62, 52], [48, 74], [70, 70]].map(([x, y]) => `<circle cx="${x}" cy="${y}" r="5" fill="#f06292"/>`).join('')}`,
  },
  {
    key: 'hedge',
    label: 'พุ่มรั้วเขียว',
    category: 'nature',
    w: 2,
    h: 1,
    solid: true,
    svg: `${shadow(100, 94, 78)}
      <rect x="8" y="42" width="184" height="50" rx="12" fill="#2e7d32"/>
      ${[26, 62, 100, 138, 174].map((x, i) => `<circle cx="${x}" cy="${46 + (i % 2) * 4}" r="20" fill="${i % 2 ? '#388e3c' : '#43a047'}"/>`).join('')}`,
  },
  {
    key: 'flower_bed',
    label: 'แปลงดอกไม้',
    category: 'nature',
    w: 2,
    h: 1,
    solid: false,
    svg: `<rect x="10" y="46" width="180" height="44" rx="8" fill="#5d4037"/>
      <rect x="16" y="52" width="168" height="32" rx="6" fill="#6d4c41"/>
      ${[30, 62, 94, 126, 158].map((x, i) => {
        const c = ['#e91e63', '#ffeb3b', '#ff9800', '#f06292', '#ba68c8'][i]
        return `<circle cx="${x}" cy="${62 + (i % 2) * 8}" r="9" fill="${c}"/>
          <circle cx="${x}" cy="${62 + (i % 2) * 8}" r="3.5" fill="#fff59d"/>
          <rect x="${x - 1.5}" y="${66 + (i % 2) * 8}" width="3" height="14" fill="#43a047"/>`
      }).join('')}`,
  },
  { key: 'flowers_pink', label: 'ดอกไม้ชมพู', category: 'nature', w: 2, h: 1, solid: false, svg: flowerPatch('#f06292', '#fff59d') },
  { key: 'flowers_yellow', label: 'ดอกไม้เหลือง', category: 'nature', w: 2, h: 1, solid: false, svg: flowerPatch('#fdd835', '#f57f17') },
  { key: 'flowers_purple', label: 'ดอกไม้ม่วง', category: 'nature', w: 2, h: 1, solid: false, svg: flowerPatch('#ab47bc', '#fff59d') },
  { key: 'flowers_white', label: 'ดอกไม้ขาว', category: 'nature', w: 2, h: 1, solid: false, svg: flowerPatch('#fafafa', '#ffca28') },
  {
    key: 'sunflower',
    label: 'ทานตะวัน',
    category: 'nature',
    w: 1,
    h: 2,
    solid: false,
    svg: `<rect x="46" y="80" width="8" height="110" fill="#43a047"/>
      <path d="M50 130 q-26-6 -30-24 q22 4 30 16 z" fill="#66bb6a"/>
      <path d="M52 110 q26-6 30-24 q-22 4 -30 16 z" fill="#4caf50"/>
      ${[0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11].map((i) => {
        const a = (i * Math.PI) / 6
        return `<ellipse cx="${(50 + 26 * Math.cos(a)).toFixed(1)}" cy="${(64 + 26 * Math.sin(a)).toFixed(1)}" rx="12" ry="7" fill="#fdd835" transform="rotate(${i * 30} ${(50 + 26 * Math.cos(a)).toFixed(1)} ${(64 + 26 * Math.sin(a)).toFixed(1)})"/>`
      }).join('')}
      <circle cx="50" cy="64" r="18" fill="#6d4c41"/>
      <circle cx="50" cy="64" r="12" fill="#8d6e63"/>`,
  },
  {
    key: 'grass',
    label: 'กอหญ้า',
    category: 'nature',
    w: 1,
    h: 1,
    solid: false,
    svg: `<path d="M24 90 q4-26 -2-38 q12 12 12 38 z" fill="#66bb6a"/>
      <path d="M40 90 q2-32 -4-46 q14 16 14 46 z" fill="#4caf50"/>
      <path d="M58 90 q6-28 2-40 q10 14 10 40 z" fill="#66bb6a"/>
      <path d="M74 90 q2-22 -4-30 q12 10 12 30 z" fill="#81c784"/>`,
  },
  {
    key: 'fern',
    label: 'เฟิร์น',
    category: 'nature',
    w: 1,
    h: 1,
    solid: false,
    svg: `${[[-1, 0], [1, 0], [-1, -14], [1, -14]].map(([s, dy]) => `<path d="M50 90 q${34 * (s as number)} ${-20 + (dy as number)} ${30 * (s as number)} ${-42 + (dy as number)} q-${16 * (s as number)} 14 -${30 * (s as number)} ${42 - (dy as number)} z" fill="${(s as number) > 0 ? '#388e3c' : '#43a047'}"/>`).join('')}
      <path d="M50 90 q4-30 0-46 q6 18 4 46 z" fill="#2e7d32"/>`,
  },
  {
    key: 'cactus',
    label: 'ต้นกระบองเพชร',
    category: 'nature',
    w: 1,
    h: 2,
    solid: true,
    svg: `${shadow(50, 190, 26)}
      <rect x="38" y="70" width="24" height="120" rx="12" fill="#388e3c"/>
      <path d="M38 120 q-20 0 -20-20 v-14 q0-8 8-8 q8 0 8 8 v14 q0 6 4 6 z" fill="#43a047"/>
      <path d="M62 106 q20 0 20-20 v-10 q0-8 8-8 q8 0 8 8 v10 q0 26 -36 26 z" fill="#2e7d32"/>
      <circle cx="50" cy="64" r="7" fill="#f06292"/>`,
  },
  {
    key: 'rock',
    label: 'ก้อนหิน',
    category: 'nature',
    w: 1,
    h: 1,
    solid: true,
    svg: `${shadow(50, 90, 26)}
      <path d="M20 88 q-4-26 16-34 q22-10 34 4 q14 14 8 30 z" fill="#78909c"/>
      <path d="M30 62 q12-12 26-6 q-14 0 -20 10 z" fill="#b0bec5"/>
      <path d="M20 88 q22 4 58 0 z" fill="#546e7a"/>`,
  },
  {
    key: 'rock_pile',
    label: 'กองหิน',
    category: 'nature',
    w: 2,
    h: 1,
    solid: true,
    svg: `${shadow(100, 94, 70)}
      <path d="M14 92 q-6-28 20-36 q26-10 40 6 q16 18 8 30 z" fill="#78909c"/>
      <path d="M96 92 q-4-22 18-28 q22-8 34 6 q12 14 6 22 z" fill="#607d8b"/>
      <path d="M60 62 q14-14 30-6 q-16 0 -24 10 z" fill="#b0bec5"/>`,
  },
  {
    key: 'boulder',
    label: 'หินก้อนใหญ่',
    category: 'nature',
    w: 2,
    h: 2,
    solid: true,
    svg: `${shadow(100, 188, 76)}
      <path d="M20 188 q-10-70 34-104 q46-36 84-2 q42 38 42 106 z" fill="#607d8b"/>
      <path d="M46 106 q30-34 62-16 q-36-2 -50 24 z" fill="#90a4ae"/>
      <path d="M20 188 q80 10 160 0 z" fill="#455a64"/>
      <circle cx="150" cy="140" r="10" fill="#78909c"/>`,
  },
  {
    key: 'log',
    label: 'ท่อนไม้',
    category: 'nature',
    w: 2,
    h: 1,
    solid: true,
    svg: `${shadow(100, 94, 74)}
      <rect x="12" y="52" width="176" height="38" rx="19" fill="#8d6e63"/>
      <ellipse cx="24" cy="71" rx="12" ry="19" fill="#a1887f"/>
      <ellipse cx="24" cy="71" rx="7" ry="11" fill="#795548"/>
      <path d="M50 60 h110 M60 82 h100" stroke="#6d4c41" stroke-width="3"/>`,
  },
  {
    key: 'stump',
    label: 'ตอไม้',
    category: 'nature',
    w: 1,
    h: 1,
    solid: true,
    svg: `${shadow(50, 92, 26)}
      <path d="M28 58 h44 l-4 32 h-36 z" fill="#795548"/>
      <ellipse cx="50" cy="58" rx="22" ry="8" fill="#a1887f"/>
      <ellipse cx="50" cy="58" rx="14" ry="5" fill="#8d6e63"/>
      <ellipse cx="50" cy="58" rx="6" ry="2.5" fill="#6d4c41"/>`,
  },
  {
    key: 'mushrooms',
    label: 'กลุ่มเห็ด',
    category: 'nature',
    w: 1,
    h: 1,
    solid: false,
    svg: `${shadow(50, 90, 24)}
      ${[[32, 76, 14, '#ef5350'], [58, 72, 17, '#e53935'], [72, 82, 10, '#ff8a65']].map(([x, y, r, c]) => `<rect x="${(x as number) - 4}" y="${y}" width="8" height="${90 - (y as number)}" rx="3" fill="#efebe9"/>
        <path d="M${(x as number) - (r as number)} ${y} a${r} ${(r as number) * 0.8} 0 0 1 ${(r as number) * 2} 0 z" fill="${c}"/>
        <circle cx="${x}" cy="${(y as number) - 6}" r="3" fill="#fff" opacity="0.8"/>`).join('')}`,
  },
  {
    key: 'bamboo',
    label: 'กอไผ่',
    category: 'nature',
    w: 1,
    h: 3,
    solid: true,
    svg: `${shadow(50, 288, 26)}
      ${[34, 50, 66].map((x, i) => `<rect x="${x}" y="${40 + i * 18}" width="11" height="${248 - i * 18}" rx="4" fill="${['#7cb342', '#8bc34a', '#689f38'][i]}"/>
        ${[0, 1, 2, 3].map((k) => `<rect x="${x}" y="${90 + i * 18 + k * 52}" width="11" height="4" fill="#558b2f"/>`).join('')}`).join('')}
      <path d="M40 60 q-26-14 -34 2 q22 4 34 6 z" fill="#7cb342"/>
      <path d="M72 84 q26-14 34 2 q-22 4 -34 6 z" fill="#8bc34a"/>`,
  },
  {
    key: 'coconut',
    label: 'กองมะพร้าว',
    category: 'nature',
    w: 1,
    h: 1,
    solid: false,
    svg: `${shadow(50, 90, 24)}
      <circle cx="36" cy="76" r="14" fill="#795548"/><circle cx="64" cy="76" r="14" fill="#6d4c41"/>
      <circle cx="50" cy="58" r="14" fill="#8d6e63"/>
      <circle cx="46" cy="54" r="3" fill="#5d4037"/><circle cx="54" cy="56" r="3" fill="#5d4037"/>`,
  },
  {
    key: 'mangrove',
    label: 'ต้นโกงกาง',
    category: 'nature',
    w: 2,
    h: 2,
    solid: true,
    svg: `${shadow(100, 188, 52)}
      <path d="M88 188 q-26-16 -34-40 M112 188 q26-16 34-40 M100 188 v-70" stroke="#5d4037" stroke-width="9" fill="none" stroke-linecap="round"/>
      <rect x="90" y="86" width="20" height="72" fill="#6d4c41"/>
      <circle cx="100" cy="74" r="46" fill="#2e7d32"/>
      <circle cx="62" cy="94" r="30" fill="#388e3c"/>
      <circle cx="140" cy="92" r="28" fill="#43a047"/>`,
  },
  {
    key: 'pumpkin',
    label: 'ฟักทอง',
    category: 'nature',
    w: 1,
    h: 1,
    solid: true,
    svg: `${shadow(50, 92, 28)}
      <ellipse cx="50" cy="72" rx="30" ry="22" fill="#fb8c00"/>
      <path d="M50 50 v44 M34 54 q-6 18 0 36 M66 54 q6 18 0 36" stroke="#ef6c00" stroke-width="3" fill="none"/>
      <rect x="46" y="42" width="8" height="12" rx="3" fill="#558b2f"/>
      <path d="M54 46 q14-10 18 0" stroke="#7cb342" stroke-width="3" fill="none"/>`,
  },
  {
    key: 'sugarcane',
    label: 'กออ้อย',
    category: 'nature',
    w: 1,
    h: 3,
    solid: false,
    svg: `${[32, 48, 64].map((x, i) => `<rect x="${x}" y="${30 + i * 14}" width="9" height="${258 - i * 14}" rx="4" fill="${['#9ccc65', '#8bc34a', '#7cb342'][i]}"/>
      ${[0, 1, 2, 3, 4].map((k) => `<rect x="${x}" y="${70 + i * 14 + k * 44}" width="9" height="3" fill="#689f38"/>`).join('')}
      <path d="M${x + 4} ${40 + i * 14} q${i % 2 ? 30 : -30} -16 ${i % 2 ? 36 : -36} 6 q-${i % 2 ? 24 : -24} 0 -${i % 2 ? 36 : -36} 12 z" fill="#aed581"/>`).join('')}`,
  },
  {
    key: 'pineapple_plant',
    label: 'ต้นสับปะรด',
    category: 'nature',
    w: 1,
    h: 1,
    solid: false,
    svg: `${shadow(50, 92, 26)}
      ${[-30, -14, 0, 14, 30].map((a) => `<path d="M50 76 q${a} -22 ${a * 1.4} -44" stroke="#43a047" stroke-width="7" fill="none" stroke-linecap="round"/>`).join('')}
      <ellipse cx="50" cy="80" rx="17" ry="13" fill="#fdd835"/>
      <path d="M36 76 l28 8 M36 84 l28-8" stroke="#f9a825" stroke-width="2"/>`,
  },
  {
    key: 'rice_patch',
    label: 'แปลงข้าว',
    category: 'nature',
    w: 2,
    h: 1,
    solid: false,
    svg: `<rect x="6" y="52" width="188" height="40" rx="6" fill="#8d6e63" opacity="0.55"/>
      ${[20, 46, 72, 98, 124, 150, 176].map((x, i) => `<path d="M${x} 88 q-4-26 -10-34 q12 6 14 34 z" fill="#c0ca33"/>
        <path d="M${x + 6} 88 q4-30 12-38 q-6 12 -6 38 z" fill="#9e9d24"/>
        ${i % 2 ? `<ellipse cx="${x + 4}" cy="${50}" rx="4" ry="8" fill="#d4e157"/>` : ''}`).join('')}`,
  },
]

// ════════════════════════════════════════════════════════════════════
//  6. ของประดับ
// ════════════════════════════════════════════════════════════════════

const DECO_ITEMS: DecorDef[] = [
  {
    key: 'mailbox',
    label: 'ตู้จดหมาย',
    category: 'deco',
    w: 1,
    h: 1,
    solid: true,
    svg: `${shadow(50, 92, 22)}
      <rect x="44" y="60" width="12" height="32" rx="3" fill="#6d4c41"/>
      <path d="M22 36 h56 v26 h-56 z" fill="#c62828"/>
      <path d="M22 36 q28-22 56 0 z" fill="#e53935"/>
      <rect x="30" y="46" width="26" height="4" rx="2" fill="#ffcdd2"/>
      <rect x="76" y="30" width="5" height="18" rx="2" fill="#fdd835"/>
      <rect x="79" y="30" width="12" height="9" fill="#fdd835"/>`,
  },
  {
    key: 'sign',
    label: 'ป้ายฟาร์ม',
    category: 'deco',
    w: 2,
    h: 1,
    solid: true,
    svg: `${shadow(100, 94, 60)}
      <rect x="30" y="60" width="10" height="34" fill="#6d4c41"/>
      <rect x="160" y="60" width="10" height="34" fill="#6d4c41"/>
      <rect x="18" y="22" width="164" height="42" rx="6" fill="#8d6e63"/>
      <rect x="26" y="28" width="148" height="30" rx="4" fill="#efebe9"/>
      <text x="100" y="49" font-size="20" text-anchor="middle" fill="#5d4037" font-family="sans-serif">🦀 ฟาร์มปู</text>`,
  },
  {
    key: 'signpost_arrow',
    label: 'ป้ายลูกศรบอกทาง',
    category: 'deco',
    w: 1,
    h: 2,
    solid: true,
    svg: `${shadow(50, 190, 22)}
      <rect x="44" y="50" width="10" height="140" fill="#6d4c41"/>
      ${[[60, '#8d6e63', 1], [88, '#a1887f', -1], [116, '#795548', 1]].map(([y, c, dir]) => `<path d="M${(dir as number) > 0 ? 50 : 50} ${y} h${(dir as number) * 40} l8 10 l-8 10 h-${(dir as number) * 40} z" fill="${c}" transform="${(dir as number) > 0 ? '' : 'scale(-1,1) translate(-100,0)'}"/>`).join('')}`,
  },
  {
    key: 'lantern',
    label: 'โคมไฟ',
    category: 'deco',
    w: 1,
    h: 2,
    solid: true,
    svg: `${shadow(50, 190, 22)}
      <rect x="45" y="70" width="10" height="120" fill="#455a64"/>
      <rect x="34" y="180" width="32" height="10" rx="3" fill="#37474f"/>
      <path d="M32 40 h36 l6 30 h-48 z" fill="#ffe082"/>
      <rect x="26" y="34" width="48" height="8" rx="3" fill="#37474f"/>
      <circle cx="50" cy="56" r="10" fill="#fff9c4" opacity="0.9"/>`,
  },
  {
    key: 'lamp_post',
    label: 'เสาไฟ',
    category: 'deco',
    w: 1,
    h: 3,
    solid: true,
    svg: `${shadow(50, 288, 22)}
      <rect x="44" y="60" width="12" height="228" fill="#455a64"/>
      <rect x="30" y="278" width="40" height="12" rx="4" fill="#37474f"/>
      <path d="M30 56 h40 l-6-26 h-28 z" fill="#546e7a"/>
      <ellipse cx="50" cy="56" rx="20" ry="7" fill="#fff59d"/>
      <ellipse cx="50" cy="72" rx="30" ry="14" fill="#fff59d" opacity="0.25"/>`,
  },
  {
    key: 'torch',
    label: 'คบไฟ',
    category: 'deco',
    w: 1,
    h: 2,
    solid: false,
    svg: `${shadow(50, 190, 18)}
      <rect x="45" y="80" width="10" height="110" rx="4" fill="#6d4c41"/>
      <rect x="38" y="70" width="24" height="14" rx="4" fill="#455a64"/>
      <path d="M50 26 q18 24 8 40 q-8 12 -20 2 q-10-14 12-42 z" fill="#ff7043"/>
      <path d="M50 40 q10 16 4 26 q-6 8 -12 0 q-4-10 8-26 z" fill="#ffca28"/>`,
  },
  {
    key: 'crab_statue',
    label: 'รูปปั้นปู',
    category: 'deco',
    w: 1,
    h: 1,
    solid: true,
    svg: `${shadow(50, 92, 28)}
      <rect x="24" y="80" width="52" height="12" rx="3" fill="#90a4ae"/>
      <ellipse cx="50" cy="62" rx="24" ry="17" fill="#ef5350"/>
      <circle cx="26" cy="52" r="9" fill="#e53935"/><circle cx="74" cy="52" r="9" fill="#e53935"/>
      <circle cx="42" cy="54" r="4" fill="#fff"/><circle cx="58" cy="54" r="4" fill="#fff"/>
      <circle cx="42" cy="54" r="2" fill="#212121"/><circle cx="58" cy="54" r="2" fill="#212121"/>
      <path d="M30 74 l-8 8 M42 78 l-4 10 M58 78 l4 10 M70 74 l8 8" stroke="#c62828" stroke-width="3.5" stroke-linecap="round"/>`,
  },
  {
    key: 'flag',
    label: 'ธง',
    category: 'deco',
    w: 1,
    h: 2,
    solid: false,
    svg: `${shadow(50, 190, 18)}
      <rect x="36" y="40" width="8" height="150" rx="3" fill="#8d6e63"/>
      <path d="M44 46 q30 12 52 0 v34 q-22 12 -52 0 z" fill="#42a5f5"/>
      <circle cx="70" cy="63" r="9" fill="#fff" opacity="0.85"/>`,
  },
  {
    key: 'lightstring',
    label: 'ไฟราว',
    category: 'deco',
    w: 3,
    h: 1,
    solid: false,
    svg: `<path d="M4 20 q146 62 292 0" stroke="#455a64" stroke-width="3" fill="none"/>
      ${[40, 80, 120, 160, 200, 240].map((x, i) => {
        const y = 20 + Math.sin(((x - 4) / 292) * Math.PI) * 40
        return `<line x1="${x}" y1="${y.toFixed(1)}" x2="${x}" y2="${(y + 10).toFixed(1)}" stroke="#455a64" stroke-width="2"/>
          <circle cx="${x}" cy="${(y + 15).toFixed(1)}" r="6" fill="${['#ffeb3b', '#ef5350', '#66bb6a', '#42a5f5', '#ffa726', '#ab47bc'][i]}"/>`
      }).join('')}`,
  },
  {
    key: 'bunting',
    label: 'ธงราวสามเหลี่ยม',
    category: 'deco',
    w: 3,
    h: 1,
    solid: false,
    svg: `<path d="M4 18 q146 56 292 0" stroke="#8d6e63" stroke-width="3" fill="none"/>
      ${[24, 62, 100, 138, 176, 214, 252].map((x, i) => {
        const y = 18 + Math.sin(((x - 4) / 292) * Math.PI) * 36
        return `<path d="M${x - 12} ${y.toFixed(1)} h24 l-12 26 z" fill="${['#ef5350', '#ffca28', '#66bb6a', '#42a5f5', '#ab47bc', '#ff7043', '#26c6da'][i]}"/>`
      }).join('')}`,
  },
  {
    key: 'planter',
    label: 'กระถางต้นไม้',
    category: 'deco',
    w: 1,
    h: 1,
    solid: true,
    svg: `${shadow(50, 92, 22)}
      <path d="M32 62 h36 l-5 30 h-26 z" fill="#bf360c"/>
      <rect x="29" y="56" width="42" height="9" rx="3" fill="#e64a19"/>
      <circle cx="50" cy="42" r="15" fill="#43a047"/>
      <circle cx="36" cy="50" r="10" fill="#66bb6a"/><circle cx="64" cy="50" r="10" fill="#388e3c"/>`,
  },
  {
    key: 'planter_long',
    label: 'กระถางยาว',
    category: 'deco',
    w: 2,
    h: 1,
    solid: true,
    svg: `${shadow(100, 94, 72)}
      <path d="M20 56 h160 l-8 36 h-144 z" fill="#bf360c"/>
      <rect x="16" y="48" width="168" height="10" rx="4" fill="#e64a19"/>
      ${[44, 78, 112, 146].map((x, i) => `<circle cx="${x}" cy="${34 + (i % 2) * 6}" r="13" fill="${i % 2 ? '#43a047' : '#66bb6a'}"/>
        <circle cx="${x}" cy="${30 + (i % 2) * 6}" r="5" fill="#f06292"/>`).join('')}`,
  },
  {
    key: 'trash',
    label: 'ถังขยะ',
    category: 'deco',
    w: 1,
    h: 1,
    solid: true,
    svg: `${shadow(50, 92, 20)}
      <path d="M32 56 h36 l-4 36 h-28 z" fill="#546e7a"/>
      <ellipse cx="50" cy="56" rx="18" ry="6" fill="#78909c"/>
      <rect x="44" y="46" width="12" height="6" rx="2" fill="#455a64"/>
      <path d="M42 64 v22 M50 64 v22 M58 64 v22" stroke="#37474f" stroke-width="2"/>`,
  },
  {
    key: 'fence',
    label: 'รั้วไม้',
    category: 'deco',
    w: 2,
    h: 1,
    solid: true,
    svg: `${shadow(100, 94, 74)}
      <rect x="10" y="46" width="180" height="8" rx="3" fill="#a1887f"/>
      <rect x="10" y="68" width="180" height="8" rx="3" fill="#a1887f"/>
      ${[20, 66, 112, 158].map((x) => `<path d="M${x} 92 v-58 l9-10 l9 10 v58 z" fill="#8d6e63"/>`).join('')}`,
  },
  {
    key: 'fence_white',
    label: 'รั้วขาว',
    category: 'deco',
    w: 2,
    h: 1,
    solid: true,
    svg: `${shadow(100, 94, 74)}
      <rect x="10" y="44" width="180" height="8" rx="3" fill="#fafafa"/>
      <rect x="10" y="68" width="180" height="8" rx="3" fill="#fafafa"/>
      ${[16, 58, 100, 142, 178].map((x) => `<path d="M${x} 92 v-56 l8-10 l8 10 v56 z" fill="#eceff1"/>`).join('')}`,
  },
  {
    key: 'picket_gate',
    label: 'ประตูรั้ว',
    category: 'deco',
    w: 2,
    h: 2,
    solid: true,
    svg: `${shadow(100, 190, 76)}
      <rect x="18" y="60" width="14" height="128" rx="4" fill="#6d4c41"/>
      <rect x="168" y="60" width="14" height="128" rx="4" fill="#6d4c41"/>
      <path d="M18 60 q82-34 164 0 v14 q-82-34 -164 0 z" fill="#8d6e63"/>
      ${[44, 70, 96, 122, 148].map((x) => `<rect x="${x}" y="92" width="10" height="96" rx="3" fill="#a1887f"/>`).join('')}
      <rect x="36" y="110" width="128" height="8" fill="#795548"/>
      <rect x="36" y="152" width="128" height="8" fill="#795548"/>`,
  },
  {
    key: 'well',
    label: 'บ่อน้ำโบราณ',
    category: 'deco',
    w: 2,
    h: 2,
    solid: true,
    svg: `${shadow(100, 188, 62)}
      <ellipse cx="100" cy="150" rx="60" ry="24" fill="#78909c"/>
      <path d="M40 150 v-40 h120 v40 z" fill="#90a4ae"/>
      <ellipse cx="100" cy="110" rx="60" ry="22" fill="#546e7a"/>
      <ellipse cx="100" cy="112" rx="44" ry="14" fill="#0288d1"/>
      <rect x="46" y="34" width="10" height="80" fill="#6d4c41"/>
      <rect x="144" y="34" width="10" height="80" fill="#6d4c41"/>
      <path d="M34 40 l66-26 l66 26 z" fill="#a1887f"/>
      <rect x="70" y="60" width="60" height="9" rx="4" fill="#5d4037"/>`,
  },
  {
    key: 'hammock',
    label: 'เปลญวน',
    category: 'deco',
    w: 3,
    h: 1,
    solid: false,
    svg: `<rect x="14" y="16" width="10" height="76" rx="4" fill="#6d4c41"/>
      <rect x="276" y="16" width="10" height="76" rx="4" fill="#6d4c41"/>
      <path d="M24 30 q126 74 252 0 v14 q-126 74 -252 0 z" fill="#ffb74d"/>
      <path d="M24 34 q126 74 252 0" stroke="#f57c00" stroke-width="3" fill="none"/>`,
  },
  {
    key: 'tire_swing',
    label: 'ชิงช้ายางรถ',
    category: 'deco',
    w: 1,
    h: 2,
    solid: false,
    svg: `<path d="M50 20 v70" stroke="#8d6e63" stroke-width="4"/>
      <circle cx="50" cy="130" r="34" fill="#37474f"/>
      <circle cx="50" cy="130" r="20" fill="none" stroke="#263238" stroke-width="4"/>
      ${shadow(50, 186, 26)}`,
  },
  {
    key: 'bbq',
    label: 'เตาปิ้ง',
    category: 'deco',
    w: 1,
    h: 1,
    solid: true,
    svg: `${shadow(50, 92, 24)}
      <rect x="24" y="56" width="52" height="20" rx="5" fill="#37474f"/>
      <rect x="28" y="52" width="44" height="6" rx="2" fill="#78909c"/>
      <path d="M32 76 l-6 16 M68 76 l6 16 M50 76 v16" stroke="#455a64" stroke-width="4" stroke-linecap="round"/>
      <circle cx="40" cy="48" r="4" fill="#ff7043" opacity="0.8"/>
      <circle cx="58" cy="44" r="5" fill="#ffa726" opacity="0.75"/>`,
  },
  {
    key: 'cooler',
    label: 'ถังแช่ปู',
    category: 'deco',
    w: 1,
    h: 1,
    solid: true,
    svg: `${shadow(50, 92, 26)}
      <rect x="20" y="56" width="60" height="34" rx="6" fill="#1976d2"/>
      <rect x="18" y="50" width="64" height="12" rx="5" fill="#e3f2fd"/>
      <rect x="42" y="46" width="16" height="7" rx="3" fill="#90a4ae"/>
      <rect x="26" y="70" width="48" height="8" rx="3" fill="#1565c0"/>`,
  },
  {
    key: 'basket',
    label: 'ตะกร้าปู',
    category: 'deco',
    w: 1,
    h: 1,
    solid: false,
    svg: `${shadow(50, 90, 24)}
      <path d="M26 58 h48 l-6 32 h-36 z" fill="#c69c6d"/>
      <path d="M26 66 h48 M28 76 h44" stroke="#8d6e63" stroke-width="3"/>
      <ellipse cx="50" cy="58" rx="24" ry="7" fill="#d7b899"/>
      <ellipse cx="44" cy="56" rx="8" ry="4" fill="#ef5350"/>
      <ellipse cx="58" cy="58" rx="7" ry="3.5" fill="#e53935"/>`,
  },
  {
    key: 'welcome_mat',
    label: 'พรมต้อนรับ',
    category: 'deco',
    w: 1,
    h: 1,
    solid: false,
    svg: `<rect x="14" y="46" width="72" height="42" rx="5" fill="#795548"/>
      <rect x="20" y="52" width="60" height="30" rx="3" fill="#8d6e63"/>
      <text x="50" y="72" font-size="14" text-anchor="middle" fill="#efebe9" font-family="sans-serif">ยินดี</text>`,
  },
  {
    key: 'balloon',
    label: 'ลูกโป่ง',
    category: 'deco',
    w: 1,
    h: 2,
    solid: false,
    svg: `<path d="M50 190 q6-50 -2-84" stroke="#90a4ae" stroke-width="2" fill="none"/>
      <ellipse cx="46" cy="70" rx="26" ry="32" fill="#ef5350"/>
      <ellipse cx="38" cy="58" rx="8" ry="11" fill="#fff" opacity="0.4"/>
      <path d="M46 102 l-5 8 h10 z" fill="#c62828"/>`,
  },
  {
    key: 'dog_house',
    label: 'บ้านหมา',
    category: 'deco',
    w: 2,
    h: 2,
    solid: true,
    svg: `${shadow(100, 188, 78)}
      <rect x="30" y="100" width="140" height="88" rx="6" fill="#a1887f"/>
      <path d="M18 104 l82-62 l82 62 z" fill="#c62828"/>
      <path d="M18 104 l82-62 l82 62 z" fill="#e53935" opacity="0.4"/>
      <path d="M74 188 v-56 q26-22 52 0 v56 z" fill="#4e342e"/>
      <rect x="60" y="88" width="80" height="10" rx="4" fill="#8d6e63"/>
      <ellipse cx="100" cy="180" rx="26" ry="7" fill="#3e2723"/>`,
  },
  {
    key: 'cat_house',
    label: 'บ้านแมว',
    category: 'deco',
    w: 1,
    h: 2,
    solid: true,
    svg: `${shadow(50, 190, 34)}
      <rect x="14" y="96" width="72" height="94" rx="8" fill="#8d6e63"/>
      <path d="M8 100 l42-44 l42 44 z" fill="#5d4037"/>
      <circle cx="50" cy="146" r="22" fill="#3e2723"/>
      <path d="M34 76 l-6-18 l16 8 z" fill="#6d4c41"/>
      <path d="M66 76 l6-18 l-16 8 z" fill="#6d4c41"/>
      <rect x="26" y="184" width="48" height="8" rx="3" fill="#4e342e"/>`,
  },
  {
    key: 'bird_house',
    label: 'บ้านนก',
    category: 'deco',
    w: 1,
    h: 2,
    solid: true,
    svg: `${shadow(50, 190, 20)}
      <rect x="46" y="110" width="8" height="80" fill="#6d4c41"/>
      <rect x="22" y="60" width="56" height="52" rx="4" fill="#a1887f"/>
      <path d="M14 62 l36-30 l36 30 z" fill="#c62828"/>
      <circle cx="50" cy="86" r="11" fill="#3e2723"/>
      <rect x="46" y="96" width="8" height="14" rx="3" fill="#6d4c41"/>`,
  },
  {
    key: 'stable',
    label: 'คอกสัตว์ขี่',
    category: 'deco',
    w: 3,
    h: 2,
    solid: true,
    svg: `${shadow(150, 190, 130)}
      <rect x="20" y="96" width="260" height="92" rx="6" fill="#8d6e63"/>
      <path d="M8 100 l142-62 l142 62 z" fill="#6d4c41"/>
      <rect x="60" y="118" width="80" height="70" rx="4" fill="#4e342e"/>
      <rect x="164" y="118" width="80" height="70" rx="4" fill="#4e342e"/>
      <rect x="60" y="140" width="80" height="7" fill="#a1887f"/>
      <rect x="164" y="140" width="80" height="7" fill="#a1887f"/>
      <path d="M120 76 h60 v18 h-60 z" fill="#efebe9"/>
      <text x="150" y="90" font-size="14" text-anchor="middle" fill="#5d4037" font-family="sans-serif">คอกม้า</text>`,
  },
  {
    key: 'spirit_house',
    label: 'ศาลพระภูมิ',
    category: 'deco',
    w: 1,
    h: 3,
    solid: true,
    svg: `${shadow(50, 288, 30)}
      <rect x="42" y="150" width="16" height="138" fill="#c9a227"/>
      <rect x="18" y="96" width="64" height="56" rx="4" fill="#e53935"/>
      <path d="M10 98 l40-40 l40 40 z" fill="#ffca28"/>
      <path d="M50 58 v-20" stroke="#ffca28" stroke-width="5"/>
      <rect x="34" y="112" width="32" height="34" rx="3" fill="#fff8e1"/>
      <circle cx="50" cy="128" r="9" fill="#ffb300"/>
      <rect x="26" y="150" width="48" height="8" rx="3" fill="#b8860b"/>`,
  },
  {
    key: 'garden_gnome',
    label: 'ตุ๊กตาคนแคระ',
    category: 'deco',
    w: 1,
    h: 1,
    solid: false,
    svg: `${shadow(50, 92, 20)}
      <path d="M36 90 q-4-26 14-30 q18 4 14 30 z" fill="#1e88e5"/>
      <circle cx="50" cy="52" r="12" fill="#ffe0b2"/>
      <path d="M38 48 l12-28 l12 28 z" fill="#e53935"/>
      <path d="M42 58 q8 14 16 0 q-8 10 -16 0 z" fill="#fafafa"/>
      <circle cx="45" cy="50" r="1.8" fill="#212121"/><circle cx="55" cy="50" r="1.8" fill="#212121"/>`,
  },
  {
    key: 'scarecrow',
    label: 'หุ่นไล่กา',
    category: 'deco',
    w: 1,
    h: 3,
    solid: true,
    svg: `${shadow(50, 288, 26)}
      <rect x="46" y="150" width="8" height="138" fill="#8d6e63"/>
      <path d="M14 160 h72" stroke="#8d6e63" stroke-width="8"/>
      <path d="M30 100 h40 l6 60 h-52 z" fill="#5c6bc0"/>
      <circle cx="50" cy="80" r="20" fill="#d7b899"/>
      <ellipse cx="50" cy="62" rx="30" ry="8" fill="#c69c6d"/>
      <path d="M36 74 l8 8 M64 74 l-8 8" stroke="#3e2723" stroke-width="3"/>
      <path d="M42 90 q8 8 16 0" stroke="#3e2723" stroke-width="2.5" fill="none"/>
      ${[20, 76].map((x) => `<path d="M${x} 160 q${x < 50 ? -4 : 4} 20 0 30" stroke="#c0ca33" stroke-width="5" fill="none"/>`).join('')}`,
  },
  {
    key: 'wind_chime',
    label: 'กระดิ่งลม',
    category: 'deco',
    w: 1,
    h: 2,
    solid: false,
    svg: `<rect x="46" y="20" width="8" height="30" fill="#6d4c41"/>
      <ellipse cx="50" cy="52" rx="26" ry="7" fill="#8d6e63"/>
      ${[28, 40, 52, 64].map((x, i) => `<rect x="${x}" y="56" width="6" height="${44 + (i % 2) * 16}" rx="3" fill="#b0bec5"/>`).join('')}
      <path d="M50 56 v70" stroke="#90a4ae" stroke-width="2"/>
      <path d="M42 126 h16 v14 h-16 z" fill="#ef5350"/>`,
  },
  {
    key: 'pinwheel',
    label: 'กังหันลมของเล่น',
    category: 'deco',
    w: 1,
    h: 2,
    solid: false,
    svg: `<rect x="47" y="60" width="6" height="130" fill="#8d6e63"/>
      ${[0, 1, 2, 3].map((i) => {
        const c = ['#ef5350', '#42a5f5', '#ffca28', '#66bb6a'][i]
        return `<path d="M50 56 l24-16 l6 22 z" fill="${c}" transform="rotate(${i * 90} 50 56)"/>`
      }).join('')}
      <circle cx="50" cy="56" r="5" fill="#607d8b"/>`,
  },
  {
    key: 'photo_board',
    label: 'บอร์ดรูปฟาร์ม',
    category: 'deco',
    w: 2,
    h: 2,
    solid: true,
    svg: `${shadow(100, 190, 70)}
      <rect x="24" y="40" width="152" height="106" rx="6" fill="#8d6e63"/>
      <rect x="32" y="48" width="136" height="90" rx="4" fill="#efebe9"/>
      ${[[44, 58], [104, 58], [44, 100], [104, 100]].map(([x, y], i) => `<rect x="${x}" y="${y}" width="52" height="34" rx="3" fill="${['#90caf9', '#a5d6a7', '#ffe082', '#ef9a9a'][i]}"/>
        <circle cx="${(x as number) + 26}" cy="${(y as number) + 17}" r="7" fill="#fff" opacity="0.7"/>`).join('')}
      <rect x="42" y="146" width="12" height="44" fill="#6d4c41"/>
      <rect x="146" y="146" width="12" height="44" fill="#6d4c41"/>`,
  },
  {
    key: 'jar_lamp',
    label: 'โคมโหลแก้ว',
    category: 'deco',
    w: 1,
    h: 1,
    solid: false,
    svg: `${shadow(50, 92, 20)}
      <path d="M32 56 q-4 22 2 34 h32 q6-12 2-34 z" fill="#b3e5fc" opacity="0.75"/>
      <rect x="34" y="48" width="32" height="10" rx="3" fill="#90a4ae"/>
      <circle cx="50" cy="74" r="9" fill="#fff59d"/>
      <circle cx="42" cy="66" r="3" fill="#fff9c4"/><circle cx="58" cy="80" r="2.6" fill="#fff9c4"/>`,
  },
  {
    key: 'bench_swing_deco',
    label: 'ชิงช้าเชือก',
    category: 'deco',
    w: 2,
    h: 2,
    solid: false,
    svg: `<path d="M40 20 v96 M160 20 v96" stroke="#a1887f" stroke-width="4"/>
      <rect x="30" y="116" width="140" height="14" rx="5" fill="#8d6e63"/>
      <rect x="30" y="116" width="140" height="5" rx="3" fill="#a1887f"/>
      ${shadow(100, 186, 60)}`,
  },
  {
    key: 'fairy_ring',
    label: 'วงหินนำโชค',
    category: 'deco',
    w: 2,
    h: 2,
    solid: false,
    svg: `${[0, 1, 2, 3, 4, 5, 6, 7].map((i) => {
      const a = (i * Math.PI) / 4
      const x = 100 + 70 * Math.cos(a)
      const y = 130 + 44 * Math.sin(a)
      return `<ellipse cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" rx="14" ry="10" fill="#78909c"/>
        <ellipse cx="${x.toFixed(1)}" cy="${(y - 3).toFixed(1)}" rx="10" ry="6" fill="#b0bec5"/>`
    }).join('')}
      <ellipse cx="100" cy="130" rx="52" ry="30" fill="#7cb342" opacity="0.45"/>
      <circle cx="86" cy="126" r="5" fill="#f06292"/><circle cx="116" cy="136" r="4" fill="#fff59d"/>`,
  },
]

// ════════════════════════════════════════════════════════════════════
//  รวมทุกหมวด
// ════════════════════════════════════════════════════════════════════

export const DECOR_ITEMS: DecorDef[] = [
  ...FLOOR_ITEMS,
  ...EQUIPMENT_ITEMS,
  ...WATER_ITEMS,
  ...FURNITURE_ITEMS,
  ...NATURE_ITEMS,
  ...DECO_ITEMS,
]

const BY_KEY = new Map(DECOR_ITEMS.map((d) => [d.key, d]))

export const decorDef = (kind: string): DecorDef | undefined => BY_KEY.get(kind)

/** ของในหมวดหนึ่ง (เรียงตามลำดับที่ประกาศ) */
export const decorByCategory = (cat: DecorCategory) => DECOR_ITEMS.filter((d) => d.category === cat)

/** เป็นของหมวด "พื้น" ไหม — FarmCanvas ใช้แยกชั้นวาด (พื้นอยู่ล่างสุดเสมอ) */
export const isFloorKind = (kind: string) => decorDef(kind)?.category === 'floor'

/** จำนวนของในแต่ละหมวด (โชว์ในแผงคลังของ) */
export const decorCount = (cat: DecorCategory) => decorByCategory(cat).length
