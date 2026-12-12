// ماژول ۵ — ثبت XP در دفتر study_sessions + منطق زندهٔ استریک
// قانون‌ها: ۱ دقیقه تمرکز = ۲XP | اتمام بخش (PDF/یادداشت + جمع‌بندی) = ۱۰XP
//           مرور ۱ فلش‌کارت = ۳XP | آزمون برگه سفید = ۲۵XP
// هدف روزانه: ۱۰۰XP تا ۲۳:۵۹ → استریک +۱ در همان لحظه
import { tehranTodayIso, addDaysIso } from './date.js';

const TZ_DAY = `(created_at AT TIME ZONE 'Asia/Tehran')::date`;

// باید داخل تراکنش بازِ فراخواننده اجرا شود (client)
export async function awardXp(client, o) {
  const today = tehranTodayIso();
  await client.query(
    `INSERT INTO study_sessions (user_id, chapter_id, document_id, type, label, minutes, xp_earned)
     VALUES ($1,$2,$3,$4,$5,$6,$7)`,
    [o.userId, o.chapterId ?? null, o.documentId ?? null, o.type, o.label ?? null, o.minutes ?? null, o.xp]
  );

  const u = (
    await client.query(
      `SELECT xp, streak, daily_goal_xp, last_goal_hit_date::text AS last_hit FROM users WHERE id=$1 FOR UPDATE`,
      [o.userId]
    )
  ).rows[0];
  if (!u) throw new Error('کاربر پیدا نشد');

  const balance = u.xp + o.xp;
  const sumRes = await client.query(
    `SELECT COALESCE(SUM(xp_earned),0) AS s FROM study_sessions WHERE user_id=$1 AND ${TZ_DAY} = $2::date`,
    [o.userId, today]
  );
  const todayXp = Number(sumRes.rows[0].s);

  let streak = u.streak;
  let goalHit = false;
  if (todayXp >= u.daily_goal_xp && u.last_hit !== today) {
    const yesterday = addDaysIso(today, -1);
    streak = u.last_hit && u.last_hit === yesterday ? u.streak + 1 : 1;
    goalHit = true;
    await client.query(
      `UPDATE users SET xp=$2, streak=$3, best_streak=GREATEST(best_streak,$3), last_goal_hit_date=$4::date WHERE id=$1`,
      [o.userId, balance, streak, today]
    );
  } else {
    await client.query(`UPDATE users SET xp=$2 WHERE id=$1`, [o.userId, balance]);
  }

  return { balance, todayXp, goalHit, streak };
}
