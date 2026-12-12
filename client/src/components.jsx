// کامپوننت‌های مشترک
import React, { useEffect, useRef, useState } from 'react';
import { Link, NavLink, useNavigate } from 'react-router-dom';
import { useAuth, useFocus } from './context.jsx';
import { api } from './api.js';
import { faNum, MASTERY } from './utils.js';

export function Logo({ size = 34 }) {
  return (
    <svg viewBox="0 0 512 512" width={size} height={size} className="shrink-0">
      <rect width="512" height="512" rx="108" fill="#4f46e5" />
      <path d="M118 132c42-18 88-18 124 10 36-28,82-28,124-10v236c-42-18-88-18-124 10-36-28-82-28-124-10z" fill="none" stroke="#fff" strokeWidth="26" strokeLinejoin="round" />
      <path d="M242 142v228" stroke="#fff" strokeWidth="18" strokeLinecap="round" />
      <path d="M332 330l36 36 74-84" fill="none" stroke="#fbbf24" strokeWidth="30" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

export function MasteryDot({ level = 0, showText = false, size = 'text-lg' }) {
  const m = MASTERY[level] || MASTERY[0];
  return (
    <span className={`inline-flex items-center gap-1.5 ${size}`} title={m.text}>
      <span>{m.emoji}</span>
      {showText && <span className="text-xs text-slate-500">{m.text}</span>}
    </span>
  );
}

export function XPBar({ today, goal = 100, className = '' }) {
  const pct = Math.min(100, Math.round((today / goal) * 100));
  return (
    <div className={`w-full ${className}`}>
      <div className="flex justify-between text-[11px] text-slate-500 mb-1">
        <span>هدف امروز: {faNum(goal)} ⚡</span>
        <span className={today >= goal ? 'text-emerald-600 font-bold' : ''}>
          {faNum(today)} / {faNum(goal)}
        </span>
      </div>
      <div className="h-2.5 bg-slate-200 rounded-full overflow-hidden">
        <div
          className={`h-full rounded-full transition-all duration-700 ${today >= goal ? 'bg-emerald-500' : 'bg-gradient-to-l from-amber-400 to-indigo-500'}`}
          style={{ width: pct + '%' }}
        />
      </div>
    </div>
  );
}

export function Modal({ open, onClose, title, children, wide = false }) {
  useEffect(() => {
    if (!open) return;
    const h = (e) => e.key === 'Escape' && onClose && onClose();
    window.addEventListener('keydown', h);
    return () => window.removeEventListener('keydown', h);
  }, [open, onClose]);
  if (!open) return null;
  return (
    <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center p-0 sm:p-6" role="dialog">
      <div className="absolute inset-0 bg-slate-900/50 backdrop-blur-[2px]" onClick={onClose} />
      <div className={`relative w-full ${wide ? 'sm:max-w-2xl' : 'sm:max-w-md'} bg-white rounded-t-3xl sm:rounded-2xl shadow-2xl max-h-[92vh] overflow-y-auto animate-pop`}>
        <div className="sticky top-0 bg-white/95 backdrop-blur px-5 py-4 border-b border-slate-100 flex items-center justify-between">
          <h3 className="font-bold text-slate-800">{title}</h3>
          <button onClick={onClose} className="w-8 h-8 rounded-full bg-slate-100 hover:bg-slate-200 text-slate-500 flex items-center justify-center" aria-label="بستن">✕</button>
        </div>
        <div className="p-5">{children}</div>
      </div>
    </div>
  );
}

export function EmptyState({ emoji = '🗂️', title, sub, children }) {
  return (
    <div className="card p-8 text-center">
      <div className="text-5xl mb-3">{emoji}</div>
      <div className="font-bold text-slate-700">{title}</div>
      {sub && <div className="text-sm text-slate-500 mt-1.5 leading-relaxed">{sub}</div>}
      {children && <div className="mt-4 flex justify-center gap-2">{children}</div>}
    </div>
  );
}

export function PageHead({ title, sub, children }) {
  return (
    <div className="flex flex-wrap items-end justify-between gap-3 mb-4">
      <div>
        <h1 className="text-xl md:text-2xl font-extrabold text-slate-800">{title}</h1>
        {sub && <p className="text-sm text-slate-500 mt-1">{sub}</p>}
      </div>
      {children && <div className="flex items-center gap-2">{children}</div>}
    </div>
  );
}

export function Splash() {
  return (
    <div className="min-h-screen flex flex-col items-center justify-center gap-4 bg-slate-100">
      <div className="animate-pulse-soft"><Logo size={56} /></div>
      <div className="text-slate-400 text-sm">در حال بارگذاری درسیار…</div>
    </div>
  );
}

// ---------- هدر و ناوبری ----------
const NAV = [
  { to: '/', label: 'داشبورد', icon: '🏠', end: true },
  { to: '/courses', label: 'درس‌ها', icon: '📚' },
  { to: '/flashcards', label: 'فلش‌کارت', icon: '🎴' },
  { to: '/blank-sheet', label: 'برگه سفید', icon: '📝' },
  { to: '/shop', label: 'فروشگاه', icon: '🛒' },
];

function FocusChip() {
  const { focus, remaining, elapsedMin, finish, cancelFocus } = useFocus();
  const [open, setOpen] = useState(false);
  if (!focus) return null;
  const mm = String(Math.floor(remaining / 60)).padStart(2, '0');
  const ss = String(remaining % 60).padStart(2, '0');
  return (
    <div className="relative">
      <button onClick={() => setOpen((o) => !o)} className="chip bg-amber-100 text-amber-700 hover:bg-amber-200 animate-pulse-soft">
        🍅 {faNum(mm)}:{faNum(ss)}
      </button>
      {open && (
        <>
          <div className="fixed inset-0 z-30" onClick={() => setOpen(false)} />
          <div className="absolute top-9 left-0 z-40 card p-3 w-56 shadow-xl animate-pop">
            <div className="text-xs text-slate-500 mb-2 truncate">{focus.label}</div>
            <div className="flex flex-col gap-2">
              {elapsedMin >= 5 ? (
                <button className="btn btn-success w-full text-xs" onClick={() => finish(elapsedMin)}>
                  پایان و ثبت {faNum(elapsedMin)} دقیقه (+{faNum(elapsedMin * 2)}⚡)
                </button>
              ) : (
                <div className="text-[11px] text-slate-400 text-center">برای ثبت، حداقل ۵ دقیقه لازم است</div>
              )}
              <button className="btn btn-ghost w-full text-xs" onClick={cancelFocus}>
                لغو تمرکز
              </button>
            </div>
          </div>
        </>
      )}
    </div>
  );
}

export function Header() {
  const { user, stats, logout } = useAuth();
  const [menu, setMenu] = useState(false);
  const nav = useNavigate();
  if (!user) return null;
  const goal = user.daily_goal_xp || 100;
  const pct = Math.min(100, Math.round((stats.todayXp / goal) * 100));

  return (
    <header className="sticky top-0 z-40 bg-white/90 backdrop-blur border-b border-slate-200">
      <div className="max-w-6xl mx-auto px-3 md:px-5 h-14 flex items-center gap-3">
        <Link to="/" className="flex items-center gap-2 shrink-0">
          <Logo size={30} />
          <span className="font-extrabold text-lg text-slate-800 hidden xs:inline">درسیار</span>
        </Link>

        <nav className="hidden md:flex items-center gap-1 mx-auto">
          {NAV.map((n) => (
            <NavLink
              key={n.to}
              to={n.to}
              end={n.end}
              className={({ isActive }) => `tabbtn ${isActive ? 'tabbtn-active' : ''}`}
            >
              <span className="ml-1">{n.icon}</span>
              {n.label}
            </NavLink>
          ))}
        </nav>

        <div className="flex items-center gap-2 md:gap-2.5 mr-auto md:mr-0 md:pr-4">
          <FocusChip />
          <div className="chip bg-indigo-50 text-indigo-700" title={`امروز: ${stats.todayXp} از ${goal}`}>
            ⚡ {faNum(user.xp)}
            <span className="hidden sm:inline text-indigo-400 font-normal">| امروز {faNum(stats.todayXp)}</span>
            <span className="inline-block w-10 h-1.5 bg-indigo-200 rounded-full overflow-hidden align-middle mr-1">
              <span className={`block h-full ${stats.todayXp >= goal ? 'bg-emerald-500' : 'bg-amber-500'}`} style={{ width: pct + '%' }} />
            </span>
          </div>
          <div className="chip bg-orange-50 text-orange-600" title={`بهترین: ${user.best_streak}`}>
            🔥 {faNum(user.streak)}
          </div>
          <div className="relative">
            <button onClick={() => setMenu((m) => !m)} className="w-9 h-9 rounded-full bg-slate-100 hover:bg-slate-200 text-xl flex items-center justify-center" aria-label="منو">
              {user.avatar || '🎓'}
            </button>
            {menu && (
              <>
                <div className="fixed inset-0 z-30" onClick={() => setMenu(false)} />
                <div className="absolute top-11 left-0 z-40 card p-1.5 w-52 shadow-xl animate-pop">
                  <div className="px-3 py-2 border-b border-slate-100 mb-1">
                    <div className="font-bold text-sm text-slate-800">{user.name}</div>
                    <div className="text-[11px] text-slate-400">{user.email}</div>
                  </div>
                  <Link to="/shop" onClick={() => setMenu(false)} className="block px-3 py-2 rounded-lg text-sm text-slate-600 hover:bg-slate-100">🛒 فروشگاه</Link>
                  <button
                    onClick={() => {
                      setMenu(false);
                      logout();
                      nav('/login');
                    }}
                    className="w-full text-right px-3 py-2 rounded-lg text-sm text-rose-600 hover:bg-rose-50"
                  >
                    خروج از حساب
                  </button>
                </div>
              </>
            )}
          </div>
        </div>
      </div>
    </header>
  );
}

export function BottomNav() {
  return (
    <nav className="md:hidden fixed bottom-0 inset-x-0 z-40 bg-white border-t border-slate-200 pb-[env(safe-area-inset-bottom)]">
      <div className="grid grid-cols-5">
        {NAV.map((n) => (
          <NavLink
            key={n.to}
            to={n.to}
            end={n.end}
            className={({ isActive }) =>
              `flex flex-col items-center py-2 text-[10px] font-medium ${isActive ? 'text-indigo-600' : 'text-slate-400'}`
            }
          >
            <span className="text-xl leading-none mb-0.5">{n.icon}</span>
            {n.label}
          </NavLink>
        ))}
      </div>
    </nav>
  );
}

// ---------- انتخاب‌گر تاریخ جلالی-نما (ورودی میلادی + نمایش شمسی) ----------
export function DateInput({ value, onChange, min, className = 'input' }) {
  return (
    <div>
      <input type="date" className={className} value={value || ''} min={min} onChange={(e) => onChange(e.target.value)} />
      {value && (
        <div className="text-[11px] text-slate-400 mt-1">
          {new Intl.DateTimeFormat('fa-IR', { dateStyle: 'full' }).format(new Date(value + 'T12:00:00'))}
        </div>
      )}
    </div>
  );
}

export function useAsync(fn, deps) {
  const [state, setState] = useState({ loading: true, data: null, error: null });
  const [tick, setTick] = useState(0);
  const fnRef = useRef(fn);
  fnRef.current = fn;
  useEffect(() => {
    let alive = true;
    setState((s) => ({ ...s, loading: true, error: null }));
    fnRef
      .current()
      .then((data) => alive && setState({ loading: false, data, error: null }))
      .catch((e) => alive && setState({ loading: false, data: null, error: e }));
    return () => {
      alive = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [...(deps || []), tick]);
  return { ...state, reload: () => setTick((t) => t + 1) };
}
