import { Router } from 'express';
import { query } from '../config/db.js';
import { requireAdmin } from '../middleware/auth.js';

const router = Router();

const SELECT = `id, image_url, redirect_url, sort_order, is_active, created_at, updated_at`;

router.get('/', async (req, res) => {
  try {
    const { active } = req.query;
    let sql = `SELECT ${SELECT} FROM hero_banners`;
    if (active !== 'all') {
      sql += ' WHERE is_active = 1';
    }
    sql += ' ORDER BY sort_order ASC, id ASC';
    const rows = await query(sql);
    res.json({ success: true, data: rows });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
});

router.get('/:id', async (req, res) => {
  try {
    const rows = await query(`SELECT ${SELECT} FROM hero_banners WHERE id = ? LIMIT 1`, [
      req.params.id,
    ]);
    if (!rows[0]) return res.status(404).json({ success: false, message: 'Banner not found' });
    res.json({ success: true, data: rows[0] });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
});

router.post('/', requireAdmin, async (req, res) => {
  try {
    const { image_url, redirect_url, sort_order, is_active } = req.body;
    if (!image_url || !redirect_url?.trim()) {
      return res.status(400).json({
        success: false,
        message: 'image_url and redirect_url are required',
      });
    }

    const result = await query(
      `INSERT INTO hero_banners (image_url, redirect_url, sort_order, is_active)
       VALUES (?, ?, ?, ?)`,
      [
        image_url,
        redirect_url.trim(),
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
    const { image_url, redirect_url, sort_order, is_active } = req.body;
    await query(
      `UPDATE hero_banners SET
        image_url = COALESCE(?, image_url),
        redirect_url = COALESCE(?, redirect_url),
        sort_order = COALESCE(?, sort_order),
        is_active = COALESCE(?, is_active)
       WHERE id = ?`,
      [image_url, redirect_url?.trim(), sort_order, is_active, req.params.id]
    );
    res.json({ success: true });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
});

router.delete('/:id', requireAdmin, async (req, res) => {
  try {
    await query('DELETE FROM hero_banners WHERE id = ?', [req.params.id]);
    res.json({ success: true });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
});

export default router;
