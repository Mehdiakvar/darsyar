// اسکریپت نیمه‌شب — توسط Cron رندر در ساعت ۰۰:۰۰ تهران (۲۰:۳۰ UTC) اجرا می‌شود
// کار: پردازش روزهای گذشته برای همهٔ کاربران (مصرف فریز یا صفرشدن استریک)
// زمان‌بند امتحان به‌صورت خودکار در هر درخواست بازتوازن می‌شود و نیازی به Cron ندارد.
import { pool, ensureSchema } from '../server/db.js';
import { runRollover } from '../server/lib/rollover.js';

try {
  await ensureSchema();
  const n = await runRollover();
  console.log(`[midnight] rollover done — users processed this run: ${n}`);
  await pool.end();
  process.exit(0);
} catch (e) {
  console.error('[midnight] FAILED:', e);
  process.exit(1);
}
