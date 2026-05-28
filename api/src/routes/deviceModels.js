import { Router } from 'express';
import { query } from '../config/db.js';
import { requireAdmin } from '../middleware/auth.js';
import { slugify } from '../utils/slug.js';

const router = Router();

router.get('/', async (req, res) => {
  try {
    const { brand_id, brand } = req.query;
    let sql = `SELECT dm.id, dm.brand_id, dm.name, dm.slug, dm.image_url, dm.sort_order, dm.is_active,
      b.name AS brand_name, b.slug AS brand_slug
      FROM device_models dm INNER JOIN brands b ON b.id = dm.brand_id WHERE 1=1`;
    const params = [];

    if (brand_id) {
      sql += ' AND dm.brand_id = ?';
      params.push(brand_id);
    }
    if (brand) {
      sql += ' AND b.slug = ?';
      params.push(brand);
    }

    sql += ' ORDER BY b.sort_order ASC, dm.sort_order ASC, dm.name ASC';
    const rows = await query(sql, params);
    res.json({ success: true, data: rows });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
});

router.post('/', requireAdmin, async (req, res) => {
  try {
    const brand_id = Number(req.body.brand_id);
    const name = String(req.body.name || '').trim();
    if (!brand_id || !name) {
      return res.status(400).json({ success: false, message: 'brand_id and name are required' });
    }

    const slug = slugify(req.body.slug || name);
    const sort_order = Number(req.body.sort_order) || 0;
    const image_url = req.body.image_url || null;
    const is_active = req.body.is_active !== undefined ? (req.body.is_active ? 1 : 0) : 1;

    const result = await query(
      `INSERT INTO device_models (brand_id, name, slug, image_url, sort_order, is_active)
       VALUES (?, ?, ?, ?, ?, ?)`,
      [brand_id, name, slug, image_url, sort_order, is_active]
    );
    res.status(201).json({ success: true, data: { id: result.insertId, slug } });
  } catch (err) {
    if (err.code === 'ER_DUP_ENTRY') {
      return res.status(409).json({ success: false, message: 'Model slug already exists for this brand' });
    }
    res.status(500).json({ success: false, message: err.message });
  }
});

router.put('/:id', requireAdmin, async (req, res) => {
  try {
    const { brand_id, name, slug, image_url, sort_order, is_active } = req.body;
    await query(
      `UPDATE device_models SET
        brand_id = COALESCE(?, brand_id),
        name = COALESCE(?, name),
        slug = COALESCE(?, slug),
        image_url = ?,
        sort_order = COALESCE(?, sort_order),
        is_active = COALESCE(?, is_active)
       WHERE id = ?`,
      [brand_id, name, slug, image_url ?? null, sort_order, is_active, req.params.id]
    );
    res.json({ success: true });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
});

router.delete('/:id', requireAdmin, async (req, res) => {
  try {
    await query('DELETE FROM device_models WHERE id = ?', [req.params.id]);
    res.json({ success: true });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
});

export default router;
