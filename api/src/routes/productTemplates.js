import { Router } from 'express';
import { query } from '../config/db.js';
import { requireAdmin } from '../middleware/auth.js';

const router = Router();

const SELECT_COLS = `id, name, description_html, faq_json, benefits_json, is_active, created_at, updated_at`;

function parseTemplateRow(row) {
  if (!row) return row;
  const out = { ...row };
  for (const key of ['faq_json', 'benefits_json']) {
    if (!out[key]) {
      out[key] = [];
      continue;
    }
    if (Array.isArray(out[key])) continue;
    try {
      out[key] = JSON.parse(out[key]);
    } catch {
      out[key] = [];
    }
  }
  return out;
}

router.get('/', async (req, res) => {
  try {
    const { active } = req.query;
    let sql = `SELECT ${SELECT_COLS} FROM product_templates`;
    if (active !== 'all') sql += ' WHERE is_active = 1';
    sql += ' ORDER BY id DESC';
    const rows = await query(sql);
    res.json({ success: true, data: rows.map(parseTemplateRow) });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
});

router.get('/:id', async (req, res) => {
  try {
    const rows = await query(`SELECT ${SELECT_COLS} FROM product_templates WHERE id = ? LIMIT 1`, [
      req.params.id,
    ]);
    if (!rows[0]) return res.status(404).json({ success: false, message: 'Template not found' });
    res.json({ success: true, data: parseTemplateRow(rows[0]) });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
});

router.post('/', requireAdmin, async (req, res) => {
  try {
    const { name, description_html, faq_json, benefits_json, is_active } = req.body;
    if (!name?.trim() || !description_html?.trim()) {
      return res.status(400).json({ success: false, message: 'name and description_html are required' });
    }
    const result = await query(
      `INSERT INTO product_templates (name, description_html, faq_json, benefits_json, is_active)
       VALUES (?, ?, ?, ?, ?)`,
      [
        name.trim(),
        description_html.trim(),
        faq_json ? JSON.stringify(faq_json) : null,
        benefits_json ? JSON.stringify(benefits_json) : null,
        is_active !== undefined ? (is_active ? 1 : 0) : 1,
      ],
    );
    res.status(201).json({ success: true, data: { id: result.insertId } });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
});

router.put('/:id', requireAdmin, async (req, res) => {
  try {
    const { name, description_html, faq_json, benefits_json, is_active } = req.body;
    await query(
      `UPDATE product_templates SET
        name = COALESCE(?, name),
        description_html = COALESCE(?, description_html),
        faq_json = ?,
        benefits_json = ?,
        is_active = COALESCE(?, is_active)
      WHERE id = ?`,
      [
        name?.trim() || null,
        description_html?.trim() || null,
        faq_json ? JSON.stringify(faq_json) : null,
        benefits_json ? JSON.stringify(benefits_json) : null,
        is_active,
        req.params.id,
      ],
    );
    res.json({ success: true });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
});

router.delete('/:id', requireAdmin, async (req, res) => {
  try {
    await query('DELETE FROM product_templates WHERE id = ?', [req.params.id]);
    res.json({ success: true });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
});

export default router;
