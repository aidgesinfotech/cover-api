import { Router } from 'express';
import { query } from '../config/db.js';
import { requireAdmin } from '../middleware/auth.js';

const router = Router();

function shortSelect(extra = '') {
  return `s.id, s.title, s.video_url, s.redirect_url, s.thumbnail_url,
    s.likes_count, s.views_count, s.sort_order, s.is_active, s.created_at${extra}`;
}

router.get('/', async (req, res) => {
  try {
    const { active, visitor_id } = req.query;
    let sql = `SELECT ${shortSelect()}`;
    const params = [];

    if (active !== 'all') {
      sql += ' FROM shorts s WHERE s.is_active = 1';
    } else {
      sql += ' FROM shorts s WHERE 1=1';
    }

    sql += ' ORDER BY s.sort_order ASC, s.id DESC';

    const rows = await query(sql, params);

    let likedSet = new Set();
    if (visitor_id && rows.length) {
      const ids = rows.map((r) => r.id);
      const placeholders = ids.map(() => '?').join(',');
      const liked = await query(
        `SELECT short_id FROM short_likes WHERE visitor_id = ? AND short_id IN (${placeholders})`,
        [visitor_id, ...ids]
      );
      likedSet = new Set(liked.map((l) => l.short_id));
    }

    const data = rows.map((row) => ({
      ...row,
      liked: likedSet.has(row.id),
    }));

    res.json({ success: true, data });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
});

router.get('/:id', async (req, res) => {
  try {
    const rows = await query(
      `SELECT ${shortSelect()} FROM shorts s WHERE s.id = ? LIMIT 1`,
      [req.params.id]
    );
    if (!rows[0]) return res.status(404).json({ success: false, message: 'Short not found' });
    res.json({ success: true, data: rows[0] });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
});

router.post('/:id/like', async (req, res) => {
  try {
    const shortId = Number(req.params.id);
    const visitor_id = String(req.body.visitor_id || '').trim();
    if (!shortId || !visitor_id) {
      return res.status(400).json({ success: false, message: 'visitor_id required' });
    }

    const existing = await query(
      'SELECT id FROM short_likes WHERE short_id = ? AND visitor_id = ? LIMIT 1',
      [shortId, visitor_id]
    );

    if (existing.length) {
      await query('DELETE FROM short_likes WHERE short_id = ? AND visitor_id = ?', [
        shortId,
        visitor_id,
      ]);
      await query(
        'UPDATE shorts SET likes_count = GREATEST(0, CAST(likes_count AS SIGNED) - 1) WHERE id = ?',
        [shortId]
      );
      const [row] = await query('SELECT likes_count FROM shorts WHERE id = ?', [shortId]);
      return res.json({ success: true, data: { liked: false, likes_count: row?.likes_count ?? 0 } });
    }

    await query('INSERT INTO short_likes (short_id, visitor_id) VALUES (?, ?)', [
      shortId,
      visitor_id,
    ]);
    await query('UPDATE shorts SET likes_count = likes_count + 1 WHERE id = ?', [shortId]);
    const [row] = await query('SELECT likes_count FROM shorts WHERE id = ?', [shortId]);
    res.json({ success: true, data: { liked: true, likes_count: row?.likes_count ?? 0 } });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
});

router.post('/:id/view', async (req, res) => {
  try {
    const shortId = Number(req.params.id);
    const visitor_id = String(req.body.visitor_id || '').trim();
    if (!shortId || !visitor_id) {
      return res.status(400).json({ success: false, message: 'visitor_id required' });
    }

    const existing = await query(
      'SELECT id FROM short_views WHERE short_id = ? AND visitor_id = ? LIMIT 1',
      [shortId, visitor_id]
    );

    if (!existing.length) {
      await query('INSERT INTO short_views (short_id, visitor_id) VALUES (?, ?)', [
        shortId,
        visitor_id,
      ]);
      await query('UPDATE shorts SET views_count = views_count + 1 WHERE id = ?', [shortId]);
    }

    const [row] = await query('SELECT views_count FROM shorts WHERE id = ?', [shortId]);
    res.json({ success: true, data: { views_count: row?.views_count ?? 0 } });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
});

router.post('/', requireAdmin, async (req, res) => {
  try {
    const { title, video_url, redirect_url, thumbnail_url, sort_order, is_active } = req.body;
    if (!video_url || !redirect_url) {
      return res.status(400).json({
        success: false,
        message: 'video_url and redirect_url are required',
      });
    }

    const result = await query(
      `INSERT INTO shorts (title, video_url, redirect_url, thumbnail_url, sort_order, is_active)
       VALUES (?, ?, ?, ?, ?, ?)`,
      [
        title?.trim() || null,
        video_url,
        redirect_url.trim(),
        thumbnail_url || null,
        Number(sort_order) || 0,
        is_active !== undefined ? (is_active ? 1 : 0) : 1,
      ]
    );

    res.status(201).json({ success: true, data: { id: result.insertId } });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
});

router.put('/:id', requireAdmin, async (req, res) => {
  try {
    const { title, video_url, redirect_url, thumbnail_url, sort_order, is_active } = req.body;
    await query(
      `UPDATE shorts SET
        title = COALESCE(?, title),
        video_url = COALESCE(?, video_url),
        redirect_url = COALESCE(?, redirect_url),
        thumbnail_url = ?,
        sort_order = COALESCE(?, sort_order),
        is_active = COALESCE(?, is_active)
       WHERE id = ?`,
      [
        title?.trim() || null,
        video_url,
        redirect_url?.trim(),
        thumbnail_url ?? null,
        sort_order,
        is_active,
        req.params.id,
      ]
    );
    res.json({ success: true });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
});

router.delete('/:id', requireAdmin, async (req, res) => {
  try {
    await query('DELETE FROM shorts WHERE id = ?', [req.params.id]);
    res.json({ success: true });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
});

export default router;
