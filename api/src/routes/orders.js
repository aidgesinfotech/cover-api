import { Router } from 'express';
import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import pool, { query } from '../config/db.js';
import { readCustomer, requireAdmin } from '../middleware/auth.js';
import { validateCoupon } from './coupons.js';

const router = Router();

function makeOrderNumber(id) {
  const y = new Date().getFullYear();
  return `COVER-${y}-${String(id).padStart(6, '0')}`;
}

function normalizeItems(items) {
  if (!Array.isArray(items) || items.length < 1) return [];
  return items
    .map((it) => ({
      product_id: it.product_id ? Number(it.product_id) : null,
      product_title: String(it.product_title || '').trim(),
      product_slug: it.product_slug ? String(it.product_slug).trim() : null,
      variant_label: it.variant_label ? String(it.variant_label).trim() : null,
      selected_device_model_id: it.selected_device_model_id ? Number(it.selected_device_model_id) : null,
      qty: Math.max(1, Number(it.qty) || 1),
      unit_price: Number(it.unit_price) || 0,
    }))
    .filter((it) => it.product_title && it.qty > 0);
}

function normPhone(value) {
  return String(value || '').trim().replace(/\s+/g, '');
}

function phoneDigits(value) {
  const d = String(value || '').replace(/[^\d]/g, '');
  return d;
}

async function ensureCustomerForCheckout({ reqCustomer, customer }) {
  if (reqCustomer?.id) {
    const rows = await query(
      `SELECT id, first_name, last_name, email, phone
       FROM customers WHERE id = ? LIMIT 1`,
      [reqCustomer.id],
    );
    if (rows[0]) return rows[0];
  }

  const ph = normPhone(customer?.phone);
  const digits = phoneDigits(ph);
  const rows = await query(
    `SELECT id, first_name, last_name, email, phone
     FROM customers WHERE phone = ? LIMIT 1`,
    [ph],
  );
  if (rows[0]) return rows[0];

  const email = `guest-${digits || Date.now()}@cover.local`;
  const passwordPlain = digits || ph || '12345678';
  const hash = await bcrypt.hash(passwordPlain, 10);
  const ins = await query(
    `INSERT INTO customers (first_name, last_name, email, phone, password_hash)
     VALUES (?, ?, ?, ?, ?)`,
    [customer.first_name, customer.last_name, email, ph, hash],
  );
  return {
    id: ins.insertId,
    first_name: customer.first_name,
    last_name: customer.last_name,
    email,
    phone: ph,
  };
}

function signCustomerToken(customerRow) {
  return jwt.sign(
    {
      id: customerRow.id,
      email: customerRow.email,
      first_name: customerRow.first_name,
      last_name: customerRow.last_name,
      role: 'customer',
    },
    process.env.JWT_KEY,
    { expiresIn: process.env.JWT_EXPIRES || '30d' },
  );
}

async function createOrder({ customerId = null, customer, items, source = 'cart', couponCode = null, pmType = 'cod' }) {
  const conn = await pool.getConnection();
  try {
    await conn.beginTransaction();

    const subtotal = items.reduce((s, it) => s + Number(it.unit_price) * Number(it.qty), 0);
    let coupon_code = null;
    let discount = 0;
    if (couponCode) {
      const res = await validateCoupon({ code: couponCode, subtotal, conn, lockRow: true });
      if (!res.ok) {
        throw new Error(res.message || 'Invalid coupon');
      }
      coupon_code = res.coupon.code;
      discount = res.discount;
      await conn.execute(`UPDATE coupons SET used_count = used_count + 1 WHERE id = ?`, [res.coupon.id]);
    }
    const shipping = 0;
    const total = Math.max(0, subtotal - discount) + shipping;

    const [orderRes] = await conn.execute(
      `INSERT INTO orders (
        customer_id,
        first_name, last_name, phone, phone_dial_code, phone_country,
        address, landmark, pincode, state, city,
        coupon_code, pm_type, discount, subtotal, shipping, total, status, source
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'new', ?)`,
      [
        customerId,
        customer.first_name,
        customer.last_name,
        customer.phone,
        customer.phone_dial_code || '+91',
        customer.phone_country || 'in',
        customer.address,
        customer.landmark || null,
        customer.pincode,
        customer.state,
        customer.city,
        coupon_code,
        pmType,
        discount,
        subtotal,
        shipping,
        total,
        source,
      ],
    );

    const orderId = orderRes.insertId;
    const orderNumber = makeOrderNumber(orderId);
    await conn.execute(`UPDATE orders SET order_number = ? WHERE id = ?`, [orderNumber, orderId]);

    for (const it of items) {
      const lineTotal = Number(it.unit_price) * Number(it.qty);
      await conn.execute(
        `INSERT INTO order_items (
          order_id, product_id, product_title, product_slug, variant_label, selected_device_model_id,
          qty, unit_price, line_total
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        [
          orderId,
          it.product_id,
          it.product_title,
          it.product_slug,
          it.variant_label,
          it.selected_device_model_id,
          it.qty,
          it.unit_price,
          lineTotal,
        ],
      );
    }

    await conn.commit();
    return { id: orderId, order_number: orderNumber, subtotal, shipping, total };
  } catch (err) {
    await conn.rollback();
    throw err;
  } finally {
    conn.release();
  }
}

router.post('/', readCustomer, async (req, res) => {
  try {
    const body = req.body || {};
    const items = normalizeItems(body.items);
    if (!items.length) return res.status(400).json({ success: false, message: 'No items in order' });

    const customer = {
      first_name: String(body.first_name || '').trim(),
      last_name: String(body.last_name || '').trim(),
      phone: normPhone(body.phone),
      phone_dial_code: body.phone_dial_code || '+91',
      phone_country: body.phone_country || 'in',
      address: String(body.address || '').trim(),
      landmark: String(body.landmark || '').trim() || null,
      pincode: String(body.pincode || '').trim(),
      state: String(body.state || '').trim(),
      city: String(body.city || '').trim(),
    };

    if (!customer.first_name) return res.status(400).json({ success: false, message: 'First name is required' });
    if (!customer.last_name) return res.status(400).json({ success: false, message: 'Last name is required' });
    if (!customer.phone || customer.phone.length < 8) {
      return res.status(400).json({ success: false, message: 'Valid phone number is required' });
    }
    if (!customer.address) return res.status(400).json({ success: false, message: 'Address is required' });
    if (!/^\d{6}$/.test(customer.pincode)) {
      return res.status(400).json({ success: false, message: 'Enter a valid 6-digit pincode' });
    }
    if (!customer.state) return res.status(400).json({ success: false, message: 'Select your state' });
    if (!customer.city) return res.status(400).json({ success: false, message: 'City is required' });

    const pm_type = String(body.pm_type || 'cod').trim().toLowerCase();
    const enabled = await query(
      `SELECT method_key FROM payment_methods WHERE enabled = 1 ORDER BY sort_order ASC`,
    );
    const enabledKeys = new Set(enabled.map((r) => String(r.method_key)));
    if (enabledKeys.size && !enabledKeys.has(pm_type)) {
      return res.status(400).json({ success: false, message: 'Selected payment method is not available' });
    }

    const customerRow = await ensureCustomerForCheckout({ reqCustomer: req.customer, customer });
    const created = await createOrder({
      customerId: customerRow?.id || null,
      customer,
      items,
      source: body.source === 'quick' ? 'quick' : 'cart',
      couponCode: body.coupon_code || null,
      pmType: pm_type,
    });
    const token = signCustomerToken(customerRow);
    res.status(201).json({
      success: true,
      message: 'Order placed successfully! We will call you shortly to confirm.',
      data: created,
      auth: {
        token,
        customer: customerRow,
      },
    });
  } catch (err) {
    if (err.code === 'ER_NO_SUCH_TABLE') {
      return res.status(503).json({
        success: false,
        message: 'Orders not ready yet. Restart API to run migrations.',
      });
    }
    res.status(500).json({ success: false, message: err.message });
  }
});

router.post('/quick', async (req, res) => {
  try {
    const {
      first_name,
      last_name,
      phone,
      phone_dial_code,
      phone_country,
      address,
      landmark,
      pincode,
      state,
      city,
      product_id,
      product_title,
      product_slug,
      variant_label,
      qty = 1,
      unit_price,
      total,
    } = req.body;

    const fn = String(first_name || '').trim();
    const ln = String(last_name || '').trim();
    const ph = String(phone || '').trim();
    const addr = String(address || '').trim();
    const pin = String(pincode || '').trim();
    const st = String(state || '').trim();
    const ct = String(city || '').trim();

    if (!fn) return res.status(400).json({ success: false, message: 'First name is required' });
    if (!ln) return res.status(400).json({ success: false, message: 'Last name is required' });
    if (!ph || ph.length < 8) {
      return res.status(400).json({ success: false, message: 'Valid phone number is required' });
    }
    if (!addr) return res.status(400).json({ success: false, message: 'Address is required' });
    if (!/^\d{6}$/.test(pin)) {
      return res.status(400).json({ success: false, message: 'Enter a valid 6-digit pincode' });
    }
    if (!st) return res.status(400).json({ success: false, message: 'Select your state' });
    if (!ct) return res.status(400).json({ success: false, message: 'City is required' });
    if (!product_title) {
      return res.status(400).json({ success: false, message: 'Product information missing' });
    }

    const result = await query(
      `INSERT INTO quick_orders (
        first_name, last_name, phone, phone_dial_code, phone_country,
        address, landmark, pincode, state, city,
        product_id, product_title, product_slug, variant_label,
        qty, unit_price, total, status
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'new')`,
      [
        fn,
        ln,
        ph,
        phone_dial_code || '+91',
        phone_country || 'in',
        addr,
        String(landmark || '').trim() || null,
        pin,
        st,
        ct,
        product_id ? Number(product_id) : null,
        product_title,
        product_slug || null,
        variant_label || null,
        Math.max(1, Number(qty) || 1),
        Number(unit_price) || 0,
        Number(total) || 0,
      ],
    );

    res.status(201).json({
      success: true,
      message: 'Order placed successfully! We will call you shortly to confirm.',
      data: { id: result.insertId },
    });
  } catch (err) {
    if (err.code === 'ER_NO_SUCH_TABLE') {
      return res.status(503).json({
        success: false,
        message: 'Orders not ready yet. Restart API to run migrations.',
      });
    }
    res.status(500).json({ success: false, message: err.message });
  }
});

router.get('/track', async (req, res) => {
  try {
    const phone = String(req.query.phone || '').trim();
    const pincode = String(req.query.pincode || '').trim();
    const orderNumber = String(req.query.order_number || '').trim();

    if (!phone || phone.length < 8) {
      return res.status(400).json({ success: false, message: 'Valid phone number is required' });
    }

    // Require either (phone + pincode) or (phone + order_number)
    const hasPin = /^\d{6}$/.test(pincode);
    const hasOrderNumber = Boolean(orderNumber);
    if (!hasPin && !hasOrderNumber) {
      return res.status(400).json({
        success: false,
        message: 'Enter 6-digit pincode or order number',
      });
    }

    const whereSql = hasOrderNumber ? `phone = ? AND order_number = ?` : `phone = ? AND pincode = ?`;
    const whereArgs = hasOrderNumber ? [phone, orderNumber] : [phone, pincode];

    const rows = await query(
      `SELECT id, order_number, first_name, last_name, phone, city, state,
        coupon_code, pm_type, discount, subtotal, shipping, total, status, source, created_at
       FROM orders
       WHERE ${whereSql}
       ORDER BY created_at DESC
       LIMIT 50`,
      whereArgs,
    );

    const ids = rows.map((r) => r.id);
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

    res.json({
      success: true,
      data: rows.map((o) => ({ ...o, items: byOrder.get(o.id) || [] })),
    });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
});

router.get('/admin', requireAdmin, async (req, res) => {
  try {
    const rows = await query(
      `SELECT id, order_number, first_name, last_name, phone, city, state,
        pm_type, subtotal, shipping, total, status, source, created_at
       FROM orders
       ORDER BY created_at DESC
       LIMIT 500`,
    );

    const ids = rows.map((r) => r.id);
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

    res.json({
      success: true,
      data: rows.map((o) => ({ ...o, items: byOrder.get(o.id) || [] })),
    });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
});

router.get('/admin/:id', requireAdmin, async (req, res) => {
  try {
    const id = Number(req.params.id);
    if (!id) return res.status(400).json({ success: false, message: 'Invalid order id' });

    const rows = await query(
      `SELECT id, order_number, customer_id,
        first_name, last_name, phone, phone_dial_code, phone_country,
        address, landmark, pincode, state, city,
        coupon_code, pm_type, discount, subtotal, shipping, total, status, source, notes,
        created_at, updated_at
       FROM orders
       WHERE id = ?
       LIMIT 1`,
      [id],
    );
    const order = rows[0];
    if (!order) return res.status(404).json({ success: false, message: 'Order not found' });

    const items = await query(
      `SELECT id, order_id, product_id, product_title, product_slug, variant_label, selected_device_model_id,
        qty, unit_price, line_total, created_at
       FROM order_items
       WHERE order_id = ?
       ORDER BY id ASC`,
      [id],
    );

    res.json({ success: true, data: { ...order, items } });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
});

router.patch('/admin/:id', requireAdmin, async (req, res) => {
  try {
    const id = Number(req.params.id);
    if (!id) return res.status(400).json({ success: false, message: 'Invalid order id' });
    const { status } = req.body || {};
    const allowed = new Set(['new', 'confirmed', 'shipped', 'cancelled']);
    if (!allowed.has(status)) return res.status(400).json({ success: false, message: 'Invalid status' });

    await query(`UPDATE orders SET status = ? WHERE id = ?`, [status, id]);
    res.json({ success: true, message: 'Order updated' });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
});

export default router;
