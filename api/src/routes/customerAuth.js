import { Router } from 'express';
import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import { query } from '../config/db.js';
import { requireCustomer } from '../middleware/auth.js';

const router = Router();

function normEmail(s) {
  return String(s || '').trim().toLowerCase();
}

function normPhone(s) {
  return String(s || '').trim().replace(/\s+/g, '');
}

router.post('/register', async (req, res) => {
  try {
    const first_name = String(req.body?.first_name || '').trim();
    const last_name = String(req.body?.last_name || '').trim();
    const email = normEmail(req.body?.email);
    const phone = normPhone(req.body?.phone);
    const password = String(req.body?.password || '');

    if (!first_name) return res.status(400).json({ success: false, message: 'First name is required' });
    if (!last_name) return res.status(400).json({ success: false, message: 'Last name is required' });
    if (!email || !email.includes('@')) return res.status(400).json({ success: false, message: 'Valid email is required' });
    if (!phone || phone.length < 8) return res.status(400).json({ success: false, message: 'Valid phone is required' });
    if (!password || password.length < 6) {
      return res.status(400).json({ success: false, message: 'Password must be at least 6 characters' });
    }

    const existing = await query(
      `SELECT id FROM customers WHERE email = ? OR phone = ? LIMIT 1`,
      [email, phone],
    );
    if (existing.length) {
      return res.status(409).json({ success: false, message: 'Account already exists. Please login.' });
    }

    const hash = await bcrypt.hash(password, 10);
    const ins = await query(
      `INSERT INTO customers (first_name, last_name, email, phone, password_hash) VALUES (?, ?, ?, ?, ?)`,
      [first_name, last_name, email, phone, hash],
    );

    const customer = { id: ins.insertId, first_name, last_name, email, phone };
    const token = jwt.sign(
      { id: customer.id, email: customer.email, first_name, last_name, role: 'customer' },
      process.env.JWT_KEY,
      { expiresIn: process.env.JWT_EXPIRES || '30d' },
    );

    res.status(201).json({ success: true, token, customer });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
});

router.post('/login', async (req, res) => {
  try {
    const email = normEmail(req.body?.email);
    const password = String(req.body?.password || '');
    if (!email || !password) {
      return res.status(400).json({ success: false, message: 'Email and password required' });
    }

    const rows = await query(`SELECT * FROM customers WHERE email = ? LIMIT 1`, [email]);
    const customer = rows[0];
    if (!customer) return res.status(401).json({ success: false, message: 'Invalid credentials' });

    const ok = await bcrypt.compare(password, customer.password_hash);
    if (!ok) return res.status(401).json({ success: false, message: 'Invalid credentials' });

    const token = jwt.sign(
      { id: customer.id, email: customer.email, first_name: customer.first_name, last_name: customer.last_name, role: 'customer' },
      process.env.JWT_KEY,
      { expiresIn: process.env.JWT_EXPIRES || '30d' },
    );

    res.json({
      success: true,
      token,
      customer: {
        id: customer.id,
        first_name: customer.first_name,
        last_name: customer.last_name,
        email: customer.email,
        phone: customer.phone,
      },
    });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
});

router.get('/me', requireCustomer, async (req, res) => {
  try {
    const rows = await query(
      `SELECT id, first_name, last_name, email, phone, created_at
       FROM customers WHERE id = ? LIMIT 1`,
      [req.customer.id],
    );
    const customer = rows[0];
    if (!customer) return res.status(404).json({ success: false, message: 'Customer not found' });
    res.json({ success: true, customer });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
});

router.put('/profile', requireCustomer, async (req, res) => {
  try {
    const id = Number(req.customer.id);
    const first_name = String(req.body?.first_name || '').trim();
    const last_name = String(req.body?.last_name || '').trim();
    const email = normEmail(req.body?.email);

    if (!first_name) return res.status(400).json({ success: false, message: 'First name is required' });
    if (!last_name) return res.status(400).json({ success: false, message: 'Last name is required' });
    if (!email || !email.includes('@')) return res.status(400).json({ success: false, message: 'Valid email is required' });

    const existing = await query(`SELECT id FROM customers WHERE email = ? AND id <> ? LIMIT 1`, [email, id]);
    if (existing.length) return res.status(409).json({ success: false, message: 'Email is already in use' });

    await query(
      `UPDATE customers
       SET first_name = ?, last_name = ?, email = ?
       WHERE id = ?`,
      [first_name, last_name, email, id],
    );

    const rows = await query(
      `SELECT id, first_name, last_name, email, phone, created_at
       FROM customers WHERE id = ? LIMIT 1`,
      [id],
    );
    res.json({ success: true, customer: rows[0] });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
});

router.get('/address', requireCustomer, async (req, res) => {
  try {
    const rows = await query(
      `SELECT address, landmark, pincode, state, city
       FROM customers WHERE id = ? LIMIT 1`,
      [req.customer.id],
    );
    res.json({ success: true, data: rows[0] || {} });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
});

router.put('/address', requireCustomer, async (req, res) => {
  try {
    const id = Number(req.customer.id);
    const address = String(req.body?.address || '').trim();
    const landmark = String(req.body?.landmark || '').trim() || null;
    const pincode = String(req.body?.pincode || '').trim();
    const state = String(req.body?.state || '').trim();
    const city = String(req.body?.city || '').trim();

    if (!address) return res.status(400).json({ success: false, message: 'Address is required' });
    if (!/^\d{6}$/.test(pincode)) return res.status(400).json({ success: false, message: 'Enter valid 6-digit pincode' });
    if (!state) return res.status(400).json({ success: false, message: 'State is required' });
    if (!city) return res.status(400).json({ success: false, message: 'City is required' });

    await query(
      `UPDATE customers
       SET address = ?, landmark = ?, pincode = ?, state = ?, city = ?
       WHERE id = ?`,
      [address, landmark, pincode, state, city, id],
    );

    const rows = await query(
      `SELECT address, landmark, pincode, state, city
       FROM customers WHERE id = ? LIMIT 1`,
      [id],
    );
    res.json({ success: true, data: rows[0] || {} });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
});

router.get('/overview', requireCustomer, async (req, res) => {
  try {
    const id = Number(req.customer.id);
    const stats = await query(
      `SELECT
        COUNT(*) AS total_orders,
        COALESCE(SUM(total), 0) AS total_spent,
        MAX(created_at) AS last_order_at
       FROM orders
       WHERE customer_id = ?`,
      [id],
    );
    const row = stats[0] || {};

    res.json({
      success: true,
      data: {
        total_orders: Number(row.total_orders || 0),
        total_spent: Number(row.total_spent || 0),
        last_order_at: row.last_order_at || null,
      },
    });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
});

router.get('/orders', requireCustomer, async (req, res) => {
  try {
    const id = Number(req.customer.id);
    const orders = await query(
      `SELECT id, order_number, first_name, last_name, phone, city, state,
        coupon_code, discount, subtotal, shipping, total, status, source, created_at
       FROM orders
       WHERE customer_id = ?
       ORDER BY created_at DESC
       LIMIT 100`,
      [id],
    );

    const ids = orders.map((o) => o.id);
    let items = [];
    if (ids.length) {
      items = await query(
        `SELECT order_id, product_title, product_slug, variant_label, qty, unit_price, line_total
         FROM order_items
         WHERE order_id IN (${ids.map(() => '?').join(',')})
         ORDER BY order_id DESC, id ASC`,
        ids,
      );
    }

    const byOrder = new Map();
    for (const it of items) {
      if (!byOrder.has(it.order_id)) byOrder.set(it.order_id, []);
      byOrder.get(it.order_id).push(it);
    }

    res.json({ success: true, data: orders.map((o) => ({ ...o, items: byOrder.get(o.id) || [] })) });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
});

export default router;

