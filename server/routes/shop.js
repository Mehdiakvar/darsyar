// فروشگاه مجازی: نجات استریک (۲۰۰XP، حداکثر ۳ عدد) + آواتارها (۵۰XP)
import { Router } from 'express';
import { pool } from '../db.js';
import { requireAuth } from '../lib/auth.js';

const r = Router();
r.use(requireAuth);

const ITEMS = [
  { id: 'freeze', kind: 'freeze', emoji: '🧊', title: 'نجات استریک', price: 200,
    desc: 'اگر یک روز هدف روزانه (۱۰۰XP) را کامل نکنی، این یخ استریک را حفظ می‌کند. حداکثر ۳ عدد نگه می‌داری.' },
  { id: 'owl', kind: 'avatar', emoji: '🦉', title: 'آواتار جغد', price: 50, desc: 'نشان دانشِ شبانه!' },
  { id: 'rocket', kind: 'avatar', emoji: '🚀', title: 'آواتار موشک', price: 50, desc: 'برای روزهای پرشتاب.' },
  { id: 'target', kind: 'avatar', emoji: '🎯', title: 'آواتار هدف', price: 50, desc: 'تمرکز، تمرکز، تمرکز.' },
];
const MAX_FREEZE = 3;

r.get('/shop', async (req, res, next) => {
  try {
    const u = (await pool.query(`SELECT xp, freeze_credits, avatars_owned, avatar FROM users WHERE id=$1`, [req.uid])).rows[0];
    res.json({
      items: ITEMS,
      balance: u.xp,
      freeze_credits: u.freeze_credits,
      max_freeze: MAX_FREEZE,
      owned: u.avatars_owned || [],
      avatar: u.avatar,
    });
  } catch (e) {
    next(e);
  }
});

r.post('/shop/purchase', async (req, res, next) => {
  try {
    const itemId = req.body?.item_id;
    const item = ITEMS.find((i) => i.id === itemId);
    if (!item) return res.status(422).json({ error: 'این کالا وجود ندارد.' });

    const c = await pool.connect();
    try {
      await c.query('BEGIN');
      const u = (await c.query(`SELECT xp, freeze_credits, avatars_owned, avatar FROM users WHERE id=$1 FOR UPDATE`, [req.uid])).rows[0];
      if (u.xp < item.price) {
        await c.query('ROLLBACK');
        return res.status(422).json({ error: `XP کافی نداری. این کالا ${item.price}XP است.` });
      }
      if (item.kind === 'freeze') {
        if (u.freeze_credits >= MAX_FREEZE) {
          await c.query('ROLLBACK');
          return res.status(422).json({ error: `حداکثر ${MAX_FREEZE} عدد یخ می‌توانی داشته باشی.` });
        }
        await c.query(`UPDATE users SET xp=xp-$2, freeze_credits=freeze_credits+1 WHERE id=$1`, [req.uid, item.price]);
      } else {
        const owned = u.avatars_owned || [];
        if (owned.includes(item.emoji)) {
          await c.query('ROLLBACK');
          return res.status(422).json({ error: 'این آواتار را قبلاً خریده‌ای.' });
        }
        owned.push(item.emoji);
        await c.query(`UPDATE users SET xp=xp-$2, avatars_owned=$3, avatar=$4 WHERE id=$1`, [req.uid, item.price, JSON.stringify(owned), item.emoji]);
      }
      await c.query('COMMIT');
      const fresh = (await pool.query(`SELECT xp, freeze_credits, avatars_owned, avatar FROM users WHERE id=$1`, [req.uid])).rows[0];
      res.json({ ok: true, item: item.id, ...fresh });
    } catch (e) {
      await c.query('ROLLBACK').catch(() => {});
      throw e;
    } finally {
      c.release();
    }
  } catch (e) {
    next(e);
  }
});

export default r;
