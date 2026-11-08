<script setup lang="ts">
import { onMounted, ref, watch, computed, nextTick } from "vue";
import { storeToRefs } from "pinia";
import { useDisplay } from "vuetify";
import html2canvas from "html2canvas";
import QRCode from "qrcode";
import { contactApi, transactionApi, crabApi, systemApi, uploadApi } from "@/services";
import { apiErrorMessage } from "@/lib/api";
import { baht, num, numOrNull, khitLabel, shortDate } from "@/lib/format";
import { copyImageBlob, downloadBlob, shareBlob } from "@/lib/imageShare";
import { buildMontage, type MontageItem } from "@/lib/imageMontage";
import {
  parseReservedCrabIds,
  txnCrabIds,
  txnCrabPrices,
  buildReservationNote,
} from "@/lib/reservations";
import {
  buildDocMarkup,
  resolveReceiptCfg,
  DEFAULT_BLOCKS,
  DEFAULT_ACCENT,
  BLOCK_LABELS,
  type DocItem,
  type DocOpts,
  type BlockKey,
  type ReceiptCfg,
} from "@/lib/receipt";
import { useSystemStore } from "@/stores/system";
import { useUiStore } from "@/stores/ui";
import type {
  Contact,
  ContactType,
  Transaction,
  TxnStatus,
  Crab,
  CrabType,
  CrabProgress,
  ReceiptSettings,
} from "@/types/api";

const systemStore = useSystemStore();
const { activeId, activeSystem } = storeToRefs(systemStore);
const ui = useUiStore();
const { mobile } = useDisplay(); // dialog เต็มจอบนมือถือ (แก้ค้าง/scroll ค้างหลัง blur ข้อ 7)

const tab = ref<"contacts" | "txns">("txns");
const error = ref<string | null>(null);

const contacts = ref<Contact[]>([]);
const txns = ref<Transaction[]>([]);
const crabs = ref<Crab[]>([]);
const loading = ref(true);

const contactName = (id: number) =>
  contacts.value.find((c) => c.id === id)?.name ?? `#${id}`;
const contactById = (id: number | null) =>
  id == null ? null : (contacts.value.find((c) => c.id === id) ?? null);

const contactTypeOptions = [
  { title: "คนรับซื้อปูแน่น (ผู้ซื้อ)", value: "BUYER" },
  { title: "ผู้ขายปูอ่อน (ผู้ขาย)", value: "SELLER" },
  { title: "ทั้งคู่", value: "BOTH" },
];
const statusColor: Record<string, string> = {
  QUOTE: "grey",
  CONFIRMED: "info",
  DONE: "success",
  CANCELLED: "error",
};
// ป้ายสถานะภาษาไทย — SELL/CONFIRMED = "จองแล้ว" (ข้อ 5)
function statusLabel(t: Transaction): string {
  if (t.status === "CONFIRMED") return t.kind === "SELL" ? "จองแล้ว" : "ยืนยันแล้ว";
  const map: Record<TxnStatus, string> = {
    QUOTE: "ร่างราคา",
    CONFIRMED: "ยืนยันแล้ว",
    DONE: t.kind === "SELL" ? "ขายแล้ว" : "เสร็จสิ้น",
    CANCELLED: "ยกเลิก",
  };
  return map[t.status];
}
const nextStatus: Partial<Record<TxnStatus, TxnStatus>> = {
  QUOTE: "CONFIRMED",
  CONFIRMED: "DONE",
};

// ป้ายชนิดปู (เพศผูกกับชนิด: เนื้อ=ผู้, ไข่=เมีย ข้อ 1.6.6)
const typeFull: Record<CrabType, string> = {
  MEAT: "ปูเนื้อ (ตัวผู้)",
  EGG: "ปูไข่ (ตัวเมีย)",
  UNKNOWN: "ไม่ระบุชนิด",
};
const DEFAULT_DOT = "#90a4ae";
function firmnessLabel(c: Crab): string {
  if (c.currentFirmnessPct == null) return "—";
  return c.type === "EGG"
    ? `ไข่ ${c.currentFirmnessPct}%`
    : c.type === "MEAT"
      ? `เนื้อ ${c.currentFirmnessPct}%`
      : `${c.currentFirmnessPct}%`;
}

async function loadAll() {
  loading.value = true;
  error.value = null;
  try {
    const [c, t, cr] = await Promise.all([
      contactApi.list(),
      transactionApi.list(),
      crabApi.list(),
    ]);
    contacts.value = c;
    txns.value = t;
    crabs.value = cr;
    progressMap.value = null; // ล้าง cache รูป (ข้อ 2.1) — โหลดใหม่ตอนสร้างรูปรวมครั้งหน้า
  } catch (e) {
    error.value = apiErrorMessage(e);
  } finally {
    loading.value = false;
  }
}
onMounted(() => {
  systemStore.load();
  loadAll();
});

// ════════ Contacts ════════
// chip กรองตามบทบาท (ข้อ 2): ผู้ขายปูอ่อน (SELLER) / คนรับซื้อปูแน่น (BUYER) — BOTH เข้าทั้งสองกลุ่ม
const contactFilter = ref<"all" | "BUYER" | "SELLER">("all");
const contactFilterOptions = [
  { title: "ทั้งหมด", value: "all" as const },
  { title: "คนรับซื้อปูแน่น", value: "BUYER" as const },
  { title: "ผู้ขายปูอ่อน", value: "SELLER" as const },
];
const filteredContacts = computed(() => {
  if (contactFilter.value === "all") return contacts.value;
  return contacts.value.filter(
    (c) => c.type === contactFilter.value || c.type === "BOTH",
  );
});

const contactDialog = ref(false);
const contactSaving = ref(false);
type ContactForm = {
  id: number | null;
  name: string;
  type: ContactType;
  phone: string;
  isRegular: boolean;
  note: string;
};
const emptyContact = (): ContactForm => ({
  id: null,
  name: "",
  type: "BUYER",
  phone: "",
  isRegular: false,
  note: "",
});
const contactForm = ref<ContactForm>(emptyContact());

function openContactCreate() {
  contactForm.value = emptyContact();
  contactDialog.value = true;
}
function openContactEdit(c: Contact) {
  contactForm.value = {
    id: c.id,
    name: c.name,
    type: c.type,
    phone: c.phone ?? "",
    isRegular: c.isRegular,
    note: c.note ?? "",
  };
  contactDialog.value = true;
}
async function saveContact() {
  contactSaving.value = true;
  error.value = null;
  const body: Partial<Contact> = {
    name: contactForm.value.name,
    type: contactForm.value.type,
    phone: contactForm.value.phone || null,
    isRegular: contactForm.value.isRegular,
    note: contactForm.value.note || null,
  };
  try {
    if (contactForm.value.id)
      await contactApi.update(contactForm.value.id, body);
    else await contactApi.create(body);
    contactDialog.value = false;
    await loadAll();
  } catch (e) {
    error.value = apiErrorMessage(e);
  } finally {
    contactSaving.value = false;
  }
}

// ════════ Transactions (จัดการสถานะ) ════════
async function advance(t: Transaction) {
  const ns = nextStatus[t.status];
  if (!ns) return;
  try {
    await transactionApi.update(t.id, { status: ns });
    await loadAll();
  } catch (e) {
    error.value = apiErrorMessage(e);
  }
}
async function removeTxn(t: Transaction) {
  if (!confirm("ลบรายการซื้อขายนี้?")) return;
  try {
    await transactionApi.remove(t.id);
    await loadAll();
  } catch (e) {
    error.value = apiErrorMessage(e);
  }
}

// ════════ ขายปู — ระบบเลือกปูให้ก่อน แล้วแก้เองได้ + กันปูที่ล็อก ════════
const sellDialog = ref(false);
const sellSaving = ref(false);
type SellMode = "count" | "weight" | "spec";
const sellForm = ref({
  buyerId: null as number | null,
  mode: "spec" as SellMode,
  targetCount: 1,
  targetKg: 1,
  // โหมดสเปกลูกค้า (ข้อ 3.2) — ระบุเป็นจำนวนตัว หรือ น้ำหนัก (กก.); default = กิโล
  specUnit: "kg" as "count" | "kg",
  reqEgg: 0,
  reqEggPct: null as number | null,
  reqMeat: 0,
  includeFattening: false,
  minKhit: null as number | null,
  maxKhit: null as number | null,
  pricePerKg: 0,
  totalOverride: null as number | null,
});
const selectedIds = ref<Set<number>>(new Set());
// ข้อ 5: กำลังแก้ไขการจองใบไหนอยู่ (null = จองใหม่)
const editingTxnId = ref<number | null>(null);

// ปูที่ถูก "จอง" ไว้ = อยู่ในใบ SELL/CONFIRMED → Map<crabId, txnId> (ข้อ 5, shared util)
const reservedCrabIds = computed(() => parseReservedCrabIds(txns.value));

const buyerItems = computed(() =>
  contacts.value
    .filter((c) => c.type === "BUYER" || c.type === "BOTH")
    .map((c) => ({ title: c.name, value: c.id })),
);
const lockedName = (id: number | null | undefined) =>
  id == null ? "" : (contacts.value.find((c) => c.id === id)?.name ?? `#${id}`);

// ปูที่เลือกได้: ในระบบที่เลือก + สถานะ + ไม่ล็อกให้คนอื่น + อยู่ในช่วงไซส์
const candidates = computed(() => {
  const statuses = sellForm.value.includeFattening
    ? ["READY", "FATTENING"]
    : ["READY"];
  const buyerId = sellForm.value.buyerId;
  const minG = (numOrNull(sellForm.value.minKhit) ?? 0) * 100;
  const hasMax = numOrNull(sellForm.value.maxKhit) != null;
  const maxG = hasMax
    ? (numOrNull(sellForm.value.maxKhit) as number) * 100
    : Infinity;
  const hasSizeFilter = numOrNull(sellForm.value.minKhit) != null || hasMax;
  return crabs.value
    .filter(
      (c) =>
        (activeId.value == null || c.systemId === activeId.value) &&
        statuses.includes(c.status),
    )
    .filter((c) => c.lockedForBuyerId == null || c.lockedForBuyerId === buyerId)
    // ข้อ 5: ตัดปูที่ถูกจองไว้ในใบอื่น (กันจองซ้ำ) — ตอนแก้ไขใบเดิม ไม่ตัดปูของใบนั้นเอง
    .filter((c) => {
      const rid = reservedCrabIds.value.get(c.id);
      return rid == null || rid === editingTxnId.value;
    })
    .filter((c) => {
      if (!hasSizeFilter) return true;
      if (c.weightG == null) return false;
      return c.weightG >= minG && c.weightG <= maxG;
    })
    .sort((a, b) => {
      const al = a.lockedForBuyerId === buyerId && buyerId != null ? 0 : 1;
      const bl = b.lockedForBuyerId === buyerId && buyerId != null ? 0 : 1;
      if (al !== bl) return al - bl;
      if (a.status !== b.status) return a.status === "READY" ? -1 : 1;
      const da = a.purchaseDate ? new Date(a.purchaseDate).getTime() : Infinity;
      const db = b.purchaseDate ? new Date(b.purchaseDate).getTime() : Infinity;
      return da - db;
    });
});

// ปูไข่ที่ผ่าน %ไข่ขั้นต่ำ (สำหรับโหมดสเปก)
function eggMeetsPct(c: Crab): boolean {
  const minPct = numOrNull(sellForm.value.reqEggPct);
  if (minPct == null) return true;
  return (c.currentFirmnessPct ?? -1) >= minPct;
}

// ระบบเลือกให้ตามเป้า/สเปก
function autoPick() {
  const list = candidates.value;
  const s = new Set<number>();
  if (sellForm.value.mode === "count") {
    const n = Math.max(
      0,
      Math.floor(numOrNull(sellForm.value.targetCount) ?? 0),
    );
    for (const c of list.slice(0, n)) s.add(c.id);
  } else if (sellForm.value.mode === "weight") {
    const targetG = (numOrNull(sellForm.value.targetKg) ?? 0) * 1000;
    let sum = 0;
    for (const c of list) {
      if (sum >= targetG) break;
      s.add(c.id);
      sum += c.weightG ?? 0;
    }
  } else {
    // โหมดสเปก: ปูไข่ (ผ่าน %) + ปูเนื้อ ตามจำนวนตัว หรือ น้ำหนัก (ข้อ 3.2, 3)
    const eggs = list.filter((c) => c.type === "EGG" && eggMeetsPct(c));
    const meats = list.filter((c) => c.type === "MEAT");
    if (sellForm.value.specUnit === "kg") {
      addByKg(eggs, (numOrNull(sellForm.value.reqEgg) ?? 0) * 1000, s);
      addByKg(meats, (numOrNull(sellForm.value.reqMeat) ?? 0) * 1000, s);
    } else {
      const eggWanted = Math.max(
        0,
        Math.floor(numOrNull(sellForm.value.reqEgg) ?? 0),
      );
      const meatWanted = Math.max(
        0,
        Math.floor(numOrNull(sellForm.value.reqMeat) ?? 0),
      );
      for (const c of eggs.slice(0, eggWanted)) s.add(c.id);
      for (const c of meats.slice(0, meatWanted)) s.add(c.id);
    }
  }
  selectedIds.value = s;
}

// เลือกปูจนน้ำหนักรวมถึงเป้า (กรัม)
function addByKg(arr: Crab[], targetG: number, s: Set<number>) {
  let sum = 0;
  for (const c of arr) {
    if (sum >= targetG) break;
    s.add(c.id);
    sum += c.weightG ?? 0;
  }
}

const pickSignature = computed(
  () =>
    `${sellForm.value.mode}|${sellForm.value.targetCount}|${sellForm.value.targetKg}|${sellForm.value.specUnit}|` +
    `${sellForm.value.reqEgg}|${sellForm.value.reqEggPct}|${sellForm.value.reqMeat}|` +
    candidates.value.map((c) => c.id).join(","),
);
watch(pickSignature, () => {
  // ตอนแก้ไขการจอง ไม่ auto-pick (จะทับปูที่จองไว้เดิม) — ให้ผู้ใช้ปรับเอง
  if (sellDialog.value && editingTxnId.value == null) autoPick();
});

function togglePick(id: number) {
  const s = new Set(selectedIds.value);
  if (s.has(id)) s.delete(id);
  else s.add(id);
  selectedIds.value = s;
}

const picked = computed(() =>
  candidates.value.filter((c) => selectedIds.value.has(c.id)),
);
const pickedEggCount = computed(
  () => picked.value.filter((c) => c.type === "EGG").length,
);
const pickedMeatCount = computed(
  () => picked.value.filter((c) => c.type === "MEAT").length,
);
const pickedSumWeightG = computed(() =>
  picked.value.reduce((s, c) => s + (c.weightG ?? 0), 0),
);
const pickedSumKg = computed(
  () => Math.round((pickedSumWeightG.value / 1000) * 1000) / 1000,
);
const pickedSumCost = computed(() =>
  picked.value.reduce((s, c) => s + (c.purchasePrice ?? 0), 0),
);

// ════════ ข้อ 1.1: ราคาต่อตัว ════════
// แบ่งยอดรวมตามน้ำหนัก (หลักการเดียวกับตอนรับปูเข้าล็อต) แล้วผู้ใช้แก้รายตัวได้
// ยอดรวมของใบ = ผลบวกราคารายตัวเสมอ (แก้ตัวไหน ยอดรวมขยับตาม ตัวอื่นไม่ถูกแตะ)
// เก็บเป็น object ธรรมดา (ไม่ใช่ Map) เพื่อผูก v-model.number กับช่องกรอกได้ตรง ๆ
// — ถ้าใช้ :model-value + handler จะเป็น controlled input แล้วพิมพ์จุดทศนิยมไม่ได้ (ถูกเขียนทับทุกคีย์)
const crabPrices = ref<Record<number, number>>({});
const priceEdited = ref(false); // true = ผู้ใช้แก้รายตัวเองแล้ว → ห้าม auto-แบ่งทับ
// ตอน prefill ใบเดิม เราเซ็ต totalOverride เอง — ต้องกัน watch ไปแบ่งทับราคารายตัวที่บันทึกไว้
let allocSuppressed = false;

const round2 = (n: number) => Math.round(n * 100) / 100;

/** ยอดที่ผู้ใช้ป้อนไว้เพื่อแบ่ง — ราคารวมชนะ ถ้าไม่ใส่ค่อยคิดจากราคา/กก. */
function inputTotal(): number {
  const o = numOrNull(sellForm.value.totalOverride);
  if (o != null && o > 0) return o;
  return round2((numOrNull(sellForm.value.pricePerKg) ?? 0) * pickedSumKg.value);
}

/** แบ่ง total ให้ปูตามน้ำหนัก — ตัวสุดท้ายรับเศษ เพื่อให้ผลบวก = total เป๊ะ (ไม่ขาด/เกินสตางค์) */
function splitByWeight(items: Crab[], total: number): Record<number, number> {
  const sumW = items.reduce((s, c) => s + (c.weightG ?? 0), 0);
  const out: Record<number, number> = {};
  let acc = 0;
  items.forEach((c, i) => {
    let v: number;
    if (i === items.length - 1) {
      v = round2(total - acc);
    } else {
      const share = sumW > 0 ? (c.weightG ?? 0) / sumW : 1 / items.length;
      v = round2(total * share);
      acc = round2(acc + v);
    }
    out[c.id] = Math.max(0, v);
  });
  return out;
}

function allocatePrices(total: number) {
  crabPrices.value = splitByWeight(picked.value, total);
  priceEdited.value = false;
}

/** ปุ่ม "แบ่งตามน้ำหนักใหม่" — เอายอดรวมปัจจุบันมาเกลี่ยใหม่ทั้งใบ */
function reallocatePrices() {
  const total = sellRevenue.value || inputTotal();
  allocatePrices(total);
  // sync ช่อง "ราคารวม" ให้ตรงยอดจริง ไม่งั้นค่าเก่าค้างอยู่แล้วไปแบ่งผิดตอนติ๊กปูเพิ่มทีหลัง
  allocSuppressed = true;
  sellForm.value.totalOverride = total;
  nextTick(() => {
    allocSuppressed = false;
  });
}

// v-model.number คืน '' เมื่อช่องว่าง → บังคับให้เป็นตัวเลขเสมอก่อนเอาไปคำนวณ/บันทึก
const priceOfPicked = (id: number): number => {
  const v = crabPrices.value[id];
  return typeof v === "number" && !Number.isNaN(v) ? v : 0;
};

// ยอดรวมของใบ = ผลบวกราคารายตัว
const sellRevenue = computed(() =>
  round2(picked.value.reduce((s, c) => s + priceOfPicked(c.id), 0)),
);
const sellAvgPerCrab = computed(() =>
  picked.value.length ? round2(sellRevenue.value / picked.value.length) : 0,
);
const sellAvgPerKg = computed(() =>
  pickedSumKg.value > 0 ? round2(sellRevenue.value / pickedSumKg.value) : 0,
);
const sellProfit = computed(() => round2(sellRevenue.value - pickedSumCost.value));

// ป้อนราคา/กก. หรือราคารวม = สั่งแบ่งใหม่ทั้งใบ (ทับราคาที่แก้รายตัวไว้)
watch(
  () => [sellForm.value.pricePerKg, sellForm.value.totalOverride],
  () => {
    if (!sellDialog.value || allocSuppressed) return;
    const t = inputTotal();
    if (t > 0) allocatePrices(t);
  },
);

// เปลี่ยนชุดปูที่เลือก: ตัวเดิมคงราคาไว้ (กันแก้ราคาแล้วโดนล้างตอนติ๊กเพิ่มปูอีกตัว),
// ตัวใหม่คิดจากราคา/กก. ถ้ามี, ตัวที่เอาออกทิ้งไป
watch(
  () => picked.value.map((c) => c.id).join(","),
  () => {
    if (!sellDialog.value) return;
    if (!priceEdited.value) {
      const t = inputTotal();
      if (t > 0) {
        allocatePrices(t);
        return;
      }
    }
    const perKg = numOrNull(sellForm.value.pricePerKg) ?? 0;
    const next: Record<number, number> = {};
    for (const c of picked.value) {
      next[c.id] =
        crabPrices.value[c.id] ?? round2(perKg * ((c.weightG ?? 0) / 1000));
    }
    crabPrices.value = next;
  },
);

// ขาดเหลือ (count/weight)
const shortfall = computed(() => {
  if (sellForm.value.mode === "count") {
    const want = Math.floor(numOrNull(sellForm.value.targetCount) ?? 0);
    return Math.max(0, want - picked.value.length);
  }
  if (sellForm.value.mode === "weight") {
    const wantG = (numOrNull(sellForm.value.targetKg) ?? 0) * 1000;
    return pickedSumWeightG.value < wantG
      ? Math.round(((wantG - pickedSumWeightG.value) / 1000) * 100) / 100
      : 0;
  }
  return 0;
});

// ขาดเหลือแยกตามสเปก (ข้อ 3.2, 3) — รองรับหน่วยตัว/กก. เช่น "ขาดปูเนื้อ (ตัวผู้) 1 ตัว" หรือ "0.8 กก."
const specShortfall = computed(() => {
  if (sellForm.value.mode !== "spec")
    return [] as { label: string; missing: string }[];
  const eggsPicked = picked.value.filter(
    (c) => c.type === "EGG" && eggMeetsPct(c),
  );
  const meatsPicked = picked.value.filter((c) => c.type === "MEAT");
  const minPct = numOrNull(sellForm.value.reqEggPct);
  const eggLabel = `ปูไข่ (ตัวเมีย)${minPct != null ? ` %ไข่ ≥ ${minPct}` : ""}`;
  const round1 = (x: number) => Math.round(x * 10) / 10;
  const out: { label: string; missing: string }[] = [];
  if (sellForm.value.specUnit === "kg") {
    const eggWantG = (numOrNull(sellForm.value.reqEgg) ?? 0) * 1000;
    const meatWantG = (numOrNull(sellForm.value.reqMeat) ?? 0) * 1000;
    const eggGotG = eggsPicked.reduce((s, c) => s + (c.weightG ?? 0), 0);
    const meatGotG = meatsPicked.reduce((s, c) => s + (c.weightG ?? 0), 0);
    if (eggWantG - eggGotG > 1)
      out.push({
        label: eggLabel,
        missing: `${round1((eggWantG - eggGotG) / 1000)} กก.`,
      });
    if (meatWantG - meatGotG > 1)
      out.push({
        label: "ปูเนื้อ (ตัวผู้)",
        missing: `${round1((meatWantG - meatGotG) / 1000)} กก.`,
      });
  } else {
    const eggWanted = Math.max(
      0,
      Math.floor(numOrNull(sellForm.value.reqEgg) ?? 0),
    );
    const meatWanted = Math.max(
      0,
      Math.floor(numOrNull(sellForm.value.reqMeat) ?? 0),
    );
    if (eggWanted - eggsPicked.length > 0)
      out.push({
        label: eggLabel,
        missing: `${eggWanted - eggsPicked.length} ตัว`,
      });
    if (meatWanted - meatsPicked.length > 0)
      out.push({
        label: "ปูเนื้อ (ตัวผู้)",
        missing: `${meatWanted - meatsPicked.length} ตัว`,
      });
  }
  return out;
});

function resetSellForm() {
  sellForm.value = {
    buyerId: null,
    mode: "spec",
    targetCount: 1,
    targetKg: 1,
    specUnit: "kg",
    reqEgg: 0,
    reqEggPct: null,
    reqMeat: 0,
    includeFattening: false,
    minKhit: null,
    maxKhit: null,
    pricePerKg: 0,
    totalOverride: null,
  };
  selectedIds.value = new Set();
  crabPrices.value = {};
  priceEdited.value = false;
}

// จองใหม่
function openSell() {
  editingTxnId.value = null;
  allocSuppressed = false;
  resetSellForm();
  sellDialog.value = true;
  autoPick();
}

// แก้ไขการจองเดิม (ข้อ 5) — prefill ผู้ซื้อ + ปูที่จอง + ยอดรวม + ราคารายตัว
function openEditReservation(t: Transaction) {
  editingTxnId.value = t.id;
  resetSellForm();
  allocSuppressed = true; // ค่าที่ prefill ไม่ใช่การ "ป้อนใหม่" → อย่าไปแบ่งทับราคาที่บันทึกไว้
  sellForm.value.buyerId = t.contactId;
  sellForm.value.totalOverride = t.totalPrice;
  sellForm.value.includeFattening = true; // ให้ปูที่จอง (แม้ยังขุนอยู่) โผล่ใน candidates + ติ๊กไว้
  // เลือกปูที่จองไว้ (candidates จะรวมปูของใบนี้เพราะ editingTxnId ตรง)
  selectedIds.value = new Set(txnCrabIds(t));
  // ราคารายตัวที่บันทึกไว้ในใบ — ใบเก่าที่ยังไม่มี marker ฿ ปล่อยให้ watch ของ picked แบ่งตามน้ำหนักจากยอดรวมเอง
  const saved = txnCrabPrices(t);
  if (saved.size) {
    crabPrices.value = Object.fromEntries(saved);
    priceEdited.value = true;
  }
  sellDialog.value = true;
  nextTick(() => {
    allocSuppressed = false;
  });
}

// ข้อ 5: จอง (หรือแก้ไขการจอง) — สร้าง/แก้ txn SELL/CONFIRMED, ยังไม่แตะสถานะปู, ยังไม่ลง ledger
async function saveReservation() {
  if (sellForm.value.buyerId == null) {
    ui.notify("เลือกผู้ซื้อก่อน", "warning");
    return;
  }
  if (picked.value.length === 0) {
    ui.notify("ยังไม่ได้เลือกปู", "warning");
    return;
  }
  sellSaving.value = true;
  const revenue = sellRevenue.value;
  const ids = picked.value.map((c) => c.id);
  const editing = editingTxnId.value != null;
  try {
    // ฝัง id ปู + ราคารายตัวใน note เพื่ออ้างอิงตอนยืนยันขาย/ออกใบเสนอราคา
    const common = {
      kind: "SELL" as const,
      status: "CONFIRMED" as const,
      crabId: ids[0],
      qty: ids.length,
      pricePerUnit: round2(revenue / ids.length),
      totalPrice: round2(revenue), // ยอดรวมจริง — กันเพี้ยนจากปัด pricePerUnit แล้วคูณกลับ (290→290.01)
      costBasis: round2(pickedSumCost.value),
      note: buildReservationNote(`จองปู ${ids.length} ตัว`, ids, priceOfPicked),
    };
    if (editing) {
      await transactionApi.update(editingTxnId.value!, common); // ผู้ซื้อคงเดิม (backend ไม่แก้ contactId)
      ui.success(`แก้ไขการจองแล้ว (${ids.length} ตัว)`);
    } else {
      await transactionApi.create({ ...common, contactId: sellForm.value.buyerId });
      ui.success(`จองปู ${ids.length} ตัวแล้ว — ยังไม่ตัดสต็อกจนกว่าจะยืนยันขาย`);
    }
    sellDialog.value = false;
    await loadAll();
  } catch (e) {
    ui.error(e);
  } finally {
    sellSaving.value = false;
  }
}

// ยืนยันการขายจากการจอง (ข้อ 5): ตัดสต็อกปู (SOLD) + txn → DONE (hook ledger รายรับ)
const txnBusyId = ref<number | null>(null);
async function finalizeSale(t: Transaction) {
  const ids = txnCrabIds(t);
  const map = new Map(crabs.value.map((c) => [c.id, c]));
  const items = ids.map((id) => map.get(id)).filter((c): c is Crab => !!c);
  if (!items.length) {
    ui.notify("ไม่พบปูของการจองนี้ (อาจถูกลบไปแล้ว)", "warning");
    return;
  }
  if (
    !confirm(
      `ยืนยันการขายปู ${items.length} ตัวให้ ${contactName(t.contactId)}?\nปูจะถูกทำเครื่องหมายว่า "ขายแล้ว" และลงรายรับในบัญชี`,
    )
  )
    return;
  txnBusyId.value = t.id;
  const now = new Date().toISOString();
  // ราคารายตัวที่ตกลงไว้ตอนจอง — ใบเก่าที่ยังไม่มี marker ฿ ถอยไปแบ่งตามน้ำหนักแบบเดิม
  const saved = txnCrabPrices(t);
  const prices: Record<number, number> = saved.size
    ? Object.fromEntries(saved)
    : splitByWeight(items, t.totalPrice);
  try {
    for (const c of items) {
      await crabApi.update(c.id, {
        status: "SOLD",
        sellPrice: prices[c.id] ?? 0,
        sellDate: now,
        buyerId: t.contactId,
      });
    }
    await transactionApi.update(t.id, {
      status: "DONE",
      // คงราคารายตัวไว้ในใบ ไม่งั้นใบเสร็จที่เปิดย้อนหลังจะไม่มีราคาต่อตัว
      note: buildReservationNote(
        `ขายปู ${items.length} ตัว`,
        ids,
        (id) => prices[id],
      ),
    });
    ui.success(`ยืนยันการขาย ${items.length} ตัวแล้ว`);
    await loadAll();
  } catch (e) {
    ui.error(e);
  } finally {
    txnBusyId.value = null;
  }
}

// ยกเลิกการจอง (ข้อ 5): ลบ txn → ปูกลับมาเลือกได้ (สถานะจอง derive จาก txn)
async function cancelReservation(t: Transaction) {
  if (!confirm("ยกเลิกการจองนี้? ปูจะกลับมาเลือกขายให้ลูกค้าคนอื่นได้")) return;
  txnBusyId.value = t.id;
  try {
    await transactionApi.remove(t.id);
    ui.success("ยกเลิกการจองแล้ว");
    await loadAll();
  } catch (e) {
    ui.error(e);
  } finally {
    txnBusyId.value = null;
  }
}

const isReservation = (t: Transaction) => t.kind === "SELL" && t.status === "CONFIRMED";

// ════════ รูปรวมปูที่จอง (ข้อ 2.1–2.3) — ดึงรูป+%ไข่ จาก /crabs/progress ════════
const progressMap = ref<Map<number, CrabProgress> | null>(null);
const montageDialog = ref(false);
const montageBusy = ref(false);
const montageImage = ref("");
const montageBlob = ref<Blob | null>(null);

// โหลด progress (รูปล่าสุด + %ไข่) แบบ lazy — Crab list ปกติไม่มีรูป
async function ensureProgress(): Promise<Map<number, CrabProgress>> {
  if (progressMap.value) return progressMap.value;
  const list = await crabApi.progress(activeId.value ?? undefined);
  const m = new Map<number, CrabProgress>();
  for (const p of list) m.set(p.id, p);
  progressMap.value = m;
  return m;
}
// ป้ายรอง: ไซส์ + %ไข่/เนื้อ (ข้อ 2.3)
function crabMontageSub(p: CrabProgress): string {
  const parts: string[] = [];
  if (p.after?.weightG != null) parts.push(khitLabel(p.after.weightG));
  const pct = p.after?.firmnessPct;
  if (pct != null)
    parts.push(
      p.type === "EGG" ? `ไข่ ${pct}%` : p.type === "MEAT" ? `เนื้อ ${pct}%` : `${pct}%`,
    );
  return parts.join(" · ");
}
function crabMontageTitle(p: CrabProgress): string {
  const box = p.boxLabel || p.boxCode;
  return box ? "กล่อง " + box : (p.code ?? "#" + p.id);
}

async function generateCrabMontage(crabIds: number[]) {
  montageDialog.value = true;
  montageBusy.value = true;
  montageImage.value = "";
  montageBlob.value = null;
  try {
    const map = await ensureProgress();
    const items: MontageItem[] = [];
    for (const id of crabIds) {
      const p = map.get(id);
      if (p?.after?.imageUrl)
        items.push({ imageUrl: p.after.imageUrl, title: crabMontageTitle(p), sub: crabMontageSub(p) });
    }
    if (!items.length) {
      montageDialog.value = false;
      ui.notify("ปูที่จองยังไม่มีรูป — แนบรูปในหน้าพัฒนาการปู/กล่องปูก่อน", "warning");
      return;
    }
    const { dataUrl, blob } = await buildMontage(items, `🦀 รูปปูที่จอง ${items.length} ตัว`);
    montageImage.value = dataUrl;
    montageBlob.value = blob;
  } catch {
    montageDialog.value = false;
    ui.notify("สร้างรูปรวมไม่ได้ (เบราว์เซอร์บล็อกรูปข้ามโดเมน) — ลองใหม่อีกครั้ง", "warning");
  } finally {
    montageBusy.value = false;
  }
}
// จากในไดอะล็อกจองปู — ใช้ปูที่กำลังเลือก (ข้อ 2.1)
function makePickedMontage() {
  if (!picked.value.length) {
    ui.notify("ยังไม่ได้เลือกปู", "warning");
    return;
  }
  generateCrabMontage(picked.value.map((c) => c.id));
}
// จากรายการซื้อขาย — ใช้ id ปูที่ฝังใน note (ข้อ 2.2)
function makeTxnMontage(t: Transaction) {
  generateCrabMontage(txnCrabIds(t));
}
function downloadMontage() {
  if (montageBlob.value) downloadBlob(montageBlob.value, "reserved-crabs.png");
}
async function copyMontage() {
  if (!montageBlob.value) return;
  const ok = await copyImageBlob(montageBlob.value);
  ui.notify(
    ok ? "คัดลอกรูปแล้ว — วางในแชท Line/เฟซบุ๊กได้เลย" : "เบราว์เซอร์นี้คัดลอกรูปไม่ได้ ลองดาวน์โหลดแทน",
    ok ? "success" : "warning",
  );
}
async function shareMontage() {
  if (!montageBlob.value) return;
  const ok = await shareBlob(montageBlob.value, "รูปปูที่จอง", "reserved-crabs.png");
  if (!ok) ui.notify("อุปกรณ์นี้แชร์ไฟล์ตรงไม่ได้ — ใช้ดาวน์โหลด/คัดลอกแทน", "info");
}

// ════════ เอกสาร: ใบเสนอราคา / ใบเสร็จ (พิมพ์ผ่านเบราว์เซอร์ ข้อ 3.3, 3.6) ════════
// เอกสารใบเสร็จ/ใบเสนอราคา: logic + types ย้ายไป @/lib/receipt (ใช้ร่วมหน้าร้าน public ข้อ 5)
// ข้อ 1.2: คอลัมน์สุดท้ายของเอกสารเป็น "ราคาต่อตัว" แทน %ไข่ → ต้องส่งวิธีอ่านราคาเข้ามาด้วย
function crabToDocItem(c: Crab, priceOf?: (id: number) => number | undefined): DocItem {
  const p = priceOf?.(c.id);
  return {
    code: c.code ?? `#${c.id}`,
    typeLabel: typeFull[c.type],
    khit: khitLabel(c.weightG),
    kg: c.weightG != null ? (c.weightG / 1000).toFixed(3) : "—",
    price:
      p != null
        ? p.toLocaleString("th-TH", { minimumFractionDigits: 2, maximumFractionDigits: 2 })
        : "—",
  };
}
// ค่าที่ใช้จริง (จาก activeSystem.receiptSettings + default) — resolveReceiptCfg อยู่ใน @/lib/receipt
const receiptCfg = computed(() => resolveReceiptCfg(activeSystem.value?.receiptSettings));
// ชื่อร้าน fallback สำหรับเอกสาร (เมื่อไม่ตั้ง shopName)
const brandFallback = computed(() =>
  activeSystem.value?.name ? `ฟาร์มปูคอนโด · ${activeSystem.value.name}` : "ฟาร์มปูคอนโด",
);

// ── เอกสารเป็นรูป: พรีวิว + ดาวน์โหลด + คัดลอก + แชร์ (ข้อ 4, 5) ──
const docDialog = ref(false);
const docMarkup = ref("");
const docImage = ref("");
const docBlob = ref<Blob | null>(null);
const docTitle = ref("เอกสาร");
const docFilename = ref("document.png");
const docGenerating = ref(false);
const captureEl = ref<HTMLElement | null>(null);
const canShare =
  typeof navigator !== "undefined" &&
  typeof (navigator as Navigator & { canShare?: unknown }).canShare ===
    "function";

async function generateDoc(opts: DocOpts) {
  docMarkup.value = buildDocMarkup(opts, receiptCfg.value, brandFallback.value);
  docTitle.value = opts.kind === "quotation" ? "ใบเสนอราคา" : "ใบเสร็จรับเงิน";
  docFilename.value = `${opts.kind === "quotation" ? "quotation" : "receipt"}-${opts.docNo}.png`;
  docImage.value = "";
  docBlob.value = null;
  docDialog.value = true;
  docGenerating.value = true;
  await nextTick();
  try {
    if (!captureEl.value) throw new Error("ไม่พบพื้นที่สร้างเอกสาร");
    const canvas = await html2canvas(captureEl.value, {
      scale: 2,
      backgroundColor: "#ffffff",
      useCORS: true, // ให้โหลดโลโก้ remote (Cloudinary) มา render ได้ (ข้อ 3.1)
    });
    docImage.value = canvas.toDataURL("image/png");
    await new Promise<void>((resolve) =>
      canvas.toBlob((b) => {
        docBlob.value = b;
        resolve();
      }, "image/png"),
    );
  } catch (e) {
    ui.error(e);
    docDialog.value = false;
  } finally {
    docGenerating.value = false;
  }
}
function downloadImage() {
  if (!docImage.value) return;
  const a = document.createElement("a");
  a.href = docImage.value;
  a.download = docFilename.value;
  a.click();
}
async function copyImage() {
  if (!docBlob.value) return;
  try {
    await navigator.clipboard.write([
      new ClipboardItem({ "image/png": docBlob.value }),
    ]);
    ui.success("คัดลอกรูปแล้ว — วางในแชท Line/เฟซบุ๊กได้เลย");
  } catch {
    ui.notify("เบราว์เซอร์นี้คัดลอกรูปไม่ได้ ลองกดดาวน์โหลดแทน", "warning");
  }
}
async function shareImage() {
  if (!docBlob.value) return;
  const file = new File([docBlob.value], docFilename.value, {
    type: "image/png",
  });
  const nav = navigator as Navigator & {
    canShare?: (d: unknown) => boolean;
    share?: (d: unknown) => Promise<void>;
  };
  if (nav.canShare && nav.share && nav.canShare({ files: [file] })) {
    try {
      await nav.share({ files: [file], title: docTitle.value });
    } catch {
      /* ผู้ใช้ยกเลิก */
    }
  } else {
    ui.notify(
      "อุปกรณ์นี้แชร์ไฟล์ตรงไม่ได้ — ใช้ดาวน์โหลด/คัดลอกรูปแทน",
      "info",
    );
  }
}

// พรีวิวใบเสนอราคาจากรายการที่กำลังจะขาย (ข้อ 3.3)
function previewQuotation() {
  if (picked.value.length === 0) {
    ui.notify("ยังไม่มีปูที่เลือก", "warning");
    return;
  }
  generateDoc({
    kind: "quotation",
    docNo:
      "QT-" +
      new Date().toISOString().slice(0, 10).replace(/-/g, "") +
      "-" +
      Math.floor(Math.random() * 900 + 100),
    date: new Date().toLocaleDateString("th-TH", {
      day: "numeric",
      month: "long",
      year: "numeric",
    }),
    buyer: contactById(sellForm.value.buyerId),
    items: picked.value.map((c) => crabToDocItem(c, priceOfPicked)),
    eggCount: pickedEggCount.value,
    meatCount: pickedMeatCount.value,
    totalKg: num(pickedSumKg.value),
    // แก้ราคารายตัวเองแล้ว → ไม่โชว์บรรทัด "ราคาต่อกิโลกรัม" (จะขัดกับยอดรวม)
    pricePerKg: priceEdited.value ? null : numOrNull(sellForm.value.pricePerKg),
    total: sellRevenue.value,
  });
}

// ออกเอกสารจากรายการที่ขายแล้ว (ข้อ 3.6) — ดึง id ปูจาก note ("#1,2,3")
function txnHasDoc(t: Transaction): boolean {
  return t.kind === "SELL" && /#[\d,]+/.test(t.note ?? "");
}
function openTxnDoc(t: Transaction) {
  const ids = txnCrabIds(t);
  const map = new Map(crabs.value.map((c) => [c.id, c]));
  const items = ids.map((id) => map.get(id)).filter((c): c is Crab => !!c);
  // ราคารายตัวจาก note — ใบเก่าไม่มี marker ฿ ให้แบ่งตามน้ำหนักเพื่อให้เอกสารยังมีตัวเลขครบ
  const savedPrices = txnCrabPrices(t);
  const docPrices: Record<number, number> = savedPrices.size
    ? Object.fromEntries(savedPrices)
    : splitByWeight(items, t.totalPrice);
  const eggCount = items.filter((c) => c.type === "EGG").length;
  const meatCount = items.filter((c) => c.type === "MEAT").length;
  const sumKg = items.reduce((s, c) => s + (c.weightG ?? 0), 0) / 1000;
  // ข้อ 2.4: เลขที่เอกสารรูปแบบเดียวกับตอนพรีวิว (QT-YYYYMMDD-NNN) แต่ "คงที่" ต่อรายการ
  // (อิงวันที่ของรายการ + id → เปิดกี่ครั้งก็ได้เลขเดิม ไม่สุ่มใหม่)
  const docDate = t.occurredAt ? new Date(t.occurredAt) : new Date();
  const ymd = docDate.toISOString().slice(0, 10).replace(/-/g, "");
  generateDoc({
    kind: t.status === "DONE" ? "receipt" : "quotation",
    docNo:
      (t.status === "DONE" ? "RC-" : "QT-") + ymd + "-" + String(t.id).padStart(3, "0"),
    date: t.occurredAt
      ? shortDate(t.occurredAt)
      : new Date().toLocaleDateString("th-TH"),
    buyer: contactById(t.contactId),
    items: items.length
      ? items.map((c) => crabToDocItem(c, (id) => docPrices[id]))
      : [
          {
            code: `รวม ${t.qty} ตัว`,
            typeLabel: "-",
            khit: "—",
            kg: "—",
            price: t.totalPrice.toLocaleString("th-TH", {
              minimumFractionDigits: 2,
              maximumFractionDigits: 2,
            }),
          },
        ],
    eggCount,
    meatCount,
    totalKg: num(Math.round(sumKg * 1000) / 1000),
    pricePerKg: null,
    total: t.totalPrice,
  });
}

// ════════ ตั้งค่าใบเสร็จ (ข้อ 3) ════════
const receiptDialog = ref(false);
const receiptSaving = ref(false);
const receiptLogoUploading = ref(false);
const COLOR_PRESETS = [
  "#2e7d32", "#1565c0", "#00897b", "#6d4c41",
  "#c62828", "#8e24aa", "#ef6c00", "#37474f",
];
type ReceiptForm = {
  shopName: string;
  logoUrl: string | null;
  color: string;
  footerNote: string;
  blockOrder: BlockKey[];
  priceEgg: number | null; // ราคา/กก. ปูไข่ (หน้าร้าน public ข้อ 5)
  priceMeat: number | null; // ราคา/กก. ปูเนื้อ
  publicEnabled: boolean; // เปิดหน้าร้าน public
};
const receiptForm = ref<ReceiptForm>({
  shopName: "",
  logoUrl: null,
  color: DEFAULT_ACCENT,
  footerNote: "",
  blockOrder: [...DEFAULT_BLOCKS],
  priceEgg: null,
  priceMeat: null,
  publicEnabled: false,
});

function openReceiptSettings() {
  if (activeId.value == null) {
    ui.notify("เลือกระบบปูก่อน (มุมขวาบน)", "warning");
    return;
  }
  const cfg = receiptCfg.value;
  const s = activeSystem.value?.receiptSettings ?? {};
  receiptForm.value = {
    shopName: cfg.shopName ?? "",
    logoUrl: cfg.logoUrl,
    color: cfg.color,
    footerNote: cfg.footerNote ?? "",
    blockOrder: [...cfg.blockOrder],
    priceEgg: s.priceEgg ?? null,
    priceMeat: s.priceMeat ?? null,
    publicEnabled: activeSystem.value?.publicEnabled ?? false,
  };
  refreshQr();
  receiptDialog.value = true;
}

// ── หน้าร้าน public: ลิงก์ + QR (ข้อ 5) ──
const qrDataUrl = ref("");
const shopUrl = computed(() =>
  activeSystem.value?.publicSlug ? `${location.origin}/shop/${activeSystem.value.publicSlug}` : "",
);
async function refreshQr() {
  if (!shopUrl.value) {
    qrDataUrl.value = "";
    return;
  }
  try {
    qrDataUrl.value = await QRCode.toDataURL(shopUrl.value, { width: 220, margin: 1 });
  } catch {
    qrDataUrl.value = "";
  }
}
async function copyShopLink() {
  if (!shopUrl.value) return;
  try {
    await navigator.clipboard.writeText(shopUrl.value);
    ui.success("คัดลอกลิงก์ร้านแล้ว");
  } catch {
    ui.notify("คัดลอกไม่สำเร็จ", "warning");
  }
}

async function onPickLogo(files: File | File[] | null) {
  const file = Array.isArray(files) ? files[0] : files;
  if (!file) return;
  receiptLogoUploading.value = true;
  try {
    const res = await uploadApi.crabImage(file);
    receiptForm.value.logoUrl = res.url;
  } catch (e) {
    ui.error(e);
  } finally {
    receiptLogoUploading.value = false;
  }
}

// ── จัดลำดับบล็อก (ข้อ 3.5): ลากวาง + ปุ่มลูกศร ──
const dragIdx = ref<number | null>(null);
function onBlockDragStart(i: number) {
  dragIdx.value = i;
}
function onBlockDrop(i: number) {
  if (dragIdx.value == null || dragIdx.value === i) return;
  const arr = [...receiptForm.value.blockOrder];
  const [moved] = arr.splice(dragIdx.value, 1);
  arr.splice(i, 0, moved);
  receiptForm.value.blockOrder = arr;
  dragIdx.value = null;
}
function moveBlock(i: number, dir: -1 | 1) {
  const j = i + dir;
  const arr = [...receiptForm.value.blockOrder];
  if (j < 0 || j >= arr.length) return;
  [arr[i], arr[j]] = [arr[j], arr[i]];
  receiptForm.value.blockOrder = arr;
}

// พรีวิวสด (ใช้ค่าในฟอร์ม ไม่ใช่ค่าที่บันทึกแล้ว)
const sampleDocOpts: DocOpts = {
  kind: "receipt",
  docNo: "RC-00001",
  date: new Date().toLocaleDateString("th-TH", {
    day: "numeric",
    month: "long",
    year: "numeric",
  }),
  buyer: { name: "คุณลูกค้า ตัวอย่าง", phone: "08x-xxx-xxxx" },
  items: [
    { code: "A1", typeLabel: typeFull.EGG, khit: "6.0 ขีด", kg: "0.600", price: "300.00" },
    { code: "A2", typeLabel: typeFull.MEAT, khit: "5.0 ขีด", kg: "0.500", price: "250.00" },
  ],
  eggCount: 1,
  meatCount: 1,
  totalKg: "1.100",
  pricePerKg: 500,
  total: 550,
};
const receiptPreviewMarkup = computed(() => {
  const cfg: ReceiptCfg = {
    shopName: receiptForm.value.shopName.trim() || null,
    logoUrl: receiptForm.value.logoUrl,
    color: receiptForm.value.color || DEFAULT_ACCENT,
    footerNote: receiptForm.value.footerNote.trim() || null,
    blockOrder: receiptForm.value.blockOrder,
  };
  return buildDocMarkup(sampleDocOpts, cfg, brandFallback.value);
});

async function saveReceiptSettings() {
  if (activeId.value == null) return;
  receiptSaving.value = true;
  try {
    const payload: ReceiptSettings = {
      shopName: receiptForm.value.shopName.trim() || null,
      logoUrl: receiptForm.value.logoUrl || null,
      color: receiptForm.value.color || null,
      footerNote: receiptForm.value.footerNote.trim() || null,
      blockOrder: receiptForm.value.blockOrder,
      priceEgg: receiptForm.value.priceEgg,
      priceMeat: receiptForm.value.priceMeat,
    };
    // บันทึก receiptSettings + เปิด/ปิดร้าน public พร้อมกัน (backend gen slug ตอนเปิดครั้งแรก)
    await systemApi.update(activeId.value, {
      receiptSettings: payload,
      publicEnabled: receiptForm.value.publicEnabled,
    });
    await systemStore.load(true);
    await refreshQr(); // slug อาจเพิ่งถูกสร้าง → gen QR ใหม่
    ui.success("บันทึกการตั้งค่าใบเสร็จแล้ว");
  } catch (e) {
    ui.error(e);
  } finally {
    receiptSaving.value = false;
  }
}
</script>

<template>
  <div>
    <h1 class="text-h5 font-weight-bold mb-4">คู่ค้า & ขายปู</h1>
    <v-alert v-if="error" type="error" variant="tonal" class="mb-4">{{
      error
    }}</v-alert>

    <v-tabs v-model="tab" color="primary" class="mb-4">
      <v-tab value="txns">ซื้อขาย</v-tab>
      <v-tab value="contacts">คู่ค้า</v-tab>
    </v-tabs>

    <!-- ════════ ซื้อขาย ════════ -->
    <template v-if="tab === 'txns'">
      <div class="txn-header mb-3">
        <div class="d-flex align-start ga-2 txn-hint">
          <v-icon
            icon="mdi-information-outline"
            size="small"
            color="medium-emphasis"
            class="mt-1"
          />
          <span class="text-caption text-medium-emphasis">
            กด "จองปู" เพื่อกันปูให้ลูกค้าก่อน → ปูที่จองจะไม่ถูกดึงให้คนอื่น → กด "ยืนยันการขาย" ตอนขายจริง
          </span>
        </div>
        <div class="d-flex ga-2 txn-actions">
          <!-- ข้อ 3: ตั้งค่าใบเสร็จ -->
          <v-btn
            data-tour="receipt-settings"
            variant="text"
            prepend-icon="mdi-cog-outline"
            :block="mobile"
            @click="openReceiptSettings"
            >ตั้งค่าใบเสร็จ</v-btn
          >
          <!-- ข้อ 5: จองปู (แทนขายทันที) -->
          <v-btn
            data-tour="sell"
            color="success"
            variant="flat"
            prepend-icon="mdi-bookmark-plus"
            :block="mobile"
            @click="openSell"
            >จองปู</v-btn
          >
        </div>
      </div>
      <v-card>
        <v-table v-if="!loading" class="freeze-first">
          <!-- ข้อ 11.1 เรียง: คู่ค้า / จัดการ / รวม / จำนวน / ประเภท / สถานะ -->
          <thead>
            <tr>
              <th>คู่ค้า</th>
              <th>จัดการ</th>
              <th class="text-right">รวม</th>
              <th class="text-right">จำนวน</th>
              <th>ประเภท</th>
              <th>สถานะ</th>
            </tr>
          </thead>
          <tbody>
            <tr v-for="t in txns" :key="t.id">
              <td>{{ contactName(t.contactId) }}</td>
              <td class="text-no-wrap">
                <!-- ข้อ 3.6: ดูใบเสร็จ/ใบเสนอราคาย้อนหลัง -->
                <v-btn
                  v-if="txnHasDoc(t)"
                  size="x-small"
                  variant="text"
                  color="primary"
                  icon="mdi-file-document-outline"
                  :title="t.status === 'DONE' ? 'ใบเสร็จ' : 'ใบเสนอราคา'"
                  @click="openTxnDoc(t)"
                />
                <!-- ข้อ 5: การจอง (SELL/CONFIRMED) → ยืนยันขาย / แก้ไข / ยกเลิกจอง -->
                <template v-if="isReservation(t)">
                  <!-- ข้อ 2.2: รูปรวมของปูที่จองในใบนี้ -->
                  <v-btn
                    size="x-small"
                    variant="text"
                    color="primary"
                    icon="mdi-image-multiple-outline"
                    title="รูปรวมปูที่จอง"
                    @click="makeTxnMontage(t)"
                  />
                  <v-btn
                    size="x-small"
                    variant="flat"
                    color="success"
                    class="me-1"
                    prepend-icon="mdi-cash-check"
                    :loading="txnBusyId === t.id"
                    @click="finalizeSale(t)"
                  >
                    ยืนยันขาย
                  </v-btn>
                  <v-btn
                    size="x-small"
                    variant="text"
                    color="primary"
                    icon="mdi-pencil"
                    title="แก้ไขการจอง"
                    @click="openEditReservation(t)"
                  />
                  <v-btn
                    size="x-small"
                    variant="text"
                    color="error"
                    icon="mdi-bookmark-remove"
                    title="ยกเลิกการจอง"
                    :loading="txnBusyId === t.id"
                    @click="cancelReservation(t)"
                  />
                </template>
                <template v-else>
                  <v-btn
                    v-if="nextStatus[t.status] && t.kind === 'BUY'"
                    size="x-small"
                    variant="tonal"
                    color="primary"
                    class="me-1"
                    @click="advance(t)"
                  >
                    → {{ statusLabel({ ...t, status: nextStatus[t.status]! }) }}
                  </v-btn>
                  <v-btn
                    icon="mdi-delete"
                    size="x-small"
                    variant="text"
                    color="error"
                    @click="removeTxn(t)"
                  />
                </template>
              </td>
              <td class="text-right">{{ baht(t.totalPrice) }}</td>
              <td class="text-right">{{ t.qty }}</td>
              <td>{{ t.kind === "SELL" ? "ขาย" : "ซื้อ" }}</td>
              <td>
                <v-chip :color="statusColor[t.status]" size="x-small" label>{{
                  statusLabel(t)
                }}</v-chip>
              </td>
            </tr>
            <tr v-if="!txns.length">
              <td colspan="6" class="text-center text-medium-emphasis py-6">
                ยังไม่มีรายการซื้อขาย
              </td>
            </tr>
          </tbody>
        </v-table>
        <v-card-text v-else
          ><v-skeleton-loader type="table-row@4"
        /></v-card-text>
      </v-card>
    </template>

    <!-- ════════ คู่ค้า ════════ -->
    <template v-else>
      <v-alert type="info" variant="tonal" density="compact" class="mb-3">
        ⭐ <strong>ลูกค้าประจำ</strong> จะถูกเรียงขึ้นก่อน และสามารถ
        <strong>ล็อกปูให้เฉพาะคนนี้</strong> ได้ที่หน้ากล่องปู (เปิดปู →
        "ล็อกให้ลูกค้าประจำ") — ปูที่ล็อกไว้จะไม่ถูกดึงไปขายให้คนอื่น
      </v-alert>
      <div class="d-flex align-center mb-3 flex-wrap ga-2">
        <!-- ข้อ 2: chip กรองบทบาทคู่ค้า -->
        <v-chip-group
          v-model="contactFilter"
          mandatory
          selected-class="text-primary"
          class="flex-grow-0"
        >
          <v-chip
            v-for="o in contactFilterOptions"
            :key="o.value"
            :value="o.value"
            filter
            variant="outlined"
            size="small"
          >
            {{ o.title }}
          </v-chip>
        </v-chip-group>
        <v-spacer />
        <v-btn
          color="primary"
          prepend-icon="mdi-account-plus"
          @click="openContactCreate"
          >เพิ่มคู่ค้า</v-btn
        >
      </div>
      <v-card>
        <v-table v-if="!loading" class="freeze-first">
          <!-- ข้อ 11.2 เรียง: ชื่อ / จัดการ / เบอร์ / ลูกค้าประจำ / ประเภท -->
          <thead>
            <tr>
              <th>ชื่อ</th>
              <th>จัดการ</th>
              <th>เบอร์</th>
              <th>ลูกค้าประจำ</th>
              <th>ประเภท</th>
            </tr>
          </thead>
          <tbody>
            <tr v-for="c in filteredContacts" :key="c.id">
              <td>{{ c.name }}</td>
              <td>
                <v-btn
                  icon="mdi-pencil"
                  size="x-small"
                  variant="text"
                  @click="openContactEdit(c)"
                />
              </td>
              <td>{{ c.phone ?? "—" }}</td>
              <td>
                <v-icon
                  v-if="c.isRegular"
                  icon="mdi-star"
                  color="amber"
                  size="small"
                />
              </td>
              <td>
                {{
                  c.type === "BUYER"
                    ? "คนรับซื้อปูแน่น"
                    : c.type === "SELLER"
                      ? "ผู้ขายปูอ่อน"
                      : "ทั้งคู่"
                }}
              </td>
            </tr>
            <tr v-if="!filteredContacts.length">
              <td colspan="5" class="text-center text-medium-emphasis py-6">
                ยังไม่มีคู่ค้า
              </td>
            </tr>
          </tbody>
        </v-table>
        <v-card-text v-else
          ><v-skeleton-loader type="table-row@4"
        /></v-card-text>
      </v-card>
    </template>

    <!-- dialog ขายปู -->
    <v-dialog
      v-model="sellDialog"
      :fullscreen="mobile"
      :max-width="mobile ? undefined : 720"
      scrollable
    >
      <v-card>
        <v-card-title>{{ editingTxnId ? "แก้ไขการจอง" : "จองปู — ระบบดึงปูให้อัตโนมัติ" }}</v-card-title>
        <v-divider />
        <v-card-text>
          <v-select
            v-model="sellForm.buyerId"
            :items="buyerItems"
            label="ผู้ซื้อ"
            prepend-inner-icon="mdi-account-cash"
            variant="outlined"
            density="comfortable"
            :disabled="editingTxnId != null"
            :hint="editingTxnId != null ? 'เปลี่ยนผู้ซื้อไม่ได้ — ถ้าต้องการ ให้ยกเลิกการจองแล้วจองใหม่' : undefined"
            :persistent-hint="editingTxnId != null"
          />

          <!-- ข้อ 8: เหลือแค่ระบุเป็นจำนวนตัว / ระบุเป็นกิโล (ตัดโหมด count/weight/สเปกลูกค้าออก) -->
          <v-btn-toggle
            v-model="sellForm.specUnit"
            mandatory
            divided
            density="compact"
            class="mb-2"
          >
            <v-btn value="kg" size="small">ระบุเป็นกิโล</v-btn>
            <v-btn value="count" size="small">ระบุเป็นจำนวนตัว</v-btn>
          </v-btn-toggle>
          <v-row dense>
            <v-col cols="6" sm="3">
              <v-text-field
                v-model.number="sellForm.reqEgg"
                type="number"
                label="ปูไข่ (ตัวเมีย)"
                prepend-inner-icon="mdi-egg"
                :suffix="sellForm.specUnit === 'kg' ? 'กก.' : 'ตัว'"
                variant="outlined"
                density="comfortable"
                hide-details
              />
            </v-col>
            <v-col cols="6" sm="3">
              <v-text-field
                v-model.number="sellForm.reqEggPct"
                type="number"
                label="%ไข่ ขั้นต่ำ"
                prepend-inner-icon="mdi-percent"
                suffix="%"
                variant="outlined"
                density="comfortable"
                hide-details
                clearable
              />
            </v-col>
            <v-col cols="6" sm="3">
              <v-text-field
                v-model.number="sellForm.reqMeat"
                type="number"
                label="ปูเนื้อ (ตัวผู้)"
                prepend-inner-icon="mdi-podium"
                :suffix="sellForm.specUnit === 'kg' ? 'กก.' : 'ตัว'"
                variant="outlined"
                density="comfortable"
                hide-details
              />
            </v-col>
          </v-row>

          <v-switch
            v-model="sellForm.includeFattening"
            label="รวมตัวที่ยังขุนอยู่ด้วย (ปกติดึงเฉพาะ 'พร้อมขาย')"
            color="primary"
            density="compact"
            hide-details
            class="my-1"
          />

          <!-- กรองไซส์ -->
          <v-row dense class="align-center">
            <v-col cols="6" sm="4">
              <v-text-field
                v-model.number="sellForm.minKhit"
                type="number"
                label="ไซส์ตั้งแต่ (ขีด)"
                prepend-inner-icon="mdi-arrow-down-bold"
                variant="outlined"
                density="comfortable"
                hide-details
                clearable
              />
            </v-col>
            <v-col cols="6" sm="4">
              <v-text-field
                v-model.number="sellForm.maxKhit"
                type="number"
                label="ถึง (ขีด)"
                prepend-inner-icon="mdi-arrow-up-bold"
                variant="outlined"
                density="comfortable"
                hide-details
                clearable
              />
            </v-col>
            <v-col cols="12" sm="4" class="text-caption text-medium-emphasis"
              >1 ขีด = 100 ก. · เว้นว่าง = ทุกไซส์</v-col
            >
          </v-row>

          <!-- เตือนขาด (count/weight) -->
          <v-alert
            v-if="shortfall > 0"
            type="warning"
            variant="tonal"
            density="compact"
            class="mt-2 mb-1"
          >
            ⚠️ ยังไม่ถึงเป้า — ขาดอีก
            {{
              sellForm.mode === "count"
                ? shortfall + " ตัว"
                : shortfall + " กก."
            }}
          </v-alert>
          <!-- เตือนขาดตามสเปก (ข้อ 3.2) -->
          <v-alert
            v-if="specShortfall.length"
            type="warning"
            variant="tonal"
            density="compact"
            class="mt-2 mb-1"
          >
            ⚠️ ในระบบมีไม่พอตามสเปก —
            <span v-for="(s, i) in specShortfall" :key="i">
              ขาด <strong>{{ s.label }}</strong> อีก {{ s.missing
              }}{{ i < specShortfall.length - 1 ? " · " : "" }}
            </span>
          </v-alert>

          <!-- ข้อ 1.1: 2 ช่องนี้ = "ตั้งยอดแล้วแบ่งให้" — ยอดจริงของใบคิดจากราคารายตัวในตารางด้านล่าง -->
          <v-row dense class="mt-1">
            <v-col cols="6"
              ><v-text-field
                v-model.number="sellForm.pricePerKg"
                type="number"
                label="ราคา/กก."
                hint="กรอกแล้วแบ่งราคารายตัวให้"
                persistent-hint
                prepend-inner-icon="mdi-cash"
                variant="outlined"
                density="comfortable"
                prefix="฿"
            /></v-col>
            <v-col cols="6"
              ><v-text-field
                v-model.number="sellForm.totalOverride"
                type="number"
                label="หรือใส่ราคารวมเอง"
                hint="แบ่งตามน้ำหนักให้อัตโนมัติ"
                persistent-hint
                prepend-inner-icon="mdi-cash-multiple"
                variant="outlined"
                density="comfortable"
                prefix="฿"
                clearable
            /></v-col>
          </v-row>

          <div class="d-flex align-center flex-wrap ga-1 mb-1">
            <span
              class="text-caption text-medium-emphasis flex-grow-1"
              style="min-width: 140px"
            >
              เลือก <strong>{{ picked.length }}</strong> /
              {{ candidates.length }} ตัว (ไข่ {{ pickedEggCount }} · เนื้อ
              {{ pickedMeatCount }})
            </span>
            <!-- ข้อ 2.1: รูปรวมของปูที่กำลังจะจอง -->
            <v-btn
              size="x-small"
              variant="text"
              prepend-icon="mdi-image-multiple-outline"
              :disabled="picked.length === 0"
              @click="makePickedMontage"
              >รูปรวม</v-btn
            >
            <v-btn
              size="x-small"
              variant="text"
              prepend-icon="mdi-auto-fix"
              @click="autoPick"
              >เลือกอัตโนมัติ</v-btn
            >
            <!-- ข้อ 1.1: เกลี่ยราคาใหม่ตามน้ำหนักทั้งใบ -->
            <v-btn
              size="x-small"
              variant="text"
              prepend-icon="mdi-scale-balance"
              :disabled="picked.length === 0"
              @click="reallocatePrices"
              >แบ่งตามน้ำหนักใหม่</v-btn
            >
          </div>
          <div
            style="max-height: 260px; overflow: auto"
            class="mb-3 border rounded"
          >
            <v-table density="compact">
              <thead>
                <tr>
                  <th style="width: 40px"></th>
                  <th>รหัส</th>
                  <th>ชนิด</th>
                  <th class="text-right">ไซส์</th>
                  <th class="text-right">ความแน่น/ไข่</th>
                  <th class="text-right">น้ำหนัก (g)</th>
                  <th class="text-right" style="min-width: 116px">ราคา (฿)</th>
                </tr>
              </thead>
              <tbody>
                <tr
                  v-for="c in candidates"
                  :key="c.id"
                  :class="selectedIds.has(c.id) ? 'bg-green-lighten-5' : ''"
                  style="cursor: pointer"
                  @click="togglePick(c.id)"
                >
                  <td>
                    <v-checkbox-btn
                      :model-value="selectedIds.has(c.id)"
                      density="compact"
                      hide-details
                      @click.stop="togglePick(c.id)"
                    />
                  </td>
                  <td>
                    <!-- ข้อ 3.1.1: จุดสีเคเบิ้ลไทล์ -->
                    <span
                      class="tie-dot"
                      :style="{ background: c.cableTieColor || DEFAULT_DOT }"
                    />
                    {{ c.code ?? "#" + c.id }}
                    <v-icon
                      v-if="
                        c.lockedForBuyerId === sellForm.buyerId &&
                        sellForm.buyerId != null
                      "
                      icon="mdi-lock"
                      size="x-small"
                      color="amber-darken-2"
                      :title="'ล็อกให้ ' + lockedName(c.lockedForBuyerId)"
                    />
                    <v-chip
                      v-if="c.status === 'FATTENING'"
                      size="x-small"
                      label
                      color="grey"
                      class="ml-1"
                      >ขุนอยู่</v-chip
                    >
                  </td>
                  <td>{{ typeFull[c.type] }}</td>
                  <td class="text-right">{{ khitLabel(c.weightG) }}</td>
                  <td class="text-right">{{ firmnessLabel(c) }}</td>
                  <td class="text-right">{{ num(c.weightG) }}</td>
                  <!-- ข้อ 1.1: แก้ราคาปูรายตัว — ต้อง .stop ทุก event ไม่งั้นพิมพ์ราคาแล้วแถวถูกติ๊กออก -->
                  <td class="text-right" @click.stop>
                    <v-text-field
                      v-if="selectedIds.has(c.id)"
                      v-model.number="crabPrices[c.id]"
                      type="number"
                      density="compact"
                      variant="outlined"
                      hide-details
                      class="price-input"
                      @click.stop
                      @keydown.stop
                      @update:model-value="priceEdited = true"
                    />
                    <span v-else class="text-medium-emphasis">—</span>
                  </td>
                </tr>
                <tr v-if="!candidates.length">
                  <td colspan="7" class="text-center text-medium-emphasis py-3">
                    ไม่มีปูที่ตรงเงื่อนไขในระบบนี้
                  </td>
                </tr>
              </tbody>
            </v-table>
          </div>

          <!-- preview กำไร (ภายใน ไม่ออกใบเสนอราคา) -->
          <v-card
            variant="tonal"
            :color="sellProfit >= 0 ? 'success' : 'error'"
          >
            <v-card-text class="py-3">
              <div class="d-flex justify-space-between">
                <span>ดึงได้</span
                ><strong
                  >{{ picked.length }} ตัว · {{ num(pickedSumKg) }} กก.</strong
                >
              </div>
              <div class="d-flex justify-space-between">
                <span>รายรับ (ผลบวกราคารายตัว)</span
                ><strong>{{ baht(sellRevenue) }}</strong>
              </div>
              <div
                v-if="picked.length"
                class="d-flex justify-space-between text-caption text-medium-emphasis"
              >
                <span>เฉลี่ย/ตัว {{ baht(sellAvgPerCrab) }}</span>
                <span v-if="pickedSumKg > 0">เฉลี่ย/กก. {{ baht(sellAvgPerKg) }}</span>
              </div>
              <div class="d-flex justify-space-between">
                <span>ต้นทุนรวม</span><span>{{ baht(pickedSumCost) }}</span>
              </div>
              <div class="d-flex justify-space-between text-h6">
                <span>กำไร</span><strong>{{ baht(sellProfit) }}</strong>
              </div>
            </v-card-text>
          </v-card>
        </v-card-text>
        <v-divider />
        <v-card-actions>
          <v-btn @click="sellDialog = false">ยกเลิก</v-btn>
          <v-spacer />
          <!-- ข้อ 3.3: พรีวิวใบเสนอราคา -->
          <v-btn
            variant="tonal"
            color="primary"
            prepend-icon="mdi-file-document-outline"
            :disabled="picked.length === 0"
            @click="previewQuotation"
          >
            ใบเสนอราคา
          </v-btn>
          <v-btn
            color="success"
            variant="flat"
            :loading="sellSaving"
            :disabled="picked.length === 0 || sellForm.buyerId == null"
            @click="saveReservation"
          >
            {{ editingTxnId ? "บันทึกการจอง" : "จองปู " + picked.length + " ตัว" }}
          </v-btn>
        </v-card-actions>
      </v-card>
    </v-dialog>

    <!-- dialog คู่ค้า -->
    <v-dialog
      v-model="contactDialog"
      :fullscreen="mobile"
      :max-width="mobile ? undefined : 460"
    >
      <v-card>
        <v-card-title>{{
          contactForm.id ? "แก้ไขคู่ค้า" : "เพิ่มคู่ค้า"
        }}</v-card-title>
        <v-card-text>
          <v-text-field
            v-model="contactForm.name"
            label="ชื่อ"
            prepend-inner-icon="mdi-account"
            variant="outlined"
            density="comfortable"
          />
          <v-select
            v-model="contactForm.type"
            :items="contactTypeOptions"
            label="ประเภท"
            prepend-inner-icon="mdi-account-group-outline"
            variant="outlined"
            density="comfortable"
          />
          <v-text-field
            v-model="contactForm.phone"
            label="เบอร์โทร"
            prepend-inner-icon="mdi-phone"
            variant="outlined"
            density="comfortable"
          />
          <v-switch
            v-model="contactForm.isRegular"
            label="ลูกค้าประจำ (ล็อกออเดอร์ให้ได้)"
            color="primary"
            hide-details
            class="mb-2"
          />
          <v-textarea
            v-model="contactForm.note"
            label="หมายเหตุ"
            prepend-inner-icon="mdi-note-text-outline"
            variant="outlined"
            density="comfortable"
            rows="2"
          />
        </v-card-text>
        <v-card-actions>
          <v-spacer />
          <v-btn @click="contactDialog = false">ยกเลิก</v-btn>
          <v-btn color="primary" :loading="contactSaving" @click="saveContact"
            >บันทึก</v-btn
          >
        </v-card-actions>
      </v-card>
    </v-dialog>

    <!-- พื้นที่ off-screen สำหรับ render เอกสารเป็นรูป (ข้อ 4/5) -->
    <div class="farmdoc-offscreen" aria-hidden="true">
      <div ref="captureEl" class="farmdoc" :style="{ '--fd-accent': receiptCfg.color }" v-html="docMarkup" />
    </div>

    <!-- dialog เอกสาร (รูป) — ดาวน์โหลด/คัดลอก/แชร์ -->
    <v-dialog v-model="docDialog" max-width="560" scrollable>
      <v-card>
        <v-card-title class="d-flex align-center">
          <v-icon icon="mdi-file-document-outline" class="me-2" />
          <span>{{ docTitle }}</span>
          <v-spacer />
          <v-btn
            icon="mdi-close"
            size="small"
            variant="text"
            @click="docDialog = false"
          />
        </v-card-title>
        <v-divider />
        <v-card-text class="doc-preview-area">
          <div v-if="docGenerating" class="text-center py-10">
            <v-progress-circular indeterminate color="primary" />
            <div class="text-caption mt-2">กำลังสร้างเอกสาร…</div>
          </div>
          <img
            v-else-if="docImage"
            :src="docImage"
            class="doc-preview-img"
            alt="เอกสาร"
          />
        </v-card-text>
        <v-divider />
        <v-card-actions class="flex-wrap ga-1">
          <v-btn
            variant="text"
            prepend-icon="mdi-download"
            :disabled="!docImage"
            @click="downloadImage"
            >ดาวน์โหลดรูป</v-btn
          >
          <v-btn
            variant="text"
            prepend-icon="mdi-content-copy"
            :disabled="!docBlob"
            @click="copyImage"
            >คัดลอกรูป</v-btn
          >
          <v-spacer />
          <v-btn
            v-if="canShare"
            color="primary"
            variant="flat"
            prepend-icon="mdi-share-variant"
            :disabled="!docBlob"
            @click="shareImage"
            >แชร์</v-btn
          >
        </v-card-actions>
      </v-card>
    </v-dialog>

    <!-- ════════ dialog รูปรวมปูที่จอง (ข้อ 2.1–2.3) ════════ -->
    <v-dialog v-model="montageDialog" max-width="620" scrollable>
      <v-card>
        <v-card-title class="d-flex align-center">
          <v-icon icon="mdi-image-multiple" class="me-2" />
          <span>รูปปูที่จอง (รวม)</span>
          <v-spacer />
          <v-btn icon="mdi-close" size="small" variant="text" @click="montageDialog = false" />
        </v-card-title>
        <v-divider />
        <v-card-text class="doc-preview-area">
          <div v-if="montageBusy" class="text-center py-10">
            <v-progress-circular indeterminate color="primary" />
            <div class="text-caption mt-2">กำลังสร้างรูปรวม…</div>
          </div>
          <img v-else-if="montageImage" :src="montageImage" class="doc-preview-img" alt="รูปรวม" />
        </v-card-text>
        <v-divider />
        <v-card-actions class="flex-wrap ga-1">
          <v-btn variant="text" prepend-icon="mdi-download" :disabled="!montageBlob" @click="downloadMontage">ดาวน์โหลด</v-btn>
          <v-btn variant="text" prepend-icon="mdi-content-copy" :disabled="!montageBlob" @click="copyMontage">คัดลอกรูป</v-btn>
          <v-spacer />
          <v-btn v-if="canShare" color="primary" variant="flat" prepend-icon="mdi-share-variant" :disabled="!montageBlob" @click="shareMontage">แชร์</v-btn>
        </v-card-actions>
      </v-card>
    </v-dialog>

    <!-- ════════ dialog ตั้งค่าใบเสร็จ (ข้อ 3) ════════ -->
    <v-dialog
      v-model="receiptDialog"
      :fullscreen="mobile"
      :max-width="mobile ? undefined : 900"
      scrollable
    >
      <v-card>
        <v-card-title class="d-flex align-center">
          <v-icon icon="mdi-receipt-text-edit" class="me-2" />
          <span>ตั้งค่าใบเสร็จ / ใบเสนอราคา</span>
          <v-spacer />
          <v-btn icon="mdi-close" size="small" variant="text" @click="receiptDialog = false" />
        </v-card-title>
        <v-divider />
        <v-card-text>
          <v-row>
            <!-- ฟอร์มตั้งค่า -->
            <v-col cols="12" md="6">
              <div class="text-caption text-medium-emphasis mb-1">ชื่อร้าน (3.3)</div>
              <v-text-field
                v-model="receiptForm.shopName"
                placeholder="เว้นว่าง = ฟาร์มปูคอนโด · ชื่อระบบ"
                prepend-inner-icon="mdi-storefront-outline"
                variant="outlined"
                density="comfortable"
                hide-details
                class="mb-3"
              />

              <div class="text-caption text-medium-emphasis mb-1">โลโก้ร้าน (3.1)</div>
              <div class="d-flex align-center ga-3 mb-3">
                <div class="logo-box">
                  <img v-if="receiptForm.logoUrl" :src="receiptForm.logoUrl" class="logo-img" />
                  <v-icon v-else icon="mdi-image-outline" color="grey" />
                </div>
                <div class="flex-grow-1">
                  <v-file-input
                    accept="image/*"
                    label="อัปโหลดโลโก้"
                    variant="outlined"
                    density="compact"
                    hide-details
                    prepend-icon="mdi-camera"
                    :loading="receiptLogoUploading"
                    :disabled="receiptLogoUploading"
                    @update:model-value="onPickLogo($event)"
                  />
                  <v-btn
                    v-if="receiptForm.logoUrl"
                    size="x-small"
                    variant="text"
                    color="error"
                    prepend-icon="mdi-close"
                    class="mt-1"
                    @click="receiptForm.logoUrl = null"
                    >เอาโลโก้ออก</v-btn
                  >
                </div>
              </div>

              <div class="text-caption text-medium-emphasis mb-1">สีเอกสาร (3.2)</div>
              <div class="d-flex flex-wrap ga-2 align-center mb-3">
                <button
                  v-for="col in COLOR_PRESETS"
                  :key="col"
                  type="button"
                  class="color-swatch"
                  :class="{ 'color-selected': receiptForm.color === col }"
                  :style="{ background: col }"
                  @click="receiptForm.color = col"
                />
                <input v-model="receiptForm.color" type="color" class="color-input" title="เลือกสีเอง" />
              </div>

              <div class="text-caption text-medium-emphasis mb-1">หมายเหตุมุมซ้ายล่าง (3.4)</div>
              <v-textarea
                v-model="receiptForm.footerNote"
                placeholder="เว้นว่าง = ใช้ข้อความมาตรฐาน"
                prepend-inner-icon="mdi-text-box-outline"
                variant="outlined"
                density="comfortable"
                rows="2"
                hide-details
                class="mb-3"
              />

              <div class="text-caption text-medium-emphasis mb-1">
                ลำดับบล็อก (3.5) — ลากเพื่อสลับ หรือใช้ลูกศร
              </div>
              <div class="block-list">
                <div
                  v-for="(k, i) in receiptForm.blockOrder"
                  :key="k"
                  class="block-item"
                  :class="{ 'block-dragging': dragIdx === i }"
                  draggable="true"
                  @dragstart="onBlockDragStart(i)"
                  @dragover.prevent
                  @drop="onBlockDrop(i)"
                >
                  <v-icon icon="mdi-drag" size="small" class="block-handle" />
                  <span class="block-name">{{ i + 1 }}. {{ BLOCK_LABELS[k] }}</span>
                  <v-spacer />
                  <v-btn icon="mdi-arrow-up" size="x-small" variant="text" :disabled="i === 0" @click="moveBlock(i, -1)" />
                  <v-btn icon="mdi-arrow-down" size="x-small" variant="text" :disabled="i === receiptForm.blockOrder.length - 1" @click="moveBlock(i, 1)" />
                </div>
              </div>

              <!-- ── หน้าร้าน public (QR) — ข้อ 5 ── -->
              <v-divider class="my-4" />
              <div class="d-flex align-center mb-1">
                <v-icon icon="mdi-storefront-outline" size="small" class="me-1" />
                <span class="text-subtitle-2 font-weight-bold">หน้าร้าน public (ให้ลูกค้าแสกน QR)</span>
              </div>
              <v-switch
                v-model="receiptForm.publicEnabled"
                color="primary"
                density="compact"
                hide-details
                :label="receiptForm.publicEnabled ? 'เปิดร้าน (ลูกค้าเข้าดูได้)' : 'ปิดร้าน'"
                class="mb-1"
              />
              <div class="text-caption text-medium-emphasis mb-2">
                ตั้งราคาต่อกิโลกรัมของปูแต่ละชนิด — ใช้คำนวณราคาบนหน้าร้านและใบเสร็จ
              </div>
              <v-row dense>
                <v-col cols="6">
                  <v-text-field v-model.number="receiptForm.priceEgg" type="number" label="ราคา/กก. ปูไข่" variant="outlined" density="compact" hide-details suffix="บาท" prepend-inner-icon="mdi-egg" />
                </v-col>
                <v-col cols="6">
                  <v-text-field v-model.number="receiptForm.priceMeat" type="number" label="ราคา/กก. ปูเนื้อ" variant="outlined" density="compact" hide-details suffix="บาท" prepend-inner-icon="mdi-podium" />
                </v-col>
              </v-row>
              <div v-if="shopUrl" class="mt-3 d-flex ga-3 align-center flex-wrap">
                <img v-if="qrDataUrl" :src="qrDataUrl" alt="QR ร้าน" class="shop-qr" />
                <div class="flex-grow-1" style="min-width: 180px">
                  <div class="text-caption text-medium-emphasis">ลิงก์ร้าน (แสกน QR หรือส่งลิงก์)</div>
                  <a :href="shopUrl" target="_blank" class="text-body-2">{{ shopUrl }}</a>
                  <div class="mt-1">
                    <v-btn size="x-small" variant="tonal" prepend-icon="mdi-content-copy" @click="copyShopLink">คัดลอกลิงก์</v-btn>
                  </div>
                </div>
              </div>
              <div v-else-if="receiptForm.publicEnabled" class="text-caption text-medium-emphasis mt-2">
                กด "บันทึก" เพื่อเปิดร้านและสร้างลิงก์/QR
              </div>
            </v-col>

            <!-- พรีวิวสด -->
            <v-col cols="12" md="6">
              <div class="text-caption text-medium-emphasis mb-1">ตัวอย่าง (อัปเดตสด)</div>
              <div class="receipt-preview">
                <div
                  class="receipt-preview-inner farmdoc"
                  :style="{ '--fd-accent': receiptForm.color }"
                  v-html="receiptPreviewMarkup"
                />
              </div>
            </v-col>
          </v-row>
        </v-card-text>
        <v-divider />
        <v-card-actions>
          <v-spacer />
          <v-btn variant="text" @click="receiptDialog = false">ยกเลิก</v-btn>
          <v-btn color="primary" variant="flat" :loading="receiptSaving" @click="saveReceiptSettings">
            บันทึก
          </v-btn>
        </v-card-actions>
      </v-card>
    </v-dialog>
  </div>
</template>

<style scoped>
/* ข้อ 1.1: ช่องราคาต่อตัวในตารางเลือกปู — บีบให้พอดีแถวตาราง density=compact */
.price-input {
  min-width: 100px;
}
.price-input :deep(input) {
  text-align: right;
  font-size: 0.85rem;
  padding-block: 2px;
}
.tie-dot {
  display: inline-block;
  width: 10px;
  height: 10px;
  border-radius: 50%;
  border: 1px solid rgba(0, 0, 0, 0.25);
  margin-right: 4px;
  vertical-align: middle;
}
.doc-preview-area {
  background: #ececec;
  text-align: center;
  padding: 14px;
}
.doc-preview-img {
  max-width: 100%;
  box-shadow: 0 2px 14px rgba(0, 0, 0, 0.28);
  border-radius: 4px;
}

/* ── header แถบซื้อขาย (คำอธิบาย + ปุ่ม) responsive ── */
.txn-header {
  display: flex;
  align-items: center;
  gap: 12px;
}
.txn-hint {
  flex: 1 1 auto;
  min-width: 0;
}
.txn-actions {
  flex: 0 0 auto;
}
@media (max-width: 600px) {
  .txn-header {
    flex-direction: column;
    align-items: stretch;
  }
  .txn-actions {
    flex-direction: column;
  }
}

/* ── ตั้งค่าใบเสร็จ (ข้อ 3) ── */
.logo-box {
  width: 64px;
  height: 64px;
  border-radius: 8px;
  border: 1px solid rgba(128, 128, 128, 0.3);
  display: flex;
  align-items: center;
  justify-content: center;
  overflow: hidden;
  flex: 0 0 auto;
  background: rgba(128, 128, 128, 0.08);
}
.logo-img {
  width: 100%;
  height: 100%;
  object-fit: contain;
}
.shop-qr {
  width: 120px;
  height: 120px;
  border-radius: 8px;
  border: 1px solid rgba(128, 128, 128, 0.25);
  background: #fff;
  padding: 4px;
}
.color-swatch {
  width: 28px;
  height: 28px;
  border-radius: 50%;
  border: 2px solid rgba(0, 0, 0, 0.15);
  cursor: pointer;
  padding: 0;
}
.color-selected {
  outline: 3px solid rgba(var(--v-theme-primary), 0.9);
  outline-offset: 1px;
}
.color-input {
  width: 34px;
  height: 30px;
  border: none;
  background: none;
  cursor: pointer;
  padding: 0;
}
.block-list {
  display: flex;
  flex-direction: column;
  gap: 6px;
}
.block-item {
  display: flex;
  align-items: center;
  gap: 6px;
  padding: 6px 8px;
  border: 1px solid rgba(128, 128, 128, 0.3);
  border-radius: 8px;
  background: rgba(128, 128, 128, 0.06);
  cursor: grab;
}
.block-item.block-dragging {
  opacity: 0.5;
}
.block-handle {
  cursor: grab;
  opacity: 0.6;
}
.block-name {
  font-size: 0.85rem;
}
/* พรีวิวสด: .farmdoc กว้าง 720px → ย่อด้วย zoom ให้ layout ยุบตามจริง (พอดีกล่อง ไม่มีที่ว่างเกิน) */
.receipt-preview {
  border: 1px solid rgba(128, 128, 128, 0.25);
  border-radius: 8px;
  background: #ececec;
  overflow: auto;
  max-height: 460px;
  padding: 8px;
}
.receipt-preview-inner {
  zoom: 0.5;
  box-shadow: 0 1px 8px rgba(0, 0, 0, 0.2);
}
</style>

<!-- เอกสารใบเสร็จ/ใบเสนอราคา (.farmdoc) ย้ายไป styles/receipt.css (ใช้ร่วมหน้าร้าน public ข้อ 5) -->
