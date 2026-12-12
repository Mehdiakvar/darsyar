#!/usr/bin/env node
// تست یکپارچگی کامل API درسیار — همهٔ ماژول‌ها + SM-2 + XP/استریک + امنیت
const BASE = process.env.BASE_URL || 'http://localhost:3000';
let pass = 0, fail = 0;
const failures = [];
const ok = (name, cond, extra = '') => {
  if (cond) pass++;
  else { fail++; failures.push(name + (extra ? ` — ${extra}` : '')); }
};

function tehranToday() {
  return new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Tehran' }).format(new Date());
}
function isoIn(n) {
  const d = new Date(tehranToday() + 'T12:00:00Z');
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
}

async function req(method, path, body, token) {
  const res = await fetch(BASE + '/api' + path, {
    method,
    headers: {
      ...(body !== undefined ? { 'Content-Type': 'application/json' } : {}),
      ...(token ? { Authorization: 'Bearer ' + token } : {}),
    },
    body: body != null ? JSON.stringify(body) : undefined,
  });
  let data = null;
  try { data = await res.json(); } catch {}
  return { status: res.status, data };
}

(async () => {
  const rnd = Date.now().toString(36);

  // ---- سلامت ----
  let r = await req('GET', '/health');
  ok('health', r.status === 200 && r.data.ok === true, JSON.stringify(r.data).slice(0, 100));

  // ---- احراز هویت ----
  const email = `t${rnd}@darsyar.test`, pw = 'secret123';
  r = await req('POST', '/auth/register', { name: 'تست کاربر', email, password: pw });
  ok('register', r.status === 200 && !!r.data.token, JSON.stringify(r.data).slice(0, 120));
  const T = r.data.token;
  r = await req('POST', '/auth/register', { name: 'همین ایمیل', email, password: pw });
  ok('register-dup-409', r.status === 409);
  r = await req('POST', '/auth/login', { email, password: pw });
  ok('login', r.status === 200 && !!r.data.token);
  r = await req('POST', '/auth/login', { email, password: 'wrong!' });
  ok('login-wrong-401', r.status === 401);
  r = await req('GET', '/auth/me', null, T);
  ok('me', r.status === 200 && r.data.user.email === email, JSON.stringify(r.data).slice(0, 120));
  ok('me-zero', r.data.todayXp === 0 && r.data.user.xp === 0 && r.data.user.streak === 0);

  // ---- درس و فصل‌ها (ماژول ۱) ----
  r = await req('POST', '/courses', {
    name: 'ریاضی عمومی ۲', semester: 'نیمسال جاری', total_units: 8, difficulty: 4,
    exam_date: isoIn(20), buffer_days: 2, off_days: [isoIn(5)], color: '#0ea5e9',
  }, T);
  ok('course-create', r.status === 200 && r.data.course && r.data.chapters.length === 8, JSON.stringify(r.data).slice(0, 150));
  const C = r.data.course.id;
  // فرمول: ۲۰ روز تا امتحان − ۲ بافر − ۱ تعطیل = ۱۷ روز مفید؛ ۸ درس → سهمیه ۱
  ok('plan-quota', r.data.plan.dailyQuota === 1, `quota=${r.data.plan?.dailyQuota}`);
  ok('plan-days', r.data.plan.daysLeft === 20 && r.data.plan.availableDays === 17);

  r = await req('PATCH', `/courses/${C}`, { difficulty: 5, off_days: [isoIn(5), isoIn(6)] }, T);
  ok('course-patch', r.status === 200);
  const chapters = r.data.chapters;
  r = await req('PATCH', `/chapters/${chapters[0].id}`, { title: 'حد و پیوستگی', done: true }, T);
  ok('chapter-done', r.status === 200 && r.data.chapter.done === true);
  r = await req('PATCH', `/chapters/${chapters[1].id}`, { title: 'مشتق' }, T);
  ok('chapter-rename', r.status === 200 && r.data.chapter.title === 'مشتق');
  // ۷ درس باقی‌مانده در ۱۶ روز مفید → سهمیه ۱
  r = await req('GET', `/courses/${C}`, null, T);
  ok('course-detail', r.status === 200 && r.data.chapters.length === 8 && r.data.plan.dailyQuota === 1);
  ok('course-progress', r.data.plan.doneUnits === 1);

  // ---- اسناد: یادداشت + PDF (ماژول ۲) ----
  r = await req('POST', `/chapters/${chapters[0].id}/documents`, {
    kind: 'notes', title: 'یادداشت جلسه اول', notes_content: 'یادگیری شرطی یعنی ایجاد پیوند بین محرک و پاسخ.',
  }, T);
  ok('note-create', r.status === 200 && r.data.doc.kind === 'notes');
  const pdfBytes = Buffer.from(
    '%PDF-1.4\n%\xe2\xe3\xcf\xd3\n1 0 obj << /Type /Catalog /Pages 2 0 R >> endobj\n2 0 obj << /Type /Pages /Kids [3 0 R] /Count 1 >> endobj\ntrailer << /Root 1 0 R >>\n%%EOF',
    'latin1'
  );
  r = await req('POST', `/chapters/${chapters[0].id}/documents`, {
    kind: 'pdf', pdf_source: 'upload', title: 'جزوهٔ PDF',
    pdf_data_b64: pdfBytes.toString('base64'), pdf_filename: 'test.pdf',
  }, T);
  ok('pdf-upload', r.status === 200 && r.data.doc.kind === 'pdf', JSON.stringify(r.data).slice(0, 120));
  const DOC = r.data.doc.id;

  const fres = await fetch(`${BASE}/api/documents/${DOC}/file`, { headers: { Authorization: 'Bearer ' + T } });
  const fbuf = Buffer.from(await fres.arrayBuffer());
  ok('pdf-bytes', fres.status === 200 && fbuf.equals(pdfBytes));
  ok('pdf-mime', (fres.headers.get('content-type') || '').includes('pdf'));

  // آپلود غیر-PDF
  r = await req('POST', `/chapters/${chapters[0].id}/documents`, {
    kind: 'pdf', pdf_source: 'upload', title: 'فیک', pdf_data_b64: Buffer.from('not a pdf').toString('base64'),
  }, T);
  ok('pdf-invalid-422', r.status === 422);

  // صفحه‌ها + اتمام بخش
  r = await req('PATCH', `/documents/${DOC}`, { page_count: 3, cornell_notes: 'تعریف حد\nقاعدهٔ زنجیره‌ای', summary: '' }, T);
  ok('doc-patch', r.status === 200);
  r = await req('PATCH', `/documents/${DOC}`, { completed: true }, T);
  ok('complete-blocked', r.status === 422);
  r = await req('PATCH', `/documents/${DOC}`, {
    summary: 'در این بخش حد تابع و قاعدهٔ زنجیره‌ای بررسی شد و مثال‌های عددی حل کردیم.', completed: true,
  }, T);
  ok('complete-ok', r.status === 200 && r.data.gained === 30, `gained=${r.data.gained}`);
  ok('complete-xp', r.data.todayXp === 30);
  r = await req('PATCH', `/documents/${DOC}`, { completed: true }, T);
  ok('complete-once', r.status === 200 && r.data.alreadyCompleted === true);

  // ---- جعبه‌های پوشاندن ----
  r = await req('POST', `/documents/${DOC}/boxes`, { page_number: 1, x: 10, y: 20, w: 30, h: 8 }, T);
  ok('box-create', r.status === 200);
  const B = r.data.box.id;
  r = await req('GET', `/documents/${DOC}`, null, T);
  ok('box-listed', r.status === 200 && r.data.boxes.length === 1);
  r = await req('DELETE', `/boxes/${B}`, null, T);
  ok('box-delete', r.status === 200);
  r = await req('POST', `/documents/${DOC}/boxes`, { page_number: 1, x: 0, y: 0, w: 0.5, h: 0.5 }, T);
  ok('box-invalid', r.status === 422);

  // ---- فلش‌کارت و SM-2 (ماژول ۳) ----
  r = await req('POST', '/flashcards', {
    front: 'حد تابع چیست؟', back: 'مقداری که تابع به آن نزدیک می‌شود',
    course_id: C, chapter_id: chapters[0].id, page_number: 1,
  }, T);
  ok('card-create', r.status === 200);
  const FC = r.data.card.id;
  r = await req('GET', '/flashcards?filter=due', null, T);
  ok('cards-due', r.status === 200 && r.data.cards.length === 1);

  r = await req('POST', `/flashcards/${FC}/review`, { quality: 4 }, T);
  ok('sm2-good1', r.data.card.interval_days === 1 && r.data.card.repetitions === 1 && r.data.card.next_review_date === isoIn(1), JSON.stringify(r.data.card));
  ok('review-xp', r.data.todayXp === 33, `todayXp=${r.data.todayXp}`);
  r = await req('POST', `/flashcards/${FC}/review`, { quality: 4 }, T);
  ok('sm2-good2', r.data.card.interval_days === 6 && r.data.card.next_review_date === isoIn(6));
  r = await req('POST', `/flashcards/${FC}/review`, { quality: 4 }, T);
  ok('sm2-good3', r.data.card.interval_days === 15);
  r = await req('POST', `/flashcards/${FC}/review`, { quality: 5 }, T);
  ok('sm2-easy', r.data.card.interval_days === 38 && r.data.card.easiness === 2.6);
  r = await req('POST', `/flashcards/${FC}/review`, { quality: 0 }, T);
  ok('sm2-again', r.data.card.interval_days === 1 && r.data.card.repetitions === 0 && r.data.card.easiness === 1.8, JSON.stringify(r.data.card));
  r = await req('POST', `/flashcards/${FC}/review`, { quality: 2 }, T);
  ok('review-invalid', r.status === 422);
  r = await req('PATCH', `/flashcards/${FC}`, { front: 'حد چپ؟' }, T);
  ok('card-edit', r.status === 200 && r.data.card.front === 'حد چپ؟');

  // ---- برگهٔ سفید (ماژول ۴) ----
  r = await req('GET', `/chapters/${chapters[1].id}`, null, T);
  ok('chapter-get', r.status === 200 && r.data.docs.length === 0 && r.data.chapter.mastery === 0);
  r = await req('POST', '/blank-sheets', {
    chapter_id: chapters[1].id,
    content: 'مشتق یعنی شیب خط مماس و قاعدهٔ زنجیره‌ای برای توابع مرکب است و در فیزیک کاربرد دارد.',
    self_rating: 2, duration_seconds: 300,
  }, T);
  ok('blank-submit', r.status === 200 && r.data.gained === 25 && r.data.mastery === 2);
  ok('blank-xp', r.data.todayXp === 70, `todayXp=${r.data.todayXp}`);
  r = await req('GET', `/chapters/${chapters[1].id}`, null, T);
  ok('mastery-updated', r.data.chapter.mastery === 2);
  r = await req('POST', '/blank-sheets', { chapter_id: chapters[1].id, content: 'کوتاه', self_rating: 1 }, T);
  ok('blank-short-422', r.status === 422);

  // ---- پومودورو و استریک (ماژول ۵) ----
  r = await req('POST', '/pomodoros', { minutes: 25, chapter_id: chapters[0].id }, T);
  ok('pomodoro', r.status === 200 && r.data.gained === 50, JSON.stringify(r.data).slice(0, 120));
  ok('pomodoro-xp', r.data.todayXp === 120);
  ok('streak-hit', r.data.streak === 1 && r.data.goalHit === true);
  r = await req('POST', '/pomodoros', { minutes: 2 }, T);
  ok('pomodoro-invalid', r.status === 422);

  // ---- داشبورد ----
  r = await req('GET', '/dashboard', null, T);
  ok('dashboard', r.status === 200 && r.data.user && Array.isArray(r.data.todayPlan) && r.data.week.length === 7);
  ok('dashboard-xp', r.data.todayXp === 120);
  ok('dashboard-chapters', r.data.chapters.length === 8);
  ok('dashboard-activity', r.data.activity.length >= 8);
  ok('dashboard-plan', r.data.todayPlan[0].plan.dailyQuota === 1);

  // ---- فروشگاه ----
  r = await req('GET', '/shop', null, T);
  ok('shop', r.status === 200 && r.data.balance === 120);
  r = await req('POST', '/shop/purchase', { item_id: 'freeze' }, T);
  ok('shop-poor-422', r.status === 422);
  await req('POST', '/pomodoros', { minutes: 25 }, T);
  await req('POST', '/pomodoros', { minutes: 25 }, T);
  await req('POST', '/pomodoros', { minutes: 25 }, T);
  r = await req('POST', '/shop/purchase', { item_id: 'owl' }, T);
  ok('avatar-buy', r.status === 200 && r.data.xp === 220 && r.data.avatar === '🦉', JSON.stringify(r.data).slice(0, 120));
  r = await req('POST', '/shop/purchase', { item_id: 'freeze' }, T);
  ok('freeze-buy', r.status === 200 && r.data.freeze_credits === 1 && r.data.xp === 20, JSON.stringify(r.data).slice(0, 120));

  // ---- رول‌اور تنبل (نیمه‌شب) ----
  r = await req('GET', '/auth/me', null, T);
  ok('me-lazy-rollover', r.status === 200 && r.data.user.streak === 1);
  r = await req('GET', '/auth/me', null, T);
  ok('me-idempotent', r.status === 200);

  // ---- امنیت ----
  r = await req('GET', '/dashboard');
  ok('unauth-401', r.status === 401);
  r = await req('POST', '/auth/register', { name: 'دوم', email: `u${rnd}@darsyar.test`, password: pw });
  const T2 = r.data.token;
  r = await req('GET', `/documents/${DOC}`, null, T2);
  ok('cross-user-doc-404', r.status === 404);
  r = await req('DELETE', `/courses/${C}`, null, T2);
  ok('cross-user-course-404', r.status === 404);
  r = await req('POST', `/flashcards/${FC}/review`, { quality: 4 }, T2);
  ok('cross-user-card-404', r.status === 404);

  // ---- حذف آبشاری ----
  r = await req('POST', '/courses', { name: 'حذفی', total_units: 2, exam_date: isoIn(10) }, T);
  const C2 = r.data.course.id;
  const ch2 = r.data.chapters[0].id;
  await req('POST', `/chapters/${ch2}/documents`, { kind: 'notes', title: 'n', notes_content: 'متن' }, T);
  r = await req('DELETE', `/courses/${C2}`, null, T);
  ok('course-delete', r.status === 200);
  r = await req('GET', `/courses/${C2}`, null, T);
  ok('course-gone', r.status === 404);

  console.log(`\n========== نتیجه: ${pass} پاس / ${fail} خطا ==========`);
  if (failures.length) {
    console.log('خطاها:');
    failures.forEach((f) => console.log('  ✗ ' + f));
  }
  process.exit(fail ? 1 : 0);
})().catch((e) => {
  console.error('FATAL:', e);
  process.exit(1);
});
