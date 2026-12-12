// درس‌ها — فهرست + جزئیات (برنامه | فصل‌ها | تنظیمات)
import React, { useMemo, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { api } from '../api.js';
import { useAsync, Modal, EmptyState, PageHead, DateInput, MasteryDot } from '../components.jsx';
import { useToast, useFocus } from '../context.jsx';
import { faNum, jalaliDate, jalaliWeekday, clampStr, ROLE_TEXT } from '../utils.js';

const COLORS = ['#6366f1', '#0ea5e9', '#10b981', '#f59e0b', '#ef4444', '#8b5cf6', '#ec4899', '#14b8a6'];

// ================= فرم درس =================
function CourseForm({ initial, onSubmit, busy, submitLabel = 'ذخیره' }) {
  const [f, setF] = useState({
    name: initial?.name || '',
    semester: initial?.semester || '',
    exam_date: initial?.exam_date || '',
    total_units: initial?.total_units ?? 12,
    difficulty: initial?.difficulty ?? 3,
    buffer_days: initial?.buffer_days ?? 2,
    off_days: initial?.off_days || [],
    color: initial?.color || '#6366f1',
  });
  const set = (k, v) => setF((s) => ({ ...s, [k]: v }));
  const addOff = (e) => {
    if (e && !f.off_days.includes(e)) set('off_days', [...f.off_days, e].sort());
  };
  const rmOff = (e) => set('off_days', f.off_days.filter((d) => d !== e));

  return (
    <div className="space-y-4">
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
        <div>
          <label className="label">نام درس *</label>
          <input className="input" value={f.name} onChange={(e) => set('name', e.target.value)} placeholder="مثلاً: روان‌شناسی عمومی" />
        </div>
        <div>
          <label className="label">نیمسال (اختیاری)</label>
          <input className="input" value={f.semester} onChange={(e) => set('semester', e.target.value)} placeholder="مثلاً: نیمسال دوم ۱۴۰۵" />
        </div>
      </div>
      <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
        <div>
          <label className="label">تاریخ امتحان</label>
          <DateInput value={f.exam_date} onChange={(v) => set('exam_date', v)} />
        </div>
        <div>
          <label className="label">تعداد درس‌ها (فصل‌ها)</label>
          <input className="input" type="number" min={1} max={120} value={f.total_units} onChange={(e) => set('total_units', +e.target.value || 0)} />
        </div>
        <div>
          <label className="label">روزهای بافر (مرور پایانی)</label>
          <input className="input" type="number" min={0} max={30} value={f.buffer_days} onChange={(e) => set('buffer_days', +e.target.value || 0)} />
        </div>
      </div>
      <div>
        <label className="label">
          سطح دشواری: {'★'.repeat(f.difficulty)}{'☆'.repeat(5 - f.difficulty)}
          <span className="text-slate-400 font-normal"> — دقیقهٔ پیشنهادی هر درس: {faNum(20 + f.difficulty * 10)}</span>
        </label>
        <div className="flex gap-1.5">
          {[1, 2, 3, 4, 5].map((d) => (
            <button
              key={d}
              type="button"
              onClick={() => set('difficulty', d)}
              className={`w-11 h-9 rounded-xl text-sm font-bold transition ${f.difficulty === d ? 'bg-indigo-600 text-white shadow' : 'bg-slate-100 text-slate-500 hover:bg-slate-200'}`}
            >
              {faNum(d)}
            </button>
          ))}
        </div>
      </div>
      <div>
        <label className="label">رنگ درس</label>
        <div className="flex gap-2 flex-wrap">
          {COLORS.map((c) => (
            <button
              key={c}
              type="button"
              onClick={() => set('color', c)}
              className={`w-8 h-8 rounded-full transition ${f.color === c ? 'ring-4 ring-offset-2 ring-indigo-300 scale-110' : 'hover:scale-105'}`}
              style={{ background: c }}
              aria-label={c}
            />
          ))}
        </div>
      </div>
      <div>
        <label className="label">روزهای تعطیل (اختیاری)</label>
        <div className="flex gap-2 items-start">
          <div className="flex-1"><DateInput value="" onChange={addOff} className="input" /></div>
        </div>
        {f.off_days.length > 0 && (
          <div className="flex flex-wrap gap-1.5 mt-2.5">
            {f.off_days.map((d) => (
              <button key={d} type="button" onClick={() => rmOff(d)} className="chip bg-rose-50 text-rose-600 hover:bg-rose-100">
                {jalaliDate(d)} ✕
              </button>
            ))}
          </div>
        )}
        <div className="text-[11px] text-slate-400 mt-2">
          فرمول: روزهای مفید = (روز تا امتحان) − بافر − تعطیلات؛ سهمیهٔ روزانه = ⌈درس‌های باقی‌مانده ÷ روزهای مفید⌉
        </div>
      </div>
      <button type="button" disabled={busy || !f.name.trim()} onClick={() => onSubmit(f)} className="btn btn-primary w-full">
        {busy ? 'لطفاً صبر کن…' : submitLabel}
      </button>
    </div>
  );
}

// ================= فهرست درس‌ها =================
export default function Courses() {
  const nav = useNavigate();
  const toast = useToast();
  const state = useAsync(() => api.get('/courses'), []);
  const [openNew, setOpenNew] = useState(false);
  const [busy, setBusy] = useState(false);

  const create = async (f) => {
    setBusy(true);
    try {
      const d = await api.post('/courses', f);
      toast('درس ساخته شد ✓', 'success');
      setOpenNew(false);
      nav(`/courses/${d.course.id}`);
    } catch (e) {
      toast(e.message, 'error');
    } finally {
      setBusy(false);
    }
  };

  if (state.loading) return <div className="text-center py-20 text-slate-400 animate-pulse-soft">در حال بارگذاری…</div>;
  if (state.error) return <div className="card p-6 text-rose-600">{state.error.message}</div>;

  return (
    <div className="space-y-4">
      <PageHead title="درس‌های من" sub={`${faNum(state.data.courses.length)} درس — برنامهٔ مطالعه بر پایهٔ تاریخ امتحان هر درس`}>
        <button className="btn btn-primary" onClick={() => setOpenNew(true)}>+ درس جدید</button>
      </PageHead>

      {state.data.courses.length === 0 ? (
        <EmptyState emoji="📚" title="هنوز درسی نداری" sub="با ثبت تاریخ امتحان و تعداد فصل‌ها، زمان‌بند هوشمند برایت ساخته می‌شود.">
          <button className="btn btn-primary" onClick={() => setOpenNew(true)}>+ ساخت اولین درس</button>
        </EmptyState>
      ) : (
        <div className="grid sm:grid-cols-2 gap-3">
          {state.data.courses.map(({ course: c, plan, progress }) => (
            <Link key={c.id} to={`/courses/${c.id}`} className="card p-4 hover:shadow-md transition group">
              <div className="flex items-start gap-3">
                <span className="w-3 h-14 rounded-full shrink-0" style={{ background: c.color }} />
                <div className="flex-1 min-w-0">
                  <div className="font-bold text-slate-800 group-hover:text-indigo-600 transition">{c.name}</div>
                  <div className="text-xs text-slate-400 mt-0.5">{c.semester || 'بدون نیمسال'} · {faNum(progress.docs)} سند</div>
                  <div className="mt-2.5">
                    <div className="flex justify-between text-[11px] text-slate-500 mb-1">
                      <span>{faNum(progress.done)} از {faNum(progress.total || c.total_units)} درس ✓</span>
                      {plan.mode === 'plan' && <span>{faNum(plan.daysLeft)} روز تا امتحان</span>}
                      {plan.mode === 'none' && <span className="text-amber-600">بدون تاریخ امتحان</span>}
                    </div>
                    <div className="h-2 bg-slate-100 rounded-full overflow-hidden">
                      <div
                        className="h-full rounded-full"
                        style={{ width: `${Math.round((progress.done / Math.max(1, progress.total || c.total_units)) * 100)}%`, background: c.color }}
                      />
                    </div>
                  </div>
                  {plan.mode === 'plan' && plan.dailyQuota > 0 && (
                    <div className="mt-2.5 flex gap-1.5 flex-wrap">
                      <span className="chip bg-indigo-50 text-indigo-600">📅 {faNum(plan.dailyQuota)} درس/روز</span>
                      {plan.todayInfo?.role === 'off' && <span className="chip bg-slate-100 text-slate-500">امروز تعطیل</span>}
                      {plan.warning && <span className="chip bg-rose-50 text-rose-600">⚠️ فشرده</span>}
                    </div>
                  )}
                  {plan.mode === 'exam' && plan.daysLeft === 0 && (
                    <span className="chip bg-rose-100 text-rose-700 mt-2.5">امروز امتحان! 🍀</span>
                  )}
                </div>
              </div>
            </Link>
          ))}
        </div>
      )}

      <Modal open={openNew} onClose={() => setOpenNew(false)} title="درس جدید">
        <CourseForm onSubmit={create} busy={busy} submitLabel="ساخت درس" />
      </Modal>
    </div>
  );
}

// ================= جزئیات درس =================
export function CourseDetail() {
  const { id } = useParams();
  const nav = useNavigate();
  const toast = useToast();
  const focus = useFocus();
  const state = useAsync(() => api.get(`/courses/${id}`), [id]);
  const [tab, setTab] = useState('plan');
  const [openEdit, setOpenEdit] = useState(false);
  const [openDoc, setOpenDoc] = useState(false);
  const [confirmDel, setConfirmDel] = useState(false);
  const [busy, setBusy] = useState(false);

  const reload = () => state.reload?.() || nav(0);

  if (state.loading) return <div className="text-center py-20 text-slate-400 animate-pulse-soft">در حال بارگذاری…</div>;
  if (state.error) return <div className="card p-6 text-rose-600">{state.error.message}</div>;

  const { course: c, chapters, plan, dueCards } = state.data;

  const saveCourse = async (f) => {
    setBusy(true);
    try {
      await api.patch(`/courses/${id}`, f);
      toast('ذخیره شد ✓', 'success');
      setOpenEdit(false);
      state.reload();
    } catch (e) {
      toast(e.message, 'error');
    } finally {
      setBusy(false);
    }
  };

  const delCourse = async () => {
    setBusy(true);
    try {
      await api.del(`/courses/${id}`);
      toast('درس حذف شد.', 'success');
      nav('/courses');
    } catch (e) {
      toast(e.message, 'error');
      setBusy(false);
    }
  };

  const toggleDone = async (ch) => {
    try {
      await api.patch(`/chapters/${ch.id}`, { done: !ch.done });
      state.reload();
    } catch (e) {
      toast(e.message, 'error');
    }
  };

  const renameChapter = async (ch, title) => {
    if (!title.trim() || title === ch.title) return;
    try {
      await api.patch(`/chapters/${ch.id}`, { title: title.trim() });
      state.reload();
    } catch (e) {
      toast(e.message, 'error');
    }
  };

  return (
    <div className="space-y-4">
      <div className="card p-4 md:p-5" style={{ borderTop: `4px solid ${c.color}` }}>
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="min-w-0">
            <button onClick={() => nav('/courses')} className="text-xs text-slate-400 hover:text-indigo-600 mb-1 block">→ همهٔ درس‌ها</button>
            <h1 className="text-xl md:text-2xl font-extrabold text-slate-800">{c.name}</h1>
            <div className="text-sm text-slate-500 mt-1">{c.semester || '—'}</div>
          </div>
          <div className="flex flex-wrap gap-2">
            {plan.mode === 'plan' && (
              <>
                <span className="chip bg-indigo-600 text-white">⏰ {faNum(plan.daysLeft)} روز مانده</span>
                <span className="chip bg-indigo-50 text-indigo-700">📅 {faNum(plan.dailyQuota)} درس/روز</span>
                <span className="chip bg-slate-100 text-slate-600">~{faNum(plan.suggestedMinutes)} دقیقه/روز</span>
              </>
            )}
            {plan.mode === 'exam' && plan.daysLeft === 0 && <span className="chip bg-rose-600 text-white">امروز امتحان! 🍀</span>}
            {dueCards > 0 && <Link to="/flashcards" className="chip bg-amber-50 text-amber-700 hover:bg-amber-100">🎴 {faNum(dueCards)} کارت</Link>}
          </div>
        </div>
        <div className="mt-3">
          <div className="flex justify-between text-[11px] text-slate-500 mb-1">
            <span>{faNum(plan.doneUnits)} از {faNum(c.total_units)} درس ✓</span>
            <span>{c.exam_date ? `امتحان: ${jalaliDate(c.exam_date)}` : 'بدون تاریخ امتحان'}</span>
          </div>
          <div className="h-2.5 bg-slate-100 rounded-full overflow-hidden">
            <div className="h-full rounded-full transition-all" style={{ width: `${Math.round((plan.doneUnits / Math.max(1, c.total_units)) * 100)}%`, background: c.color }} />
          </div>
        </div>
      </div>

      <div className="flex gap-1.5 bg-slate-200/60 p-1 rounded-2xl w-fit">
        {[
          ['plan', '📅 برنامه'],
          ['chapters', '📖 فصل‌ها'],
          ['settings', '⚙️ تنظیمات'],
        ].map(([k, l]) => (
          <button key={k} onClick={() => setTab(k)} className={`tabbtn ${tab === k ? 'tabbtn-active' : ''}`}>
            {l}
          </button>
        ))}
      </div>

      {/* ---------- تب برنامه ---------- */}
      {tab === 'plan' && (
        <div className="space-y-3">
          {plan.mode === 'none' ? (
            <EmptyState emoji="📅" title="تاریخ امتحان ثبت نشده" sub="برای ساخت برنامهٔ روزانه، از تب تنظیمات تاریخ امتحان را وارد کن.">
              <button className="btn btn-primary" onClick={() => setTab('settings')}>ثبت تاریخ امتحان</button>
            </EmptyState>
          ) : (
            <>
              {plan.warning && <div className="card p-4 text-sm text-rose-700 bg-rose-50 border-rose-200">⚠️ {plan.warning} سهمیه‌ها را فشرده کردیم؛ اگر می‌توانی روزهای تعطیل را کم کن یا بافر را کاهش بده.</div>}
              <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
                {[
                  ['روز تا امتحان', faNum(plan.daysLeft)],
                  ['روزهای مفید', faNum(Math.max(0, plan.availableDays))],
                  ['درس‌های باقی‌مانده', faNum(plan.remaining)],
                  ['دقیقهٔ پیشنهادی/روز', `~${faNum(plan.suggestedMinutes)}`],
                ].map(([t, v]) => (
                  <div key={t} className="card p-3.5 text-center">
                    <div className="text-xl font-extrabold text-slate-800">{v}</div>
                    <div className="text-[11px] text-slate-500 mt-1">{t}</div>
                  </div>
                ))}
              </div>

              <div className="card">
                <div className="px-4 py-3 border-b border-slate-100 text-sm font-bold text-slate-700">تقویم برنامه (سهمیه‌ها هر روز نیمه‌شب خودکار بازتوازن می‌شوند)</div>
                <div className="divide-y divide-slate-100">
                  {plan.schedule.map((s) => {
                    const isToday = s.date === state.data.plan.todayInfo && false;
                    return (
                      <div key={s.date} className="px-4 py-3 flex items-start gap-3">
                        <div className="w-24 shrink-0 text-center">
                          <div className="text-xs font-bold text-slate-700">{jalaliWeekday(s.date)}</div>
                          <div className="text-[11px] text-slate-400">{jalaliDate(s.date)}</div>
                        </div>
                        <div className="flex-1 flex flex-wrap gap-1.5">
                          {s.chapters.length ? (
                            s.chapters.map((ch) => (
                              <button
                                key={ch.id}
                                onClick={() => {
                                  const doc = chapters.find((x) => x.id === ch.id)?.docs?.[0];
                                  if (doc) nav(`/study/${doc.id}`);
                                }}
                                className="chip bg-slate-100 text-slate-700 hover:bg-indigo-50 hover:text-indigo-700"
                                title="رفتن به اولین سند این فصل"
                              >
                                درس {faNum(ch.unit)} · {clampStr(ch.title, 24)}
                              </button>
                            ))
                          ) : (
                            <span className="chip bg-emerald-50 text-emerald-600">استراحت — توزیع کامل ✓</span>
                          )}
                        </div>
                        {s.units > 0 && <span className="chip bg-indigo-50 text-indigo-600 shrink-0">{faNum(s.units)} درس</span>}
                      </div>
                    );
                  })}
                  <div className="px-4 py-3 flex items-center gap-3 bg-rose-50/60">
                    <div className="w-24 shrink-0 text-center">
                      <div className="text-xs font-bold text-rose-700">روز امتحان</div>
                      <div className="text-[11px] text-rose-400">{jalaliDate(plan.examDate)}</div>
                    </div>
                    <div className="text-sm text-rose-700 font-bold">🎯 {c.name} — موفق باشی!</div>
                  </div>
                </div>
              </div>

              <div className="card p-4 text-xs text-slate-500 leading-relaxed">
                <b className="text-slate-700">چطور حساب می‌شود؟</b> روزهای مفید = {faNum(plan.daysLeft)} (روز تا امتحان) − {faNum(plan.buffer)} (بافر) − {faNum(plan.offInRangeCount)} (تعطیلی) = {faNum(Math.max(0, plan.availableDays))}؛
                سهمیه = ⌈{faNum(plan.remaining)} ÷ {faNum(Math.max(1, plan.availableDays))}⌉ = <b className="text-indigo-600">{faNum(plan.dailyQuota)} درس در روز</b>.
                آخرین {faNum(plan.buffer)} روزِ قبل از امتحان برای مرور پایانی آزاد است.
              </div>
            </>
          )}
        </div>
      )}

      {/* ---------- تب فصل‌ها ---------- */}
      {tab === 'chapters' && (
        <div className="space-y-2.5">
          <div className="flex justify-between items-center">
            <div className="text-sm text-slate-500">{faNum(chapters.length)} فصل — برای هر فصل سند (PDF/یادداشت) بساز و در «فضای مطالعه» بازش کن.</div>
            <button className="btn btn-primary text-xs" onClick={() => setOpenDoc(true)}>+ سند جدید</button>
          </div>
          {chapters.map((ch) => (
            <div key={ch.id} className="card px-4 py-3">
              <div className="flex items-center gap-3">
                <button
                  onClick={() => toggleDone(ch)}
                  className={`w-6 h-6 rounded-lg border-2 flex items-center justify-center text-xs shrink-0 transition ${ch.done ? 'bg-emerald-500 border-emerald-500 text-white' : 'border-slate-300 hover:border-indigo-400'}`}
                  title={ch.done ? 'انجام‌شده' : 'علامت‌گذاری به‌عنوان انجام‌شده'}
                >
                  {ch.done && '✓'}
                </button>
                <span className="chip bg-slate-100 text-slate-500 shrink-0">درس {faNum(ch.unit_number)}</span>
                <input
                  className="flex-1 min-w-0 bg-transparent border-0 border-b border-transparent focus:border-indigo-400 focus:outline-none py-0.5 text-sm font-medium text-slate-700"
                  defaultValue={ch.title}
                  onBlur={(e) => renameChapter(ch, e.target.value)}
                />
                <MasteryDot level={ch.mastery} />
                <div className="flex items-center gap-1.5 shrink-0">
                  <button className="btn btn-ghost text-xs px-3" onClick={() => setOpenDoc(true)}>+ سند</button>
                  <Link to={`/blank-sheet/${ch.id}`} className="btn btn-amber text-xs px-3">📝 برگه سفید</Link>
                </div>
              </div>
              {ch.docs?.length > 0 && (
                <div className="mt-2.5 pt-2.5 border-t border-slate-100 space-y-1.5">
                  {ch.docs.map((doc) => (
                    <button key={doc.id} onClick={() => nav(`/study/${doc.id}`)} className="w-full flex items-center gap-2.5 rounded-xl px-2.5 py-2 hover:bg-slate-50 text-right transition">
                      <span className="text-base">{doc.kind === 'pdf' ? (doc.pdf_source === 'link' ? '🔗' : '📄') : '🗒️'}</span>
                      <span className="flex-1 min-w-0 text-sm text-slate-700 truncate">{doc.title}</span>
                      {doc.completed_at ? (
                        <span className="chip bg-emerald-50 text-emerald-600">✓ تکمیل</span>
                      ) : (
                        <span className="chip bg-slate-100 text-slate-400">در جریان</span>
                      )}
                    </button>
                  ))}
                </div>
              )}
            </div>
          ))}
        </div>
      )}

      {/* ---------- تب تنظیمات ---------- */}
      {tab === 'settings' && (
        <div className="space-y-3">
          <div className="card p-4 md:p-5">
            <div className="flex items-center justify-between mb-4">
              <div className="font-bold text-slate-700">تنظیمات درس</div>
              <button className="btn btn-ghost text-xs" onClick={() => setOpenEdit(true)}>✏️ ویرایش همه</button>
            </div>
            <div className="grid sm:grid-cols-2 gap-x-6 gap-y-3 text-sm">
              <div className="flex justify-between py-1.5 border-b border-slate-100"><span className="text-slate-500">تاریخ امتحان</span><span className="font-medium text-slate-800">{c.exam_date ? jalaliDate(c.exam_date) : '—'}</span></div>
              <div className="flex justify-between py-1.5 border-b border-slate-100"><span className="text-slate-500">تعداد درس‌ها</span><span className="font-medium">{faNum(c.total_units)}</span></div>
              <div className="flex justify-between py-1.5 border-b border-slate-100"><span className="text-slate-500">دشواری</span><span className="font-medium">{faNum(c.difficulty)} / {faNum(5)} (هر درس {faNum(20 + c.difficulty * 10)} دقیقه)</span></div>
              <div className="flex justify-between py-1.5 border-b border-slate-100"><span className="text-slate-500">بافر</span><span className="font-medium">{faNum(c.buffer_days)} روز</span></div>
              <div className="flex justify-between py-1.5 border-b border-slate-100"><span className="text-slate-500">تعطیلات</span><span className="font-medium">{(c.off_days || []).length ? c.off_days.map((d) => jalaliDate(d)).join('، ') : '—'}</span></div>
              <div className="flex justify-between py-1.5 border-b border-slate-100"><span className="text-slate-500">نیمسال</span><span className="font-medium">{c.semester || '—'}</span></div>
            </div>
          </div>
          <div className="card p-4 border-rose-200">
            <div className="font-bold text-rose-700 mb-1 text-sm">منطقهٔ خطر</div>
            <div className="text-xs text-slate-500 mb-3">حذف درس همراه با همهٔ فصل‌ها، اسناد و فلش‌کارت‌های آن است.</div>
            <button className="btn btn-danger text-xs" onClick={() => setConfirmDel(true)}>🗑 حذف این درس</button>
          </div>
        </div>
      )}

      {/* مودال‌ها */}
      <Modal open={openEdit} onClose={() => setOpenEdit(false)} title="ویرایش درس" wide>
        <CourseForm initial={c} onSubmit={saveCourse} busy={busy} submitLabel="ذخیرهٔ تغییرات" />
      </Modal>

      <Modal open={confirmDel} onClose={() => setConfirmDel(false)} title="حذف درس">
        <p className="text-sm text-slate-600 mb-5">مطمئنی؟ «{c.name}» و همهٔ داده‌هایش برای همیشه حذف می‌شود.</p>
        <div className="flex gap-2">
          <button className="btn btn-danger flex-1" onClick={delCourse} disabled={busy}>بله، حذف کن</button>
          <button className="btn btn-ghost flex-1" onClick={() => setConfirmDel(false)}>انصراف</button>
        </div>
      </Modal>

      <NewDocModal
        open={openDoc}
        onClose={() => setOpenDoc(false)}
        chapters={chapters}
        onCreated={(doc) => {
          setOpenDoc(false);
          toast('سند ساخته شد ✓', 'success');
          nav(`/study/${doc.id}`);
        }}
      />
    </div>
  );
}

// ================= مودال سند جدید =================
export function NewDocModal({ open, onClose, chapters, onCreated, fixedChapterId = null }) {
  const toast = useToast();
  const [kind, setKind] = useState('pdf');
  const [chapterId, setChapterId] = useState(fixedChapterId || chapters[0]?.id);
  const [title, setTitle] = useState('');
  const [link, setLink] = useState('');
  const [notes, setNotes] = useState('');
  const [file, setFile] = useState(null);
  const [busy, setBusy] = useState(false);

  const chapter = chapters.find((ch) => ch.id === chapterId);

  const pickFile = (e) => {
    const f = e.target.files?.[0];
    if (!f) return;
    if (f.type !== 'application/pdf') return toast('فقط فایل PDF.', 'error');
    if (f.size > 10 * 1024 * 1024) return toast('حجم باید کمتر از ۱۰ مگابایت باشد.', 'error');
    setFile(f);
    if (!title) setTitle(f.name.replace(/\.pdf$/i, ''));
  };

  const create = async () => {
    if (!chapterId) return toast('اول فصل را انتخاب کن.', 'error');
    if (!title.trim()) return toast('عنوان سند لازم است.', 'error');
    setBusy(true);
    try {
      let doc;
      if (kind === 'notes') {
        doc = await api.post(`/chapters/${chapterId}/documents`, { kind: 'notes', title, notes_content: notes });
      } else if (kind === 'upload') {
        if (!file) throw new Error('فایل PDF را انتخاب کن.');
        const b64 = await new Promise((res, rej) => {
          const r = new FileReader();
          r.onload = () => res(String(r.result).split(',')[1]);
          r.onerror = rej;
          r.readAsDataURL(file);
        });
        doc = await api.post(`/chapters/${chapterId}/documents`, {
          kind: 'pdf', pdf_source: 'upload', title, pdf_data_b64: b64, pdf_filename: file.name,
        });
      } else {
        if (!/^https?:\/\//.test(link)) throw new Error('لینک باید با http یا https شروع شود.');
        doc = await api.post(`/chapters/${chapterId}/documents`, { kind: 'pdf', pdf_source: 'link', title, pdf_url: link });
      }
      onCreated(doc.doc);
    } catch (e) {
      toast(e.message, 'error');
    } finally {
      setBusy(false);
    }
  };

  return (
    <Modal open={open} onClose={onClose} title="سند جدید برای فصل">
      <div className="space-y-4">
        <div>
          <label className="label">فصل</label>
          <select className="input" value={chapterId ?? ''} onChange={(e) => setChapterId(+e.target.value)} disabled={!!fixedChapterId}>
            {chapters.map((ch) => (
              <option key={ch.id} value={ch.id}>درس {ch.unit_number} — {ch.title}</option>
            ))}
          </select>
        </div>
        <div className="flex gap-1.5">
          {[
            ['upload', '📄 آپلود PDF'],
            ['link', '🔗 لینک PDF'],
            ['notes', '🗒️ یادداشت'],
          ].map(([k, l]) => (
            <button key={k} onClick={() => setKind(k)} className={`tabbtn ${kind === k ? 'tabbtn-active' : 'bg-slate-100'}`}>
              {l}
            </button>
          ))}
        </div>
        <div>
          <label className="label">عنوان</label>
          <input className="input" value={title} onChange={(e) => setTitle(e.target.value)} placeholder="مثلاً: جزوهٔ فصل ۳" />
        </div>
        {kind === 'upload' && (
          <div>
            <label className="label">فایل PDF (حداکثر ۱۰MB)</label>
            <input type="file" accept="application/pdf" onChange={pickFile} className="input" />
            {file && <div className="text-xs text-emerald-600 mt-2">✓ {file.name} ({faNum((file.size / 1048576).toFixed(1))}MB)</div>}
          </div>
        )}
        {kind === 'link' && (
          <div>
            <label className="label">لینک PDF</label>
            <input className="input" dir="ltr" value={link} onChange={(e) => setLink(e.target.value)} placeholder="https://example.com/file.pdf" />
          </div>
        )}
        {kind === 'notes' && (
          <div>
            <label className="label">متن یادداشت</label>
            <textarea className="input min-h-32 paper leading-8" value={notes} onChange={(e) => setNotes(e.target.value)} placeholder="خلاصهٔ جلسه یا منبع متنی…" />
          </div>
        )}
        <button className="btn btn-primary w-full" onClick={create} disabled={busy}>
          {busy ? 'در حال ساخت…' : 'ساخت سند و رفتن به فضای مطالعه'}
        </button>
      </div>
    </Modal>
  );
}
