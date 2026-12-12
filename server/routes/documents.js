// مسیرهای اسناد آموزشی: PDF (آپلود تا ۱۰MB یا لینک) + یادداشت
// + یادداشت کرنل + جمع‌بندی ۳۰۰ نویسه + اتمام بخش (۱۰XP)
// + جعبه‌های پوشاندن (occlusion) + سرو فایل + پروکسی PDF
import { Router } from 'express';
import { pool } from '../db.js';
import { requireAuth } from '../lib/auth.js';
import { awardXp } from '../lib/xp.js';
import { assertPublicHttpUrl } from '../lib/guard.js';

const r = Router();
r.use(requireAuth);

const MAX_PDF = 10 * 1024 * 1024; // ۱۰ مگابایت
const DOC_COLS = `id, chapter_id, title, kind, pdf_source, pdf_url, pdf_filename, pdf_size, pdf_mime, page_count, notes_content, cornell_notes, summary, completed_at, created_at`;

async function ownedDoc(uid, id) {
  const d = (
    await pool.query(
      `SELECT d.id, d.chapter_id, d.title, d.kind, d.pdf_source, d.pdf_url, d.pdf_filename, d.pdf_size, d.page_count,
              d.notes_content, d.cornell_notes, d.summary, d.completed_at, d.created_at,
              c.id AS course_id, c.user_id AS _uid, c.name AS course_name, c.color AS course_color,
              ch.title AS chapter_title, ch.unit_number
       FROM documents d JOIN chapters ch ON ch.id=d.chapter_id JOIN courses c ON c.id=ch.course_id
       WHERE d.id=$1`,
      [id]
    )
  ).rows[0];
  if (!d || d._uid !== uid) return null;
  delete d._uid;
  return d;
}

// ---- ساخت سند ----
r.post('/chapters/:id/documents', async (req, res, next) => {
  try {
    const ch = (await pool.query(`SELECT ch.*, c.user_id FROM chapters ch JOIN courses c ON c.id=ch.course_id WHERE ch.id=$1`, [req.params.id])).rows[0];
    if (!ch || ch.user_id !== req.uid) return res.status(404).json({ error: 'فصل پیدا نشد.' });
    const b = req.body || {};
    const title = String(b.title || '').trim();
    if (title.length < 1) return res.status(422).json({ error: 'عنوان لازم است.' });

    if (b.kind === 'notes') {
      const notes = String(b.notes_content || '');
      if (notes.trim().length < 1) return res.status(422).json({ error: 'متن یادداشت خالی است.' });
      const ins = await pool.query(
        `INSERT INTO documents (chapter_id, title, kind, notes_content) VALUES ($1,$2,'notes',$3) RETURNING ${DOC_COLS}`,
        [ch.id, title, notes]
      );
      return res.json({ doc: ins.rows[0] });
    }

    if (b.kind === 'pdf') {
      const src = b.pdf_source;
      if (src === 'upload') {
        const dataB64 = String(b.pdf_data_b64 || '');
        if (!/^[A-Za-z0-9+/=\s]+$/.test(dataB64)) return res.status(422).json({ error: 'فایل PDF معتبر نیست.' });
        const buf = Buffer.from(dataB64.replace(/\s+/g, ''), 'base64');
        if (!buf.length) return res.status(422).json({ error: 'فایل PDF معتبر نیست.' });
        if (buf.length > MAX_PDF) return res.status(422).json({ error: 'حجم PDF باید کمتر از ۱۰ مگابایت باشد.' });
        if (buf.subarray(0, 5).toString('latin1') !== '%PDF-') return res.status(422).json({ error: 'این فایل PDF نیست.' });
        const ins = await pool.query(
          `INSERT INTO documents (chapter_id, title, kind, pdf_source, pdf_data, pdf_filename, pdf_size, pdf_mime)
           VALUES ($1,$2,'pdf','upload',$3,$4,$5,$6) RETURNING ${DOC_COLS}`,
          [ch.id, title, buf, String(b.pdf_filename || title + '.pdf'), buf.length, 'application/pdf']
        );
        return res.json({ doc: ins.rows[0] });
      }
      if (src === 'link') {
        const url = String(b.pdf_url || '').trim();
        let u;
        try { u = new URL(url); } catch { return res.status(422).json({ error: 'لینک معتبر نیست.' }); }
        if (!/^https?:$/.test(u.protocol)) return res.status(422).json({ error: 'فقط لینک http/https مجاز است.' });
        const ins = await pool.query(
          `INSERT INTO documents (chapter_id, title, kind, pdf_source, pdf_url) VALUES ($1,$2,'pdf','link',$3) RETURNING ${DOC_COLS}`,
          [ch.id, title, url]
        );
        return res.json({ doc: ins.rows[0] });
      }
      return res.status(422).json({ error: 'نوع منبع PDF نامشخص است.' });
    }
    return res.status(422).json({ error: 'نوع سند باید pdf یا notes باشد.' });
  } catch (e) {
    next(e);
  }
});

// ---- جزئیات سند + جعبه‌ها ----
r.get('/documents/:id', async (req, res, next) => {
  try {
    const d = await ownedDoc(req.uid, req.params.id);
    if (!d) return res.status(404).json({ error: 'سند پیدا نشد.' });
    const boxes = (await pool.query(`SELECT * FROM occlusion_boxes WHERE document_id=$1 ORDER BY id`, [d.id])).rows;
    res.json({ doc: d, boxes });
  } catch (e) {
    next(e);
  }
});

// ---- ویرایش سند (کرنل/جمع‌بندی/عنوان/متن یادداشت) ----
r.patch('/documents/:id', async (req, res, next) => {
  try {
    const d = await ownedDoc(req.uid, req.params.id);
    if (!d) return res.status(404).json({ error: 'سند پیدا نشد.' });
    const b = req.body || {};
    const sets = [];
    const vals = [];

    if (b.title != null) { const t = String(b.title).trim(); if (!t) return res.status(422).json({ error: 'عنوان لازم است.' }); sets.push('title=$' + (sets.length + 2)); vals.push(t); }
    if (b.cornell_notes != null) { const t = String(b.cornell_notes).slice(0, 20000); sets.push('cornell_notes=$' + (sets.length + 2)); vals.push(t); }
    if (b.page_count != null) { const n = Math.max(0, Math.min(5000, b.page_count | 0)); sets.push('page_count=$' + (sets.length + 2)); vals.push(n); }
    if (b.notes_content != null && d.kind === 'notes') { const t = String(b.notes_content).slice(0, 50000); sets.push('notes_content=$' + (sets.length + 2)); vals.push(t); }
    if (b.summary != null) {
      const t = String(b.summary).slice(0, 300);
      sets.push('summary=$' + (sets.length + 2));
      vals.push(t);
    }

    // اتمام بخش → ۱۰XP به‌ازای هر صفحهٔ PDF (سند متنی: ۱۰XP) — فقط یک بار
    if (b.completed === true) {
      const effSummary = b.summary != null ? String(b.summary).slice(0, 300) : d.summary || '';
      if (effSummary.trim().length < 10) {
        return res.status(422).json({ error: 'برای اتمام بخش، اول جمع‌بندی سه‌صدنویسه‌ای را بنویس (حداقل ۱۰ نویسه).' });
      }
      if (d.completed_at) return res.json({ doc: d, alreadyCompleted: true });
      const gained = d.kind === 'pdf' ? 10 * Math.max(1, d.page_count || 1) : 10;
      const c = await pool.connect();
      try {
        await c.query('BEGIN');
        const upd = await c.query(
          `UPDATE documents SET completed_at=now(), summary=$2 WHERE id=$1 AND completed_at IS NULL RETURNING ${DOC_COLS}`,
          [d.id, effSummary]
        );
        const xp = await awardXp(c, {
          userId: req.uid, type: 'document', xp: gained, minutes: null,
          chapterId: d.chapter_id, documentId: d.id, label: d.title,
        });
        await c.query('COMMIT');
        return res.json({ doc: upd.rows[0], gained, ...xp });
      } catch (e) {
        await c.query('ROLLBACK').catch(() => {});
        throw e;
      } finally {
        c.release();
      }
    }

    if (!sets.length) return res.json({ doc: d });
    await pool.query(`UPDATE documents SET ${sets.join(', ')} WHERE id=$1`, [d.id, ...vals]);
    const fresh = await ownedDoc(req.uid, d.id);
    res.json({ doc: fresh });
  } catch (e) {
    next(e);
  }
});

r.delete('/documents/:id', async (req, res, next) => {
  try {
    const d = await ownedDoc(req.uid, req.params.id);
    if (!d) return res.status(404).json({ error: 'سند پیدا نشد.' });
    await pool.query(`DELETE FROM documents WHERE id=$1`, [d.id]);
    res.json({ ok: true });
  } catch (e) {
    next(e);
  }
});

// ---- سرو فایل PDF آپلودی ----
r.get('/documents/:id/file', async (req, res, next) => {
  try {
    const d = await ownedDoc(req.uid, req.params.id);
    if (!d || d.kind !== 'pdf' || d.pdf_source !== 'upload') return res.status(404).json({ error: 'فایل پیدا نشد.' });
    const row = (await pool.query(`SELECT pdf_data, pdf_mime, pdf_filename FROM documents WHERE id=$1`, [d.id])).rows[0];
    res.setHeader('Content-Type', row.pdf_mime || 'application/pdf');
    res.setHeader('Content-Length', row.pdf_data.length);
    res.setHeader('Content-Disposition', `inline; filename*=UTF-8''${encodeURIComponent(row.pdf_filename || 'file.pdf')}`);
    res.setHeader('Cache-Control', 'private, max-age=3600');
    res.end(row.pdf_data);
  } catch (e) {
    next(e);
  }
});

// ---- پروکسی PDF خارجی (بدون CORS) ----
r.get('/pdf-proxy', async (req, res, next) => {
  try {
    const u = await assertPublicHttpUrl(req.query.url);
    const ctrl = new AbortController();
    const timer = setTimeout(() => ctrl.abort(), 20000);
    const resp = await fetch(u, { signal: ctrl.signal, redirect: 'follow' });
    clearTimeout(timer);
    if (!resp.ok) return res.status(422).json({ error: `دریافت فایل ناموفق بود (${resp.status}).` });
    const len = Number(resp.headers.get('content-length') || 0);
    if (len > 25 * 1024 * 1024) return res.status(422).json({ error: 'فایل بزرگ‌تر از ۲۵ مگابایت است.' });
    const buf = Buffer.from(await resp.arrayBuffer());
    if (buf.length > 25 * 1024 * 1024) return res.status(422).json({ error: 'فایل بزرگ‌تر از ۲۵ مگابایت است.' });
    res.setHeader('Content-Type', 'application/pdf');
    res.setHeader('Content-Length', buf.length);
    res.setHeader('Cache-Control', 'private, max-age=3600');
    res.end(buf);
  } catch (e) {
    if (e.name === 'AbortError') return res.status(422).json({ error: 'دریافت فایل بیش از حد طول کشید.' });
    next(e);
  }
});

// ---- جعبه‌های پوشاندن ----
r.post('/documents/:id/boxes', async (req, res, next) => {
  try {
    const d = await ownedDoc(req.uid, req.params.id);
    if (!d) return res.status(404).json({ error: 'سند پیدا نشد.' });
    const b = req.body || {};
    const num = (v) => (typeof v === 'number' && isFinite(v) ? v : NaN);
    const page = b.page_number | 0;
    const x = num(b.x), y = num(b.y), w = num(b.w), h = num(b.h);
    if (page < 1) return res.status(422).json({ error: 'شماره صفحه نامعتبر است.' });
    if ([x, y, w, h].some(Number.isNaN)) return res.status(422).json({ error: 'مختصات نامعتبر است.' });
    if (w < 1.5 || h < 1.5) return res.status(422).json({ error: 'جعبه خیلی کوچک است.' });
    if (x < 0 || y < 0 || x + w > 100.5 || y + h > 100.5) return res.status(422).json({ error: 'جعبه بیرون از صفحه است.' });
    const ins = await pool.query(
      `INSERT INTO occlusion_boxes (document_id, page_number, x, y, w, h) VALUES ($1,$2,$3,$4,$5,$6) RETURNING *`,
      [d.id, page, x, y, w, h]
    );
    res.json({ box: ins.rows[0] });
  } catch (e) {
    next(e);
  }
});

r.delete('/boxes/:id', async (req, res, next) => {
  try {
    const box = (
      await pool.query(`SELECT b.id FROM occlusion_boxes b JOIN documents d ON d.id=b.document_id JOIN chapters ch ON ch.id=d.chapter_id JOIN courses c ON c.id=ch.course_id WHERE b.id=$1 AND c.user_id=$2`, [req.params.id, req.uid])
    ).rows[0];
    if (!box) return res.status(404).json({ error: 'جعبه پیدا نشد.' });
    await pool.query(`DELETE FROM occlusion_boxes WHERE id=$1`, [box.id]);
    res.json({ ok: true });
  } catch (e) {
    next(e);
  }
});

export default r;
