// مسیرهای جلسه‌ها: افزودن جزوه، پردازش با هوش مصنوعی (فلش‌کارت + چارت)، ویرایش، حذف
import { Router } from 'express';
import { pool } from '../db.js';
import { requireAuth } from '../lib/auth.js';
import { tehranTodayIso } from '../lib/date.js';
import { generateSessionMaterial, AiError } from '../lib/ai.js';

const r = Router();
r.use(requireAuth);

async function loadSession(sessionId, uid) {
  const { rows } = await pool.query(
    `SELECT s.*, c.user_id AS course_user_id, c.name AS course_name
       FROM sessions s JOIN courses c ON c.id = s.course_id
      WHERE s.id = $1 AND c.user_id = $2`,
    [sessionId, uid]
  );
  return rows[0] || null;
}

// ---------- هستهٔ پردازش: جزوه → هوش مصنوعی → فلش‌کارت + گره‌های چارت ----------
async function processSession(session) {
  const client = await pool.connect();
  try {
    // چارت فعلی درس برای ارسال به هوش مصنوعی — گره‌های AI همین جلسه حذف می‌شوند چون قرار است جایگزین شوند
    const chartNodes = (
      await pool.query(
        `SELECT id, parent_id, title, position FROM chart_nodes WHERE course_id=$1 AND NOT (session_id=$2 AND source='ai')`,
        [session.course_id, session.id]
      )
    ).rows;

    let ai;
    try {
      ai = await generateSessionMaterial({
        courseName: session.course_name,
        sessionTitle: session.title,
        sessionNo: session.position,
        noteText: session.note_text,
        chartNodes,
      });
    } catch (e) {
      const msg = e instanceof AiError ? e.message : 'پردازش هوش مصنوعی ناموفق بود.';
      await pool.query(`UPDATE sessions SET status='failed', ai_error=$2 WHERE id=$1`, [session.id, msg + (e.detail ? ` (${e.detail})` : '')]);
      const err = new Error(msg);
      err.status = 502;
      throw err;
    }

    const today = tehranTodayIso();
    await client.query('BEGIN');

    // در پردازش مجدد: خروجی قبلی هوش مصنوعی همین جلسه پاک می‌شود
    await client.query(`DELETE FROM flashcards WHERE session_id=$1 AND source='ai'`, [session.id]);
    const aiNodes = (await client.query(`SELECT id, parent_id FROM chart_nodes WHERE course_id=$1 AND session_id=$2 AND source='ai'`, [
      session.course_id,
      session.id,
    ])).rows;
    if (aiNodes.length) {
      // حذف از عمیق‌ترین گره به کم‌عمق‌ترین؛ فرزندان (هر منبعی) به پدرِ گرهٔ حذفی وصل می‌شوند
      const parentOf = new Map(aiNodes.map((n) => [n.id, n.parent_id]));
      const depth = (id) => {
        let d = 0;
        let p = parentOf.get(id);
        while (p != null && parentOf.has(p)) {
          d++;
          p = parentOf.get(p);
        }
        return d;
      };
      const ordered = aiNodes.slice().sort((a, b) => depth(b.id) - depth(a.id));
      for (const n of ordered) {
        await client.query(`UPDATE chart_nodes SET parent_id=$2 WHERE parent_id=$1`, [n.id, n.parent_id]);
        await client.query(`DELETE FROM chart_nodes WHERE id=$1`, [n.id]);
      }
    }

    // درج فلش‌کارت‌ها
    for (const c of ai.flashcards) {
      await client.query(
        `INSERT INTO flashcards (user_id, course_id, session_id, front, back, source, next_review_date)
         VALUES ($1,$2,$3,$4,$5,'ai',$6::date)`,
        [session.course_user_id, session.course_id, session.id, c.front, c.back, today]
      );
    }

    // درج گره‌های جدید چارت — شناسه‌های موجود پس از پاک‌سازی (منبع معتبر کلیدهای n)
    const remainingRows = (await client.query(`SELECT id FROM chart_nodes WHERE course_id=$1`, [session.course_id])).rows;
    const existingIds = new Set(remainingRows.map((row) => Number(row.id)));
    const tempIds = new Map(); // کلید موقت k1 → شناسهٔ درج‌شده
    const nextPos = new Map(); // parent_id → جایگاه بعدی
    const posRows = (await client.query(`SELECT parent_id, MAX(position) m FROM chart_nodes WHERE course_id=$1 GROUP BY parent_id`, [
      session.course_id,
    ])).rows;
    for (const row of posRows) nextPos.set(row.parent_id == null ? null : Number(row.parent_id), Number(row.m) || 0);

    const takePos = (parent) => {
      const cur = nextPos.get(parent) || 0;
      nextPos.set(parent, cur + 1);
      return cur + 1;
    };

    for (const item of ai.chart_nodes) {
      let parentId = null;
      const m = /^n(\d+)$/.exec(item.parent_key || '');
      if (m && existingIds.has(Number(m[1]))) parentId = Number(m[1]);
      else if (tempIds.has(item.parent_key)) parentId = tempIds.get(item.parent_key);
      const ins = await client.query(
        `INSERT INTO chart_nodes (course_id, session_id, parent_id, title, note, position, source)
         VALUES ($1,$2,$3,$4,$5,$6,'ai') RETURNING id`,
        [session.course_id, session.id, parentId, item.title, item.note || '', takePos(parentId)]
      );
      tempIds.set(item.key, ins.rows[0].id);
    }

    await client.query(`UPDATE sessions SET status='processed', ai_error=NULL, processed_at=now() WHERE id=$1`, [session.id]);
    await client.query('COMMIT');

    return { cards_added: ai.flashcards.length, nodes_added: ai.chart_nodes.length };
  } catch (e) {
    await client.query('ROLLBACK').catch(() => {});
    throw e;
  } finally {
    client.release();
  }
}

// ساخت جلسهٔ جدید (و در صورت درخواست، پردازش فوری با هوش مصنوعی)
r.post('/courses/:id/sessions', async (req, res, next) => {
  try {
    const course = (await pool.query(`SELECT * FROM courses WHERE id=$1 AND user_id=$2`, [req.params.id, req.uid])).rows[0];
    if (!course) return res.status(404).json({ error: 'درس پیدا نشد.' });
    const { title, note_text, process } = req.body || {};
    const t = String(title || '').trim();
    const note = String(note_text || '').trim();
    if (t.length < 1 || t.length > 120) return res.status(422).json({ error: 'عنوان جلسه را وارد کن (حداکثر ۱۲۰ نویسه).' });
    if (process && note.length < 10) return res.status(422).json({ error: 'متن جزوه برای پردازش خیلی کوتاه است (حداقل ۱۰ نویسه).' });

    const pos = (
      await pool.query(`SELECT COALESCE(MAX(position),0)+1 p FROM sessions WHERE course_id=$1`, [course.id])
    ).rows[0].p;
    const ins = await pool.query(
      `INSERT INTO sessions (course_id, title, note_text, position) VALUES ($1,$2,$3,$4) RETURNING *`,
      [course.id, t, note, pos]
    );
    const session = { ...ins.rows[0], course_user_id: req.uid, course_name: course.name };

    if (process) {
      try {
        const result = await processSession(session);
        const fresh = (await pool.query(`SELECT * FROM sessions WHERE id=$1`, [session.id])).rows[0];
        return res.json({ session: fresh, result });
      } catch (e) {
        const fresh = (await pool.query(`SELECT * FROM sessions WHERE id=$1`, [session.id])).rows[0];
        return res.status(e.status || 502).json({ error: e.message, session: fresh });
      }
    }
    res.json({ session });
  } catch (e) {
    next(e);
  }
});

// پردازش / پردازش مجدد یک جلسه
r.post('/sessions/:id/process', async (req, res, next) => {
  try {
    const session = await loadSession(req.params.id, req.uid);
    if (!session) return res.status(404).json({ error: 'جلسه پیدا نشد.' });
    if (!String(session.note_text || '').trim()) return res.status(422).json({ error: 'این جلسه جزوه‌ای برای پردازش ندارد.' });
    try {
      const result = await processSession(session);
      const fresh = (await pool.query(`SELECT * FROM sessions WHERE id=$1`, [session.id])).rows[0];
      res.json({ session: fresh, result });
    } catch (e) {
      const fresh = (await pool.query(`SELECT * FROM sessions WHERE id=$1`, [session.id])).rows[0];
      res.status(e.status || 502).json({ error: e.message, session: fresh });
    }
  } catch (e) {
    next(e);
  }
});

// جزئیات جلسه + کارت‌هایش + بخش‌های چارت این جلسه + کل چارت
r.get('/sessions/:id', async (req, res, next) => {
  try {
    const session = await loadSession(req.params.id, req.uid);
    if (!session) return res.status(404).json({ error: 'جلسه پیدا نشد.' });
    delete session.course_user_id;
    const course = (await pool.query(`SELECT id, name, color FROM courses WHERE id=$1`, [session.course_id])).rows[0];
    const flashcards = (
      await pool.query(
        `SELECT id, front, back, source, easiness, interval_days, repetitions, next_review_date, last_reviewed_at, created_at
           FROM flashcards WHERE session_id=$1 ORDER BY id ASC`,
        [session.id]
      )
    ).rows;
    const chart = (
      await pool.query(
        `SELECT id, parent_id, session_id, title, note, position, source FROM chart_nodes WHERE course_id=$1 ORDER BY position, id`,
        [session.course_id]
      )
    ).rows;
    const chart_nodes = chart.filter((n) => n.session_id === session.id);
    res.json({ session, course, flashcards, chart_nodes, chart });
  } catch (e) {
    next(e);
  }
});

// ویرایش عنوان/متن جزوه
r.patch('/sessions/:id', async (req, res, next) => {
  try {
    const session = await loadSession(req.params.id, req.uid);
    if (!session) return res.status(404).json({ error: 'جلسه پیدا نشد.' });
    const { title, note_text } = req.body || {};
    const t = title !== undefined ? String(title).trim() : session.title;
    const note = note_text !== undefined ? String(note_text).trim() : session.note_text;
    if (t.length < 1 || t.length > 120) return res.status(422).json({ error: 'عنوان جلسه معتبر نیست.' });
    const up = await pool.query(`UPDATE sessions SET title=$2, note_text=$3 WHERE id=$1 RETURNING *`, [session.id, t, note]);
    delete up.rows[0].course_user_id;
    delete up.rows[0].course_name;
    res.json({ session: up.rows[0] });
  } catch (e) {
    next(e);
  }
});

// حذف جلسه (کارت‌هایش حذف؛ بخش‌های چارت در چارت می‌مانند)
r.delete('/sessions/:id', async (req, res, next) => {
  try {
    const session = await loadSession(req.params.id, req.uid);
    if (!session) return res.status(404).json({ error: 'جلسه پیدا نشد.' });
    await pool.query(`DELETE FROM sessions WHERE id=$1`, [session.id]);
    res.json({ ok: true });
  } catch (e) {
    next(e);
  }
});

export default r;
