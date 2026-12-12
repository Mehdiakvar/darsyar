// مسیرهای درس‌ها: فهرست، ساخت، جزئیات کامل (جلسات + چارت + آمار)، ویرایش، حذف
import { Router } from 'express';
import { pool } from '../db.js';
import { requireAuth } from '../lib/auth.js';
import { tehranTodayIso } from '../lib/date.js';

const r = Router();
r.use(requireAuth);

const ownCourse = (id, uid) => pool.query(`SELECT * FROM courses WHERE id=$1 AND user_id=$2`, [id, uid]);

// فهرست درس‌ها با شمارنده‌ها
r.get('/courses', async (req, res, next) => {
  try {
    const { rows } = await pool.query(
      `SELECT c.id, c.name, c.color, c.created_at,
              (SELECT COUNT(*)::int FROM sessions s WHERE s.course_id = c.id) AS session_count,
              (SELECT COUNT(*)::int FROM flashcards f WHERE f.course_id = c.id) AS card_count,
              (SELECT COUNT(*)::int FROM flashcards f WHERE f.course_id = c.id AND f.next_review_date <= $2::date) AS due_count,
              (SELECT COUNT(*)::int FROM chart_nodes n WHERE n.course_id = c.id) AS node_count
         FROM courses c WHERE c.user_id = $1
        ORDER BY c.created_at DESC`,
      [req.uid, tehranTodayIso()]
    );
    res.json({ courses: rows });
  } catch (e) {
    next(e);
  }
});

// ساخت درس
r.post('/courses', async (req, res, next) => {
  try {
    const { name, color } = req.body || {};
    const n = String(name || '').trim();
    if (n.length < 1 || n.length > 120) return res.status(422).json({ error: 'نام درس را وارد کن (حداکثر ۱۲۰ نویسه).' });
    const col = /^#[0-9a-fA-F]{6}$/.test(String(color || '')) ? color : '#6366f1';
    const ins = await pool.query(
      `INSERT INTO courses (user_id, name, color) VALUES ($1,$2,$3) RETURNING id, name, color, created_at`,
      [req.uid, n, col]
    );
    res.json({ course: ins.rows[0] });
  } catch (e) {
    next(e);
  }
});

// جزئیات کامل درس: جلسات + چارت + آمار (برای هر سه تب)
r.get('/courses/:id', async (req, res, next) => {
  try {
    const course = (await ownCourse(req.params.id, req.uid)).rows[0];
    if (!course) return res.status(404).json({ error: 'درس پیدا نشد.' });

    const sessions = (
      await pool.query(
        `SELECT s.id, s.title, s.position, s.status, s.ai_error, s.processed_at, s.created_at,
                (SELECT COUNT(*)::int FROM flashcards f WHERE f.session_id = s.id) AS card_count,
                (SELECT COUNT(*)::int FROM chart_nodes n WHERE n.session_id = s.id) AS node_count
           FROM sessions s WHERE s.course_id = $1
          ORDER BY s.position ASC, s.id ASC`,
        [course.id]
      )
    ).rows;

    const chart = (
      await pool.query(
        `SELECT id, parent_id, session_id, title, note, position, source, created_at
           FROM chart_nodes WHERE course_id = $1
          ORDER BY position ASC, id ASC`,
        [course.id]
      )
    ).rows;

    const stats = (
      await pool.query(
        `SELECT
           (SELECT COUNT(*)::int FROM flashcards f WHERE f.course_id=$1) AS total_cards,
           (SELECT COUNT(*)::int FROM flashcards f WHERE f.course_id=$1 AND f.next_review_date <= $2::date) AS due_cards,
           (SELECT COUNT(*)::int FROM flashcards f WHERE f.course_id=$1 AND f.source='ai') AS ai_cards,
           (SELECT COUNT(*)::int FROM flashcards f WHERE f.course_id=$1 AND f.source='manual') AS manual_cards`,
        [course.id, tehranTodayIso()]
      )
    ).rows[0];

    res.json({ course, sessions, chart, stats });
  } catch (e) {
    next(e);
  }
});

// ویرایش درس
r.patch('/courses/:id', async (req, res, next) => {
  try {
    const course = (await ownCourse(req.params.id, req.uid)).rows[0];
    if (!course) return res.status(404).json({ error: 'درس پیدا نشد.' });
    const { name, color } = req.body || {};
    const n = name !== undefined ? String(name).trim() : course.name;
    if (n.length < 1 || n.length > 120) return res.status(422).json({ error: 'نام درس معتبر نیست.' });
    const col = color !== undefined && /^#[0-9a-fA-F]{6}$/.test(String(color)) ? color : course.color;
    const up = await pool.query(`UPDATE courses SET name=$2, color=$3 WHERE id=$1 RETURNING id, name, color, created_at`, [
      course.id,
      n,
      col,
    ]);
    res.json({ course: up.rows[0] });
  } catch (e) {
    next(e);
  }
});

// حذف درس (با همهٔ جلسات، کارت‌ها و چارت)
r.delete('/courses/:id', async (req, res, next) => {
  try {
    const course = (await ownCourse(req.params.id, req.uid)).rows[0];
    if (!course) return res.status(404).json({ error: 'درس پیدا نشد.' });
    await pool.query(`DELETE FROM courses WHERE id=$1`, [course.id]);
    res.json({ ok: true });
  } catch (e) {
    next(e);
  }
});

export default r;
