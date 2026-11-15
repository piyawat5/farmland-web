import type { WeatherPlace } from '@/lib/home'

// ════════════════════════════════════════════════════════════════════
//  อากาศ (การ์ดหน้าแรก P7) — Open-Meteo (ฟรี ไม่ต้องมี API key · เรียกจากเบราว์เซอร์ได้) เหมือน v1
//  ตำแหน่งฟาร์มจำใน uiPrefs.home.weather · ยังไม่ตั้ง = กรุงเทพฯ
//  จำผลไว้ 30 นาทีต่อแท็บ (เปิดหน้าแรกบ่อย ไม่ต้องยิงซ้ำ)
// ════════════════════════════════════════════════════════════════════

export const DEFAULT_PLACE: WeatherPlace = { lat: 13.7563, lng: 100.5018, name: 'กรุงเทพฯ' }

export type WeatherDay = { date: string; code: number; tmax: number; tmin: number; rain: number | null }
export type Weather = { temp: number; feels: number; humidity: number; code: number; days: WeatherDay[] }

/** รหัสอากาศ WMO → ไอคอน + คำไทย */
export function decodeWeather(code: number): { icon: string; text: string } {
  if (code === 0) return { icon: '☀️', text: 'ฟ้าใส' }
  if (code === 1) return { icon: '🌤️', text: 'แดดเป็นส่วนใหญ่' }
  if (code === 2) return { icon: '⛅', text: 'มีเมฆบางส่วน' }
  if (code === 3) return { icon: '☁️', text: 'เมฆมาก' }
  if (code === 45 || code === 48) return { icon: '🌫️', text: 'มีหมอก' }
  if (code >= 51 && code <= 57) return { icon: '🌦️', text: 'ฝนปรอย' }
  if (code >= 61 && code <= 67) return { icon: '🌧️', text: 'ฝนตก' }
  if (code >= 80 && code <= 82) return { icon: '🌧️', text: 'ฝนตกหนัก' }
  if (code >= 95) return { icon: '⛈️', text: 'พายุฝนฟ้าคะนอง' }
  return { icon: '☁️', text: 'มีเมฆ' }
}

const CACHE_KEY = 'farmland.v2.weather'
const CACHE_MS = 30 * 60_000

export async function fetchWeather(p: WeatherPlace): Promise<Weather> {
  const key = `${p.lat.toFixed(3)},${p.lng.toFixed(3)}`
  try {
    const c = JSON.parse(sessionStorage.getItem(CACHE_KEY) ?? 'null') as { key: string; at: number; data: Weather } | null
    if (c && c.key === key && Date.now() - c.at < CACHE_MS) return c.data
  } catch {
    /* ignore */
  }
  const url =
    `https://api.open-meteo.com/v1/forecast?latitude=${p.lat}&longitude=${p.lng}` +
    '&current=temperature_2m,relative_humidity_2m,apparent_temperature,weather_code' +
    '&daily=weather_code,temperature_2m_max,temperature_2m_min,precipitation_probability_max&timezone=auto&forecast_days=4'
  const res = await fetch(url)
  if (!res.ok) throw new Error(`HTTP ${res.status}`)
  const j = await res.json()
  const d = j.daily
  const data: Weather = {
    temp: Math.round(j.current.temperature_2m),
    feels: Math.round(j.current.apparent_temperature),
    humidity: Math.round(j.current.relative_humidity_2m),
    code: j.current.weather_code,
    days: (d.time as string[]).map((date, i) => ({
      date,
      code: d.weather_code[i],
      tmax: Math.round(d.temperature_2m_max[i]),
      tmin: Math.round(d.temperature_2m_min[i]),
      rain: d.precipitation_probability_max?.[i] ?? null,
    })),
  }
  try {
    sessionStorage.setItem(CACHE_KEY, JSON.stringify({ key, at: Date.now(), data }))
  } catch {
    /* ignore */
  }
  return data
}

/** ค้นชื่ออำเภอ/จังหวัด → พิกัด (Open-Meteo geocoding) */
export async function searchPlace(q: string): Promise<WeatherPlace[]> {
  const res = await fetch(`https://geocoding-api.open-meteo.com/v1/search?name=${encodeURIComponent(q)}&count=6&language=th&format=json`)
  if (!res.ok) throw new Error(`HTTP ${res.status}`)
  const j = (await res.json()) as { results?: { latitude: number; longitude: number; name: string; admin1?: string; country_code?: string }[] }
  return (j.results ?? []).map((r) => ({ lat: r.latitude, lng: r.longitude, name: [r.name, r.admin1].filter(Boolean).join(', ') }))
}

/** ตำแหน่งตอนนี้จาก GPS ของเครื่อง */
export function currentPosition(): Promise<{ lat: number; lng: number }> {
  return new Promise((resolve, reject) => {
    if (!navigator.geolocation) return reject(new Error('เครื่องนี้หาตำแหน่งไม่ได้'))
    navigator.geolocation.getCurrentPosition(
      (pos) => resolve({ lat: Math.round(pos.coords.latitude * 1000) / 1000, lng: Math.round(pos.coords.longitude * 1000) / 1000 }),
      (e) => reject(new Error(e.code === e.PERMISSION_DENIED ? 'ไม่ได้อนุญาตให้ใช้ตำแหน่ง' : 'หาตำแหน่งไม่สำเร็จ')),
      { timeout: 10_000, maximumAge: 600_000 },
    )
  })
}

/** คำเตือนสั้นๆ ที่เกี่ยวกับปู (โชว์เฉพาะวันที่ร้อน/ฝนหนักจริง) */
export function weatherHint(w: Weather): string | null {
  const today = w.days[0]
  if (!today) return null
  if (today.tmax >= 35) return `🌡️ ร้อนจัด ${today.tmax}° — ดูอุณหภูมิน้ำด้วย`
  if ((today.rain ?? 0) >= 80) return '🌧️ ฝนน่าจะตกหนัก — ระบบที่อยู่กลางแจ้ง ระวังน้ำฝนลง (ความเค็มลด)'
  return null
}
