// ماژول ۲ — فضای مطالعهٔ فعال
// چیدمان سه‌پنلی: منبع (PDF/یادداشت) ۷۰٪ + یادداشت کرنل ۳۰٪ + نوار جمع‌بندی ۳۰۰نویسه‌ای پایین
// + پوشاندن اطلاعات (occlusion) روی PDF با مختصات درصدی
import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import * as pdfjs from 'pdfjs-dist';
import workerUrl from 'pdfjs-dist/build/pdf.worker.min.js?url';
import { api } from '../api';
import { useAsync, Modal } from '../components.jsx';
import { useToast, useFocus, useAuth } from '../context.jsx';
import { faNum, clampStr } from '../utils.js';

pdfjs.GlobalWorkerOptions.workerSrc = workerUrl;

// ============ نمایشگر PDF ============
function PdfViewer({ doc, boxes, setBoxes, page, setPage, mode, setMode, coverEdit, setCoverEdit, toast }) {
  const wrapRef = useRef(null);
  const canvasRef = useRef(null);
  const overlayRef = useRef(null);
  const [pdf, setPdf] = useState(null);
  const [numPages, setNumPages] = useState(0);
  const [err, setErr] = useState('');
  const [loading, setLoading] = useState(true);
  const [rendered, setRendered] = useState(false);
  const [hidden, setHidden] = useState(() => new Set());
  const [ghost, setGhost] = useState(null);
  const dragRef = useRef(null);

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    setErr('');
    (async () => {
      try {
        const path = doc.pdf_source === 'upload' ? `/documents/${doc.id}/file` : `/pdf-proxy?url=${encodeURIComponent(doc.pdf_url)}`;
        const buf = await api.pdfData(path);
        const d = await pdfjs.getDocument({ data: buf }).promise;
        if (cancelled) return;
        setPdf(d);
        setNumPages(d.numPages);
        setPage(1);
        if (!doc.page_count && d.numPages) {
          api.patch(`/documents/${doc.id}`, { page_count: d.numPages }).catch(() => {});
        }
      } catch (e) {
        if (!cancelled) setErr(e.message || 'دریافت PDF ممکن نشد.');
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [doc.id]);

  const renderTaskRef = useRef(null);
  const render = useCallback(async () => {
    if (!pdf || !page || !wrapRef.current || !canvasRef.current) return;
    const wrapW = wrapRef.current.clientWidth;
    if (!wrapW) return;
    // جلوگیری از دو رندر هم‌زمان روی یک canvas
    if (renderTaskRef.current) {
      try { renderTaskRef.current.cancel(); } catch {}
      renderTaskRef.current = null;
    }
    const p = await pdf.getPage(page);
    if (!canvasRef.current || !wrapRef.current) return;
    const v1 = p.getViewport({ scale: 1 });
    const scale = wrapW / v1.width;
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    const canvas = canvasRef.current;
    const v = p.getViewport({ scale });
    canvas.width = Math.floor(v.width * dpr);
    canvas.height = Math.floor(v.height * dpr);
    canvas.style.width = '100%';
    canvas.style.display = 'block';
    const ctx = canvas.getContext('2d');
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    const task = p.render({ canvasContext: ctx, viewport: v });
    renderTaskRef.current = task;
    try {
      await task.promise;
      setRendered(true);
    } catch (e) {
      if (e?.name !== 'RenderingCancelledException') console.warn('pdf render:', e);
    } finally {
      if (renderTaskRef.current === task) renderTaskRef.current = null;
    }
  }, [pdf, page]);

  useEffect(() => {
    render();
    return () => {
      if (renderTaskRef.current) {
        try { renderTaskRef.current.cancel(); } catch {}
        renderTaskRef.current = null;
      }
    };
  }, [render]);

  useEffect(() => {
    let t = null;
    const ro = new ResizeObserver(() => {
      clearTimeout(t);
      t = setTimeout(() => render(), 150);
    });
    if (wrapRef.current) ro.observe(wrapRef.current);
    return () => ro.disconnect();
  }, [render]);

  // ---- کشیدن جعبه (حالت ویرایش) ----
  const pct = (e) => {
    const r = overlayRef.current.getBoundingClientRect();
    return {
      x: Math.max(0, Math.min(100, ((e.clientX - r.left) / r.width) * 100)),
      y: Math.max(0, Math.min(100, ((e.clientY - r.top) / r.height) * 100)),
    };
  };
  const onDown = (e) => {
    if (!coverEdit || e.button !== 0) return;
    e.preventDefault();
    dragRef.current = pct(e);
    setGhost({ x: 0, y: 0, w: 0, h: 0 });
  };
  const onMove = (e) => {
    if (!dragRef.current) return;
    const p = pct(e);
    const s = dragRef.current;
    setGhost({ x: Math.min(s.x, p.x), y: Math.min(s.y, p.y), w: Math.abs(p.x - s.x), h: Math.abs(p.y - s.y) });
  };
  const onUp = async () => {
    if (!dragRef.current) return;
    const g = ghost;
    dragRef.current = null;
    setGhost(null);
    if (!g || g.w < 1.5 || g.h < 1.5) return;
    try {
      const d = await api.post(`/documents/${doc.id}/boxes`, { page_number: page, x: g.x, y: g.y, w: g.w, h: g.h });
      setBoxes((b) => [...b, d.box]);
    } catch (ex) {
      toast(ex.message, 'error');
    }
  };

  const delBox = async (id) => {
    try {
      await api.del(`/boxes/${id}`);
      setBoxes((b) => b.filter((x) => x.id !== id));
      setHidden((h) => {
        const n = new Set(h);
        n.delete(id);
        return n;
      });
    } catch (e) {
      toast(e.message, 'error');
    }
  };

  const toggleHidden = (id) =>
    setHidden((h) => {
      const n = new Set(h);
      if (n.has(id)) n.delete(id);
      else n.add(id);
      return n;
    });

  const pageBoxes = boxes.filter((b) => b.page_number === page);

  if (loading)
    return (
      <div className="card h-full min-h-72 flex flex-col items-center justify-center text-slate-400 gap-2">
        <div className="animate-pulse-soft text-lg">📄 در حال دریافت PDF…</div>
      </div>
    );
  if (err)
    return (
      <div className="card h-full min-h-72 flex flex-col items-center justify-center text-rose-500 gap-3 px-6 text-center">
        <div className="text-3xl">😕</div>
        <div className="text-sm">{err}</div>
        {doc.pdf_source === 'link' && <div className="text-xs text-slate-400">لینک خارجی باید مستقیم به فایل PDF ختم شود.</div>}
      </div>
    );

  return (
    <div className="card h-full flex flex-col min-h-0 overflow-hidden">
      {/* نوار ابزار */}
      <div className="flex items-center gap-2 px-2.5 py-2 border-b border-slate-200 flex-wrap">
        <div className="flex items-center gap-1 rounded-xl bg-slate-100 p-0.5">
          <button className="btn-ghost btn px-2.5 py-1 text-xs border-0 bg-transparent shadow-none" style={{ background: 'transparent' }} onClick={() => setPage((p) => Math.max(1, p - 1))} disabled={page <= 1}>
            →
          </button>
          <span className="text-xs text-slate-600 font-medium px-1 whitespace-nowrap tabular-nums">
            {faNum(page)} / {faNum(numPages)}
          </span>
          <button className="btn-ghost btn px-2.5 py-1 text-xs border-0" style={{ background: 'transparent', boxShadow: 'none' }} onClick={() => setPage((p) => Math.min(numPages, p + 1))} disabled={page >= numPages}>
            ←
          </button>
        </div>
        <div className="flex-1" />
        <div className="flex items-center gap-1 rounded-xl bg-slate-100 p-0.5">
          <button onClick={() => setMode('read')} className={`px-3 py-1.5 rounded-lg text-xs font-medium transition ${mode === 'read' ? 'bg-white shadow text-indigo-600' : 'text-slate-500'}`}>
            📖 مطالعه
          </button>
          <button onClick={() => setMode('cover')} className={`px-3 py-1.5 rounded-lg text-xs font-medium transition ${mode !== 'read' ? 'bg-white shadow text-indigo-600' : 'text-slate-500'}`}>
            🙈 پوشاندن
          </button>
        </div>
        {mode === 'cover' && (
          <button
            onClick={() => setCoverEdit((v) => !v)}
            className={`chip ${coverEdit ? 'bg-indigo-600 text-white' : 'bg-slate-100 text-slate-600'}`}
          >
            {coverEdit ? '✏️ ویرایش جعبه‌ها' : '✏️ افزودن جعبه'}
          </button>
        )}
      </div>

      {/* بوم */}
      <div className="flex-1 min-h-0 overflow-auto bg-slate-200/70 p-2 md:p-3" ref={wrapRef}>
        <div className="relative mx-auto bg-white shadow-lg rounded-lg overflow-hidden w-full">
          <canvas ref={canvasRef} />
          {rendered && (
            <div
              ref={overlayRef}
              className="absolute inset-0"
              style={{ touchAction: coverEdit ? 'none' : 'auto', cursor: coverEdit ? 'crosshair' : 'default' }}
              onPointerDown={onDown}
              onPointerMove={onMove}
              onPointerUp={onUp}
            >
              {mode === 'cover' &&
                pageBoxes.map((b) => {
                  const isHidden = hidden.has(b.id);
                  return (
                    <div
                      key={b.id}
                      className={`absolute rounded-md transition-all duration-200 flex items-start justify-end group/box ${
                        isHidden ? 'bg-transparent' : 'bg-indigo-500/25 hover:bg-indigo-500/35'
                      } ${coverEdit ? 'cursor-crosshair' : 'cursor-pointer'}`}
                      style={{
                        left: b.x + '%',
                        top: b.y + '%',
                        width: b.w + '%',
                        height: b.h + '%',
                        border: isHidden ? '1.5px dashed rgba(99,102,241,.4)' : '1.5px solid rgba(99,102,241,.55)',
                        backdropFilter: isHidden ? 'none' : 'blur(3px)',
                      }}
                      title={coverEdit ? 'حذف این جعبه' : isHidden ? 'آشکار کن' : 'پوشانده — کلیک: آشکارسازی موقت'}
                      onClick={(e) => {
                        if (coverEdit) {
                          e.stopPropagation();
                          delBox(b.id);
                        } else {
                          toggleHidden(b.id);
                        }
                      }}
                    >
                      {coverEdit && <span className="text-[10px] bg-rose-500 text-white rounded px-1 leading-4 mt-0.5 mr-0.5 opacity-0 group-hover/box:opacity-100 transition">✕</span>}
                    </div>
                  );
                })}
              {ghost && (
                <div
                  className="absolute rounded-md border-2 border-dashed border-indigo-500 bg-indigo-400/20 pointer-events-none"
                  style={{ left: ghost.x + '%', top: ghost.y + '%', width: ghost.w + '%', height: ghost.h + '%' }}
                />
              )}
            </div>
          )}
        </div>
      </div>

      {/* راهنما */}
      {mode === 'cover' && (
        <div className="px-3 py-2 bg-indigo-50 text-[11px] text-indigo-700 leading-relaxed border-t border-indigo-100">
          {coverEdit
            ? '✏️ حالت ویرایش: با کشیدن روی صفحه جعبهٔ پوشاننده بساز؛ ✕ هر جعبه را حذف می‌کند.'
            : '🙈 روی هر ناحیهٔ آبی کلیک کن تا موقتاً کنار برود و از حافظه بگویی؛ کلیک دوباره = پوشاندن.'}
        </div>
      )}
    </div>
  );
}

// ============ صفحهٔ اصلی ============
export default function Workspace() {
  const { docId } = useParams();
  const nav = useNavigate();
  const toast = useToast();
  const { refreshMe } = useAuth();
  const focus = useFocus();
  const state = useAsync(() => api.get(`/documents/${docId}`), [docId]);

  const [cornell, setCornell] = useState('');
  const [summary, setSummary] = useState('');
  const [completed, setCompleted] = useState(false);
  const [busyComplete, setBusyComplete] = useState(false);
  const [fcOpen, setFcOpen] = useState(false);
  const [fcFront, setFcFront] = useState('');
  const [fcBack, setFcBack] = useState('');
  const [page, setPage] = useState(1);
  const [boxes, setBoxes] = useState([]);
  const [mobileTab, setMobileTab] = useState('source');
  const [mode, setMode] = useState('read');
  const [coverEdit, setCoverEdit] = useState(false);
  const saveTimer = useRef(null);

  useEffect(() => {
    if (state.data?.doc) {
      setCornell(state.data.doc.cornell_notes || '');
      setSummary(state.data.doc.summary || '');
      setCompleted(!!state.data.doc.completed_at);
      setBoxes(state.data.boxes || []);
    }
  }, [state.data]);

  const persist = (c, s) => {
    clearTimeout(saveTimer.current);
    saveTimer.current = setTimeout(async () => {
      try {
        await api.patch(`/documents/${docId}`, { cornell_notes: c, summary: s });
      } catch {
        toast('ذخیرهٔ خودکار ناموفق بود', 'error');
      }
    }, 900);
  };
  const onCornel = (v) => {
    setCornell(v);
    persist(v, summary);
  };
  const onSummary = (v) => {
    const t = v.slice(0, 300);
    setSummary(t);
    persist(cornell, t);
  };

  const lines = useMemo(() => cornell.split('\n').map((l) => l.trim()).filter((l) => l.length > 1), [cornell]);

  const complete = async () => {
    setBusyComplete(true);
    try {
      const d = await api.patch(`/documents/${docId}`, { completed: true });
      setCompleted(true);
      if (!d.alreadyCompleted) {
        toast(`بخش تکمیل شد! +${faNum(d.gained)} ⚡`, 'xp');
        refreshMe();
      }
    } catch (e) {
      toast(e.message, 'error');
    } finally {
      setBusyComplete(false);
    }
  };

  const makeCard = async () => {
    try {
      await api.post('/flashcards', {
        front: fcFront.trim(),
        back: fcBack.trim(),
        course_id: state.data.doc.course_id,
        chapter_id: state.data.doc.chapter_id,
        document_id: state.data.doc.id,
        page_number: state.data.doc.kind === 'pdf' ? page : null,
      });
      toast('فلش‌کارت ساخته شد 🎴', 'success');
      setFcOpen(false);
      setFcFront('');
      setFcBack('');
    } catch (e) {
      toast(e.message, 'error');
    }
  };

  if (state.loading) return <div className="text-center py-20 text-slate-400 animate-pulse-soft">در حال باز کردن فضای مطالعه…</div>;
  if (state.error) return <div className="card p-6 text-rose-600">{state.error.message}</div>;

  const doc = state.data.doc;
  const isPdf = doc.kind === 'pdf';

  const SourcePane = isPdf ? (
    <PdfViewer
      doc={doc}
      boxes={boxes}
      setBoxes={setBoxes}
      page={page}
      setPage={setPage}
      mode={mode}
      setMode={setMode}
      coverEdit={coverEdit}
      setCoverEdit={setCoverEdit}
      toast={toast}
    />
  ) : (
    <div className="card h-full overflow-auto bg-white p-6 md:p-8">
      <div className="paper min-h-full text-[15px] leading-8 text-slate-700 whitespace-pre-wrap">{doc.notes_content}</div>
    </div>
  );

  return (
    <div className="space-y-3">
      {/* سربرگ */}
      <div className="flex flex-wrap items-center gap-2">
        <Link to={`/courses/${doc.course_id}`} className="text-xs text-slate-400 hover:text-indigo-600">
          → {doc.course_name}
        </Link>
        <span className="text-xs text-slate-300">/</span>
        <span className="text-xs text-slate-500">درس {faNum(doc.unit_number)} — {doc.chapter_title}</span>
        <div className="flex-1" />
        {completed ? <span className="chip bg-emerald-50 text-emerald-600">✓ تکمیل‌شده</span> : <span className="chip bg-slate-100 text-slate-500">در جریان</span>}
      </div>
      <h1 className="text-lg md:text-xl font-extrabold text-slate-800 -mt-1">
        {doc.title}
        <span className="text-xs font-normal text-slate-400 mr-2">{isPdf ? (doc.pdf_source === 'link' ? '🔗 لینک PDF' : '📄 PDF آپلودی') : '🗒️ یادداشت'}</span>
      </h1>

      {/* تب موبایل */}
      <div className="flex gap-1.5 bg-slate-200/60 p-1 rounded-2xl w-fit lg:hidden">
        {[
          ['source', isPdf ? '📚 منبع' : '🗒️ متن'],
          ['notes', '✍️ یادداشت'],
        ].map(([k, l]) => (
          <button key={k} onClick={() => setMobileTab(k)} className={`tabbtn ${mobileTab === k ? 'tabbtn-active' : ''}`}>
            {l}
          </button>
        ))}
      </div>

      {/* بدنهٔ دسکتاپ */}
      <div className="hidden lg:grid lg:grid-cols-[1fr_360px] gap-3 items-stretch" style={{ height: 'calc(100vh - 250px)', minHeight: 480 }}>
        <div className="min-h-0">{SourcePane}</div>
        <div className="min-h-0">
          <NotesPane
            cornell={cornell}
            onCornel={onCornel}
            lines={lines}
            onFlashcard={(line) => {
              setFcFront(line);
              setFcOpen(true);
            }}
            doc={doc}
            focus={focus}
            page={page}
          />
        </div>
      </div>

      {/* بدنهٔ موبایل */}
      <div className="lg:hidden space-y-3">
        <div className="min-h-[60vh]">{SourcePane}</div>
        {mobileTab === 'notes' && (
          <NotesPane
            cornell={cornell}
            onCornel={onCornel}
            lines={lines}
            onFlashcard={(line) => {
              setFcFront(line);
              setFcOpen(true);
            }}
            doc={doc}
            focus={focus}
            page={page}
          />
        )}
      </div>

      {/* نوار جمع‌بندی */}
      <div className="card p-4">
        <div className="flex items-center justify-between mb-2">
          <div className="text-sm font-bold text-slate-700">
            🧠 جمع‌بندی این بخش <span className="text-xs font-normal text-slate-400">(حداکثر ۳۰۰ نویسه — روش فاینمن)</span>
          </div>
          <span className={`text-xs tabular-nums ${summary.length >= 10 ? 'text-emerald-600' : 'text-slate-400'}`}>
            {faNum(summary.length)} / {faNum(300)}
          </span>
        </div>
        <textarea
          className="input min-h-20 leading-7"
          value={summary}
          onChange={(e) => onSummary(e.target.value)}
          maxLength={300}
          placeholder="با کلمات خودت: این بخش چه می‌گوید؟ مهم‌ترین ایده در یک بند…"
        />
        <div className="flex items-center justify-between mt-3 gap-3 flex-wrap">
          <div className="text-xs text-slate-400">
            {completed ? '✓ ثبت شد — ویرایش آزاد است؛ XP فقط یک‌بار داده شد.' : 'برای فعال شدن دکمه، جمع‌بندی حداقل ۱۰ نویسه باشد.'}
          </div>
          <button className={`btn ${completed ? 'btn-success' : 'btn-primary'}`} disabled={busyComplete || summary.trim().length < 10} onClick={complete}>
            {completed ? '✓ انجام شد' : 'اتمام این بخش (+۱۰⚡)'}
          </button>
        </div>
      </div>

      {/* مودال فلش‌کارت */}
      <Modal open={fcOpen} onClose={() => setFcOpen(false)} title="🎴 فلش‌کارت از نکته">
        <div className="space-y-3.5">
          <div>
            <label className="label">روی کارت (پرسش)</label>
            <textarea className="input min-h-16" value={fcFront} onChange={(e) => setFcFront(e.target.value)} />
          </div>
          <div>
            <label className="label">پشت کارت (پاسخ)</label>
            <textarea className="input min-h-20" value={fcBack} onChange={(e) => setFcBack(e.target.value)} placeholder="جواب را از خودت بنویس…" />
          </div>
          <div className="text-xs text-slate-400">
            پیوند خودکار: {doc.course_name} · درس {faNum(doc.unit_number)} {isPdf && <>· صفحه {faNum(page)}</>}
          </div>
          <button className="btn btn-primary w-full" onClick={makeCard} disabled={fcFront.trim().length < 2 || fcBack.trim().length < 1}>
            ساختن کارت
          </button>
        </div>
      </Modal>
    </div>
  );
}

// ============ پنل یادداشت کرنل ============
function NotesPane({ cornell, onCornel, lines, onFlashcard, doc, focus, page }) {
  const [focusOpen, setFocusOpen] = useState(false);
  const [mins, setMins] = useState(25);
  const toast = useToast();
  return (
    <div className="card h-full flex flex-col min-h-0 overflow-hidden">
      <div className="px-4 py-3 border-b border-slate-100 flex items-center justify-between">
        <div className="text-sm font-bold text-slate-700">✍️ یادداشت کرنل</div>
        <button className="btn btn-amber text-xs px-3 py-1.5" onClick={() => setFocusOpen(true)}>
          🍅 شروع تمرکز
        </button>
      </div>
      <div className="flex-1 min-h-0 overflow-y-auto p-4 space-y-4">
        <div>
          <div className="label">ستون نکات — هر خط یک نکتهٔ کلیدی</div>
          <textarea
            className="input min-h-40 leading-8"
            value={cornell}
            onChange={(e) => onCornel(e.target.value)}
            placeholder={'مثلاً:\n- تعریف یادگیری شرطی\n- تفاوت تقویت مثبت و منفی\n- قانون اثر در فاینمن'}
          />
          <div className="text-[11px] text-slate-400 mt-1.5">ذخیرهٔ خودکار فعال است ✓</div>
        </div>
        {lines.length > 0 && (
          <div>
            <div className="label">نکته‌ها ← فلش‌کارت</div>
            <div className="space-y-1.5">
              {lines.map((l, i) => (
                <div key={i} className="flex items-center gap-2 rounded-xl bg-slate-50 hover:bg-indigo-50 transition px-3 py-2">
                  <span className="flex-1 text-xs text-slate-600 leading-6">{clampStr(l, 70)}</span>
                  <button onClick={() => onFlashcard(l)} className="chip bg-indigo-100 text-indigo-700 hover:bg-indigo-600 hover:text-white transition shrink-0" title="ساخت فلش‌کارت از این نکته">
                    🎴
                  </button>
                </div>
              ))}
            </div>
          </div>
        )}
      </div>

      <Modal open={focusOpen} onClose={() => setFocusOpen(false)} title="🍅 تمرکز برای این بخش">
        <div className="text-sm text-slate-600 mb-4">مدت را انتخاب کن. پایان خودکار ثبت می‌شود (۱ دقیقه = ۲⚡). پایان زودهنگامِ بعد از ۵ دقیقه هم قابل ثبت است.</div>
        <div className="flex gap-1.5 mb-4">
          {[15, 25, 50].map((m) => (
            <button key={m} onClick={() => setMins(m)} className={`tabbtn ${mins === m ? 'tabbtn-active' : 'bg-slate-100'}`}>
              {faNum(m)} دقیقه
            </button>
          ))}
        </div>
        <button
          className="btn btn-amber w-full"
          onClick={() => {
            const started = focus.startFocus({ minutes: mins, chapterId: doc.chapter_id, documentId: doc.id, label: doc.title });
            if (started) {
              setFocusOpen(false);
              toast(`تمرکز ${faNum(mins)} دقیقه‌ای شروع شد 🍅`, 'success');
            }
          }}
        >
          شروع {faNum(mins)} دقیقه تمرکز (+{faNum(mins * 2)}⚡)
        </button>
      </Modal>
    </div>
  );
}
