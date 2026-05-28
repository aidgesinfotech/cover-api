import { Router } from 'express';
import { query } from '../config/db.js';
import { requireAdmin } from '../middleware/auth.js';

const router = Router();

router.get('/admin', requireAdmin, async (req, res) => {
  try {
    const rows = await query(
      `SELECT c.id, c.first_name, c.last_name, c.email, c.phone, c.is_active, c.created_at,
        (SELECT COUNT(*) FROM orders o WHERE o.customer_id = c.id) AS orders_count
       FROM customers c
       ORDER BY c.created_at DESC
       LIMIT 1000`,
    );
    res.json({ success: true, data: rows });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
});

router.get('/admin/:id', requireAdmin, async (req, res) => {
  try {
    const id = Number(req.params.id);
    if (!id) return res.status(400).json({ success: false, message: 'Invalid customer id' });

    const rows = await query(
      `SELECT id, first_name, last_name, email, phone, is_active, created_at, updated_at
       FROM customers WHERE id = ? LIMIT 1`,
      [id],
    );
    const customer = rows[0];
    if (!customer) return res.status(404).json({ success: false, message: 'Customer not found' });

    const orders = await query(
      `SELECT id, order_number, first_name, last_name, phone, city, state,
        coupon_code, discount, subtotal, shipping, total, status, source, created_at
       FROM orders
       WHERE customer_id = ?
       ORDER BY created_at DESC
       LIMIT 200`,
      [id],
    );

    res.json({ success: true, data: { customer, orders } });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
});

export default router;

