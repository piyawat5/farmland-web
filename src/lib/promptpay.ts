// ════════════════════════════════════════════════════════════════════
//  QR พร้อมเพย์ (มาตรฐาน EMVCo ของ ธปท.) — สร้างในเครื่อง ไม่ต้องพึ่งบริการภายนอก
//  target = เบอร์มือถือ 10 หลัก หรือเลขบัตรประชาชน 13 หลัก
//  ใส่ amount → QR ล็อกยอดให้ (ลูกค้าไม่ต้องพิมพ์ยอดเอง โอนผิดยอดน้อยลง)
// ════════════════════════════════════════════════════════════════════

const field = (id: string, value: string) => id + String(value.length).padStart(2, '0') + value

function crc16(s: string): string {
  let crc = 0xffff
  for (let i = 0; i < s.length; i++) {
    crc ^= s.charCodeAt(i) << 8
    for (let j = 0; j < 8; j++) {
      crc = crc & 0x8000 ? (crc << 1) ^ 0x1021 : crc << 1
      crc &= 0xffff
    }
  }
  return crc.toString(16).toUpperCase().padStart(4, '0')
}

export function promptPayPayload(target: string, amount?: number | null): string {
  const digits = target.replace(/[^0-9]/g, '')
  const isId = digits.length >= 13
  // เบอร์มือถือ 0812345678 → 0066812345678 (13 หลัก)
  const account = isId ? digits : digits.replace(/^0/, '66').padStart(13, '0')
  const merchant = field('29', field('00', 'A000000677010111') + field(isId ? '02' : '01', account))
  const hasAmount = amount != null && amount > 0
  const body = [
    field('00', '01'),
    field('01', hasAmount ? '12' : '11'),
    merchant,
    field('58', 'TH'),
    field('53', '764'),
    hasAmount ? field('54', amount.toFixed(2)) : '',
  ].join('')
  const withCrcTag = `${body}6304`
  return withCrcTag + crc16(withCrcTag)
}
