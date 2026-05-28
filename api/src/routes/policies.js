import { Router } from 'express';
import sanitizeHtml from 'sanitize-html';
import { query } from '../config/db.js';
import { requireAdmin } from '../middleware/auth.js';

const router = Router();

const ALLOWED_SLUGS = new Set([
  'privacy-policy',
  'terms-and-conditions',
  'cancellation-policy',
  'return-refund-policy',
  'payment-policy',
]);

const SANITIZE_OPTIONS = {
  allowedTags: sanitizeHtml.defaults.allowedTags.concat(['img', 'h1', 'h2']),
  allowedAttributes: {
    ...sanitizeHtml.defaults.allowedAttributes,
    img: ['src', 'alt', 'title', 'width', 'height'],
    a: ['href', 'name', 'target', 'rel'],
  },
  allowedSchemes: ['http', 'https', 'mailto', 'tel'],
};

function parseRow(row) {
  if (!row) return null;
  return {
    id: row.id,
    slug: row.slug,
    title: row.title,
    content_html: row.content_html || '',
    sort_order: row.sort_order,
    updated_at: row.updated_at,
  };
}

function cleanHtml(html) {
  return sanitizeHtml(html || '', SANITIZE_OPTIONS);
}

router.get('/manage', requireAdmin, async (_req, res) => {
  try {
    const rows = await query(
      'SELECT id, slug, title, content_html, sort_order, updated_at FROM policies ORDER BY sort_order ASC, id ASC'
    );
    res.json({ success: true, data: rows.map(parseRow) });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
});

router.get('/', async (_req, res) => {
  try {
    const rows = await query(
      'SELECT slug, title, sort_order, updated_at FROM policies ORDER BY sort_order ASC, id ASC'
    );
    res.json({ success: true, data: rows });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
});

router.get('/:slug', async (req, res) => {
  try {
    const { slug } = req.params;
    if (!ALLOWED_SLUGS.has(slug)) {
      return res.status(404).json({ success: false, message: 'Policy not found' });
    }
    const rows = await query(
      'SELECT id, slug, title, content_html, sort_order, updated_at FROM policies WHERE slug = ? LIMIT 1',
      [slug]
    );
    if (!rows.length) {
      return res.status(404).json({ success: false, message: 'Policy not found' });
    }
    res.json({ success: true, data: parseRow(rows[0]) });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
});

router.put('/:slug', requireAdmin, async (req, res) => {
  try {
    const { slug } = req.params;
    if (!ALLOWED_SLUGS.has(slug)) {
      return res.status(400).json({ success: false, message: 'Invalid policy slug' });
    }

    const title = String(req.body.title || '').trim();
    const content_html = cleanHtml(req.body.content_html);
    const sort_order = Number(req.body.sort_order) || 0;

    if (!title) {
      return res.status(400).json({ success: false, message: 'Title is required' });
    }

    const existing = await query('SELECT id FROM policies WHERE slug = ? LIMIT 1', [slug]);

    if (existing.length) {
      await query(
        'UPDATE policies SET title = ?, content_html = ?, sort_order = ? WHERE slug = ?',
        [title, content_html, sort_order, slug]
      );
    } else {
      await query(
        'INSERT INTO policies (slug, title, content_html, sort_order) VALUES (?, ?, ?, ?)',
        [slug, title, content_html, sort_order]
      );
    }

    const rows = await query(
      'SELECT id, slug, title, content_html, sort_order, updated_at FROM policies WHERE slug = ? LIMIT 1',
      [slug]
    );
    res.json({ success: true, data: parseRow(rows[0]), message: 'Policy saved' });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
});

export default router;
