import { Router } from 'express';
import { query } from '../config/db.js';
import { requireAdmin } from '../middleware/auth.js';
import { slugify } from '../utils/slug.js';
import { buildCategoryTree, getDescendantIds } from '../utils/categoryTree.js';

const router = Router();

const SELECT_COLS = `id, parent_id, name, slug, image_url, sort_order, is_active, show_on_header, created_at`;

async function uniqueSlug(name, parentId = null, excludeId = null) {
  let base = slugify(name);
  if (!base) base = 'category';
  let slug = base;
  let n = 1;
  for (;;) {
    const rows = await query(
      `SELECT id FROM categories WHERE slug = ?${excludeId ? ' AND id <> ?' : ''} LIMIT 1`,
      excludeId ? [slug, excludeId] : [slug],
    );
    if (!rows.length) return slug;
    n += 1;
    slug = `${base}-${n}`;
  }
}

async function loadAll(activeOnly = false) {
  let sql = `SELECT ${SELECT_COLS} FROM categories`;
  if (activeOnly) sql += ' WHERE is_active = 1';
  sql += ' ORDER BY sort_order ASC, name ASC';
  return query(sql);
}

/** Public: nested tree (active only) */
router.get('/tree', async (_req, res) => {
  try {
    const rows = await loadAll(true);
    res.json({ success: true, data: buildCategoryTree(rows) });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
});

/** Public: flat list (active) — backward compatible */
router.get('/', async (req, res) => {
  try {
    const rootsOnly = req.query.roots === '1';
    let sql = `SELECT ${SELECT_COLS} FROM categories WHERE is_active = 1`;
    if (rootsOnly) sql += ' AND parent_id IS NULL';
    sql += ' ORDER BY sort_order ASC, name ASC';
    const rows = await query(sql);
    res.json({ success: true, data: rows });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
});

/** Admin: full flat list */
router.get('/admin/all', requireAdmin, async (_req, res) => {
  try {
    const rows = await loadAll(false);
    res.json({ success: true, data: rows });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
});

/** Admin: nested tree (all) */
router.get('/admin/tree', requireAdmin, async (_req, res) => {
  try {
    const rows = await loadAll(false);
    res.json({ success: true, data: buildCategoryTree(rows) });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
});

router.get('/:id', requireAdmin, async (req, res) => {
  try {
    const rows = await query(`SELECT ${SELECT_COLS} FROM categories WHERE id = ? LIMIT 1`, [req.params.id]);
    if (!rows[0]) return res.status(404).json({ success: false, message: 'Category not found' });
    res.json({ success: true, data: rows[0] });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
});

router.post('/', requireAdmin, async (req, res) => {
  try {
    const { name, parent_id, sort_order = 0, is_active = 1, image_url, show_on_header } = req.body;
    if (!name?.trim()) return res.status(400).json({ success: false, message: 'Name required' });

    const parentId = parent_id ? Number(parent_id) : null;
    if (parentId) {
      const parent = await query('SELECT id FROM categories WHERE id = ? LIMIT 1', [parentId]);
      if (!parent[0]) return res.status(400).json({ success: false, message: 'Parent category not found' });
    }

    const slug = await uniqueSlug(name.trim(), parentId);
    const headerFlag = parentId ? 1 : show_on_header === 0 ? 0 : 1;
    const result = await query(
      `INSERT INTO categories (parent_id, name, slug, image_url, sort_order, is_active, show_on_header) VALUES (?, ?, ?, ?, ?, ?, ?)`,
      [
        parentId,
        name.trim(),
        slug,
        image_url?.trim() || null,
        Number(sort_order) || 0,
        is_active ? 1 : 0,
        headerFlag,
      ],
    );
    res.status(201).json({ success: true, data: { id: result.insertId, slug } });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
});

router.put('/:id', requireAdmin, async (req, res) => {
  try {
    const id = Number(req.params.id);
    const { name, parent_id, sort_order, is_active, image_url, show_on_header } = req.body;

    const current = await query('SELECT id, parent_id FROM categories WHERE id = ? LIMIT 1', [id]);
    if (!current[0]) return res.status(404).json({ success: false, message: 'Category not found' });

    let parentId = current[0].parent_id;
    if (parent_id !== undefined) {
      parentId = parent_id ? Number(parent_id) : null;
      if (parentId === id) {
        return res.status(400).json({ success: false, message: 'Category cannot be its own parent' });
      }
      if (parentId) {
        const flat = await loadAll(false);
        const descendants = getDescendantIds(flat, id);
        if (descendants.includes(parentId)) {
          return res.status(400).json({ success: false, message: 'Cannot move category under its own descendant' });
        }
      }
    }

    const slug = name?.trim() ? await uniqueSlug(name.trim(), parentId, id) : undefined;

    const allowHeaderFlag = parentId ? undefined : show_on_header;

    await query(
      `UPDATE categories SET
        name = COALESCE(?, name),
        slug = COALESCE(?, slug),
        parent_id = ?,
        sort_order = COALESCE(?, sort_order),
        is_active = COALESCE(?, is_active),
        image_url = COALESCE(?, image_url),
        show_on_header = COALESCE(?, show_on_header)
      WHERE id = ?`,
      [
        name?.trim() || null,
        slug || null,
        parentId,
        sort_order != null ? Number(sort_order) : null,
        is_active,
        image_url !== undefined ? (image_url?.trim() || null) : null,
        allowHeaderFlag === undefined ? null : allowHeaderFlag ? 1 : 0,
        id,
      ],
    );
    res.json({ success: true });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
});

router.delete('/:id', requireAdmin, async (req, res) => {
  try {
    const id = Number(req.params.id);
    const rows = await query('SELECT id FROM categories WHERE id = ? LIMIT 1', [id]);
    if (!rows[0]) return res.status(404).json({ success: false, message: 'Category not found' });

    await query('DELETE FROM categories WHERE id = ?', [id]);
    res.json({ success: true });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
});

export default router;
