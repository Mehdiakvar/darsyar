// مسیرهای فلش‌کارت: صف مرور (SM-2)، ساخت دستی، ویرایش، حذف
import { Router } from 'express';
import { pool } from '../db.js';
import { requireAuth } from '../lib/auth.js';
import { tehranTodayIso } from '../lib/date.js';
import { sm2Next } from '../lib/sm2.js';

const r = Router();
r.use(requireAuth);

// فهرست / صف مرور: ?filter=due|all&course_id=
r.get('/flashcards', async (req, res, next) => {
  try {
    const { filter, course_id } = req.query;
    const params = [req.uid];
    let where = `WHERE f.user_id = $1`;
    if (filter === 'due') {
      params.push(tehranTodayIso());
      where += ` AND f.next_review_date <= $${params.length}::date`;
    }
    if (course_id) {
      params.push(Number(course_id));
      where += ` AND f.course_id = $${params.length}`;
    }
    const { rows } = await pool.query(
      `SELECT f.id, f.course_id, f.session_id, f.front, f.back, f.source,
              f.easiness, f.interval_days, f.repetitions, f.next_review_date, f.last_reviewed_at, f.created_at,
              c.name AS course_name, c.color AS course_color, s.title AS session_title
         FROM flashcards f
         JOIN courses c ON c.id = f.course_id
         LEFT JOIN sessions s ON s.id = f.session_id
         ${where}
        ORDER BY f.next_review_date ASC, f.id ASC
        LIMIT 500`,
      params
    );
    res.json({ cards: rows });
  } catch (e) {
    next(e);
  }
});

// ساخت کارت دستی (در سطح درس یا داخل یک جلسه)
r.post('/flashcards', async (req, res, next) => {
  try {
    const { course_id, session_id, front, back } = req.body || {};
    const course = (await pool.query(`SELECT id FROM courses WHERE id=$1 AND user_id=$2`, [course_id, req.uid])).rows[0];
    if (!course) return res.status(404).json({ error: 'درس پیدا نشد.' });
    const f = String(front || '').trim();
    const b = String(back || '').trim();
    if (f.length < 2 || b.length < 1) return res.status(422).json({ error: 'متن جلو و پشت کارت لازم است.' });
    let sid = null;
    if (session_id) {
      const s = (await pool.query(`SELECT id FROM sessions WHERE id=$1 AND course_id=$2`, [session_id, course.id])).rows[0];
      if (!s) return res.status(404).json({ error: 'جلسه پیدا نشد.' });
      sid = s.id;
    }
    const ins = await pool.query(
      `INSERT INTO flashcards (user_id, course_id, session_id, front, back, source)
       VALUES ($1,$2,$3,$4,$5,'manual') RETURNING *`,
      [req.uid, course.id, sid, f.slice(0, 500), b.slice(0, 2000)]
    );
    res.json({ card: ins.rows[0] });
  } catch (e) {
    next(e);
  }
});

// ویرایش کارت
r.patch('/flashcards/:id', async (req, res, next) => {
  try {
    const card = (await pool.query(`SELECT * FROM flashcards WHERE id=$1 AND user_id=$2`, [req.params.id, req.uid])).rows[0];
    if (!card) return res.status(404).json({ error: 'کارت پیدا نشد.' });
    const { front, back } = req.body || {};
    const f = front !== undefined ? String(front).trim() : card.front;
    const b = back !== undefined ? String(back).trim() : card.back;
    if (f.length < 2 || b.length < 1) return res.status(422).json({ error: 'متن جلو و پشت کارت لازم است.' });
    const up = await pool.query(`UPDATE flashcards SET front=$2, back=$3 WHERE id=$1 RETURNING *`, [card.id, f.slice(0, 500), b.slice(0, 2000)]);
    res.json({ card: up.rows[0] });
  } catch (e) {
    next(e);
  }
});

// حذف کارت
r.delete('/flashcards/:id', async (req, res, next) => {
  try {
    const card = (await pool.query(`SELECT id FROM flashcards WHERE id=$1 AND user_id=$2`, [req.params.id, req.uid])).rows[0];
    if (!card) return res.status(404).json({ error: 'کارت پیدا نشد.' });
    await pool.query(`DELETE FROM flashcards WHERE id=$1`, [card.id]);
    res.json({ ok: true });
  } catch (e) {
    next(e);
  }
});

// مرور کارت با SM-2 (کیفیت: 0 دوباره | 3 سخت | 4 خوب | 5 آسان)
r.post('/flashcards/:id/review', async (req, res, next) => {
  try {
    const card = (await pool.query(`SELECT * FROM flashcards WHERE id=$1 AND user_id=$2`, [req.params.id, req.uid])).rows[0];
    if (!card) return res.status(404).json({ error: 'کارت پیدا نشد.' });
    const q = Number((req.body || {}).quality);
    if (![0, 3, 4, 5].includes(q)) return res.status(422).json({ error: 'کیفیت مرور نامعتبر است.' });
    const today = tehranTodayIso();
    const nx = sm2Next(card, q, today);
    const up = await pool.query(
      `UPDATE flashcards SET easiness=$2, interval_days=$3, repetitions=$4, next_review_date=$5::date, last_reviewed_at=now()
        WHERE id=$1 RETURNING *`,
      [card.id, nx.easiness, nx.interval_days, nx.repetitions, nx.next_review_date]
    );
    const remain = (
      await pool.query(`SELECT COUNT(*)::int c FROM flashcards WHERE user_id=$1 AND next_review_date <= $2::date AND id <> $3`, [
        req.uid,
        today,
        card.id,
      ])
    ).rows[0].c;
    res.json({ card: up.rows[0], remaining_due: remain });
  } catch (e) {
    next(e);
  }
});

export default r;
