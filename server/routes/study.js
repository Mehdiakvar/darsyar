// ماژول ۵ — جلسات تمرکز (پومودورو): ۱ دقیقه = ۲XP
import { Router } from 'express';
import { pool } from '../db.js';
import { requireAuth } from '../lib/auth.js';
import { awardXp } from '../lib/xp.js';

const r = Router();
r.use(requireAuth);

r.post('/pomodoros', async (req, res, next) => {
  try {
    const b = req.body || {};
    const minutes = Math.max(1, Math.min(180, b.minutes | 0));
    if (minutes < 5) return res.status(422).json({ error: 'برای ثبت تمرکز، حداقل ۵ دقیقه لازم است.' });

    let chapterId = null, documentId = null, label = b.label ? String(b.label).slice(0, 80) : `تمرکز ${minutes} دقیقه‌ای`;
    if (b.chapter_id) {
      const ch = (await pool.query(`SELECT ch.id, ch.title, c.name AS cn, c.user_id AS _uid FROM chapters ch JOIN courses c ON c.id=ch.course_id WHERE ch.id=$1`, [b.chapter_id])).rows[0];
      if (ch && ch._uid === req.uid) { chapterId = ch.id; label = `${ch.cn} › ${ch.title}`; }
    }
    if (b.document_id) {
      const d = (await pool.query(`SELECT d.id, d.title, c.user_id AS _uid FROM documents d JOIN chapters ch ON ch.id=d.chapter_id JOIN courses c ON c.id=ch.course_id WHERE d.id=$1`, [b.document_id])).rows[0];
      if (d && d._uid === req.uid) documentId = d.id;
    }

    const c = await pool.connect();
    try {
      await c.query('BEGIN');
      const xp = await awardXp(c, {
        userId: req.uid, type: 'pomodoro', xp: minutes * 2, minutes,
        chapterId, documentId, label,
      });
      await c.query('COMMIT');
      res.json({ gained: minutes * 2, ...xp });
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
