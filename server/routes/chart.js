// مسیرهای چارت درختی: افزودن گره دستی، ویرایش/جابه‌جایی، حذف (با حفظ فرزندان)
import { Router } from 'express';
import { pool } from '../db.js';
import { requireAuth } from '../lib/auth.js';

const r = Router();
r.use(requireAuth);

async function ownNode(nodeId, uid) {
  const { rows } = await pool.query(
    `SELECT n.* FROM chart_nodes n JOIN courses c ON c.id = n.course_id WHERE n.id=$1 AND c.user_id=$2`,
    [nodeId, uid]
  );
  return rows[0] || null;
}

// چارت درس (فهرست تخت — کلاینت درخت می‌سازد)
r.get('/courses/:id/chart', async (req, res, next) => {
  try {
    const course = (await pool.query(`SELECT id FROM courses WHERE id=$1 AND user_id=$2`, [req.params.id, req.uid])).rows[0];
    if (!course) return res.status(404).json({ error: 'درس پیدا نشد.' });
    const { rows } = await pool.query(
      `SELECT id, parent_id, session_id, title, note, position, source, created_at
         FROM chart_nodes WHERE course_id=$1 ORDER BY position, id`,
      [course.id]
    );
    res.json({ nodes: rows });
  } catch (e) {
    next(e);
  }
});

// افزودن گره دستی
r.post('/courses/:id/chart', async (req, res, next) => {
  try {
    const course = (await pool.query(`SELECT id FROM courses WHERE id=$1 AND user_id=$2`, [req.params.id, req.uid])).rows[0];
    if (!course) return res.status(404).json({ error: 'درس پیدا نشد.' });
    const { title, parent_id, note } = req.body || {};
    const t = String(title || '').trim();
    if (t.length < 1 || t.length > 160) return res.status(422).json({ error: 'عنوان بخش را وارد کن (حداکثر ۱۶۰ نویسه).' });
    let pid = null;
    if (parent_id != null && parent_id !== '') {
      const p = (await pool.query(`SELECT id FROM chart_nodes WHERE id=$1 AND course_id=$2`, [parent_id, course.id])).rows[0];
      if (!p) return res.status(404).json({ error: 'بخش والد پیدا نشد.' });
      pid = p.id;
    }
    const pos = (
      await pool.query(`SELECT COALESCE(MAX(position),0)+1 p FROM chart_nodes WHERE course_id=$1 AND parent_id IS NOT DISTINCT FROM $2`, [
        course.id,
        pid,
      ])
    ).rows[0].p;
    const ins = await pool.query(
      `INSERT INTO chart_nodes (course_id, parent_id, title, note, position, source) VALUES ($1,$2,$3,$4,$5,'manual') RETURNING *`,
      [course.id, pid, t, String(note || '').trim().slice(0, 400), pos]
    );
    res.json({ node: ins.rows[0] });
  } catch (e) {
    next(e);
  }
});

// ویرایش گره (عنوان، توضیح، والد، جایگاه) — با بررسی چرخه
r.patch('/chart/nodes/:id', async (req, res, next) => {
  try {
    const node = await ownNode(req.params.id, req.uid);
    if (!node) return res.status(404).json({ error: 'بخش پیدا نشد.' });
    const { title, note, parent_id, position } = req.body || {};

    const t = title !== undefined ? String(title).trim() : node.title;
    if (t.length < 1 || t.length > 160) return res.status(422).json({ error: 'عنوان بخش معتبر نیست.' });
    const nt = note !== undefined ? String(note).trim().slice(0, 400) : node.note;

    let pid = node.parent_id;
    if (parent_id !== undefined) {
      if (parent_id == null || parent_id === '') pid = null;
      else {
        const p = (await pool.query(`SELECT id FROM chart_nodes WHERE id=$1 AND course_id=$2`, [parent_id, node.course_id])).rows[0];
        if (!p) return res.status(404).json({ error: 'بخش والد پیدا نشد.' });
        // بررسی چرخه: والد جدید نباید خودش یا فرزندِ همین گره باشد
        let cur = p.id;
        const guard = new Set();
        while (cur != null && !guard.has(cur)) {
          guard.add(cur);
          if (cur === node.id) return res.status(422).json({ error: 'نمی‌توان بخش را زیرمجموعهٔ خودش قرار داد.' });
          const row = (await pool.query(`SELECT parent_id FROM chart_nodes WHERE id=$1`, [cur])).rows[0];
          cur = row ? row.parent_id : null;
        }
        pid = p.id;
      }
    }

    const pos = position !== undefined && Number.isFinite(Number(position)) ? Math.max(0, Math.floor(Number(position))) : node.position;
    const up = await pool.query(
      `UPDATE chart_nodes SET title=$2, note=$3, parent_id=$4, position=$5 WHERE id=$1 RETURNING *`,
      [node.id, t, nt, pid, pos]
    );
    res.json({ node: up.rows[0] });
  } catch (e) {
    next(e);
  }
});

// حذف گره — فرزندان به پدرِ گرهٔ حذف‌شده منتقل می‌شوند
r.delete('/chart/nodes/:id', async (req, res, next) => {
  try {
    const node = await ownNode(req.params.id, req.uid);
    if (!node) return res.status(404).json({ error: 'بخش پیدا نشد.' });
    await pool.query(`UPDATE chart_nodes SET parent_id=$2 WHERE parent_id=$1`, [node.id, node.parent_id]);
    await pool.query(`DELETE FROM chart_nodes WHERE id=$1`, [node.id]);
    res.json({ ok: true });
  } catch (e) {
    next(e);
  }
});

export default r;
