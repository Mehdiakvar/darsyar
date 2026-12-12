// مسیرهای حساب کاربری (ورود/ثبت‌نام/مشخصات)
import { Router } from 'express';
import { pool } from '../db.js';
import { hashPassword, verifyPassword, signToken, requireAuth } from '../lib/auth.js';
import { tehranTodayIso } from '../lib/date.js';

const r = Router();
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

r.post('/register', async (req, res, next) => {
  try {
    const { name, email, password } = req.body || {};
    if (!name || String(name).trim().length < 2) return res.status(422).json({ error: 'نام باید حداقل ۲ نویسه باشد.' });
    if (!EMAIL_RE.test(String(email || ''))) return res.status(422).json({ error: 'ایمیل معتبر نیست.' });
    if (!password || String(password).length < 6) return res.status(422).json({ error: 'گذرواژه باید حداقل ۶ نویسه باشد.' });
    const em = String(email).trim().toLowerCase();
    try {
      const ins = await pool.query(
        `INSERT INTO users (name, email, password_hash) VALUES ($1,$2,$3) RETURNING id, name, email, created_at`,
        [String(name).trim(), em, hashPassword(password)]
      );
      res.json({ token: signToken(ins.rows[0].id), user: ins.rows[0] });
    } catch (e) {
      if (e.code === '23505') return res.status(409).json({ error: 'این ایمیل قبلاً ثبت شده است.' });
      throw e;
    }
  } catch (e) {
    next(e);
  }
});

r.post('/login', async (req, res, next) => {
  try {
    const { email, password } = req.body || {};
    const u = (
      await pool.query(`SELECT * FROM users WHERE email=$1`, [String(email || '').trim().toLowerCase()])
    ).rows[0];
    if (!u || !verifyPassword(password, u.password_hash)) {
      return res.status(401).json({ error: 'ایمیل یا گذرواژه اشتباه است.' });
    }
    res.json({ token: signToken(u.id), user: { id: u.id, name: u.name, email: u.email, created_at: u.created_at } });
  } catch (e) {
    next(e);
  }
});

r.get('/me', requireAuth, async (req, res, next) => {
  try {
    const u = (await pool.query(`SELECT id, name, email, created_at FROM users WHERE id=$1`, [req.uid])).rows[0];
    if (!u) return res.status(401).json({ error: 'حساب پیدا نشد.' });
    const due = (
      await pool.query(`SELECT COUNT(*)::int c FROM flashcards WHERE user_id=$1 AND next_review_date <= $2::date`, [
        req.uid,
        tehranTodayIso(),
      ])
    ).rows[0].c;
    res.json({ user: u, dueCards: due });
  } catch (e) {
    next(e);
  }
});

export default r;
