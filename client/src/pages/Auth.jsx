// صفحهٔ ورود / ثبت‌نام
import React, { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useAuth, useToast } from '../context.jsx';
import { Logo } from '../components.jsx';

export default function AuthPage({ mode }) {
  const isLogin = mode === 'login';
  const { login, register } = useAuth();
  const toast = useToast();
  const nav = useNavigate();
  const [form, setForm] = useState({ name: '', email: '', password: '' });
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');

  const set = (k) => (e) => setForm((f) => ({ ...f, [k]: e.target.value }));

  const submit = async (e) => {
    e.preventDefault();
    setErr('');
    setBusy(true);
    try {
      if (isLogin) await login(form.email, form.password);
      else {
        if (form.name.trim().length < 2) throw new Error('نام را کامل وارد کن.');
        await register(form.name, form.email, form.password);
      }
      toast(isLogin ? 'خوش آمدی! 👋' : 'حساب ساخته شد. موفق باشی! 🌟', 'success');
      nav('/');
    } catch (ex) {
      setErr(ex.message || 'خطایی پیش آمد.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="min-h-screen flex flex-col lg:flex-row">
      {/* معرفی */}
      <div className="lg:w-1/2 bg-gradient-to-bl from-indigo-600 via-indigo-700 to-violet-800 text-white p-8 lg:p-14 flex flex-col justify-center relative overflow-hidden">
        <div className="absolute -top-24 -left-24 w-72 h-72 bg-white/5 rounded-full" />
        <div className="absolute bottom-10 right-4 w-40 h-40 bg-white/5 rounded-full" />
        <div className="relative">
          <div className="flex items-center gap-3 mb-8">
            <div className="bg-white/15 rounded-2xl p-2"><Logo size={40} /></div>
            <div>
              <div className="text-2xl font-extrabold">درسیار</div>
              <div className="text-indigo-200 text-sm">دستیار مطالعهٔ همهٔ رشته‌ها</div>
            </div>
          </div>
          <h1 className="text-2xl lg:text-3xl font-extrabold leading-relaxed mb-6">
            مطالعهٔ هوشمندانه،<br />نه صرفاً بیشتر.
          </h1>
          <ul className="space-y-3.5 text-indigo-100 text-sm lg:text-base">
            <li className="flex gap-2.5"><span className="text-lg">📅</span><span><b className="text-white">زمان‌بند امتحان:</b> سهمیهٔ روزانهٔ درس‌ها با فرمول ریاضی — نه حدس و گمان</span></li>
            <li className="flex gap-2.5"><span className="text-lg">📚</span><span><b className="text-white">فضای مطالعهٔ فعال:</b> PDF + یادداشت کرنل + پوشاندن اطلاعات</span></li>
            <li className="flex gap-2.5"><span className="text-lg">🎴</span><span><b className="text-white">مرور فاصله‌دار:</b> الگوریتم SM-2 برای حفظ پایدار</span></li>
            <li className="flex gap-2.5"><span className="text-lg">📝</span><span><b className="text-white">چالش برگه سفید:</b> روش فاینمن برای سنجش تسلط واقعی</span></li>
            <li className="flex gap-2.5"><span className="text-lg">⚡</span><span><b className="text-white">انگیزش روزانه:</b> XP، استریک و یخِ نجات</span></li>
          </ul>
          <div className="mt-8 text-xs text-indigo-300">بدون هوش مصنوعی — فقط ریاضیات و روش‌های آموزشی اثبات‌شده</div>
        </div>
      </div>

      {/* فرم */}
      <div className="lg:w-1/2 flex items-center justify-center p-6 bg-slate-100">
        <form onSubmit={submit} className="card w-full max-w-sm p-7">
          <h2 className="text-xl font-extrabold text-slate-800 mb-1">{isLogin ? 'ورود به درسیار' : 'ساخت حساب جدید'}</h2>
          <p className="text-sm text-slate-500 mb-5">
            {isLogin ? 'حساب نداری؟ ' : 'قبلاً ثبت‌نام کرده‌ای؟ '}
            <button
              type="button"
              onClick={() => nav(isLogin ? '/register' : '/login')}
              className="text-indigo-600 font-bold hover:underline"
            >
              {isLogin ? 'ثبت‌نام کن' : 'وارد شو'}
            </button>
          </p>

          {!isLogin && (
            <div className="mb-4">
              <label className="label">نام و نام خانوادگی</label>
              <input className="input" value={form.name} onChange={set('name')} placeholder="مثلاً: مهدی آکوار" autoComplete="name" />
            </div>
          )}
          <div className="mb-4">
            <label className="label">ایمیل</label>
            <input className="input" dir="ltr" type="email" value={form.email} onChange={set('email')} placeholder="you@example.com" autoComplete="email" />
          </div>
          <div className="mb-5">
            <label className="label">گذرواژه {isLogin ? '' : '(حداقل ۶ نویسه)'}</label>
            <input className="input" dir="ltr" type="password" value={form.password} onChange={set('password')} placeholder="••••••" autoComplete={isLogin ? 'current-password' : 'new-password'} />
          </div>

          {err && <div className="mb-4 text-sm text-rose-600 bg-rose-50 rounded-xl px-3.5 py-2.5">{err}</div>}

          <button type="submit" disabled={busy} className="btn btn-primary w-full text-base">
            {busy ? 'لطفاً صبر کن…' : isLogin ? 'ورود' : 'ساخت حساب'}
          </button>
        </form>
      </div>
    </div>
  );
}
