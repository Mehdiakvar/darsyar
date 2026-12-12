// ماژول ۴ — چالش برگه سفید (روش فاینمن)
// فهرست فصل‌ها / اجرای آزمون (قفل منابع + ۵ دقیقه + مقایسه + خودارزیابی چراغی)
import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import * as pdfjs from 'pdfjs-dist';
import workerUrl from 'pdfjs-dist/build/pdf.worker.min.js?url';
import { api } from '../api';
import { useAsync, Modal, EmptyState, PageHead, MasteryDot } from '../components.jsx';
import { useToast, useAuth } from '../context.jsx';
import { faNum, jalaliDate, jalaliTime, MASTERY, clampStr } from '../utils.js';

pdfjs.GlobalWorkerOptions.workerSrc = workerUrl;

export default function BlankSheet({ run = false }) {
  if (run) return <RunTest />;
  return <SheetList />;
}

// ================= فهرست =================
function SheetList() {
  const state = useAsync(() => api.get('/courses'), []);
  const courses = state.data?.courses || [];
  const [histOpen, setHistOpen] = useState(null);
  const hist = useAsync(() => api.get('/blank-sheets'), [state.data]); // همه
  const histByChapter = useMemo(() => {
    const m = {};
    for (const l of hist.data?.logs || []) (m[l.chapter_id] ||= []).push(l);
    return m;
  }, [hist.data]);

  if (state.loading) return <div className="text-center py-16 text-slate-400 animate-pulse-soft">در حال بارگذاری…</div>;
  if (state.error) return <div className="card p-6 text-rose-600">{state.error.message}</div>;

  const withChapters = courses.filter((c) => c.course.total_units > 0);

  return (
    <div className="space-y-4">
      <PageHead title="📝 چالش برگه سفید" sub="روش فاینمن: منابع قفل می‌شود، ۵ دقیقه از حافظه می‌نویسی، بعد مقایسه و خودارزیابی — ۲۵⚡" />

      <div className="card p-4 bg-gradient-to-l from-amber-50 to-white border-amber-200 text-sm leading-7 text-slate-600">
        <b className="text-amber-700">چطور کار می‌کند؟</b> در صفحهٔ آزمون، PDFها و یادداشت‌های فصل <b>قفل</b> می‌شوند. ۵ دقیقه وقت داری بدون دیدن منابع،
        هرچه از آن فصل می‌دانی روی «برگهٔ سفید» بنویسی. بعد، نوشته‌ات را کنار خلاصه‌ها و نکات کرنلِ فصل می‌بینی و با چراغ 🔴🟡🟢 خودت را ارزیابی می‌کنی.
        نتیجه روی چراغ تسلط فصل ثبت می‌شود و در داشبورد قابل فیلتر است.
      </div>

      {courses.length === 0 ? (
        <EmptyState emoji="📝" title="اول یک درس بساز" sub="برگهٔ سفید برای فصل‌های درس‌ها اجرا می‌شود.">
          <Link to="/courses" className="btn btn-primary">ساخت درس</Link>
        </EmptyState>
      ) : (
        withChapters.length === 0 ? (
          <EmptyState emoji="📖" title="درس‌ها فصلی ندارند" sub="در ساخت درس، تعداد درس‌ها را بیش از صفر بگذار." />
        ) : (
          <div className="space-y-5">
            {withChapters.map(({ course: c }) => (
              <section key={c.id}>
                <h2 className="text-sm font-bold text-slate-700 mb-2.5 flex items-center gap-2">
                  <span className="inline-block w-2.5 h-2.5 rounded-full" style={{ background: c.color }} />
                  {c.name}
                </h2>
                <div className="space-y-1.5">
                  {/* فصل‌ها را از state جدا می‌گیریم */}
                  <ChapterRows courseId={c.id} color={c.color} />
                </div>
              </section>
            ))}
          </div>
        )
      )}
    </div>
  );
}

function ChapterRows({ courseId, color }) {
  const state = useAsync(() => api.get(`/courses/${courseId}`), [courseId]);
  const nav = useNavigate();
  const [open, setOpen] = useState(null);
  if (state.loading) return <div className="text-xs text-slate-400 py-2">…</div>;
  if (state.error) return <div className="text-xs text-rose-500">{state.error.message}</div>;
  return (
    <>
      {state.data.chapters.map((ch) => (
        <div key={ch.id} className="card px-4 py-3">
          <div className="flex items-center gap-3 flex-wrap">
            <span className="chip bg-slate-100 text-slate-500">درس {faNum(ch.unit_number)}</span>
            <span className="flex-1 min-w-0 text-sm font-medium text-slate-700 truncate">{ch.title}</span>
            <MasteryDot level={ch.mastery} showText />
            <div className="flex gap-1.5 shrink-0">
              {ch.docs?.length > 0 ? (
                <button className="btn btn-amber text-xs px-3" onClick={() => nav(`/blank-sheet/${ch.id}`)}>
                  شروع آزمون
                </button>
              ) : (
                <Link to={`/courses/${courseId}`} className="chip bg-slate-100 text-slate-400">اول سند بساز</Link>
              )}
              {ch.docs?.length > 0 && (
                <button className="btn btn-ghost text-xs px-2.5" onClick={() => setOpen(open === ch.id ? null : ch.id)}>
                  {open === ch.id ? '▲' : '▼'}
                </button>
              )}
            </div>
          </div>
          {open === ch.id && (
            <div className="mt-3 pt-3 border-t border-slate-100 space-y-1">
              <div className="text-xs text-slate-400 mb-2">منابع این فصل (در آزمون قفل می‌شوند):</div>
              {ch.docs.map((d) => (
                <div key={d.id} className="text-xs text-slate-600 flex items-center gap-2">
                  <span>{d.kind === 'pdf' ? '📄' : '🗒️'}</span> {clampStr(d.title, 50)}
                </div>
              ))}
            </div>
          )}
        </div>
      ))}
    </>
  );
}

// ================= اجرای آزمون =================
function RunTest() {
  const { chapterId } = useParams();
  const nav = useNavigate();
  const toast = useToast();
  const { refreshMe } = useAuth();
  const state = useAsync(() => api.get(`/chapters/${chapterId}`), [chapterId]);

  const [stage, setStage] = useState('ready'); // ready | run | compare
  const [content, setContent] = useState('');
  const [left, setLeft] = useState(300);
  const [rating, setRating] = useState(null);
  const [busy, setBusy] = useState(false);
  const timerRef = useRef(null);

  useEffect(() => {
    if (stage !== 'run') return;
    timerRef.current = setInterval(() => setLeft((s) => Math.max(0, s - 1)), 1000);
    return () => clearInterval(timerRef.current);
  }, [stage]);

  useEffect(() => {
    if (stage === 'run' && left === 0) setStage('compare');
  }, [left, stage]);

  if (state.loading) return <div className="text-center py-16 text-slate-400 animate-pulse-soft">در حال آماده‌سازی…</div>;
  if (state.error) return <div className="card p-6 text-rose-600">{state.error.message}</div>;

  const { chapter: ch, docs } = state.data;
  const mm = String(Math.floor(left / 60)).padStart(2, '0');
  const ss = String(left % 60).padStart(2, '0');
  const spent = 300 - left;

  const submit = async (r) => {
    setBusy(true);
    try {
      const d = await api.post('/blank-sheets', {
        chapter_id: ch.id,
        content,
        self_rating: r,
        duration_seconds: Math.max(30, spent),
      });
      toast(`ثبت شد! +${faNum(d.gained)} ⚡`, 'xp');
      refreshMe();
      nav('/blank-sheet');
    } catch (e) {
      toast(e.message, 'error');
      setBusy(false);
    }
  };

  const summaries = docs.filter((d) => (d.summary || '').trim());
  const cornells = docs.filter((d) => (d.cornell_notes || '').trim());

  return (
    <div className="space-y-4 max-w-4xl mx-auto">
      <div className="flex flex-wrap items-center gap-2">
        <Link to="/blank-sheet" className="text-xs text-slate-400 hover:text-indigo-600">→ همهٔ فصل‌ها</Link>
        <span className="text-xs text-slate-300">/</span>
        <span className="text-xs text-slate-500">{ch.course_name} · درس {faNum(ch.unit_number)}</span>
        <div className="flex-1" />
        <MasteryDot level={ch.mastery} showText />
      </div>
      <h1 className="text-lg md:text-xl font-extrabold text-slate-800 -mt-1">{ch.title}</h1>

      {/* ---------- آماده ---------- */}
      {stage === 'ready' && (
        <>
          <div className="card p-5 border-amber-200 bg-amber-50/50">
            <div className="font-bold text-amber-800 mb-2 text-sm">🔒 این منابع تا پایان آزمون قفل‌اند:</div>
            <div className="space-y-1.5">
              {docs.map((d) => (
                <div key={d.id} className="flex items-center gap-2 text-sm text-slate-600">
                  <span>{d.kind === 'pdf' ? '📄' : '🗒️'}</span>
                  <span className="blur-sm select-none">{d.title}</span>
                  <span className="chip bg-slate-200 text-slate-500 mr-1">🔒 قفل</span>
                </div>
              ))}
            </div>
          </div>
          <div className="card p-5 text-sm leading-7 text-slate-600">
            <b>قوانین:</b> ۵ دقیقه تایمر؛ بدون باز کردن PDF/یادداشت؛ بدون تقلب از اینترنت. فقط حافظه‌ات.
            نوشتنِ ناقص اشکالی ندارد — هدف، دیدنِ «مرزِ دانایی» است.
          </div>
          <button className="btn btn-amber w-full py-4 text-base" onClick={() => setStage('run')}>
            شروع ۵ دقیقه ⏱
          </button>
        </>
      )}

      {/* ---------- اجرا ---------- */}
      {stage === 'run' && (
        <>
          <div className={`card p-4 text-center ${left <= 60 ? 'bg-rose-50 border-rose-200' : ''}`}>
            <div className={`text-4xl font-extrabold tabular-nums ${left <= 60 ? 'text-rose-600' : 'text-slate-800'}`}>
              {faNum(mm)}:{faNum(ss)}
            </div>
            <div className="text-xs text-slate-400 mt-1">{left <= 60 ? 'زمان رو به پایان!' : 'بنویس… فقط از حافظه'}</div>
          </div>
          <div className="card p-4">
            <textarea
              autoFocus
              className="input min-h-[45vh] text-[15px] leading-9 paper"
              value={content}
              onChange={(e) => setContent(e.target.value)}
              placeholder="هرچه از این فصل می‌دانی بنویس: تعریف‌ها، روابط، مثال‌ها، فرمول‌ها…"
            />
            <div className="flex justify-between items-center mt-3">
              <span className="text-xs text-slate-400">{faNum(content.trim().length)} نویسه</span>
              <div className="flex gap-2">
                {spent >= 45 && (
                  <button className="btn btn-ghost text-xs" onClick={() => setStage('compare')}>
                    پایان زودهنگام
                  </button>
                )}
                <button className="btn btn-amber text-xs" onClick={() => setStage('compare')}>
                  تمام شد — مقایسه
                </button>
              </div>
            </div>
          </div>
        </>
      )}

      {/* ---------- مقایسه ---------- */}
      {stage === 'compare' && (
        <>
          {content.trim().length < 10 && (
            <div className="card p-4 text-sm text-amber-700 bg-amber-50 border-amber-200">
              چیزی ننوشتی! برای ثبت XP و به‌روزرسانی چراغ، حداقل چند خط بنویس و دوباره «تمام شد» بزن.
            </div>
          )}
          <div className="grid lg:grid-cols-2 gap-3">
            {/* منبع */}
            <div className="card p-4">
              <div className="text-sm font-bold text-slate-700 mb-3">📚 منابع (قفل باز شد)</div>
              <div className="space-y-4">
                {summaries.map((d) => (
                  <div key={'s' + d.id}>
                    <div className="chip bg-indigo-50 text-indigo-600 mb-1.5">جمع‌بندیِ «{clampStr(d.title, 30)}»</div>
                    <p className="text-sm text-slate-600 leading-7">{d.summary}</p>
                  </div>
                ))}
                {cornells.map((d) => (
                  <div key={'c' + d.id}>
                    <div className="chip bg-slate-100 text-slate-600 mb-1.5">نکات کرنلِ «{clampStr(d.title, 30)}»</div>
                    <ul className="text-sm text-slate-600 leading-7 list-disc pr-5 space-y-0.5">
                      {d.cornell_notes.split('\n').map((l, i) => l.trim() && <li key={i}>{l}</li>)}
                    </ul>
                  </div>
                ))}
                {summaries.length === 0 && cornells.length === 0 && (
                  <div className="text-xs text-slate-400">برای این فصل جمع‌بندی/نکته‌ای ثبت نشده — از فضای مطالعه تکمیلش کن.</div>
                )}
                <PdfThumb docs={docs} />
              </div>
            </div>
            {/* نوشتهٔ دانشجو */}
            <div className="card p-4 bg-white">
              <div className="text-sm font-bold text-slate-700 mb-3">✍️ آنچه نوشتی</div>
              <p className="text-sm text-slate-700 leading-9 whitespace-pre-wrap">{content || '—'}</p>
            </div>
          </div>

          <div className="card p-5">
            <div className="text-sm font-bold text-slate-700 mb-1">🚦 خودارزیابی — این فصل را چقدر بلد بودی؟</div>
            <div className="text-xs text-slate-400 mb-4">صادق باش؛ این چراغ، برنامهٔ مرورت را می‌سازد (+۲۵⚡).</div>
            <div className="grid grid-cols-3 gap-2">
              {[
                { r: 1, e: '🔴', t: 'بازآموزی', cls: 'bg-rose-50 hover:bg-rose-100 text-rose-700 border-rose-200' },
                { r: 2, e: '🟡', t: 'تمرین', cls: 'bg-amber-50 hover:bg-amber-100 text-amber-700 border-amber-200' },
                { r: 3, e: '🟢', t: 'تسلط', cls: 'bg-emerald-50 hover:bg-emerald-100 text-emerald-700 border-emerald-200' },
              ].map((o) => (
                <button
                  key={o.r}
                  disabled={busy || content.trim().length < 10}
                  onClick={() => submit(o.r)}
                  className={`card ${o.cls} p-4 text-center transition ${rating === o.r ? 'ring-2 ring-offset-2 ring-indigo-400' : ''}`}
                >
                  <div className="text-2xl mb-1">{o.e}</div>
                  <div className="text-xs font-bold">{o.t}</div>
                </button>
              ))}
            </div>
          </div>
        </>
      )}
    </div>
  );
}

// بندانگشتی صفحهٔ اول اولین PDF فصل
function PdfThumb({ docs }) {
  const pdfDoc = docs.find((d) => d.kind === 'pdf');
  const ref = useRef(null);
  const [err, setErr] = useState(false);
  useEffect(() => {
    if (!pdfDoc) return;
    (async () => {
      try {
        const path = pdfDoc.pdf_source === 'upload' ? `/documents/${pdfDoc.id}/file` : `/pdf-proxy?url=${encodeURIComponent(pdfDoc.pdf_url)}`;
        const buf = await api.pdfData(path);
        const d = await pdfjs.getDocument({ data: buf }).promise;
        const p = await d.getPage(1);
        const v = p.getViewport({ scale: 0.28 });
        const c = ref.current;
        c.width = v.width;
        c.height = v.height;
        await p.render({ canvasContext: c.getContext('2d'), viewport: v }).promise;
      } catch {
        setErr(true);
      }
    })();
  }, [pdfDoc?.id]);
  if (!pdfDoc) return null;
  return (
    <div>
      <div className="chip bg-slate-100 text-slate-600 mb-1.5">صفحهٔ اول «{clampStr(pdfDoc.title, 30)}»</div>
      {err ? <div className="text-xs text-slate-400">پیش‌نمایش در دسترس نیست.</div> : <canvas ref={ref} className="rounded-lg border border-slate-200" />}
    </div>
  );
}
