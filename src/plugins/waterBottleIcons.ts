// ไอคอนขวดสารทดสอบน้ำ (SVG วาดเอง) — ทรงขวดอิงจากรีเอเจนต์ทดสอบน้ำจริง (ฝาเข้ม + คอคอด + ฉลากคาดกลาง)
// ใช้เป็น custom icon set ของ Vuetify (ดู plugins/vuetify.ts) — เรียกผ่านสตริง `water:<key>`
// ได้ทุกที่ที่รับ prop icon ปกติ (icon / prepend-icon / prepend-inner-icon) เหมือนไอคอน mdi ทั่วไป
// สีต่อพารามิเตอร์ตามที่ผู้ใช้กำหนด (2026-08-02): Mg/Ca=ม่วง, แอมโมเนีย=เขียว, pH=น้ำเงิน,
// อัลคาไลน์=เทา, ไนไตรท์=แดง, โพแทสเซียม=ขาว — เค็ม (SALINITY) ไม่ได้ระบุ เลือกฟ้าอมเขียวเอง
import { h, mergeProps, defineComponent } from 'vue'
import type { WaterParam } from '@/types/api'

interface BottleTheme {
  body: string
  cap: string
  label: string
  labelAccent: string
  stroke?: string
}

export type WaterBottleKey =
  | 'ph'
  | 'alkalinity'
  | 'magnesium'
  | 'calcium'
  | 'potassium'
  | 'salinity'
  | 'ammonia'
  | 'nitrite'

const BOTTLE_THEME: Record<WaterBottleKey, BottleTheme> = {
  ph: { body: '#1976d2', cap: '#232323', label: '#e8f1fc', labelAccent: '#0d47a1' },
  alkalinity: { body: '#6b7280', cap: '#232323', label: '#f1f2f4', labelAccent: '#3f4550' },
  magnesium: { body: '#8b5cf6', cap: '#232323', label: '#f3eefd', labelAccent: '#5b21b6' },
  calcium: { body: '#6d28d9', cap: '#232323', label: '#ece4fb', labelAccent: '#4c1d95' },
  potassium: { body: '#fafafa', cap: '#232323', label: '#e7e9ec', labelAccent: '#6b7280', stroke: '#8b93a1' },
  salinity: { body: '#0891b2', cap: '#232323', label: '#e0f7fa', labelAccent: '#075b6a' },
  ammonia: { body: '#16a34a', cap: '#232323', label: '#e6f7ec', labelAccent: '#166534' },
  nitrite: { body: '#dc2626', cap: '#232323', label: '#fbe6e6', labelAccent: '#991b1b' },
}

const WATER_PARAM_ICON_KEY: Record<WaterParam, WaterBottleKey> = {
  PH: 'ph',
  ALKALINITY: 'alkalinity',
  MAGNESIUM: 'magnesium',
  CALCIUM: 'calcium',
  POTASSIUM: 'potassium',
  SALINITY: 'salinity',
  AMMONIA: 'ammonia',
  NITRITE: 'nitrite',
}

/** ชื่อไอคอนขวด (ผูก set 'water') ของพารามิเตอร์น้ำ — ใช้กับ prop icon/prepend-inner-icon ได้ตรงๆ */
export function waterParamIcon(param: WaterParam): string {
  return `water:${WATER_PARAM_ICON_KEY[param]}`
}

const WaterBottleSvg = defineComponent({
  name: 'WaterBottleSvg',
  inheritAttrs: false,
  props: {
    icon: { type: String, required: true },
    // `type: null` = รับได้ทุกชนิด (Vue รู้จักรูปแบบนี้) — เลี่ยง PropType ที่ชนกับ IconSet.component ของ Vuetify (string | JSXComponent)
    tag: { type: null, required: true },
  },
  setup(props, { attrs }) {
    return () => {
      const t = BOTTLE_THEME[props.icon as WaterBottleKey] ?? BOTTLE_THEME.ph
      return h(
        props.tag,
        mergeProps(attrs, { style: null }),
        {
          default: () => [
            h(
              'svg',
              {
                class: 'v-icon__svg',
                xmlns: 'http://www.w3.org/2000/svg',
                viewBox: '0 0 24 24',
                role: 'img',
                'aria-hidden': 'true',
              },
              [
                // ฝาขวด (เข้มเสมอทุกสี) + ขอบฝา/ปลอกคอ
                h('rect', { x: 8.6, y: 1, width: 6.8, height: 3.2, rx: 1.1, fill: t.cap }),
                h('rect', { x: 8.2, y: 3.7, width: 7.6, height: 1, rx: 0.35, fill: t.cap }),
                // คอ + ไหล่ + ตัวขวด (เส้นเดียว)
                h('path', {
                  d: 'M9.6,4.7 H14.4 V5.7 L17.8,8.6 V19.3 A1.9,1.9 0 0 1 15.9,21.2 H8.1 A1.9,1.9 0 0 1 6.2,19.3 V8.6 L9.6,5.7 Z',
                  fill: t.body,
                  stroke: t.stroke ?? 'none',
                  'stroke-width': t.stroke ? 0.5 : 0,
                }),
                // แถบฉลากคาดกลาง-ล่าง (โทนอ่อน) + เส้นคาดหัวฉลาก (โทนเข้ม)
                h('rect', { x: 6.2, y: 13.2, width: 11.6, height: 5.9, fill: t.label }),
                h('rect', { x: 6.2, y: 13.2, width: 11.6, height: 1.15, fill: t.labelAccent }),
                // ประกายมันด้านซ้ายของตัวขวด
                h('rect', { x: 7.1, y: 9.3, width: 1.15, height: 9.4, rx: 0.55, fill: '#ffffff', opacity: 0.22 }),
              ],
            ),
          ],
        },
      )
    }
  },
})

export const waterIconSet = { component: WaterBottleSvg }
