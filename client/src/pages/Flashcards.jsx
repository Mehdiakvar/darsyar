// ماژول ۳ — فلش‌کارت‌ها: مرور امروز (صف SM-2) + مدیریت
import React, { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { api } from '../api';
import { useAsync, Modal, EmptyState, PageHead } from '../components.jsx';
import { useToast, useAuth } from '../context.jsx';
import { faNum, jalaliDate, clampStr } from '../utils.js';

const RATINGS = [
  { q: 0, label: '🔁 دوباره', cls: 'bg-rose-600 hover:bg-rose-700 text-white', hint: 'فردا' },
  { q: 3, label: '😓 سخت', cls: 'bg-amber-500 hover:bg-amber-600 text-white', hint: 'کاهش EF' },
  { q: 4, label: '👍 خوب', cls: 'bg-indigo-600 hover:bg-indigo-700 text-white', hint: 'EF ثابت' },
  { q: 5, label: '⚡ آسان', cls: 'bg-emerald-600 hover:bg-emerald-700 text-white', hint: 'EF+' },
];

export default function Flashcards() {
  const [tab, setTab] = useState('review');
  return (
    <div className="space-y-4">
      <PageHead title="🎴 فلش‌کارت‌ها" sub="مرور فاصله‌دار با الگوریتم SM-2 — هر مرور ۳⚡" />
      <div className="flex gap-1.5 bg-slate-200/60 p-1 rounded-2xl w-fit">
        {[
          ['review', '🧠 مرور امروز'],
          ['manage', '🗂️ مدیریت'],
        ].map(([k, l]) => (
          <button key={k} onClick={() => setTab(k)} className={`tabbtn ${tab === k ? 'tabbtn-active' : ''}`}>
            {l}
          </button>
        ))}
      </div>
      {tab === 'review' ? <ReviewTab /> : <ManageTab />}
    </div>
  );
}

function ReviewTab() {
  const toast = useToast();
  const { refreshMe } = useAuth();
  const state = useAsync(() => api.get('/flashcards?filter=due'), []);
  const [queue, setQueue] = useState(null);
  const [idx, setIdx] = useState(0);
  const [revealed, setRevealed] = useState(false);
  const [done, setDone] = useState(false);
  const [flash, setFlash] = useState(null);

  useEffect(() => {
    if (state.data && queue === null) setQueue(state.data.cards);
  }, [state.data]);
  // reset when reload
  useEffect(() => {
    if (state.data) setQueue(state.data.cards);
    setIdx(0);
    setRevealed(false);
    setDone(false);
  }, [state.data?.cards]);

  if (state.loading) return <div className="text-center py-16 text-slate-400 animate-pulse-soft">در حال بارگذاری…</div>;
  if (state.error) return <div className="card p-6 text-rose-600">{state.error.message}</div>;

  const total = queue?.length || 0;
  const card = queue?.[idx];

  const rate = async (q) => {
    if (!card || flash) return;
    setFlash('+۳⚡');
    try {
      await api.post(`/flashcards/${card.id}/review`, { quality: q });
      refreshMe();
    } catch (e) {
      toast(e.message, 'error');
    }
    setFlash(null);
    setRevealed(false);
    if (idx + 1 >= total) setDone(true);
    else setIdx(idx + 1);
  };

  if (done || (queue && total === 0))
    return (
      <EmptyState emoji="🎉" title="مرور امروز تمام شد!" sub="فردا کارت‌های سررسیدشده اینجا ظاهر می‌شوند. با روش فاینمن کارت‌های جدید بساز.">
        <Link to="/courses" className="btn btn-primary">رفتن به درس‌ها</Link>
      </EmptyState>
    );

  return (
    <div className="space-y-3 max-w-xl mx-auto">
      <div className="flex justify-between text-xs text-slate-500 px-1">
        <span>
          کارت {faNum(idx + 1)} از {faNum(total)}
        </span>
        <span className="text-indigo-600 font-bold">امروز: {faNum(total)}</span>
      </div>
      <div className="h-1.5 bg-slate-200 rounded-full overflow-hidden">
        <div className="h-full bg-indigo-500 rounded-full transition-all" style={{ width: `${((idx + (revealed ? 0.5 : 0)) / total) * 100}%` }} />
      </div>

      <div className="card p-6 md:p-8 text-center min-h-56 flex flex-col justify-center relative overflow-hidden">
        {flash && <div className="absolute top-4 left-6 text-amber-500 font-extrabold animate-xp text-lg">{flash}</div>}
        <div className="text-xs text-slate-400 mb-3">
          {card.course_name}
          {card.chapter_title ? ` · ${clampStr(card.chapter_title, 22)}` : ''}
          {card.page_number ? ` · صفحه ${faNum(card.page_number)}` : ''}
        </div>
        <div className="text-lg md:text-xl font-bold text-slate-800 leading-9">{card.front}</div>
        {revealed && (
          <div className="mt-5 pt-5 border-t border-dashed border-slate-200 text-slate-600 leading-8 animate-pop">{card.back}</div>
        )}
      </div>

      {!revealed ? (
        <button className="btn btn-primary w-full py-3.5 text-base" onClick={() => setRevealed(true)}>
          نمایش پاسخ 👀
        </button>
      ) : (
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
          {RATINGS.map((r) => (
            <button key={r.q} onClick={() => rate(r.q)} className={`btn ${r.cls} flex-col py-3`}>
              <span>{r.label}</span>
              <span className="text-[10px] font-normal opacity-80">{r.hint}</span>
            </button>
          ))}
        </div>
      )}
    </div>
  );
}

function ManageTab() {
  const toast = useToast();
  const state = useAsync(() => api.get('/courses'), []);
  const [courseId, setCourseId] = useState('');
  const list = useAsync(
    () => api.get('/flashcards' + (courseId ? `?course_id=${courseId}` : '')),
    [courseId]
  );
  const [open, setOpen] = useState(false);
  const [editCard, setEditCard] = useState(null);
  const [form, setForm] = useState({ front: '', back: '' });

  const courses = state.data?.courses || [];

  const openNew = () => {
    setEditCard(null);
    setForm({ front: '', back: '' });
    setOpen(true);
  };
  const openEdit = (c) => {
    setEditCard(c);
    setForm({ front: c.front, back: c.back });
    setOpen(true);
  };
  const save = async () => {
    try {
      if (editCard) await api.patch(`/flashcards/${editCard.id}`, form);
      else await api.post('/flashcards', { ...form, course_id: courseId || courses[0]?.course.id, chapter_id: null, page_number: null });
      toast('ذخیره شد ✓', 'success');
      setOpen(false);
      list.reload();
    } catch (e) {
      toast(e.message, 'error');
    }
  };
  const del = async (c) => {
    try {
      await api.del(`/flashcards/${c.id}`);
      toast('حذف شد.', 'success');
      list.reload();
    } catch (e) {
      toast(e.message, 'error');
    }
  };

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap gap-2 items-end">
        <div className="flex-1 min-w-44">
          <label className="label">درس</label>
          <select className="input" value={courseId} onChange={(e) => setCourseId(e.target.value)}>
            <option value="">همهٔ درس‌ها</option>
            {courses.map(({ course: c }) => (
              <option key={c.id} value={c.id}>{c.name}</option>
            ))}
          </select>
        </div>
        <button className="btn btn-primary" onClick={openNew}>+ کارت جدید</button>
      </div>

      {list.loading ? (
        <div className="text-center py-12 text-slate-400 animate-pulse-soft">…</div>
      ) : list.error ? (
        <div className="card p-6 text-rose-600">{list.error.message}</div>
      ) : list.data.cards.length === 0 ? (
        <EmptyState
          emoji="🎴"
          title="کارت‌ای نیست"
          sub="از ستون نکات کرنل در فضای مطالعه، یا همین‌جا دستی کارت بساز."
        >
          <button className="btn btn-primary" onClick={openNew}>+ اولین کارت</button>
        </EmptyState>
      ) : (
        <div className="card divide-y divide-slate-100">
          {list.data.cards.map((c) => (
            <div key={c.id} className="px-4 py-3 flex items-start gap-3">
              <div className="flex-1 min-w-0">
                <div className="text-sm font-medium text-slate-800">{c.front}</div>
                <div className="text-xs text-slate-500 mt-0.5 leading-6">{clampStr(c.back, 90)}</div>
                <div className="flex gap-1.5 mt-1.5 flex-wrap">
                  <span className="chip bg-slate-100 text-slate-500">{c.course_name}</span>
                  <span className="chip bg-indigo-50 text-indigo-600">مرور بعدی: {jalaliDate(c.next_review_date)}</span>
                  <span className="chip bg-slate-100 text-slate-400">EF {faNum(c.easiness)} · n={faNum(c.repetitions)}</span>
                </div>
              </div>
              <div className="flex flex-col gap-1.5 shrink-0">
                <button onClick={() => openEdit(c)} className="btn btn-ghost px-2.5 py-1.5 text-xs">✏️</button>
                <button onClick={() => del(c)} className="btn btn-ghost px-2.5 py-1.5 text-xs text-rose-500">🗑</button>
              </div>
            </div>
          ))}
        </div>
      )}

      <Modal open={open} onClose={() => setOpen(false)} title={editCard ? 'ویرایش کارت' : 'کارت جدید'}>
        <div className="space-y-3.5">
          {!editCard && (
            <div>
              <label className="label">درس</label>
              <select className="input" value={courseId} onChange={(e) => setCourseId(e.target.value)}>
                {courses.map(({ course: c }) => (
                  <option key={c.id} value={c.id}>{c.name}</option>
                ))}
              </select>
            </div>
          )}
          <div>
            <label className="label">روی کارت (پرسش)</label>
            <textarea className="input min-h-16" value={form.front} onChange={(e) => setForm((f) => ({ ...f, front: e.target.value }))} />
          </div>
          <div>
            <label className="label">پشت کارت (پاسخ)</label>
            <textarea className="input min-h-20" value={form.back} onChange={(e) => setForm((f) => ({ ...f, back: e.target.value }))} />
          </div>
          <button className="btn btn-primary w-full" onClick={save} disabled={form.front.trim().length < 2 || form.back.trim().length < 1}>
            {editCard ? 'ذخیرهٔ تغییرات' : 'ساختن'}
          </button>
        </div>
      </Modal>
    </div>
  );
}
