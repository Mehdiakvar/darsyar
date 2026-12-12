// ماژول ۱ — زمان‌بند امتحان (فرمول‌های توافق‌شده؛ بازتوازن خودکار در هر درخواست)
// Available_Days = (Exam_Date - Current_Date) - Buffer_Days - Count(Off_Days)
// Daily_Quota = Ceil((Total_Units - Completed_Units) / Available_Days)
import { addDaysIso, diffDays } from './date.js';

export function computePlan(course, chapters, todayIso) {
  const total = course.total_units | 0;
  const doneUnits = chapters.filter((c) => c.done).length;
  const remaining = Math.max(0, total - doneUnits);
  const offAll = Array.isArray(course.off_days) ? course.off_days : [];

  if (!course.exam_date) {
    return { mode: 'none', total, doneUnits, remaining, todayInfo: { role: 'none', units: 0, chapters: [] } };
  }

  const exam = course.exam_date;
  const daysLeft = diffDays(todayIso, exam);
  if (daysLeft <= 0) {
    return {
      mode: 'exam', examDate: exam, daysLeft, total, doneUnits, remaining,
      todayInfo: { role: daysLeft === 0 ? 'exam' : 'past', units: 0, chapters: [] },
    };
  }

  const window = [];
  for (let i = 0; i < daysLeft; i++) window.push(addDaysIso(todayIso, i));

  const offSet = new Set(offAll);
  const offInRange = window.filter((d) => offSet.has(d));
  const buffer = Math.max(0, course.buffer_days | 0);
  const bufferSet = new Set(window.slice(Math.max(0, window.length - buffer)));
  const studyDays = window.filter((d) => !offSet.has(d) && !bufferSet.has(d));

  const rawAvailable = window.length - buffer - offInRange.length;
  const available = Math.max(1, rawAvailable);
  const dailyQuota = remaining > 0 ? Math.ceil(remaining / available) : 0;
  const minutesPerUnit = 20 + (course.difficulty | 0) * 10;
  const suggestedMinutes = dailyQuota * minutesPerUnit;

  const pending = chapters
    .filter((c) => !c.done)
    .slice()
    .sort((a, b) => a.unit_number - b.unit_number);

  const schedule = [];
  if (remaining > 0 && studyDays.length) {
    const base = Math.floor(remaining / studyDays.length);
    let extra = remaining % studyDays.length;
    let idx = 0;
    for (const d of studyDays) {
      const want = base + (extra > 0 ? 1 : 0);
      if (extra > 0) extra--;
      const take = pending.slice(idx, idx + want);
      idx += take.length;
      schedule.push({
        date: d,
        units: take.length,
        chapters: take.map((c) => ({ id: c.id, unit: c.unit_number, title: c.title })),
      });
    }
  } else {
    for (const d of studyDays) schedule.push({ date: d, units: 0, chapters: [] });
  }

  const t = todayIso;
  let todayInfo;
  if (offSet.has(t)) todayInfo = { role: 'off', units: 0, chapters: [] };
  else if (bufferSet.has(t)) todayInfo = { role: 'buffer', units: 0, chapters: [] };
  else {
    const e = schedule.find((s) => s.date === t) || { units: 0, chapters: [] };
    todayInfo = { role: 'study', units: e.units, chapters: e.chapters, minutes: e.units * minutesPerUnit };
  }

  return {
    mode: 'plan',
    examDate: exam,
    daysLeft,
    total,
    doneUnits,
    remaining,
    buffer,
    offInRange,
    offInRangeCount: offInRange.length,
    availableDays: rawAvailable,
    dailyQuota,
    suggestedMinutes,
    minutesPerUnit,
    schedule,
    todayInfo,
    warning: rawAvailable <= 0 ? 'روزهای مطالعه کافی نیست؛ سهمیه‌ها فشرده شده‌اند.' : null,
  };
}
