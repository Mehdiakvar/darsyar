// درسیار v2 — سرور اصلی (Express + PostgreSQL + Gemini)
// هسته: جزوهٔ جلسه‌به‌جلسه → فلش‌کارت و چارت درختی با هوش مصنوعی → مرور فاصله‌دار SM-2
import express from 'express';
import path from 'node:path';
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';
import { pool, ensureSchema } from './db.js';
import { requireAuth } from './lib/auth.js';
import { aiConfigured, GEMINI_MODEL, pingGemini } from './lib/ai.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const app = express();
app.disable('x-powered-by');
app.use(express.json({ limit: '4mb' }));

// ---- سلامت (عمومی) ----
app.get('/api/health', async (req, res) => {
  try {
    await ensureSchema();
    await pool.query('SELECT 1');
    res.json({ ok: true, app: 'darsyar', db: 'up', ai: aiConfigured() ? 'configured' : 'missing', model: GEMINI_MODEL, time: new Date().toISOString() });
  } catch (e) {
    res.status(500).json({ ok: false, db: 'down', error: String(e.message || e) });
  }
});

// ---- وضعیت و تست اتصال هوش مصنوعی ----
app.get('/api/ai/status', requireAuth, (req, res) => {
  res.json({ configured: aiConfigured(), model: GEMINI_MODEL });
});
app.post('/api/ai/test', requireAuth, async (req, res) => {
  try {
    const out = await pingGemini();
    res.json(out);
  } catch (e) {
    res.status(502).json({ ok: false, error: e.message, detail: e.detail || null });
  }
});

// ---- مسیرهای API ----
const importRoute = (p) => import(p).then((m) => m.default);
const [authR, coursesR, sessionsR, cardsR, chartR] = await Promise.all([
  importRoute('./routes/auth.js'),
  importRoute('./routes/courses.js'),
  importRoute('./routes/sessions.js'),
  importRoute('./routes/flashcards.js'),
  importRoute('./routes/chart.js'),
]);

app.use('/api/auth', authR);
app.use('/api', coursesR); // /api/courses...
app.use('/api', sessionsR); // /api/courses/:id/sessions + /api/sessions...
app.use('/api', cardsR); // /api/flashcards...
app.use('/api', chartR); // /api/courses/:id/chart + /api/chart/nodes...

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
app.listen(port, () => console.log(`[darsyar] listening on :${port} | ai=${aiConfigured() ? 'on' : 'off'} model=${GEMINI_MODEL}`));
