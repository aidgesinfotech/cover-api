import { Router } from 'express';
import { query } from '../config/db.js';
import { requireAdmin } from '../middleware/auth.js';
import { slugify } from '../utils/slug.js';

const router = Router();

function coverSelect() {
  return `c.id, c.title, c.slug, c.brand, c.model, c.description,
    c.price, c.sale_price, c.image_url, c.stock, c.is_featured, c.is_trending, c.is_bestseller, c.is_active,
    c.category_id,
    (SELECT GROUP_CONCAT(catn.name ORDER BY catn.sort_order, catn.name SEPARATOR ', ')
     FROM cover_categories ccn
     INNER JOIN categories catn ON catn.id = ccn.category_id
     WHERE ccn.cover_id = c.id) AS category_names,
    c.device_model_id, c.product_template_id, c.applies_all_models, c.is_cover,
    b.id AS brand_id, b.slug AS brand_slug, b.name AS brand_name, dm.slug AS device_slug, dm.name AS device_name,
    c.created_at`;
}

function buildOrderBy(query) {
  const sort = String(query.sort || '').toLowerCase();
  if (query.trending === '1' && !query.sort) {
    return 'c.is_trending DESC, c.updated_at DESC, c.id DESC';
  }
  if (query.bestseller === '1' && !query.sort) {
    return 'c.is_bestseller DESC, c.updated_at DESC, c.id DESC';
  }
  switch (sort) {
    case 'price_asc':
      return 'COALESCE(c.sale_price, c.price) ASC, c.id DESC';
    case 'price_desc':
      return 'COALESCE(c.sale_price, c.price) DESC, c.id DESC';
    case 'name_asc':
      return 'c.title ASC, c.id DESC';
    case 'name_desc':
      return 'c.title DESC, c.id DESC';
    case 'sale':
      return '(c.sale_price IS NOT NULL AND c.sale_price < c.price) DESC, c.updated_at DESC, c.id DESC';
    case 'oldest':
      return 'c.created_at ASC, c.id ASC';
    case 'newest':
    default:
      return 'c.is_featured DESC, c.created_at DESC, c.id DESC';
  }
}

function buildCoverFilters(query) {
  const { category, model, brand, device, featured, trending, bestseller, sale, active, search, q, in_stock } =
    query;
  let where = ' WHERE 1=1';
  const params = [];

  if (active !== 'all') {
    where += ' AND c.is_active = 1';
  }
  if (category) {
    where += ` AND EXISTS (
      SELECT 1 FROM cover_categories cc
      WHERE cc.cover_id = c.id
      AND cc.category_id IN (
        WITH RECURSIVE cat_tree AS (
          SELECT id FROM categories WHERE slug = ? AND is_active = 1
          UNION ALL
          SELECT c2.id FROM categories c2
          INNER JOIN cat_tree t ON c2.parent_id = t.id
          WHERE c2.is_active = 1
        )
        SELECT id FROM cat_tree
      )
    )`;
    params.push(category);
  }
  if (brand) {
    where += ` AND (
      c.is_cover = 0 OR
      c.applies_all_models = 1 OR
      b.slug = ? OR
      EXISTS (
        SELECT 1 FROM cover_device_models cdm
        INNER JOIN device_models dm2 ON dm2.id = cdm.device_model_id
        INNER JOIN brands b2 ON b2.id = dm2.brand_id
        WHERE cdm.cover_id = c.id AND b2.slug = ?
      )
    )`;
    params.push(brand, brand);
  }
  if (device) {
    where += ` AND (
      c.is_cover = 0 OR
      c.applies_all_models = 1 OR
      dm.slug = ? OR
      EXISTS (
        SELECT 1 FROM cover_device_models cdm
        INNER JOIN device_models dm2 ON dm2.id = cdm.device_model_id
        WHERE cdm.cover_id = c.id AND dm2.slug = ?
      )
    )`;
    params.push(device, device);
  }
  if (model && !device) {
    where += ' AND (c.model LIKE ? OR dm.name LIKE ?)';
    params.push(`%${model}%`, `%${model}%`);
  }
  if (featured === '1') {
    where += ' AND c.is_featured = 1';
  }
  if (trending === '1') {
    where += ' AND c.is_trending = 1';
  }
  if (bestseller === '1') {
    where += ' AND c.is_bestseller = 1';
  }
  if (sale === '1') {
    where += ' AND c.sale_price IS NOT NULL AND c.sale_price < c.price';
  }
  if (in_stock === '1') {
    where += ' AND c.stock > 0';
  }

  const term = String(search || q || '').trim();
  if (term) {
    const like = `%${term}%`;
    where += ` AND (
      c.title LIKE ? OR c.description LIKE ? OR c.model LIKE ? OR c.brand LIKE ?
      OR dm.name LIKE ? OR b.name LIKE ?
    )`;
    params.push(like, like, like, like, like, like);
  }

  return { where, params };
}

function safeJsonParse(value, fallback = []) {
  if (!value) return fallback;
  if (Array.isArray(value)) return value;
  try {
    const parsed = JSON.parse(value);
    return Array.isArray(parsed) ? parsed : fallback;
  } catch {
    return fallback;
  }
}

async function syncProductReels(coverId, reels = []) {
  await query('DELETE FROM product_reels WHERE cover_id = ?', [coverId]);
  if (!Array.isArray(reels) || !reels.length) return;

  const usable = reels
    .map((r, idx) => ({
      video_url: String(r?.video_url || '').trim(),
      sort_order: Number(r?.sort_order ?? idx) || idx,
      is_active: r?.is_active === undefined ? 1 : r.is_active ? 1 : 0,
    }))
    .filter((r) => r.video_url);

  for (const row of usable) {
    await query(
      `INSERT INTO product_reels (cover_id, video_url, sort_order, is_active)
       VALUES (?, ?, ?, ?)`,
      [coverId, row.video_url, row.sort_order, row.is_active],
    );
  }
}

async function syncCoverDeviceModels(coverId, deviceModelIds = []) {
  await query('DELETE FROM cover_device_models WHERE cover_id = ?', [coverId]);
  const ids = Array.isArray(deviceModelIds)
    ? [...new Set(deviceModelIds.map((v) => Number(v)).filter((n) => Number.isFinite(n) && n > 0))]
    : [];
  for (const id of ids) {
    await query('INSERT INTO cover_device_models (cover_id, device_model_id) VALUES (?, ?)', [coverId, id]);
  }
}

async function loadCoverCategories(coverId) {
  const rows = await query(
    `SELECT cat.id, cat.name, cat.slug, cat.parent_id
     FROM cover_categories cc
     INNER JOIN categories cat ON cat.id = cc.category_id
     WHERE cc.cover_id = ?
     ORDER BY cat.sort_order ASC, cat.name ASC`,
    [coverId],
  );
  return rows;
}

async function syncCoverCategories(coverId, categoryIds = []) {
  await query('DELETE FROM cover_categories WHERE cover_id = ?', [coverId]);
  const ids = Array.isArray(categoryIds)
    ? [...new Set(categoryIds.map((v) => Number(v)).filter((n) => Number.isFinite(n) && n > 0))]
    : [];
  for (const id of ids) {
    await query('INSERT INTO cover_categories (cover_id, category_id) VALUES (?, ?)', [coverId, id]);
  }
  const primary = ids[0] ?? null;
  await query('UPDATE covers SET category_id = ? WHERE id = ?', [primary, coverId]);
}

function resolveCategoryIds(body) {
  if (Array.isArray(body.category_ids)) {
    return body.category_ids.map((v) => Number(v)).filter((n) => Number.isFinite(n) && n > 0);
  }
  if (body.category_id) return [Number(body.category_id)];
  return null;
}

async function syncCoverImages(coverId, images = []) {
  await query('DELETE FROM cover_images WHERE cover_id = ?', [coverId]);
  if (!Array.isArray(images) || !images.length) return;
  const usable = images
    .map((x, idx) => ({
      image_url: String(x?.image_url || x || '').trim(),
      sort_order: Number(x?.sort_order ?? idx) || idx,
    }))
    .filter((x) => x.image_url);
  for (const row of usable) {
    await query(
      'INSERT INTO cover_images (cover_id, image_url, sort_order) VALUES (?, ?, ?)',
      [coverId, row.image_url, row.sort_order],
    );
  }
}

function parseIsCover(value, fallback = 1) {
  if (value === undefined || value === null) return fallback ? 1 : 0;
  return value === true || value === 1 || value === '1' ? 1 : 0;
}

function normalizeCoverCompatibility(body) {
  const is_cover = parseIsCover(body.is_cover, 1);
  if (!is_cover) {
    return { is_cover: 0, applies_all_models: 0, device_model_ids: [] };
  }
  const applies_all_models = body.applies_all_models ? 1 : 0;
  const raw = Array.isArray(body.device_model_ids)
    ? body.device_model_ids
    : body.device_model_id
      ? [body.device_model_id]
      : [];
  const device_model_ids = applies_all_models
    ? []
    : raw.map((n) => Number(n)).filter((n) => Number.isFinite(n) && n > 0);
  return { is_cover: 1, applies_all_models, device_model_ids };
}

async function resolveDisplayModel({ is_cover = 1, applies_all_models, device_model_ids = [], brand, model }) {
  if (!is_cover) {
    return { brand: null, model: 'Universal' };
  }
  if (applies_all_models) {
    return { brand: brand || null, model: 'All models' };
  }
  const ids = Array.isArray(device_model_ids) ? device_model_ids.map((n) => Number(n)).filter(Boolean) : [];
  if (!ids.length) return { brand: brand || null, model: model || '' };
  const first = await query(
    `SELECT dm.name AS model_name, b.name AS brand_name
     FROM device_models dm INNER JOIN brands b ON b.id = dm.brand_id
     WHERE dm.id = ? LIMIT 1`,
    [ids[0]],
  );
  const baseBrand = first[0]?.brand_name || brand || null;
  if (ids.length === 1) {
    return { brand: baseBrand, model: first[0]?.model_name || model || '' };
  }
  return { brand: baseBrand, model: 'Multiple models' };
}

/** Admin: full product row for edit form (by numeric id) */
router.get('/admin/:id', requireAdmin, async (req, res) => {
  try {
    const coverId = Number(req.params.id);
    if (!coverId) return res.status(400).json({ success: false, message: 'Invalid cover id' });

    const rows = await query(
      `SELECT ${coverSelect()} FROM covers c
       LEFT JOIN device_models dm ON dm.id = c.device_model_id
       LEFT JOIN brands b ON b.id = dm.brand_id
       WHERE c.id = ? LIMIT 1`,
      [coverId],
    );
    if (!rows[0]) return res.status(404).json({ success: false, message: 'Cover not found' });

    const categories = await loadCoverCategories(coverId);

    const gallery_images = await query(
      `SELECT id, image_url, sort_order FROM cover_images WHERE cover_id = ? ORDER BY sort_order ASC, id ASC`,
      [coverId],
    );

    const reels = await query(
      `SELECT id, video_url, sort_order, is_active FROM product_reels WHERE cover_id = ? ORDER BY sort_order ASC, id ASC`,
      [coverId],
    );

    const device_models = await query(
      `SELECT dm.id, dm.name, dm.slug, b.id AS brand_id, b.name AS brand_name, b.slug AS brand_slug
       FROM cover_device_models cdm
       INNER JOIN device_models dm ON dm.id = cdm.device_model_id
       INNER JOIN brands b ON b.id = dm.brand_id
       WHERE cdm.cover_id = ?
       ORDER BY b.name ASC, dm.name ASC`,
      [coverId],
    );

    res.json({
      success: true,
      data: {
        ...rows[0],
        gallery_images,
        reels,
        device_models,
        device_model_ids: device_models.map((m) => m.id),
        categories,
        category_ids: categories.map((c) => c.id),
      },
    });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
});

router.get('/', async (req, res) => {
  try {
    const { page = 1, limit = 24 } = req.query;
    const offset = (Math.max(1, Number(page)) - 1) * Math.min(100, Number(limit) || 24);
    const take = Math.min(100, Number(limit) || 24);
    const { where, params } = buildCoverFilters(req.query);
    const from = ` FROM covers c
      LEFT JOIN device_models dm ON dm.id = c.device_model_id
      LEFT JOIN brands b ON b.id = dm.brand_id`;

    const countRows = await query(`SELECT COUNT(*) AS total ${from}${where}`, params);
    const total = countRows[0]?.total ?? 0;

    const orderBy = buildOrderBy(req.query);

    const rows = await query(
      `SELECT ${coverSelect()} ${from}${where} ORDER BY ${orderBy} LIMIT ? OFFSET ?`,
      [...params, take, offset]
    );

    res.json({
      success: true,
      data: rows,
      page: Number(page),
      limit: take,
      total,
      totalPages: Math.ceil(total / take) || 1,
    });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
});

router.get('/:slug', async (req, res) => {
  try {
    const rows = await query(
      `SELECT ${coverSelect()} FROM covers c
       LEFT JOIN device_models dm ON dm.id = c.device_model_id
       LEFT JOIN brands b ON b.id = dm.brand_id
       WHERE c.slug = ? LIMIT 1`,
      [req.params.slug]
    );
    if (!rows[0]) return res.status(404).json({ success: false, message: 'Cover not found' });
    const row = rows[0];
    const categories = await loadCoverCategories(row.id);

    let template = null;
    if (row.product_template_id) {
      const tpl = await query(
        `SELECT id, name, description_html, faq_json, benefits_json
         FROM product_templates WHERE id = ? LIMIT 1`,
        [row.product_template_id],
      );
      template = tpl[0] || null;
    }

    const reels = await query(
      `SELECT id, video_url, sort_order, is_active
       FROM product_reels
       WHERE cover_id = ? AND is_active = 1
       ORDER BY sort_order ASC, id ASC`,
      [row.id],
    );

    const gallery_images = await query(
      `SELECT id, image_url, sort_order
       FROM cover_images
       WHERE cover_id = ?
       ORDER BY sort_order ASC, id ASC`,
      [row.id],
    );

    const device_models = await query(
      `SELECT dm.id, dm.name, dm.slug, b.id AS brand_id, b.name AS brand_name, b.slug AS brand_slug
       FROM cover_device_models cdm
       INNER JOIN device_models dm ON dm.id = cdm.device_model_id
       INNER JOIN brands b ON b.id = dm.brand_id
       WHERE cdm.cover_id = ?
       ORDER BY b.name ASC, dm.name ASC`,
      [row.id],
    );

    res.json({
      success: true,
      data: {
        ...row,
        template_name: template?.name || null,
        description_html: template?.description_html || row.description || '',
        faq_items: safeJsonParse(template?.faq_json, []),
        benefit_items: safeJsonParse(template?.benefits_json, []),
        reels,
        gallery_images,
        device_models,
        categories,
      },
    });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
});

router.post('/', requireAdmin, async (req, res) => {
  try {
    const {
      title,
      brand,
      model,
      description,
      price,
      sale_price,
      image_url,
      gallery_images,
      stock = 0,
      category_id,
      category_ids,
      device_model_id,
      device_model_ids,
      product_template_id,
      reels,
      is_featured = 0,
      is_trending = 0,
      is_bestseller = 0,
      is_active = 1,
    } = req.body;

    if (!title || price == null) {
      return res.status(400).json({ success: false, message: 'title and price required' });
    }

    const compat = normalizeCoverCompatibility(req.body);
    if (compat.is_cover && !compat.applies_all_models && !compat.device_model_ids.length) {
      return res.status(400).json({
        success: false,
        message: 'Cover products need at least one phone model, or enable all models',
      });
    }

    const display = await resolveDisplayModel({
      is_cover: compat.is_cover,
      applies_all_models: compat.applies_all_models,
      device_model_ids: compat.device_model_ids,
      brand,
      model,
    });

    const catIds = resolveCategoryIds(req.body) ?? [];
    const primaryCategoryId = catIds[0] ?? (category_id ? Number(category_id) : null);

    const slugSuffix = compat.is_cover ? display.model || model || 'cover' : 'accessory';
    const slug = slugify(`${title}-${slugSuffix}`);
    const result = await query(
      `INSERT INTO covers (category_id, device_model_id, product_template_id, title, slug, brand, model, description, price, sale_price, image_url, stock, applies_all_models, is_cover, is_featured, is_trending, is_bestseller, is_active)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        primaryCategoryId,
        compat.is_cover && compat.device_model_ids[0] ? compat.device_model_ids[0] : null,
        product_template_id || null,
        title,
        slug,
        display.brand || null,
        display.model || model || '',
        description || null,
        price,
        sale_price || null,
        image_url || null,
        stock,
        compat.applies_all_models,
        compat.is_cover,
        is_featured ? 1 : 0,
        is_trending ? 1 : 0,
        is_bestseller ? 1 : 0,
        is_active ? 1 : 0,
      ]
    );
    await syncCoverDeviceModels(result.insertId, compat.device_model_ids);
    await syncCoverCategories(result.insertId, catIds);
    await syncCoverImages(result.insertId, gallery_images);
    await syncProductReels(result.insertId, reels);
    res.status(201).json({ success: true, id: result.insertId, slug });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
});

router.put('/:id', requireAdmin, async (req, res) => {
  try {
    const {
      title,
      brand,
      model,
      description,
      price,
      sale_price,
      image_url,
      gallery_images,
      stock,
      category_id,
      category_ids,
      device_model_id,
      device_model_ids,
      applies_all_models,
      product_template_id,
      reels,
      is_featured,
      is_trending,
      is_bestseller,
      is_active,
      is_cover,
    } = req.body;

    const existingRow = await query('SELECT is_cover FROM covers WHERE id = ? LIMIT 1', [req.params.id]);
    if (!existingRow[0]) {
      return res.status(404).json({ success: false, message: 'Cover not found' });
    }

    const compat = normalizeCoverCompatibility({
      is_cover: is_cover !== undefined ? is_cover : existingRow[0].is_cover,
      applies_all_models,
      device_model_ids,
      device_model_id,
    });

    if (compat.is_cover && !compat.applies_all_models && !compat.device_model_ids.length) {
      return res.status(400).json({
        success: false,
        message: 'Cover products need at least one phone model, or enable all models',
      });
    }

    const display = await resolveDisplayModel({
      is_cover: compat.is_cover,
      applies_all_models: compat.applies_all_models,
      device_model_ids: compat.device_model_ids,
      brand,
      model,
    });

    const catIds = resolveCategoryIds(req.body);

    await query(
      `UPDATE covers SET
        title = COALESCE(?, title),
        brand = COALESCE(?, brand),
        model = COALESCE(?, model),
        description = COALESCE(?, description),
        price = COALESCE(?, price),
        sale_price = ?,
        image_url = COALESCE(?, image_url),
        stock = COALESCE(?, stock),
        category_id = COALESCE(?, category_id),
        device_model_id = ?,
        product_template_id = COALESCE(?, product_template_id),
        applies_all_models = ?,
        is_cover = ?,
        is_featured = COALESCE(?, is_featured),
        is_trending = COALESCE(?, is_trending),
        is_bestseller = COALESCE(?, is_bestseller),
        is_active = COALESCE(?, is_active)
       WHERE id = ?`,
      [
        title,
        display.brand || null,
        display.model || model || null,
        description,
        price,
        sale_price ?? null,
        image_url,
        stock,
        catIds ? catIds[0] ?? null : category_id,
        compat.is_cover && compat.device_model_ids[0] ? compat.device_model_ids[0] : null,
        product_template_id,
        compat.applies_all_models,
        compat.is_cover,
        is_featured,
        is_trending,
        is_bestseller,
        is_active,
        req.params.id,
      ]
    );
    if (catIds) {
      await syncCoverCategories(req.params.id, catIds);
    }
    await syncCoverDeviceModels(req.params.id, compat.device_model_ids);
    if (Array.isArray(gallery_images)) {
      await syncCoverImages(req.params.id, gallery_images);
    }
    if (Array.isArray(reels)) {
      await syncProductReels(req.params.id, reels);
    }
    res.json({ success: true });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
});

router.delete('/:id', requireAdmin, async (req, res) => {
  try {
    await query('DELETE FROM covers WHERE id = ?', [req.params.id]);
    res.json({ success: true });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
});

export default router;
