// สติกเกอร์อารมณ์ของจดหมายในหมู่บ้าน (คีย์ตรงกับ backend: a–z ไม่เกิน 16 ตัว)
export const MOODS = [
  { key: 'heart', emoji: '❤️', label: 'ชอบมาก' },
  { key: 'crab', emoji: '🦀', label: 'ปูสวย' },
  { key: 'star', emoji: '⭐', label: 'สุดยอด' },
  { key: 'wave', emoji: '👋', label: 'ทักทาย' },
  { key: 'idea', emoji: '💡', label: 'มีไอเดีย' },
]

export const moodEmoji = (k?: string | null) => MOODS.find((m) => m.key === k)?.emoji ?? '✉️'
