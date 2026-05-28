import { Router } from 'express';
import { query } from '../config/db.js';
import { requireAdmin } from '../middleware/auth.js';

const router = Router();

router.get('/', requireAdmin, async (_req, res) => {
  try {
    const [covers] = await query('SELECT COUNT(*) AS total FROM covers');
    const [active] = await query('SELECT COUNT(*) AS total FROM covers WHERE is_active = 1');
    const [featured] = await query('SELECT COUNT(*) AS total FROM covers WHERE is_featured = 1');
    const [categories] = await query('SELECT COUNT(*) AS total FROM categories WHERE is_active = 1');
    const [lowStock] = await query('SELECT COUNT(*) AS total FROM covers WHERE stock < 10');
    let newLeads = { total: 0 };
    try {
      [newLeads] = await query(
        "SELECT COUNT(*) AS total FROM contact_leads WHERE status = 'new'",
      );
    } catch {
      /* table may not exist yet on first boot */
    }

    res.json({
      success: true,
      data: {
        totalCovers: covers.total,
        activeCovers: active.total,
        featuredCovers: featured.total,
        categories: categories.total,
        lowStock: lowStock.total,
        newContactLeads: newLeads.total,
      },
    });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
});

export default router;
