// کانتکست‌های سراسری: Toast + Auth + Focus (پومودورو)
import React, { createContext, useContext, useState, useEffect, useRef, useCallback } from 'react';
import { api, setToken, hasToken } from './api.js';

// ---------- Toast ----------
const ToastCtx = createContext(null);
export const useToast = () => useContext(ToastCtx);

function ToastProvider({ children }) {
  const [list, setList] = useState([]);
  const push = useCallback((text, kind = 'info') => {
    const id = Math.random().toString(36).slice(2);
    setList((l) => [...l.slice(-3), { id, text, kind }]);
    setTimeout(() => setList((l) => l.filter((t) => t.id !== id)), 3200);
  }, []);
  return (
    <ToastCtx.Provider value={push}>
      {children}
      <div className="fixed top-3 inset-x-0 z-[100] flex flex-col items-center gap-2 px-4 pointer-events-none">
        {list.map((t) => (
          <div
            key={t.id}
            className={`animate-pop card px-4 py-2.5 text-sm font-medium shadow-lg ${
              t.kind === 'error'
                ? 'bg-rose-600 text-white border-rose-600'
                : t.kind === 'xp'
                ? 'bg-amber-500 text-white border-amber-500'
                : t.kind === 'success'
                ? 'bg-emerald-600 text-white border-emerald-600'
                : 'bg-slate-800 text-white border-slate-800'
            }`}
          >
            {t.text}
          </div>
        ))}
      </div>
    </ToastCtx.Provider>
  );
}

// ---------- Auth ----------
const AuthCtx = createContext(null);
export const useAuth = () => useContext(AuthCtx);

function AuthProvider({ children }) {
  const [user, setUser] = useState(null);
  const [stats, setStats] = useState({ todayXp: 0, dueCards: 0 });
  const [ready, setReady] = useState(false);

  const refreshMe = useCallback(async () => {
    if (!hasToken()) {
      setReady(true);
      return;
    }
    try {
      const d = await api.get('/auth/me');
      setUser(d.user);
      setStats({ todayXp: d.todayXp, dueCards: d.dueCards });
    } catch (e) {
      if (e.status === 401) {
        setToken(null);
        setUser(null);
      }
    } finally {
      setReady(true);
    }
  }, []);

  useEffect(() => {
    refreshMe();
  }, [refreshMe]);

  const login = async (email, password) => {
    const d = await api.post('/auth/login', { email, password });
    setToken(d.token);
    setUser(d.user);
    await refreshMe();
    return d.user;
  };
  const register = async (name, email, password) => {
    const d = await api.post('/auth/register', { name, email, password });
    setToken(d.token);
    setUser(d.user);
    await refreshMe();
    return d.user;
  };
  const logout = () => {
    setToken(null);
    setUser(null);
    setStats({ todayXp: 0, dueCards: 0 });
  };

  return <AuthCtx.Provider value={{ user, stats, ready, login, register, logout, refreshMe, setUser }}>{children}</AuthCtx.Provider>;
}

// ---------- Focus (پومودورو) ----------
const FocusCtx = createContext(null);
export const useFocus = () => useContext(FocusCtx);

function FocusProvider({ children }) {
  // ذخیره در sessionStorage تا با رفرش از بین نرود
  const [focus, setFocus] = useState(() => {
    try {
      const raw = sessionStorage.getItem('darsyar_focus');
      return raw ? JSON.parse(raw) : null;
    } catch {
      return null;
    }
  });
  const [now, setNow] = useState(Date.now());
  const toast = useToast();
  const { refreshMe } = useAuth() || {};
  const finishing = useRef(false);

  useEffect(() => {
    if (focus) sessionStorage.setItem('darsyar_focus', JSON.stringify(focus));
    else sessionStorage.removeItem('darsyar_focus');
  }, [focus]);

  useEffect(() => {
    if (!focus) return;
    const t = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(t);
  }, [focus]);

  const remaining = focus ? Math.max(0, Math.round((focus.endsAt - now) / 1000)) : 0;

  const finish = useCallback(
    async (earlyMinutes) => {
      if (!focus || finishing.current) return;
      finishing.current = true;
      const f = focus;
      setFocus(null);
      try {
        const totalSec = Math.round((f.endsAt - f.startedAt) / 1000);
        const minutes = earlyMinutes != null ? Math.max(5, Math.round(earlyMinutes)) : f.totalMin;
        const d = await api.post('/pomodoros', {
          minutes,
          chapter_id: f.chapterId || null,
          document_id: f.documentId || null,
          label: earlyMinutes != null ? `${f.label} (پایان زودهنگام)` : f.label,
        });
        toast(`🍅 تمرکز تمام شد! +${d.gained} ⚡`, 'xp');
        refreshMe && refreshMe();
      } catch (e) {
        toast(e.message, 'error');
      } finally {
        finishing.current = false;
      }
    },
    [focus, toast, refreshMe]
  );

  // پایان خودکار
  useEffect(() => {
    if (focus && remaining <= 0 && now > 1000) finish(null);
  }, [focus, remaining, now, finish]);

  const startFocus = ({ minutes, chapterId = null, documentId = null, label = '' }) => {
    if (focus) return false;
    setFocus({
      startedAt: Date.now(),
      endsAt: Date.now() + minutes * 60000,
      totalMin: minutes,
      chapterId,
      documentId,
      label: label || `تمرکز ${minutes} دقیقه‌ای`,
    });
    setNow(Date.now());
    return true;
  };

  const cancelFocus = () => setFocus(null);

  const elapsedMin = focus ? Math.max(0, Math.round((now - focus.startedAt) / 60000)) : 0;

  return (
    <FocusCtx.Provider value={{ focus, remaining, elapsedMin, startFocus, cancelFocus, finish }}>
      {children}
    </FocusCtx.Provider>
  );
}

export function AppProviders({ children }) {
  return (
    <ToastProvider>
      <AuthProvider>
        <FocusProvider>{children}</FocusProvider>
      </AuthProvider>
    </ToastProvider>
  );
}
