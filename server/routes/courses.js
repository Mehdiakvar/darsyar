// مسیرهای درس‌ها + فصل‌ها + برنامهٔ مطالعاتی
import { Router } from 'express';
import { pool } from '../db.js';
import { requireAuth } from '../lib/auth.js';
import { computePlan } from '../lib/planner.js';
import { tehranTodayIso, isValidIsoDate, faNum } from '../lib/date.js';

const r = Router();
r.use(requireAuth);

const COURSE_COLS = `id, user_id, name, semester, color, exam_date::text AS exam_date, total_units, difficulty, buffer_days, off_days, created_at`;
const DOC_COLS = `id, chapter_id, title, kind, pdf_source, pdf_url, pdf_filename, pdf_size, pdf_mime, page_count, notes_content, cornell_notes, summary, completed_at, created_at`;
// نسخهٔ پیشونددار برای کوئری‌های JOIN
const DOC_COLS_D = DOC_COLS.split(',').map((c) => 'd.' + c.trim()).join(', ');

async function ownedCourse(uid, id) {
  const c = (await pool.query(`SELECT ${COURSE_COLS} FROM courses WHERE id=$1`, [id])).rows[0];
  if (!c || c.user_id !== uid) return null;
  return c;
}

// ---- فهرست درس‌ها ----
r.get('/courses', async (req, res, next) => {
  try {
    const today = tehranTodayIso();
    const courses = (await pool.query(`${'SELECT ' + COURSE_COLS} FROM courses WHERE user_id=$1 ORDER BY created_at DESC`, [req.uid])).rows;
    const out = [];
    for (const c of courses) {
      const chapters = (await pool.query(`SELECT * FROM chapters WHERE course_id=$1 ORDER BY unit_number`, [c.id])).rows;
      const docs = (await pool.query(`SELECT COUNT(*)::int c FROM documents d JOIN chapters ch ON ch.id=d.chapter_id WHERE ch.course_id=$1`, [c.id])).rows[0].c;
      const plan = computePlan(c, chapters, today);
      out.push({
        course: c, plan,
        progress: { done: plan.doneUnits, total: c.total_units, docs },
      });
    }
    res.json({ courses: out, today });
  } catch (e) {
    next(e);
  }
});

// ---- ساخت درس (فصل‌ها خودکار ساخته می‌شوند: «درس ۱» تا «درس N») ----
r.post('/courses', async (req, res, next) => {
  try {
    const b = req.body || {};
    const name = String(b.name || '').trim();
    if (name.length < 2) return res.status(422).json({ error: 'نام درس لازم است.' });
    const total = Math.max(0, Math.min(120, b.total_units | 0));
    const difficulty = Math.max(1, Math.min(5, b.difficulty | 0 || 3));
    const buffer_days = Math.max(0, Math.min(30, b.buffer_days ?? 2) | 0);
    let exam_date = null;
    if (b.exam_date) {
      if (!isValidIsoDate(b.exam_date)) return res.status(422).json({ error: 'تاریخ امتحان معتبر نیست.' });
      exam_date = b.exam_date;
    }
    const off = Array.isArray(b.off_days) ? b.off_days.filter(isValidIsoDate).slice(0, 60) : [];
    const color = /^#[0-9a-fA-F]{6}$/.test(b.color || '') ? b.color : '#6366f1';

    const c = await pool.connect();
    try {
      await c.query('BEGIN');
      const ins = await c.query(
        `INSERT INTO courses (user_id,name,semester,color,exam_date,total_units,difficulty,buffer_days,off_days)
         VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9) RETURNING ${COURSE_COLS}`,
        [req.uid, name, String(b.semester || '').trim() || null, color, exam_date, total, difficulty, buffer_days, JSON.stringify(off)]
      );
      const course = ins.rows[0];
      if (total > 0) {
        const vals = [];
        for (let i = 1; i <= total; i++) vals.push(`(${course.id}, ${i}, '${'درس ' + faNum(i)}')`);
        await c.query(`INSERT INTO chapters (course_id, unit_number, title) VALUES ${vals.join(',')} ON CONFLICT DO NOTHING`);
      }
      await c.query('COMMIT');
      const chapters = (await pool.query(`SELECT * FROM chapters WHERE course_id=$1 ORDER BY unit_number`, [course.id])).rows;
      res.json({ course, chapters, plan: computePlan(course, chapters, tehranTodayIso()) });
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

// ---- جزئیات یک درس ----
r.get('/courses/:id', async (req, res, next) => {
  try {
    const course = await ownedCourse(req.uid, req.params.id);
    if (!course) return res.status(404).json({ error: 'درس پیدا نشد.' });
    const chapters = (await pool.query(`SELECT * FROM chapters WHERE course_id=$1 ORDER BY unit_number`, [course.id])).rows;
    const docs = (await pool.query(
      `SELECT ${DOC_COLS_D} FROM documents d JOIN chapters ch ON ch.id = d.chapter_id WHERE ch.course_id=$1 ORDER BY d.created_at`,
      [course.id]
    )).rows;
    const byChapter = {};
    for (const d of docs) (byChapter[d.chapter_id] ||= []).push(d);
    const dueCards = (await pool.query(`SELECT COUNT(*)::int c FROM flashcards WHERE course_id=$1 AND next_review_date <= $2::date`, [course.id, tehranTodayIso()])).rows[0].c;
    res.json({
      course,
      chapters: chapters.map((ch) => ({ ...ch, docs: byChapter[ch.id] || [] })),
      plan: computePlan(course, chapters, tehranTodayIso()),
      dueCards,
    });
  } catch (e) {
    next(e);
  }
});

// ---- ویرایش درس ----
r.patch('/courses/:id', async (req, res, next) => {
  try {
    const course = await ownedCourse(req.uid, req.params.id);
    if (!course) return res.status(404).json({ error: 'درس پیدا نشد.' });
    const b = req.body || {};
    const patch = {};
    if (b.name != null) { const n = String(b.name).trim(); if (n.length < 2) return res.status(422).json({ error: 'نام درس لازم است.' }); patch.name = n; }
    if (b.semester !== undefined) patch.semester = String(b.semester || '').trim() || null;
    if (b.color != null && /^#[0-9a-fA-F]{6}$/.test(b.color)) patch.color = b.color;
    if (b.exam_date !== undefined) {
      if (b.exam_date === null || b.exam_date === '') patch.exam_date = null;
      else { if (!isValidIsoDate(b.exam_date)) return res.status(422).json({ error: 'تاریخ امتحان معتبر نیست.' }); patch.exam_date = b.exam_date; }
    }
    if (b.difficulty != null) patch.difficulty = Math.max(1, Math.min(5, b.difficulty | 0));
    if (b.buffer_days != null) patch.buffer_days = Math.max(0, Math.min(30, b.buffer_days | 0));
    if (b.off_days !== undefined) {
      patch.off_days = JSON.stringify(Array.isArray(b.off_days) ? b.off_days.filter(isValidIsoDate).slice(0, 60) : []);
    }

    const c = await pool.connect();
    try {
      await c.query('BEGIN');
      let newTotal = null;
      if (b.total_units != null) {
        newTotal = Math.max(0, Math.min(120, b.total_units | 0));
        patch.total_units = newTotal;
      }
      const sets = Object.keys(patch).map((k, i) => `${k}=$${i + 2}`).join(', ');
      if (sets) await c.query(`UPDATE courses SET ${sets} WHERE id=$1`, [course.id, ...Object.values(patch)]);

      if (newTotal != null) {
        // افزودن فصل‌های کم‌بود
        const maxUnit = (await c.query(`SELECT COALESCE(MAX(unit_number),0) m FROM chapters WHERE course_id=$1`, [course.id])).rows[0].m;
        const adds = [];
        for (let i = maxUnit + 1; i <= newTotal; i++) adds.push(`(${course.id}, ${i}, '${'درس ' + faNum(i)}')`);
        if (adds.length) await c.query(`INSERT INTO chapters (course_id, unit_number, title) VALUES ${adds.join(',')} ON CONFLICT DO NOTHING`);
        // حذف فصل‌های اضافی (فقط فصل‌های بدون سند و ناتمام)
        if (newTotal < maxUnit) {
          await c.query(
            `DELETE FROM chapters WHERE course_id=$1 AND unit_number > $2 AND done=false
             AND id NOT IN (SELECT chapter_id FROM documents WHERE chapter_id IS NOT NULL)`,
            [course.id, newTotal]
          );
        }
      }
      await c.query('COMMIT');
    } catch (e) {
      await c.query('ROLLBACK').catch(() => {});
      throw e;
    } finally {
      c.release();
    }
    const fresh = (await pool.query(`SELECT ${COURSE_COLS} FROM courses WHERE id=$1`, [course.id])).rows[0];
    const chapters = (await pool.query(`SELECT * FROM chapters WHERE course_id=$1 ORDER BY unit_number`, [course.id])).rows;
    res.json({ course: fresh, chapters, plan: computePlan(fresh, chapters, tehranTodayIso()) });
  } catch (e) {
    next(e);
  }
});

r.delete('/courses/:id', async (req, res, next) => {
  try {
    const course = await ownedCourse(req.uid, req.params.id);
    if (!course) return res.status(404).json({ error: 'درس پیدا نشد.' });
    await pool.query(`DELETE FROM courses WHERE id=$1`, [course.id]);
    res.json({ ok: true });
  } catch (e) {
    next(e);
  }
});

// ---- فصل: تغییر نام / انجام‌شده ----
r.patch('/chapters/:id', async (req, res, next) => {
  try {
    const ch = (await pool.query(`SELECT ch.*, c.user_id FROM chapters ch JOIN courses c ON c.id=ch.course_id WHERE ch.id=$1`, [req.params.id])).rows[0];
    if (!ch || ch.user_id !== req.uid) return res.status(404).json({ error: 'فصل پیدا نشد.' });
    const b = req.body || {};
    if (b.title != null) {
      const t = String(b.title).trim();
      if (t.length < 1) return res.status(422).json({ error: 'عنوان فصل لازم است.' });
      await pool.query(`UPDATE chapters SET title=$2 WHERE id=$1`, [ch.id, t]);
    }
    if (b.done !== undefined) await pool.query(`UPDATE chapters SET done=$2::boolean WHERE id=$1`, [ch.id, !!b.done]);
    const fresh = (await pool.query(`SELECT * FROM chapters WHERE id=$1`, [ch.id])).rows[0];
    const course = (await pool.query(`SELECT ${COURSE_COLS} FROM courses WHERE id=$1`, [ch.course_id])).rows[0];
    const chapters = (await pool.query(`SELECT * FROM chapters WHERE course_id=$1 ORDER BY unit_number`, [ch.course_id])).rows;
    res.json({ chapter: fresh, plan: computePlan(course, chapters, tehranTodayIso()) });
  } catch (e) {
    next(e);
  }
});

// ---- جزئیات یک فصل (برای آزمون برگه سفید) ----
r.get('/chapters/:id', async (req, res, next) => {
  try {
    const ch = (await pool.query(`SELECT ch.*, c.user_id AS _uid, c.name AS course_name, c.color AS course_color FROM chapters ch JOIN courses c ON c.id=ch.course_id WHERE ch.id=$1`, [req.params.id])).rows[0];
    if (!ch || ch._uid !== req.uid) return res.status(404).json({ error: 'فصل پیدا نشد.' });
    const docs = (await pool.query(`SELECT ${DOC_COLS} FROM documents WHERE chapter_id=$1 ORDER BY created_at`, [ch.id])).rows;
    const logs = (await pool.query(`SELECT id, content, self_rating, duration_seconds, created_at FROM blank_sheet_logs WHERE chapter_id=$1 ORDER BY created_at DESC LIMIT 20`, [ch.id])).rows;
    delete ch._uid;
    res.json({ chapter: ch, docs, logs });
  } catch (e) {
    next(e);
  }
});

export default r;
