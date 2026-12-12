// ماژول ۳ — موتور SM-2 (کد توافق‌شده؛ بدون هیچ تغییری در فرمول‌ها)
// امتیازها: دوباره q=0 | سخت q=3 | خوب q=4 | آسان q=5
import { addDaysIso } from './date.js';

export function sm2Next(card, quality, todayIso) {
  let n = card.repetitions | 0;
  let ef = Number(card.easiness) || 2.5;
  let i = card.interval_days | 0;

  if (quality < 3) {
    n = 0;
    i = 1; // فردا دوباره
  } else {
    if (n === 0) i = 1;
    else if (n === 1) i = 6;
    else i = Math.round(i * ef);
    n = n + 1;
  }

  ef = ef + (0.1 - (5 - quality) * (0.08 + (5 - quality) * 0.02));
  if (ef < 1.3) ef = 1.3;

  return {
    repetitions: n,
    easiness: Math.round(ef * 100) / 100,
    interval_days: i,
    next_review_date: addDaysIso(todayIso, i),
  };
}
