// ابزارهای تاریخ — همه محاسبات بر پایه منطقه زمانی تهران
const TZ = 'Asia/Tehran';
const isoFmt = new Intl.DateTimeFormat('en-CA', { timeZone: TZ, year: 'numeric', month: '2-digit', day: '2-digit' });

export function tehranTodayIso(d = new Date()) {
  return isoFmt.format(d); // YYYY-MM-DD
}

export function addDaysIso(iso, days) {
  const dt = new Date(iso + 'T12:00:00Z');
  dt.setUTCDate(dt.getUTCDate() + days);
  return dt.toISOString().slice(0, 10);
}

// روزهای از a تا b (مثبت = b بعد از a)
export function diffDays(aIso, bIso) {
  return Math.round((Date.parse(bIso + 'T12:00:00Z') - Date.parse(aIso + 'T12:00:00Z')) / 86400000);
}

export function isValidIsoDate(s) {
  return typeof s === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(s) && !Number.isNaN(Date.parse(s + 'T12:00:00Z'));
}

export const faNum = (n) => (n == null ? '' : String(n).replace(/[0-9]/g, (d) => '۰۱۲۳۴۵۶۷۸۹'[+d]));
