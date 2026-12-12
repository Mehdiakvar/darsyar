// منطق نیمه‌شب (ساعت ۰۰:۰۰ تهران = ۲۰:۳۰ UTC) — توسط Cron رندر اجرا می‌شود
// و به‌صورت تنبل (lazy) هم در GET /api/me و /api/dashboard برای اطمینان اجرا می‌شود.
// کارها: برای هر روز از دست‌رفته: اگر هدف روزانه نرسیده باشد → مصرف فریز یا صفرشدن استریک.
import { pool } from '../db.js';
import { tehranTodayIso, addDaysIso, diffDays } from './date.js';

const TZ_DAY = `(created_at AT TIME ZONE 'Asia/Tehran')::date`;

export async function runRollover(userIds = null) {
  const today = tehranTodayIso();
  const yesterday = addDaysIso(today, -1);
  const floor = addDaysIso(today, -60);

  const targets = userIds
    ? (await pool.query(`SELECT id FROM users WHERE id = ANY($1::int[])`, [userIds])).rows.map((r) => r.id)
    : (await pool.query(`SELECT id FROM users`)).rows.map((r) => r.id);

  let processed = 0;
  for (const id of targets) {
    const c = await pool.connect();
    try {
      await c.query('BEGIN');
      const cur = await c.query(
        `SELECT streak, freeze_credits, daily_goal_xp,
                last_goal_hit_date::text AS last_hit,
                last_rollover_date::text AS prev_rollover
         FROM users WHERE id=$1 FOR UPDATE`,
        [id]
      );
      const u = cur.rows[0];
      if (!u) {
        await c.query('COMMIT');
        continue;
      }
      if (u.prev_rollover === today) {
        await c.query('COMMIT');
        continue; // امروز قبلاً پردازش شده (idempotent)
      }

      let streak = u.streak;
      let freeze = u.freeze_credits;
      let lastHit = u.last_hit;

      let start = u.prev_rollover ? addDaysIso(u.prev_rollover, 1) : addDaysIso(yesterday, -44);
      if (diffDays(start, floor) > 0) start = floor; // حداکثر ۶۰ روز گذشته

      if (diffDays(start, yesterday) <= 0) {
        for (let d = start; diffDays(d, yesterday) <= 0; d = addDaysIso(d, 1)) {
          const s = Number(
            (await c.query(
              `SELECT COALESCE(SUM(xp_earned),0) AS s FROM study_sessions WHERE user_id=$1 AND ${TZ_DAY} = $2::date`,
              [id, d]
            )).rows[0].s
          );
          if (s >= u.daily_goal_xp) continue; // آن روز هدفش برآورده شده (استریک لحظه‌ای ثبت شده)
          if (streak > 0) {
            if (freeze > 0) {
              freeze -= 1; // فریز آن روز را نجات می‌دهد
              lastHit = d;
              continue;
            }
            streak = 0;
            lastHit = null;
            continue;
          }
        }
      }

      await c.query(
        `UPDATE users SET last_rollover_date=$2::date, streak=$3, freeze_credits=$4,
         last_goal_hit_date=$5 WHERE id=$1`,
        [id, today, streak, freeze, lastHit]
      );
      await c.query('COMMIT');
      processed++;
    } catch (e) {
      await c.query('ROLLBACK').catch(() => {});
      throw e;
    } finally {
      c.release();
    }
  }
  return processed;
}

export function ensureUserRollover(uid) {
  return runRollover([uid]);
}
