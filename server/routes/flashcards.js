// ماژول ۳ — فلش‌کارت‌ها با موتور SM-2 | مرور هر کارت = ۳XP
import { Router } from 'express';
import { pool } from '../db.js';
import { requireAuth } from '../lib/auth.js';
import { sm2Next } from '../lib/sm2.js';
import { awardXp } from '../lib/xp.js';
import { tehranTodayIso } from '../lib/date.js';

const r = Router();
r.use(requireAuth);

const CARD_COLS_F = `f.id, f.course_id, f.chapter_id, f.document_id, f.page_number, f.front, f.back,
  f.repetitions, f.easiness, f.interval_days, f.next_review_date::text AS next_review_date, f.last_reviewed_at, f.created_at`;
// بدون پیشوند — برای RETURNING در INSERT/UPDATE
const CARD_COLS = CARD_COLS_F.split(',').map((c) => {
  const t = c.trim();
  if (t.includes(' AS ')) { const [col, alias] = t.split(' AS '); return col.replace(/^f\./, '') + ' AS ' + alias; }
  return t.replace(/^f\./, '');
}).join(', ');

async function ownedCard(uid, id) {
  return (await pool.query(`SELECT * FROM flashcards WHERE id=$1 AND user_id=$2`, [id, uid])).rows[0] || null;
}

r.get('/flashcards', async (req, res, next) => {
  try {
    const today = tehranTodayIso();
    const filter = req.query.filter === 'due' ? 'due' : 'all';
    const courseId = req.query.course_id ? Number(req.query.course_id) : null;
    const where = [`f.user_id=$1`];
    const vals = [req.uid];
    if (filter === 'due') where.push(`f.next_review_date <= $2::date`), vals.push(today);
    if (courseId) where.push(`f.course_id=$${vals.length + 1}`), vals.push(courseId);
    const cards = (
      await pool.query(
        `SELECT ${CARD_COLS_F}, c.name AS course_name, ch.title AS chapter_title
         FROM flashcards f
         LEFT JOIN courses c ON c.id=f.course_id
         LEFT JOIN chapters ch ON ch.id=f.chapter_id
         WHERE ${where.join(' AND ')}
         ORDER BY f.next_review_date, f.id`,
        vals
      )
    ).rows;
    res.json({ cards });
  } catch (e) {
    next(e);
  }
});

r.get('/flashcards/stats', async (req, res, next) => {
  try {
    const today = tehranTodayIso();
    const s = (
      await pool.query(
        `SELECT COUNT(*) FILTER (WHERE next_review_date <= $2::date)::int AS due,
                COUNT(*)::int AS total
         FROM flashcards WHERE user_id=$1`,
        [req.uid, today]
      )
    ).rows[0];
    res.json(s);
  } catch (e) {
    next(e);
  }
});

r.post('/flashcards', async (req, res, next) => {
  try {
    const b = req.body || {};
    const front = String(b.front || '').trim();
    const back = String(b.back || '').trim();
    if (front.length < 2) return res.status(422).json({ error: 'روی کارت لازم است.' });
    if (back.length < 1) return res.status(422).json({ error: 'پشت کارت لازم است.' });
    const course = (await pool.query(`SELECT id FROM courses WHERE id=$1 AND user_id=$2`, [b.course_id, req.uid])).rows[0];
    if (!course) return res.status(422).json({ error: 'درس معتبر انتخاب نشده است.' });
    let chapterId = null;
    if (b.chapter_id) {
      const ch = (await pool.query(`SELECT ch.id FROM chapters ch JOIN courses c ON c.id=ch.course_id WHERE ch.id=$1 AND c.user_id=$2`, [b.chapter_id, req.uid])).rows[0];
      if (ch) chapterId = ch.id;
    }
    let docId = null;
    if (b.document_id) {
      const d = (await pool.query(`SELECT d.id FROM documents d JOIN chapters ch ON ch.id=d.chapter_id JOIN courses c ON c.id=ch.course_id WHERE d.id=$1 AND c.user_id=$2`, [b.document_id, req.uid])).rows[0];
      if (d) docId = d.id;
    }
    const page = b.page_number != null ? Math.max(1, b.page_number | 0) : null;
    const ins = await pool.query(
      `INSERT INTO flashcards (user_id, course_id, chapter_id, document_id, page_number, front, back, next_review_date)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8::date) RETURNING ${CARD_COLS}`,
      [req.uid, course.id, chapterId, docId, page, front.slice(0, 500), back.slice(0, 1000), tehranTodayIso()]
    );
    res.json({ card: ins.rows[0] });
  } catch (e) {
    next(e);
  }
});

r.patch('/flashcards/:id', async (req, res, next) => {
  try {
    const card = await ownedCard(req.uid, req.params.id);
    if (!card) return res.status(404).json({ error: 'کارت پیدا نشد.' });
    const b = req.body || {};
    const front = b.front != null ? String(b.front).trim() : card.front;
    const back = b.back != null ? String(b.back).trim() : card.back;
    if (front.length < 2 || back.length < 1) return res.status(422).json({ error: 'متن کارت کامل نیست.' });
    const upd = await pool.query(`UPDATE flashcards SET front=$2, back=$3 WHERE id=$1 RETURNING ${CARD_COLS}`, [card.id, front.slice(0, 500), back.slice(0, 1000)]);
    res.json({ card: upd.rows[0] });
  } catch (e) {
    next(e);
  }
});

r.delete('/flashcards/:id', async (req, res, next) => {
  try {
    const card = await ownedCard(req.uid, req.params.id);
    if (!card) return res.status(404).json({ error: 'کارت پیدا نشد.' });
    await pool.query(`DELETE FROM flashcards WHERE id=$1`, [card.id]);
    res.json({ ok: true });
  } catch (e) {
    next(e);
  }
});

// ---- مرور: q ∈ {0: دوباره, 3: سخت, 4: خوب, 5: آسان} ----
r.post('/flashcards/:id/review', async (req, res, next) => {
  try {
    const card = await ownedCard(req.uid, req.params.id);
    if (!card) return res.status(404).json({ error: 'کارت پیدا نشد.' });
    const q = req.body?.quality;
    if (![0, 3, 4, 5].includes(q)) return res.status(422).json({ error: 'امتیاز باید ۰، ۳، ۴ یا ۵ باشد.' });

    const today = tehranTodayIso();
    const next = sm2Next(card, q, today);
    const c = await pool.connect();
    try {
      await c.query('BEGIN');
      const upd = await c.query(
        `UPDATE flashcards SET repetitions=$2, easiness=$3, interval_days=$4,
         next_review_date=$5::date, last_reviewed_at=now()
         WHERE id=$1 RETURNING ${CARD_COLS}`,
        [card.id, next.repetitions, next.easiness, next.interval_days, next.next_review_date]
      );
      const xp = await awardXp(c, {
        userId: req.uid, type: 'flashcard', xp: 3, minutes: null,
        chapterId: card.chapter_id, documentId: card.document_id, label: card.front.slice(0, 60),
      });
      await c.query('COMMIT');
      res.json({ card: upd.rows[0], gained: 3, ...xp });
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
