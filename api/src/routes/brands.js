import { Router } from 'express';
import { query } from '../config/db.js';
import { requireAdmin } from '../middleware/auth.js';
import { slugify } from '../utils/slug.js';

const router = Router();

router.get('/', async (_req, res) => {
  try {
    const rows = await query(
      `SELECT b.id, b.name, b.slug, b.image_url, b.sort_order, b.is_active,
        (SELECT COUNT(*) FROM device_models dm WHERE dm.brand_id = b.id) AS model_count
       FROM brands b ORDER BY b.sort_order ASC, b.name ASC`
    );
    res.json({ success: true, data: rows });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
});

router.get('/:slug', async (req, res) => {
  try {
    const brands = await query('SELECT * FROM brands WHERE slug = ? LIMIT 1', [req.params.slug]);
    if (!brands[0]) return res.status(404).json({ success: false, message: 'Brand not found' });

    const models = await query(
      `SELECT id, brand_id, name, slug, image_url, sort_order, is_active
       FROM device_models WHERE brand_id = ? ORDER BY sort_order ASC, name ASC`,
      [brands[0].id]
    );
    res.json({ success: true, data: { ...brands[0], models } });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
});

router.post('/', requireAdmin, async (req, res) => {
  try {
    const name = String(req.body.name || '').trim();
    if (!name) return res.status(400).json({ success: false, message: 'Name is required' });

    const slug = slugify(req.body.slug || name);
    const sort_order = Number(req.body.sort_order) || 0;
    const image_url = req.body.image_url || null;
    const is_active = req.body.is_active !== undefined ? (req.body.is_active ? 1 : 0) : 1;

    const result = await query(
      'INSERT INTO brands (name, slug, image_url, sort_order, is_active) VALUES (?, ?, ?, ?, ?)',
      [name, slug, image_url, sort_order, is_active]
    );
    res.status(201).json({ success: true, data: { id: result.insertId, slug } });
  } catch (err) {
    if (err.code === 'ER_DUP_ENTRY') {
      return res.status(409).json({ success: false, message: 'Brand slug already exists' });
    }
    res.status(500).json({ success: false, message: err.message });
  }
});

router.put('/:id', requireAdmin, async (req, res) => {
  try {
    const { name, slug, image_url, sort_order, is_active } = req.body;
    await query(
      `UPDATE brands SET
        name = COALESCE(?, name),
        slug = COALESCE(?, slug),
        image_url = ?,
        sort_order = COALESCE(?, sort_order),
        is_active = COALESCE(?, is_active)
       WHERE id = ?`,
      [name, slug, image_url ?? null, sort_order, is_active, req.params.id]
    );
    res.json({ success: true });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
});

router.delete('/:id', requireAdmin, async (req, res) => {
  try {
    await query('DELETE FROM brands WHERE id = ?', [req.params.id]);
    res.json({ success: true });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
});

export default router;
