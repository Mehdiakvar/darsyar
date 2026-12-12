// ابزارهای مشترک فرانت — اعداد فارسی، تاریخ جلالی، برچسب‌ها
export const faNum = (n) => (n == null || n === '' ? '' : String(n).replace(/[0-9]/g, (d) => '۰۱۲۳۴۵۶۷۸۹'[+d]));

export const faFixed = (n, digits = 0) =>
  Number(n ?? 0).toLocaleString('fa-IR', { minimumFractionDigits: digits, maximumFractionDigits: digits });

const dt = (iso) => new Date(iso + (iso.length === 10 ? 'T12:00:00' : ''));

export const jalaliDate = (iso) => new Intl.DateTimeFormat('fa-IR', { year: 'numeric', month: 'long', day: 'numeric' }).format(dt(iso));
export const jalaliFull = (iso) => new Intl.DateTimeFormat('fa-IR', { dateStyle: 'full' }).format(dt(iso));
export const jalaliWeekday = (iso) => new Intl.DateTimeFormat('fa-IR', { weekday: 'long' }).format(dt(iso));
export const jalaliShort = (iso) => new Intl.DateTimeFormat('fa-IR', { month: 'short', day: 'numeric' }).format(dt(iso));
export const jalaliTime = (isoDateTime) =>
  new Intl.DateTimeFormat('fa-IR', { hour: '2-digit', minute: '2-digit' }).format(new Date(isoDateTime));

// حروف روز هفته (شنبه تا جمعه) بر اساس getDay
export const dowFromJs = (jsDay) => ['ش', 'ی', 'د', 'س', 'چ', 'پ', 'ج'][(jsDay + 1) % 7];

export const MASTERY = {
  0: { emoji: '⚪', text: 'ارزیابی نشده', cls: 'bg-slate-100 text-slate-500' },
  1: { emoji: '🔴', text: 'نیاز به بازآموزی', cls: 'bg-rose-50 text-rose-600' },
  2: { emoji: '🟡', text: 'نیاز به تمرین', cls: 'bg-amber-50 text-amber-600' },
  3: { emoji: '🟢', text: 'تسلط کامل', cls: 'bg-emerald-50 text-emerald-600' },
};

export const ACTIVITY = {
  pomodoro: { emoji: '🍅', text: 'تمرکز' },
  document: { emoji: '📄', text: 'اتمام بخش' },
  flashcard: { emoji: '🎴', text: 'مرور کارت' },
  blank_sheet: { emoji: '📝', text: 'برگه سفید' },
};

export const ROLE_TEXT = {
  study: 'روز مطالعه',
  off: 'تعطیل',
  buffer: 'مرور پایانی',
  exam: 'روز امتحان',
  past: 'امتحان گذشته',
  none: '—',
};

export function clampStr(s, n) {
  s = String(s || '');
  return s.length > n ? s.slice(0, n - 1) + '…' : s;
}
