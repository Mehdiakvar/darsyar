#!/usr/bin/env node
// دادهٔ نمونه برای پیش‌نمایش: کاربر demo@darsyar.app با درس‌ها، PDF، فلش‌کارت و تاریخچهٔ XP
const BASE = process.env.BASE_URL || 'http://localhost:3000';

async function req(method, path, body, token) {
  const res = await fetch(BASE + '/api' + path, {
    method,
    headers: {
      ...(body != null ? { 'Content-Type': 'application/json' } : {}),
      ...(token ? { Authorization: 'Bearer ' + token } : {}),
    },
    body: body != null ? JSON.stringify(body) : undefined,
  });
  let data = null;
  try { data = await res.json(); } catch {}
  if (res.status >= 400) throw new Error(`${method} ${path} → ${res.status}: ${data?.error || ''}`);
  return data;
}

// ---- سازندهٔ PDF ساده (۴ صفحه جزوهٔ لاتین) ----
function buildPdf(pages) {
  const objects = [];
  const kids = pages.map((_, i) => `${4 + i * 2} 0 R`).join(' ');
  objects.push(`<< /Type /Catalog /Pages 2 0 R >>`);
  objects.push(`<< /Type /Pages /Kids [${kids}] /Count ${pages.length} >>`);
  objects.push(`<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>`);
  pages.forEach((lines) => {
    const contentNum = objects.length + 2;
    objects.push(
      `<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595 842] /Resources << /Font << /F1 3 0 R >> >> /Contents ${contentNum} 0 R >>`
    );
    const text = lines.map((l) => `(${l.replace(/([()\\])/g, '\\$1')}) Tj T*`).join(' ');
    const stream = `BT /F1 13 Tf 16 TL 50 790 Td ${text} ET`;
    objects.push(`<< /Length ${stream.length} >>\nstream\n${stream}\nendstream`);
  });
  let out = '%PDF-1.4\n';
  const offsets = [];
  objects.forEach((body, i) => {
    offsets.push(out.length);
    out += `${i + 1} 0 obj\n${body}\nendobj\n`;
  });
  const xrefPos = out.length;
  out += `xref\n0 ${objects.length + 1}\n0000000000 65535 f \n`;
  offsets.forEach((o) => { out += String(o).padStart(10, '0') + ' 00000 n \n'; });
  out += `trailer\n<< /Size ${objects.length + 1} /Root 1 0 R >>\nstartxref\n${xrefPos}\n%%EOF`;
  return Buffer.from(out, 'latin1');
}

function tehranToday() {
  return new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Tehran' }).format(new Date());
}
function isoIn(n) {
  const d = new Date(tehranToday() + 'T12:00:00Z');
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
}

(async () => {
  // اگر demo قبلاً ساخته شده، اول پاکش کن (حذف کامل با کد داخلی)
  let T = null;
  try {
    const login = await req('POST', '/auth/login', { email: 'demo@darsyar.app', password: 'demo1234' });
    T = login.token;
    console.log('کاربر demo موجود بود — داده‌ها نوسازی می‌شود (فقط موارد جدید افزوده می‌شود).');
  } catch {
    const reg = await req('POST', '/auth/register', {
      name: 'کاربر نمونه', email: 'demo@darsyar.app', password: 'demo1234',
    });
    T = reg.token;
    console.log('کاربر demo ساخته شد.');
  }

  // درس ۱: ریاضی
  const math = await req('POST', '/courses', {
    name: 'ریاضی عمومی ۲', semester: 'نیمسال دوم ۱۴۰۵', total_units: 10, difficulty: 4,
    exam_date: isoIn(14), buffer_days: 2, off_days: [isoIn(3)], color: '#6366f1',
  }, T);
  const mathId = math.course.id;
  const mch = math.chapters;

  // درس ۲: فیزیولوژی
  const phys = await req('POST', '/courses', {
    name: 'فیزیولوژی غشا و سلول', semester: 'نیمسال دوم ۱۴۰۵', total_units: 8, difficulty: 3,
    exam_date: isoIn(30), buffer_days: 2, off_days: [], color: '#10b981',
  }, T);

  // جزوهٔ PDF چهارصفحه‌ای برای درس ۱ / فصل ۱
  const pdf = buildPdf([
    [
      'Chapter 1 - Limits and Continuity (p.1)',
      '',
      '1.1 The Limit of a Function',
      'We write lim x->a f(x) = L if f(x) can be made',
      'arbitrarily close to L by taking x sufficiently',
      'close to a (but not equal to a).',
      '',
      '1.2 One-Sided Limits',
      'Left-hand limit:  lim x->a-  f(x)',
      'Right-hand limit: lim x->a+  f(x)',
      'The limit exists iff both one-sided limits',
      'exist and are equal.',
      '',
      'Example 1: lim x->2 (x^2) = 4',
      'Example 2: lim x->0 sin(x)/x = 1',
    ],
    [
      'Chapter 1 - Limits and Continuity (p.2)',
      '',
      '1.3 Limit Laws',
      'Sum rule:      lim (f+g) = L + M',
      'Product rule:  lim (f.g) = L.M',
      'Quotient rule: lim (f/g) = L/M   (M != 0)',
      '',
      '1.4 Continuity',
      'f is continuous at a if:',
      '  (i)   f(a) is defined',
      '  (ii)  lim x->a f(x) exists',
      '  (iii) lim x->a f(x) = f(a)',
      '',
      'Intermediate Value Theorem: if f is continuous',
      'on [a,b] and N is between f(a) and f(b), then',
      'there exists c in (a,b) with f(c) = N.',
    ],
    [
      'Chapter 1 - Limits and Continuity (p.3)',
      '',
      '1.5 Infinite Limits',
      'lim x->a f(x) = +oo  means f(x) grows without',
      'bound as x approaches a.',
      'Vertical asymptotes occur at infinite limits.',
      '',
      '1.6 Limits at Infinity',
      'lim x->+oo f(x) = L describes horizontal',
      'asymptotic behavior.',
      '',
      'Example: lim x->oo (1/x) = 0',
      'Example: lim x->oo (3x^2+1)/(x^2+5) = 3',
    ],
    [
      'Chapter 1 - Limits and Continuity (p.4)',
      '',
      '1.7 The Formal (epsilon-delta) Definition',
      'lim x->a f(x) = L iff for every epsilon > 0',
      'there exists delta > 0 such that',
      '0 < |x - a| < delta  =>  |f(x) - L| < epsilon',
      '',
      '1.8 Summary',
      '- Limit laws simplify computations',
      '- Continuity requires limit = value',
      '- IVT guarantees roots of continuous functions',
      '- epsilon-delta formalizes "arbitrarily close"',
    ],
  ]);
  const doc = await req('POST', `/chapters/${mch[0].id}/documents`, {
    kind: 'pdf', pdf_source: 'upload', title: 'جزوهٔ فصل ۱ — حد و پیوستگی',
    pdf_data_b64: pdf.toString('base64'), pdf_filename: 'limits-notes.pdf',
  }, T);
  const DOC = doc.doc.id;

  // جعبه‌های پوشاندن روی صفحهٔ ۱ (روی فرمول‌ها)
  await req('POST', `/documents/${DOC}/boxes`, { page_number: 1, x: 8, y: 30, w: 46, h: 5 }, T);
  await req('POST', `/documents/${DOC}/boxes`, { page_number: 1, x: 8, y: 52, w: 60, h: 5 }, T);
  await req('POST', `/documents/${DOC}/boxes`, { page_number: 2, x: 8, y: 33, w: 50, h: 12 }, T);

  // یادداشت کرنل + جمع‌بندی + اتمام بخش (۴ صفحه → ۴۰XP)
  await req('PATCH', `/documents/${DOC}`, {
    page_count: 4,
    cornell_notes: 'تعریف حد: نزدیکی دلخواه f(x) به L وقتی x به a نزدیک می‌شود\nحد یک‌طرفه چپ/راست باید برابر باشند\nقوانین جمع/ضرب/تقسیم حدود\nپیوستگی: تعریف + مقدار تابع برابر حد\nقضیهٔ مقدار میانی: ریشهٔ تابع پیوسته را تضمین می‌کند\nتعریف اپسیلون-دلتا',
  }, T);
  await req('PATCH', `/documents/${DOC}`, {
    summary: 'حد تابع یعنی مقداری که تابع به آن نزدیک می‌شود بدون رسیدن لزوماً؛ پیوستگی سه شرط دارد و قضیهٔ مقدار میانی ریشه‌ها را تضمین می‌کند. قوانین حد محاسبات را ساده می‌کنند و تعریف اپسیلون-دلتا پایهٔ نظری است.',
    completed: true,
  }, T);

  // فلش‌کارت‌ها
  const cards = [
    ['تعریف حد تابع در نقطه؟', 'اگر f(x) با نزدیک شدن x به a به L نزدیک شود (بدون مساوی شدن x با a)'],
    ['شرط وجود حد؟', 'حدود یک‌طرفهٔ چپ و راست وجود داشته و برابر باشند'],
    ['سه شرط پیوستگی در a؟', 'f(a) تعریف شده باشد، حد در a وجود داشته باشد، حد = f(a)'],
    ['قضیهٔ مقدار میانی؟', 'تابع پیوسته روی [a,b] هر مقدار بین f(a) و f(b) را می‌گیرد'],
    ['lim sin(x)/x وقتی x→0؟', '۱'],
  ];
  for (const [front, back] of cards) {
    await req('POST', '/flashcards', { front, back, course_id: mathId, chapter_id: mch[0].id, page_number: 1 }, T);
  }

  // برگهٔ سفید روی فصل ۲ (زرد = تمرین)
  await req('POST', '/blank-sheets', {
    chapter_id: mch[1].id,
    content: 'مشتق یعنی شیب خط مماس در نقطه؛ به‌صورت حد نسبت تفاضل تعریف می‌شود. قاعدهٔ زنجیره‌ای برای ترکیب توابع است و قواعد توان/ضرب/تقسیم مشتق‌های پایه را می‌دهند. کاربرد: بیشینه/کمینه و رسم نمودار.',
    self_rating: 2, duration_seconds: 300,
  }, T);

  // پومودوروها (۲ جلسهٔ ۲۵ دقیقه)
  await req('POST', '/pomodoros', { minutes: 25, chapter_id: mch[0].id }, T);
  await req('POST', '/pomodoros', { minutes: 25 }, T);

  // انجام‌شدن فصل‌های ۱ و ۲
  await req('PATCH', `/chapters/${mch[0].id}`, { done: true }, T);
  await req('PATCH', `/chapters/${mch[1].id}`, { done: true }, T);
  await req('PATCH', `/chapters/${mch[1].id}`, { mastery: 2 }, T);

  const me = await req('GET', '/auth/me', null, T);
  console.log(`دادهٔ نمونه آماده شد — XP امروز: ${me.todayXp} | کل: ${me.user.xp} | استریک: ${me.user.streak}`);
  console.log('ورود آزمایشی: demo@darsyar.app / demo1234');
})().catch((e) => {
  console.error('SEED FAIL:', e.message);
  process.exit(1);
});
