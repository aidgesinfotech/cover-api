import { Router } from 'express';
import { query } from '../config/db.js';
import { requireAdmin } from '../middleware/auth.js';

const router = Router();

const DEFAULT_TAGS = [
  'Free delivery on orders above ₹499',
  'Premium printed mobile covers',
  'New designs every week',
  'Samsung · Apple · OnePlus · Vivo',
];

function parseRow(row) {
  if (!row) return null;
  let marquee_tags = row.marquee_tags;
  if (typeof marquee_tags === 'string') {
    try {
      marquee_tags = JSON.parse(marquee_tags);
    } catch {
      marquee_tags = DEFAULT_TAGS;
    }
  }
  if (!Array.isArray(marquee_tags)) marquee_tags = DEFAULT_TAGS;
  return { ...row, marquee_tags };
}

async function ensureSettingsRow() {
  const rows = await query('SELECT * FROM general_settings WHERE id = 1 LIMIT 1');
  if (rows[0]) return rows[0];

    await query(
    `INSERT INTO general_settings (id, store_name, email, mobile, tagline, footer_text, primary_color, marquee_tags)
     VALUES (1, 'COVER', 'support@cover.com', '+91 9876543210', 'Premium printed mobile covers',
     'Premium printed mobile covers for every phone.', '#111111', ?)`,
    [JSON.stringify(DEFAULT_TAGS)]
  );
  const created = await query('SELECT * FROM general_settings WHERE id = 1 LIMIT 1');
  return created[0];
}

router.get('/', async (_req, res) => {
  try {
    const row = await ensureSettingsRow();
    res.json({ success: true, data: parseRow(row) });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
});

router.put('/', requireAdmin, async (req, res) => {
  try {
    await ensureSettingsRow();
    const {
      store_name,
      logo_url,
      email,
      mobile,
      address,
      tagline,
      footer_text,
      primary_color,
      marquee_tags,
    } = req.body;

    const tagsJson = marquee_tags != null ? JSON.stringify(marquee_tags) : null;

    await query(
      `UPDATE general_settings SET
        store_name = COALESCE(?, store_name),
        logo_url = ?,
        email = COALESCE(?, email),
        mobile = COALESCE(?, mobile),
        address = COALESCE(?, address),
        tagline = COALESCE(?, tagline),
        footer_text = COALESCE(?, footer_text),
        primary_color = COALESCE(?, primary_color),
        marquee_tags = COALESCE(?, marquee_tags)
       WHERE id = 1`,
      [
        store_name,
        logo_url ?? null,
        email,
        mobile,
        address,
        tagline,
        footer_text,
        primary_color,
        tagsJson,
      ]
    );

    const rows = await query('SELECT * FROM general_settings WHERE id = 1 LIMIT 1');
    res.json({ success: true, data: parseRow(rows[0]) });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
});

export default router;
