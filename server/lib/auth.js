// احراز هویت — scrypt + توکن امضاشده HMAC (بدون وابستگی خارجی)
import crypto from 'node:crypto';

const SECRET = process.env.SESSION_SECRET || 'darsyar-dev-secret-change-me';
const DAY = 86400000;

export function hashPassword(pw) {
  const salt = crypto.randomBytes(16).toString('hex');
  const key = crypto.scryptSync(String(pw), salt, 64).toString('hex');
  return `s1$${salt}$${key}`;
}

export function verifyPassword(pw, stored) {
  try {
    const [v, salt, key] = String(stored).split('$');
    if (v !== 's1' || !salt || !key) return false;
    const k = crypto.scryptSync(String(pw), salt, 64);
    return crypto.timingSafeEqual(k, Buffer.from(key, 'hex'));
  } catch {
    return false;
  }
}

export function signToken(uid) {
  const payload = Buffer.from(JSON.stringify({ uid, exp: Date.now() + 90 * DAY })).toString('base64url');
  const sig = crypto.createHmac('sha256', SECRET).update(payload).digest('base64url');
  return `${payload}.${sig}`;
}

export function verifyToken(token) {
  try {
    const [payload, sig] = String(token || '').split('.');
    if (!payload || !sig) return null;
    const want = crypto.createHmac('sha256', SECRET).update(payload).digest('base64url');
    const a = Buffer.from(sig);
    const b = Buffer.from(want);
    if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) return null;
    const data = JSON.parse(Buffer.from(payload, 'base64url').toString());
    if (!data.uid || Date.now() > data.exp) return null;
    return data.uid;
  } catch {
    return null;
  }
}

export function requireAuth(req, res, next) {
  const m = /^Bearer\s+(.+)$/i.exec(req.headers.authorization || '');
  const uid = m ? verifyToken(m[1]) : null;
  if (!uid) return res.status(401).json({ error: 'وارد نشده‌اید. لطفاً دوباره وارد شوید.' });
  req.uid = uid;
  next();
}
