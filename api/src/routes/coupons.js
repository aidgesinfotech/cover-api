import { Router } from 'express';
import pool, { query } from '../config/db.js';
import { requireAdmin } from '../middleware/auth.js';

const router = Router();

function nowSql() {
  return new Date();
}

function normalizeCode(code) {
  return String(code || '').trim().toUpperCase().replace(/\s+/g, '');
}

function parseMoney(v) {
  const n = Number(v);
  return Number.isFinite(n) ? Math.max(0, n) : 0;
}

function parseOptionalMoney(v) {
  if (v == null || v === '') return null;
  const n = Number(v);
  return Number.isFinite(n) ? Math.max(0, n) : null;
}

function parseOptionalInt(v) {
  if (v == null || v === '') return null;
  const n = Number(v);
  return Number.isFinite(n) ? Math.max(0, Math.floor(n)) : null;
}

function parseOptionalDate(v) {
  if (!v) return null;
  const d = new Date(v);
  return Number.isFinite(d.getTime()) ? d : null;
}

function computeDiscount({ type, value, min_subtotal, max_discount, subtotal }) {
  if (subtotal < Number(min_subtotal || 0)) return 0;
  let d = 0;
  if (type === 'flat') d = parseMoney(value);
  else d = (Number(subtotal) * Number(value)) / 100;
  if (max_discount != null) d = Math.min(d, Number(max_discount));
  d = Math.min(d, Number(subtotal));
  return Math.max(0, Number(d.toFixed(2)));
}

export async function validateCoupon({ code, subtotal, conn = null, lockRow = false }) {
  const clean = normalizeCode(code);
  if (!clean) return { ok: false, message: 'Enter coupon code' };

  const sql = `SELECT id, code, type, value, min_subtotal, max_discount, starts_at, ends_at, usage_limit, used_count, is_active
               FROM coupons WHERE code = ? LIMIT 1${lockRow ? ' FOR UPDATE' : ''}`;
  const rows = conn
    ? (await conn.execute(sql, [clean]))[0]
    : await query(sql, [clean]);

  const c = rows?.[0];
  if (!c) return { ok: false, message: 'Invalid coupon code' };
  if (Number(c.is_active) !== 1) return { ok: false, message: 'Coupon is not active' };

  const now = nowSql();
  if (c.starts_at && new Date(c.starts_at) > now) return { ok: false, message: 'Coupon is not started yet' };
  if (c.ends_at && new Date(c.ends_at) < now) return { ok: false, message: 'Coupon has expired' };

  if (c.usage_limit != null && Number(c.used_count) >= Number(c.usage_limit)) {
    return { ok: false, message: 'Coupon usage limit reached' };
  }

  const discount = computeDiscount({
    type: c.type,
    value: c.value,
    min_subtotal: c.min_subtotal,
    max_discount: c.max_discount,
    subtotal,
  });

  if (discount <= 0) {
    if (Number(subtotal) < Number(c.min_subtotal || 0)) {
      return { ok: false, message: `Minimum cart ₹${Number(c.min_subtotal).toFixed(0)} required` };
    }
    return { ok: false, message: 'Coupon not applicable' };
  }

  return {
    ok: true,
    coupon: {
      id: c.id,
      code: c.code,
      type: c.type,
      value: Number(c.value),
      min_subtotal: Number(c.min_subtotal),
      max_discount: c.max_discount == null ? null : Number(c.max_discount),
    },
    discount,
  };
}

// Public validate (for checkout UI)
router.get('/validate', async (req, res) => {
  try {
    const code = req.query.code;
    const subtotal = parseMoney(req.query.subtotal);
    const out = await validateCoupon({ code, subtotal });
    if (!out.ok) return res.status(400).json({ success: false, message: out.message });
    res.json({ success: true, data: out });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
});

// Admin list
router.get('/admin', requireAdmin, async (_req, res) => {
  try {
    const rows = await query(
      `SELECT id, code, type, value, min_subtotal, max_discount, starts_at, ends_at, usage_limit, used_count, is_active, created_at
       FROM coupons ORDER BY created_at DESC LIMIT 500`,
    );
    res.json({ success: true, data: rows });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
});

// Admin create
router.post('/admin', requireAdmin, async (req, res) => {
  try {
    const body = req.body || {};
    const code = normalizeCode(body.code);
    const type = body.type === 'flat' ? 'flat' : 'percent';
    const value = parseMoney(body.value);
    const minSubtotal = parseMoney(body.min_subtotal);
    const maxDiscount = type === 'percent' ? parseOptionalMoney(body.max_discount) : null;
    const startsAt = parseOptionalDate(body.starts_at);
    const endsAt = parseOptionalDate(body.ends_at);
    const usageLimit = parseOptionalInt(body.usage_limit);
    const isActive = body.is_active === 0 || body.is_active === false ? 0 : 1;

    if (!code) return res.status(400).json({ success: false, message: 'Coupon code is required' });
    if (type === 'percent' && (value <= 0 || value > 90)) {
      return res.status(400).json({ success: false, message: 'Percent must be between 1 and 90' });
    }
    if (type === 'flat' && value <= 0) {
      return res.status(400).json({ success: false, message: 'Flat amount must be greater than 0' });
    }
    if (endsAt && startsAt && endsAt < startsAt) {
      return res.status(400).json({ success: false, message: 'End date must be after start date' });
    }

    const result = await query(
      `INSERT INTO coupons (
        code, type, value, min_subtotal, max_discount, starts_at, ends_at, usage_limit, is_active
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [code, type, value, minSubtotal, maxDiscount, startsAt, endsAt, usageLimit, isActive],
    );
    res.status(201).json({ success: true, message: 'Coupon created', data: { id: result.insertId } });
  } catch (err) {
    if (err.code === 'ER_DUP_ENTRY') {
      return res.status(409).json({ success: false, message: 'Coupon code already exists' });
    }
    res.status(500).json({ success: false, message: err.message });
  }
});

// Admin update
router.put('/admin/:id', requireAdmin, async (req, res) => {
  try {
    const id = Number(req.params.id);
    if (!id) return res.status(400).json({ success: false, message: 'Invalid coupon id' });
    const body = req.body || {};

    const code = normalizeCode(body.code);
    const type = body.type === 'flat' ? 'flat' : 'percent';
    const value = parseMoney(body.value);
    const minSubtotal = parseMoney(body.min_subtotal);
    const maxDiscount = type === 'percent' ? parseOptionalMoney(body.max_discount) : null;
    const startsAt = parseOptionalDate(body.starts_at);
    const endsAt = parseOptionalDate(body.ends_at);
    const usageLimit = parseOptionalInt(body.usage_limit);
    const isActive = body.is_active === 0 || body.is_active === false ? 0 : 1;

    if (!code) return res.status(400).json({ success: false, message: 'Coupon code is required' });
    if (type === 'percent' && (value <= 0 || value > 90)) {
      return res.status(400).json({ success: false, message: 'Percent must be between 1 and 90' });
    }
    if (type === 'flat' && value <= 0) {
      return res.status(400).json({ success: false, message: 'Flat amount must be greater than 0' });
    }
    if (endsAt && startsAt && endsAt < startsAt) {
      return res.status(400).json({ success: false, message: 'End date must be after start date' });
    }

    await query(
      `UPDATE coupons SET code = ?, type = ?, value = ?, min_subtotal = ?, max_discount = ?, starts_at = ?, ends_at = ?, usage_limit = ?, is_active = ?
       WHERE id = ?`,
      [code, type, value, minSubtotal, maxDiscount, startsAt, endsAt, usageLimit, isActive, id],
    );

    res.json({ success: true, message: 'Coupon updated' });
  } catch (err) {
    if (err.code === 'ER_DUP_ENTRY') {
      return res.status(409).json({ success: false, message: 'Coupon code already exists' });
    }
    res.status(500).json({ success: false, message: err.message });
  }
});

// Admin delete
router.delete('/admin/:id', requireAdmin, async (req, res) => {
  try {
    const id = Number(req.params.id);
    if (!id) return res.status(400).json({ success: false, message: 'Invalid coupon id' });
    await query(`DELETE FROM coupons WHERE id = ?`, [id]);
    res.json({ success: true, message: 'Coupon deleted' });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
});

export default router;

