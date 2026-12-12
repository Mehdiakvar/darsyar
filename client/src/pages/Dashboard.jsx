// داشبورد — نمای کلی: XP امروز، استریک، برنامهٔ امروز، وضعیت فصل‌ها، فعالیت‌ها
import React, { useState } from 'react';
import { Link } from 'react-router-dom';
import { useAsync } from '../components.jsx';
import { XPBar, MasteryDot, EmptyState, PageHead } from '../components.jsx';
import { api } from '../api.js';
import { faNum, jalaliFull, jalaliTime, MASTERY, ACTIVITY, ROLE_TEXT, dowFromJs, clampStr } from '../utils.js';

function StatCard({ emoji, title, children, tone = 'bg-white' }) {
  return (
    <div className={`card ${tone} p-4 flex flex-col gap-2`}>
      <div className="text-xs text-slate-500 font-medium">
        <span className="text-base ml-1">{emoji}</span>
        {title}
      </div>
      {children}
    </div>
  );
}

export default function Dashboard() {
  const state = useAsync(() => api.get('/dashboard'), []);
  const [filter, setFilter] = useState('all');

  if (state.loading) return <div className="text-center py-20 text-slate-400 animate-pulse-soft">در حال بارگذاری داشبورد…</div>;
  if (state.error) return <div className="card p-6 text-rose-600">{state.error.message}</div>;

  const d = state.data;
  const goal = d.user.daily_goal_xp || 100;
  const maxWeek = Math.max(100, ...d.week.map((w) => w.xp));
  const chapters = filter === 'all' ? d.chapters : d.chapters.filter((c) => String(c.mastery) === filter);
  const filters = [
    { id: 'all', label: 'همه', cls: 'bg-slate-800 text-white' },
    { id: '0', label: '⚪ ارزیابی‌نشده', cls: 'bg-slate-200 text-slate-700' },
    { id: '1', label: '🔴 بازآموزی', cls: 'bg-rose-100 text-rose-700' },
    { id: '2', label: '🟡 تمرین', cls: 'bg-amber-100 text-amber-700' },
    { id: '3', label: '🟢 تسلط', cls: 'bg-emerald-100 text-emerald-700' },
  ];

  return (
    <div className="space-y-5">
      <PageHead
        title={`سلام ${d.user.name.split(' ')[0]} 👋`}
        sub={jalaliFull(d.today)}
      />

      {/* کارت‌های آماری */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <StatCard emoji="⚡" title="XP امروز">
          <div className="text-2xl font-extrabold text-slate-800">
            {faNum(d.todayXp)}
            {d.todayXp >= goal && <span className="text-emerald-500 text-base mr-1">✓</span>}
          </div>
          <XPBar today={d.todayXp} goal={goal} />
        </StatCard>

        <StatCard emoji="🔥" title="استریک">
          <div className="text-2xl font-extrabold text-slate-800">
            {faNum(d.user.streak)} <span className="text-sm font-medium text-slate-500">روز</span>
          </div>
          <div className="flex items-center gap-2 text-xs text-slate-500">
            <span>رکورد: {faNum(d.user.best_streak)}</span>
            <span className="chip bg-cyan-50 text-cyan-700">🧊 {faNum(d.user.freeze_credits)}</span>
          </div>
        </StatCard>

        <StatCard emoji="🎴" title="کارت‌های امروز">
          <Link to="/flashcards" className={d.dueCards > 0 ? 'text-2xl font-extrabold text-indigo-600 hover:underline' : 'text-2xl font-extrabold text-slate-800'}>
            {faNum(d.dueCards)}
          </Link>
          <div className="text-xs">
            {d.dueCards > 0 ? (
              <Link to="/flashcards" className="text-indigo-600 font-bold">
                شروع مرور ←
              </Link>
            ) : (
              <span className="text-emerald-600">امروز مروری باقی نمانده ✓</span>
            )}
          </div>
        </StatCard>

        <StatCard emoji="⏰" title="امتحان بعدی">
          {d.nearest ? (
            <>
              <div className="text-2xl font-extrabold text-slate-800">
                {faNum(d.nearest.daysLeft)} <span className="text-sm font-medium text-slate-500">روز</span>
              </div>
              <div className="text-xs text-slate-500 truncate">
                <span className="inline-block w-2 h-2 rounded-full ml-1 align-middle" style={{ background: d.nearest.color }} />
                {d.nearest.course} · {faNum(d.nearest.dailyQuota)} درس/روز
              </div>
            </>
          ) : (
            <div className="text-sm text-slate-500">تاریخ امتحانی ثبت نشده</div>
          )}
        </StatCard>
      </div>

      {/* برنامهٔ امروز */}
      <section>
        <h2 className="font-bold text-slate-700 mb-2.5 text-sm">📅 برنامهٔ امروز</h2>
        {d.todayPlan.length === 0 ? (
          <EmptyState emoji="📚" title="هنوز درسی نساخته‌ای" sub="اول یک درس با تاریخ امتحان بساز تا برنامهٔ روزانه‌ات ساخته شود.">
            <Link to="/courses" className="btn btn-primary">ساخت اولین درس</Link>
          </EmptyState>
        ) : (
          <div className="space-y-2.5">
            {d.todayPlan.map((c) => {
              const t = c.today;
              return (
                <div key={c.courseId} className="card p-4 flex items-center gap-3">
                  <span className="w-2.5 h-12 rounded-full shrink-0" style={{ background: c.color }} />
                  <div className="min-w-0 flex-1">
                    <div className="font-bold text-slate-800 text-sm flex items-center gap-2 flex-wrap">
                      {c.name}
                      <span className={`chip ${t.role === 'study' ? 'bg-indigo-50 text-indigo-600' : 'bg-slate-100 text-slate-500'}`}>
                        {ROLE_TEXT[t.role]}
                      </span>
                      {c.plan.mode === 'none' && <span className="chip bg-amber-50 text-amber-600">بدون تاریخ امتحان</span>}
                      {c.plan.mode === 'exam' && t.role === 'exam' && <span className="chip bg-rose-100 text-rose-600">امروز امتحان! موفق باشی 🍀</span>}
                    </div>
                    {t.role === 'study' && t.units > 0 ? (
                      <div className="text-xs text-slate-500 mt-1.5 leading-relaxed">
                        {t.chapters.map((ch) => `درس ${faNum(ch.unit)} (${clampStr(ch.title, 22)})`).join(' + ')}
                        <span className="text-slate-400"> — </span>
                        حدود {faNum(Math.round(t.minutes / 5) * 5)} دقیقه
                      </div>
                    ) : t.role === 'study' ? (
                      <div className="text-xs text-emerald-600 mt-1">تمام درس‌های این درس انجام شده ✓</div>
                    ) : (
                      <div className="text-xs text-slate-500 mt-1">امروز مطالعهٔ جدیدی در برنامه نیست.</div>
                    )}
                    {c.plan.warning && <div className="text-xs text-rose-600 mt-1">⚠️ {c.plan.warning}</div>}
                  </div>
                  <Link to={`/courses/${c.courseId}`} className="btn btn-ghost text-xs shrink-0">جزئیات</Link>
                </div>
              );
            })}
          </div>
        )}
      </section>

      {/* XP هفته */}
      <section className="card p-4">
        <h2 className="font-bold text-slate-700 mb-3 text-sm">⚡ XP هفت روز گذشته</h2>
        <div className="flex items-end justify-between gap-2 h-28" dir="rtl">
          {d.week.map((w) => {
            const h = Math.max(4, Math.round((w.xp / maxWeek) * 100));
            const isToday = w.date === d.today;
            return (
              <div key={w.date} className="flex-1 flex flex-col items-center gap-1.5">
                <div className="text-[10px] text-slate-400 font-medium">{w.xp ? faNum(w.xp) : ''}</div>
                <div
                  className={`w-full max-w-[42px] rounded-t-lg transition-all ${isToday ? 'bg-gradient-to-t from-indigo-600 to-indigo-400' : w.xp >= goal ? 'bg-emerald-400' : 'bg-slate-300'}`}
                  style={{ height: h + '%' }}
                  title={`${w.date}: ${w.xp}XP`}
                />
                <div className={`text-xs font-bold ${isToday ? 'text-indigo-600' : 'text-slate-400'}`}>{dowFromJs(w.jsDay)}</div>
              </div>
            );
          })}
        </div>
      </section>

      {/* وضعیت فصل‌ها */}
      <section>
        <h2 className="font-bold text-slate-700 mb-2.5 text-sm">🚦 وضعیت فصل‌ها (چراغ تسلط)</h2>
        <div className="flex gap-1.5 mb-3 overflow-x-auto no-scrollbar pb-1">
          {filters.map((f) => (
            <button key={f.id} onClick={() => setFilter(f.id)} className={`chip ${filter === f.id ? f.cls : 'bg-white text-slate-500 border border-slate-200'}`}>
              {f.label}
            </button>
          ))}
        </div>
        {chapters.length === 0 ? (
          <div className="card p-6 text-center text-sm text-slate-500">فصلی با این وضعیت نیست.</div>
        ) : (
          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-2.5">
            {chapters.map((ch) => (
              <Link key={ch.id} to={`/courses/${ch.course.id}`} className="card p-3.5 hover:shadow-md transition flex items-center gap-2.5">
                <MasteryDot level={ch.mastery} />
                <div className="min-w-0 flex-1">
                  <div className="text-xs font-bold text-slate-700 truncate">{clampStr(ch.title, 26)}</div>
                  <div className="text-[10px] text-slate-400 truncate">{ch.course.name}</div>
                </div>
                {ch.done && <span className="text-emerald-500 text-sm shrink-0" title="انجام‌شده">✓</span>}
              </Link>
            ))}
          </div>
        )}
      </section>

      {/* فعالیت اخیر */}
      <section>
        <h2 className="font-bold text-slate-700 mb-2.5 text-sm">🕘 آخرین فعالیت‌ها</h2>
        {d.activity.length === 0 ? (
          <div className="card p-6 text-center text-sm text-slate-500">
            هنوز فعالیتی ثبت نشده. با یک پومودورو 🍅 یا مرور فلش‌کارت 🎴 شروع کن!
          </div>
        ) : (
          <div className="card divide-y divide-slate-100">
            {d.activity.slice(0, 8).map((a, i) => (
              <div key={i} className="flex items-center gap-3 px-4 py-3 text-sm">
                <span className="text-lg">{ACTIVITY[a.type]?.emoji || '•'}</span>
                <div className="flex-1 min-w-0">
                  <div className="text-slate-700 truncate">
                    {ACTIVITY[a.type]?.text || a.type}
                    {a.label && <span className="text-slate-400"> — {clampStr(a.label, 40)}</span>}
                  </div>
                  <div className="text-[11px] text-slate-400">{jalaliTime(a.created_at)}</div>
                </div>
                <span className="chip bg-amber-50 text-amber-700 shrink-0">+{faNum(a.xp_earned)}⚡</span>
              </div>
            ))}
          </div>
        )}
      </section>
    </div>
  );
}
