// داشبورد — تجمیع کامل وضعیت کاربر
import { Router } from 'express';
import { pool } from '../db.js';
import { requireAuth } from '../lib/auth.js';
import { ensureUserRollover } from '../lib/rollover.js';
import { computePlan } from '../lib/planner.js';
import { tehranTodayIso, addDaysIso } from '../lib/date.js';

const r = Router();
r.use(requireAuth);

const TZ_DAY = `(created_at AT TIME ZONE 'Asia/Tehran')::date`;

r.get('/dashboard', async (req, res, next) => {
  try {
    await ensureUserRollover(req.uid);
    const today = tehranTodayIso();

    const u = (
      await pool.query(`SELECT id,name,avatar,xp,streak,best_streak,freeze_credits,daily_goal_xp FROM users WHERE id=$1`, [req.uid])
    ).rows[0];

    const todayXp = Number((await pool.query(`SELECT COALESCE(SUM(xp_earned),0) s FROM study_sessions WHERE user_id=$1 AND ${TZ_DAY}=$2::date`, [req.uid, today])).rows[0].s);

    const dueRes = await pool.query(
      `SELECT COUNT(*)::int c, COALESCE(json_agg(f.front ORDER BY f.id) FILTER (WHERE f.id IS NOT NULL), '[]') AS sample
       FROM (SELECT front, id FROM flashcards WHERE user_id=$1 AND next_review_date <= $2::date ORDER BY next_review_date, id LIMIT 5) f`,
      [req.uid, today]
    );

    const courses = (
      await pool.query(
        `SELECT id, user_id, name, semester, color, exam_date::text AS exam_date, total_units, difficulty, buffer_days, off_days, created_at
         FROM courses WHERE user_id=$1 ORDER BY created_at`,
        [req.uid]
      )
    ).rows;
    const allChapters = (
      await pool.query(`SELECT ch.*, c.name AS course_name, c.color AS course_color FROM chapters ch JOIN courses c ON c.id=ch.course_id WHERE c.user_id=$1 ORDER BY c.created_at, ch.unit_number`, [req.uid])
    ).rows;

    const todayPlan = [];
    let nearest = null;
    for (const c of courses) {
      const chapters = allChapters.filter((ch) => ch.course_id === c.id);
      const plan = computePlan(c, chapters, today);
      if (plan.mode === 'plan') {
        if (!nearest || plan.daysLeft < nearest.daysLeft) {
          nearest = { course: c.name, color: c.color, daysLeft: plan.daysLeft, examDate: plan.examDate, dailyQuota: plan.dailyQuota };
        }
      }
      todayPlan.push({
        courseId: c.id, name: c.name, color: c.color, examDate: c.exam_date,
        plan: {
          mode: plan.mode, dailyQuota: plan.dailyQuota, suggestedMinutes: plan.suggestedMinutes,
          remaining: plan.remaining, daysLeft: plan.daysLeft ?? null, warning: plan.warning ?? null,
        },
        today: plan.todayInfo,
      });
    }

    const activity = (
      await pool.query(
        `SELECT type, label, minutes, xp_earned, created_at FROM study_sessions
         WHERE user_id=$1 ORDER BY created_at DESC LIMIT 12`,
        [req.uid]
      )
    ).rows;

    const weekRows = (
      await pool.query(
        `SELECT (${TZ_DAY})::text AS d, COALESCE(SUM(xp_earned),0)::int AS xp
         FROM study_sessions WHERE user_id=$1 AND ${TZ_DAY} > $2::date GROUP BY 1`,
        [req.uid, addDaysIso(today, -7)]
      )
    ).rows;
    const weekMap = Object.fromEntries(weekRows.map((w) => [w.d, w.xp]));
    const week = [];
    for (let i = 6; i >= 0; i--) {
      const d = addDaysIso(today, -i);
      const dt = new Date(d + 'T12:00:00Z');
      week.push({ date: d, jsDay: dt.getUTCDay(), xp: weekMap[d] || 0 });
    }

    res.json({
      today,
      user: u,
      todayXp,
      dueCards: dueRes.rows[0].c,
      dueSample: dueRes.rows[0].sample,
      todayPlan,
      nearest,
      chapters: allChapters.map((ch) => ({
        id: ch.id, title: ch.title, unit: ch.unit_number, done: ch.done, mastery: ch.mastery,
        course: { id: ch.course_id, name: ch.course_name, color: ch.course_color },
      })),
      activity,
      week,
    });
  } catch (e) {
    next(e);
  }
});

export default r;
