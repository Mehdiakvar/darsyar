// درسیار — سرور اصلی (Express)
// استک: Node.js + Express + PostgreSQL | بدون هوش مصنوعی — فقط ریاضیات و روش‌های آموزشی استاندارد
import express from 'express';
import path from 'node:path';
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';
import { pool, ensureSchema } from './db.js';
import { verifyToken } from './lib/auth.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const app = express();
app.disable('x-powered-by');
app.use(express.json({ limit: '25mb' }));

// ---- سلامت (عمومی) ----
app.get('/api/health', async (req, res) => {
  try {
    await ensureSchema();
    await pool.query('SELECT 1');
    res.json({ ok: true, app: 'darsyar', db: 'up', time: new Date().toISOString() });
  } catch (e) {
    res.status(500).json({ ok: false, db: 'down', error: String(e.message || e) });
  }
});

// ---- مسیرهای API ----
const importRoute = (p) => import(p).then((m) => m.default);
const [authR, coursesR, docsR, cardsR, blankR, studyR, shopR, dashR] = await Promise.all([
  importRoute('./routes/auth.js'),
  importRoute('./routes/courses.js'),
  importRoute('./routes/documents.js'),
  importRoute('./routes/flashcards.js'),
  importRoute('./routes/blanksheets.js'),
  importRoute('./routes/study.js'),
  importRoute('./routes/shop.js'),
  importRoute('./routes/dashboard.js'),
]);

app.use('/api/auth', authR);
app.use('/api', coursesR); // /api/courses + /api/chapters
app.use('/api', docsR); // /api/documents + /api/chapters/:id/documents + /api/pdf-proxy + /api/boxes
app.use('/api', cardsR);
app.use('/api', blankR);
app.use('/api', studyR);
app.use('/api', shopR);
app.use('/api', dashR);

app.use('/api', (req, res) => res.status(404).json({ error: 'مسیر پیدا نشد.' }));

// ---- فرانت‌اند (build شدهٔ Vite) ----
const dist = path.join(__dirname, '..', 'client', 'dist');
if (fs.existsSync(dist)) {
  app.use(express.static(dist, { maxAge: '1y', index: false }));
  app.get('*', (req, res) => res.sendFile(path.join(dist, 'index.html')));
}

// ---- خطاها ----
app.use((err, req, res, _next) => {
  console.error('[error]', err);
  res.status(err.status || 500).json({ error: err.message || 'خطای داخلی سرور' });
});

const port = process.env.PORT || 3000;
await ensureSchema().catch((e) => console.error('[db] schema init failed:', e.message));
app.listen(port, () => console.log(`[darsyar] listening on :${port}`));
