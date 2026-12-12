// تست‌های منطق خالص (بدون DB) — SM-2، زمان‌بند، ابزارهای تاریخ
import assert from 'node:assert/strict';
import { sm2Next } from '../server/lib/sm2.js';
import { computePlan } from '../server/lib/planner.js';
import { addDaysIso, diffDays, tehranTodayIso, isValidIsoDate } from '../server/lib/date.js';

let passed = 0;
const ok = (name) => { passed++; console.log(`  ✓ ${name}`); };

console.log('— تاریخ —');
{
  assert.equal(addDaysIso('2026-03-20', 5), '2026-03-25');
  assert.equal(addDaysIso('2026-01-28', 5), '2026-02-02'); // عبور از پایان ماه
  assert.equal(diffDays('2026-03-20', '2026-03-30'), 10);
  assert.equal(diffDays('2026-03-30', '2026-03-20'), -10);
  assert.ok(isValidIsoDate('2026-12-12'));
  assert.ok(!isValidIsoDate('2026-13-40'));
  assert.match(tehranTodayIso(), /^\d{4}-\d{2}-\d{2}$/);
  ok('addDays / diffDays / tehranToday');
}

console.log('— SM-2 —');
{
  const t = '2026-12-12';
  const base = { repetitions: 0, easiness: 2.5, interval_days: 0 };
  // خوب → اولین مرور موفق
  let s = sm2Next(base, 4, t);
  assert.equal(s.interval_days, 1); assert.equal(s.repetitions, 1);
  assert.equal(s.easiness, 2.5); // q=4 → EF تغییری نمی‌کند
  assert.equal(s.next_review_date, '2026-12-13');
  ok('خوب اول: I=1, n=1, EF=2.5');
  // دومین مرور خوب
  s = sm2Next({ ...base, repetitions: 1, easiness: 2.5, interval_days: 1 }, 4, t);
  assert.equal(s.interval_days, 6); assert.equal(s.repetitions, 2);
  ok('خوب دوم: I=6, n=2');
  // سومین مرور خوب
  s = sm2Next({ repetitions: 2, easiness: 2.5, interval_days: 6 }, 4, t);
  assert.equal(s.interval_days, Math.round(6 * 2.5)); // ۱۵
  assert.equal(s.repetitions, 3);
  ok('خوب سوم: I=round(6×2.5)=15');
  // دوباره → فردا، n صفر، EF افت شدید
  s = sm2Next({ repetitions: 3, easiness: 2.5, interval_days: 15 }, 0, t);
  assert.equal(s.interval_days, 1); assert.equal(s.repetitions, 0);
  assert.equal(s.easiness, Math.round(1.7 * 100) / 100); // 2.5 − 0.8 = 1.7
  ok('دوباره: I=1, n=0, EF→1.7');
  // سخت: EF باید ۰.۱۴ کم شود
  s = sm2Next({ repetitions: 0, easiness: 2.5, interval_days: 0 }, 3, t);
  assert.equal(s.easiness, 2.36);
  ok('سخت: EF 2.5→2.36');
  // کف EF
  s = sm2Next({ repetitions: 0, easiness: 1.35, interval_days: 0 }, 3, t);
  assert.equal(s.easiness, 1.3);
  ok('کف EF=1.3');
}

console.log('— زمان‌بند امتحان —');
{
  // ۱۰ روز تا امتحان، ۲ روز بافر، ۲ روز تعطیل، ۱۰ درس، ۰ انجام‌شده
  const today = '2026-12-12';
  const exam = '2026-12-22';
  const course = { exam_date: exam, total_units: 10, difficulty: 3, buffer_days: 2, off_days: ['2026-12-15', '2026-12-19'] };
  const chapters = Array.from({ length: 10 }, (_, i) => ({ id: i + 1, unit_number: i + 1, title: `درس ${i + 1}`, done: false }));
  const p = computePlan(course, chapters, today);
  // پنجره = ۱۰ روز (۱۲..۲۱) − ۲ بافر − ۲ تعطیل = ۶ روز مفید
  assert.equal(p.availableDays, 6);
  assert.equal(p.dailyQuota, Math.ceil(10 / 6)); // ۲
  assert.equal(p.schedule.length, 6);
  const totalUnits = p.schedule.reduce((a, s) => a + s.units, 0);
  assert.equal(totalUnits, 10);
  assert.equal(p.todayInfo.role, 'study');
  assert.equal(p.todayInfo.units, 2); // روز اول: ۱۰ = ۶ روز × (۱ پایه) + ۴ اضافه → ۲،۲،۲،۲،۱،۱
  assert.equal(p.suggestedMinutes, 2 * 50); // دشواری ۳ → ۵۰ دقیقه بر درس
  ok('سهمیه/توزیع ۱۰ درس در ۶ روز مفید');
}
{
  // همه انجام شده → سهمیه صفر
  const p = computePlan(
    { exam_date: '2026-12-22', total_units: 4, difficulty: 3, buffer_days: 2, off_days: [] },
    [1, 2, 3, 4].map((i) => ({ id: i, unit_number: i, title: `د${i}`, done: true })),
    '2026-12-12'
  );
  assert.equal(p.dailyQuota, 0);
  assert.equal(p.remaining, 0);
  ok('تمام‌شده → سهمیه ۰');
}
{
  // روزهای ناکافی → هشدار
  const p = computePlan(
    { exam_date: '2026-12-13', total_units: 5, difficulty: 3, buffer_days: 2, off_days: [] },
    Array.from({ length: 5 }, (_, i) => ({ id: i + 1, unit_number: i + 1, title: `د${i + 1}`, done: false })),
    '2026-12-12'
  );
  assert.equal(p.daysLeft, 1);
  assert.ok(p.availableDays <= 0);
  assert.ok(p.warning);
  assert.ok(p.dailyQuota >= 5); // همه در یک روز
  ok('ناکافی → هشدار + سهمیه فشرده');
}
{
  // بدون تاریخ امتحان
  const p = computePlan({ exam_date: null, total_units: 5, difficulty: 3, buffer_days: 2, off_days: [] }, [], '2026-12-12');
  assert.equal(p.mode, 'none');
  ok('بدون امتحان → none');
}
{
  // امروزِ خودِ امتحان
  const p = computePlan(
    { exam_date: '2026-12-12', total_units: 5, difficulty: 3, buffer_days: 2, off_days: [] },
    Array.from({ length: 5 }, (_, i) => ({ id: i + 1, unit_number: i + 1, title: `د${i + 1}`, done: false })),
    '2026-12-12'
  );
  assert.equal(p.mode, 'exam');
  assert.equal(p.todayInfo.role, 'exam');
  ok('روز امتحان');
}
{
  // امروز تعطیل اعلام‌شده است
  const p = computePlan(
    { exam_date: '2026-12-22', total_units: 6, difficulty: 3, buffer_days: 2, off_days: ['2026-12-12'] },
    Array.from({ length: 6 }, (_, i) => ({ id: i + 1, unit_number: i + 1, title: `د${i + 1}`, done: false })),
    '2026-12-12'
  );
  assert.equal(p.todayInfo.role, 'off');
  ok('امروز تعطیل');
}

console.log(`\nهمهٔ ${passed} تست منطق پاس شد ✓`);
