import { Router } from 'express';
import { query } from '../config/db.js';

const router = Router();

/** Public: brand → models tree for storefront accordion */
router.get('/tree', async (_req, res) => {
  try {
    const brands = await query(
      `SELECT id, name, slug, image_url, sort_order
       FROM brands WHERE is_active = 1 ORDER BY sort_order ASC, name ASC`
    );
    const models = await query(
      `SELECT id, brand_id, name, slug, image_url, sort_order
       FROM device_models WHERE is_active = 1 ORDER BY sort_order ASC, name ASC`
    );

    const byBrand = {};
    for (const m of models) {
      if (!byBrand[m.brand_id]) byBrand[m.brand_id] = [];
      byBrand[m.brand_id].push({
        id: m.id,
        name: m.name,
        slug: m.slug,
        image_url: m.image_url,
      });
    }

    const data = brands.map((b) => ({
      id: b.id,
      name: b.name,
      slug: b.slug,
      image_url: b.image_url,
      models: byBrand[b.id] || [],
    }));

    res.json({ success: true, data });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
});

export default router;
