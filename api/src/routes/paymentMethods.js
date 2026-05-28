import { Router } from 'express';
import { query } from '../config/db.js';
import { requireAdmin } from '../middleware/auth.js';

const router = Router();

const DEFAULT_METHODS = [
  { key: 'cod', label: 'Cash on Delivery', enabled: 1, sort_order: 1 },
  { key: 'razorpay', label: 'Razorpay', enabled: 0, sort_order: 2 },
];

async function ensureDefaults() {
  for (const m of DEFAULT_METHODS) {
    await query(
      `INSERT IGNORE INTO payment_methods (method_key, label, enabled, sort_order)
       VALUES (?, ?, ?, ?)`,
      [m.key, m.label, m.enabled, m.sort_order],
    );
  }
}

router.get('/', async (_req, res) => {
  try {
    await ensureDefaults();
    const rows = await query(
      `SELECT id, method_key, label, enabled, sort_order, created_at, updated_at
       FROM payment_methods
       WHERE enabled = 1
       ORDER BY sort_order ASC, id ASC`,
    );
    res.json({ success: true, data: rows });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
});

router.get('/admin', requireAdmin, async (_req, res) => {
  try {
    await ensureDefaults();
    const rows = await query(
      `SELECT id, method_key, label, config_json, enabled, sort_order, created_at, updated_at
       FROM payment_methods
       ORDER BY sort_order ASC, id ASC`,
    );
    const mapped = rows.map((r) => {
      let cfg = null;
      if (r.config_json) {
        try {
          cfg = JSON.parse(r.config_json);
        } catch {
          cfg = null;
        }
      }
      return { ...r, config: cfg, config_json: undefined };
    });
    res.json({ success: true, data: mapped });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
});

router.put('/admin/:id', requireAdmin, async (req, res) => {
  try {
    const id = Number(req.params.id);
    if (!id) return res.status(400).json({ success: false, message: 'Invalid id' });
    const enabled = req.body?.enabled ? 1 : 0;
    const label = req.body?.label != null ? String(req.body.label || '').trim() : null;
    const sortOrder = req.body?.sort_order != null ? Number(req.body.sort_order) : null;
    const config =
      req.body?.config != null && typeof req.body.config === 'object'
        ? JSON.stringify(req.body.config)
        : null;

    const fields = [];
    const args = [];
    fields.push('enabled = ?');
    args.push(enabled);
    if (label !== null) {
      fields.push('label = ?');
      args.push(label);
    }
    if (Number.isFinite(sortOrder)) {
      fields.push('sort_order = ?');
      args.push(sortOrder);
    }
    if (config !== null) {
      fields.push('config_json = ?');
      args.push(config);
    }
    args.push(id);

    await query(`UPDATE payment_methods SET ${fields.join(', ')} WHERE id = ?`, args);
    res.json({ success: true });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
});

export default router;

