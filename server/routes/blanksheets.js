// ماژول ۴ — چالش برگه سفید (فاینمن): ۵ دقیقه، منابع قفل، مقایسه، خودارزیابی چراغی
// هر آزمون = ۲۵XP + به‌روزرسانی چراغ تسلط فصل
import { Router } from 'express';
import { pool } from '../db.js';
import { requireAuth } from '../lib/auth.js';
import { awardXp } from '../lib/xp.js';

const r = Router();
r.use(requireAuth);

r.get('/blank-sheets', async (req, res, next) => {
  try {
    const chapterId = Number(req.query.chapter_id) || null;
    const where = chapterId ? `b.chapter_id=$2` : null;
    const q = `SELECT b.id, b.chapter_id, b.content, b.self_rating, b.duration_seconds, b.created_at, ch.title AS chapter_title
      FROM blank_sheet_logs b JOIN chapters ch ON ch.id=b.chapter_id
      JOIN courses c ON c.id=ch.course_id WHERE c.user_id=$1 ${where ? 'AND ' + where : ''}
      ORDER BY b.created_at DESC LIMIT 50`;
    const logs = (await pool.query(q, chapterId ? [req.uid, chapterId] : [req.uid])).rows;
    res.json({ logs });
  } catch (e) {
    next(e);
  }
});

r.post('/blank-sheets', async (req, res, next) => {
  try {
    const b = req.body || {};
    const content = String(b.content || '').trim();
    const rating = b.self_rating | 0;
    if (content.length < 10) return res.status(422).json({ error: 'متن نوشته‌شده خیلی کوتاه است.' });
    if (![1, 2, 3].includes(rating)) return res.status(422).json({ error: 'خودارزیابی باید ۱ (قرمز)، ۲ (زرد) یا ۳ (سبز) باشد.' });

    const ch = (
      await pool.query(`SELECT ch.*, c.user_id AS _uid, c.name AS course_name FROM chapters ch JOIN courses c ON c.id=ch.course_id WHERE ch.id=$1`, [b.chapter_id])
    ).rows[0];
    if (!ch || ch._uid !== req.uid) return res.status(404).json({ error: 'فصل پیدا نشد.' });

    const seconds = Math.max(30, Math.min(3600, b.duration_seconds | 0 || 300));
    const c = await pool.connect();
    try {
      await c.query('BEGIN');
      const ins = await c.query(
        `INSERT INTO blank_sheet_logs (chapter_id, user_id, content, self_rating, duration_seconds)
         VALUES ($1,$2,$3,$4,$5) RETURNING id, chapter_id, content, self_rating, duration_seconds, created_at`,
        [ch.id, req.uid, content.slice(0, 20000), rating, seconds]
      );
      await c.query(`UPDATE chapters SET mastery=$2 WHERE id=$1`, [ch.id, rating]);
      const xp = await awardXp(c, {
        userId: req.uid, type: 'blank_sheet', xp: 25, minutes: Math.round(seconds / 60),
        chapterId: ch.id, documentId: null, label: `${ch.course_name} › ${ch.title}`,
      });
      await c.query('COMMIT');
      res.json({ log: ins.rows[0], gained: 25, mastery: rating, ...xp });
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
