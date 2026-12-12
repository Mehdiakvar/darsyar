// فروشگاه مجازی — یخِ نجات استریک + آواتارها
import React from 'react';
import { api } from '../api';
import { useAsync, PageHead } from '../components.jsx';
import { useToast, useAuth } from '../context.jsx';
import { faNum } from '../utils.js';

export default function Shop() {
  const toast = useToast();
  const { refreshMe } = useAuth();
  const state = useAsync(() => api.get('/shop'), []);

  const buy = async (item) => {
    try {
      await api.post('/shop/purchase', { item_id: item.id });
      toast(item.kind === 'freeze' ? '🧊 یک یخ خریدی!' : `${item.emoji} آواتار فعال شد!`, 'success');
      refreshMe();
      state.reload();
    } catch (e) {
      toast(e.message, 'error');
    }
  };

  const equip = async (emoji) => {
    try {
      await api.patch('/auth/me', { avatar: emoji });
      toast('آواتار عوض شد ✓', 'success');
      refreshMe();
      state.reload();
    } catch (e) {
      toast(e.message, 'error');
    }
  };

  if (state.loading) return <div className="text-center py-16 text-slate-400 animate-pulse-soft">در حال بارگذاری…</div>;
  if (state.error) return <div className="card p-6 text-rose-600">{state.error.message}</div>;

  const d = state.data;
  const freeze = d.items.find((i) => i.id === 'freeze');
  const avatars = d.items.filter((i) => i.kind === 'avatar');
  const freezesFull = d.freeze_credits >= d.max_freeze;

  return (
    <div className="space-y-4">
      <PageHead title="🛒 فروشگاه" sub="XP را خرج کن — استریک را نجات بده یا ظاهرت را عوض کن" />

      <div className="grid grid-cols-3 gap-3">
        <div className="card p-4 text-center">
          <div className="text-2xl font-extrabold text-amber-600">{faNum(d.balance)}</div>
          <div className="text-[11px] text-slate-500 mt-1">⚡ ماندهٔ قابل خرج</div>
        </div>
        <div className="card p-4 text-center">
          <div className="text-2xl font-extrabold text-orange-600">
            {faNum(d.freeze_credits)} <span className="text-sm font-normal text-slate-400">/ {faNum(d.max_freeze)}</span>
          </div>
          <div className="text-[11px] text-slate-500 mt-1">🧊 یخ در انبار</div>
        </div>
        <div className="card p-4 text-center">
          <div className="text-3xl leading-none mt-0.5">{d.avatar}</div>
          <div className="text-[11px] text-slate-500 mt-1.5">آواتار فعلی</div>
        </div>
      </div>

      {/* یخ نجات */}
      <div className="card p-5 border-cyan-200 bg-gradient-to-l from-cyan-50 to-white">
        <div className="flex items-start gap-4 flex-wrap">
          <div className="text-5xl">🧊</div>
          <div className="flex-1 min-w-56">
            <div className="font-bold text-slate-800">{freeze.title}</div>
            <p className="text-sm text-slate-600 leading-7 mt-1">{freeze.desc}</p>
            <div className="text-xs text-slate-400 mt-1">
              اگر شبی نیمه‌شب ببینی هدف روزانه نرسیده، Cron ساعت ۰۰:۰۰ تهران اول یخ‌ها را مصرف می‌کند و بعد استریک را صفر می‌کند.
            </div>
          </div>
          <button
            className={`btn ${freezesFull ? 'btn-ghost' : 'btn-primary'} shrink-0`}
            disabled={freezesFull || d.balance < freeze.price}
            onClick={() => buy(freeze)}
          >
            {freezesFull ? 'انبار پر است' : `${faNum(freeze.price)} ⚡`}
          </button>
        </div>
      </div>

      {/* آواتارها */}
      <div>
        <h2 className="text-sm font-bold text-slate-700 mb-2.5">آواتارها (۵۰⚡)</h2>
        <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
          {avatars.map((a) => {
            const owned = d.owned.includes(a.emoji);
            const active = d.avatar === a.emoji;
            return (
              <div key={a.id} className={`card p-4 text-center ${active ? 'ring-2 ring-indigo-500 ring-offset-2' : ''}`}>
                <div className="text-4xl mb-2">{a.emoji}</div>
                <div className="font-bold text-sm text-slate-800">{a.title}</div>
                <div className="text-xs text-slate-500 mt-1 mb-3 h-8 leading-6">{a.desc}</div>
                {active ? (
                  <button className="btn btn-success w-full text-xs" disabled>
                    ✓ فعال
                  </button>
                ) : owned ? (
                  <button className="btn btn-ghost w-full text-xs" onClick={() => equip(a.emoji)}>
                    انتخاب
                  </button>
                ) : (
                  <button className="btn btn-primary w-full text-xs" disabled={d.balance < a.price} onClick={() => buy(a)}>
                    خرید {faNum(a.price)}⚡
                  </button>
                )}
              </div>
            );
          })}
        </div>
      </div>

      <div className="card p-4 text-xs text-slate-500 leading-7">
        💡 راه کسب XP: هر دقیقهٔ تمرکز ۲⚡ · اتمام بخش ۱۰⚡ به‌ازای هر صفحهٔ PDF (با جمع‌بندی) · هر مرور فلش‌کارت ۳⚡ · هر برگهٔ سفید ۲۵⚡.
        هدف روزانه ۱۰۰⚡ تا ۲۳:۵۹ — برسد، استریک +۱.
      </div>
    </div>
  );
}
