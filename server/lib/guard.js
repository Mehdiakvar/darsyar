// نگهبان لینک‌های خارجی PDF — جلوگیری از SSRF (آدرس‌های داخلی/محلی مجاز نیستند)
import dns from 'node:dns/promises';

const PRIVATE = [
  /^127\./, /^10\./, /^192\.168\./, /^169\.254\./, /^0\./,
  /^172\.(1[6-9]|2\d|3[01])\./, /^::1$/, /^f[cd][0-9a-f]{2}/i, /^fe80:/i,
];

export async function assertPublicHttpUrl(raw) {
  let u;
  try {
    u = new URL(String(raw || ''));
  } catch {
    const e = new Error('آدرس واردشده معتبر نیست.');
    e.status = 422;
    throw e;
  }
  if (!/^https?:$/.test(u.protocol)) {
    const e = new Error('فقط آدرس http یا https مجاز است.');
    e.status = 422;
    throw e;
  }
  if (u.port && !['80', '443'].includes(u.port)) {
    const e = new Error('این پورت مجاز نیست.');
    e.status = 422;
    throw e;
  }
  const host = u.hostname.toLowerCase();
  if (host === 'localhost' || host.endsWith('.local') || host.endsWith('.internal') || host.endsWith('.lan')) {
    const e = new Error('آدرس‌های محلی مجاز نیستند.');
    e.status = 422;
    throw e;
  }
  let ips;
  try {
    ips = await dns.lookup(host, { all: true });
  } catch {
    const e = new Error('دامنه پیدا نشد.');
    e.status = 422;
    throw e;
  }
  for (const { address } of ips) {
    if (PRIVATE.some((re) => re.test(address))) {
      const e = new Error('آدرس شبکه داخلی مجاز نیست.');
      e.status = 422;
      throw e;
    }
  }
  return u;
}
