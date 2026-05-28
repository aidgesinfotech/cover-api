import { Router } from 'express';
import { query } from '../config/db.js';
import { requireAdmin } from '../middleware/auth.js';
import { cleanHtml } from '../utils/sanitizeHtml.js';
import { DEFAULT_CONTACT_PAGE } from '../db/aboutSeeds.js';

const router = Router();

const LEAD_STATUSES = new Set(['new', 'read', 'replied', 'archived']);

function parseContactPage(row) {
  if (!row) return null;
  return {
    id: row.id,
    page_title: row.page_title || '',
    intro_html: row.intro_html || '',
    form_heading: row.form_heading || '',
    form_subtitle: row.form_subtitle || '',
    business_hours: row.business_hours || '',
    map_embed_url: row.map_embed_url || '',
    updated_at: row.updated_at,
  };
}

function parseLead(row) {
  if (!row) return null;
  return {
    id: row.id,
    name: row.name,
    email: row.email,
    phone: row.phone || '',
    subject: row.subject || '',
    message: row.message,
    status: row.status,
    admin_notes: row.admin_notes || '',
    created_at: row.created_at,
    updated_at: row.updated_at,
  };
}

async function ensureContactPageRow() {
  const rows = await query('SELECT * FROM contact_page WHERE id = 1 LIMIT 1');
  if (rows[0]) return rows[0];

  const d = DEFAULT_CONTACT_PAGE;
  await query(
    `INSERT INTO contact_page (id, page_title, intro_html, form_heading, form_subtitle, business_hours, map_embed_url)
     VALUES (1, ?, ?, ?, ?, ?, ?)`,
    [d.page_title, d.intro_html, d.form_heading, d.form_subtitle, d.business_hours, d.map_embed_url],
  );
  const created = await query('SELECT * FROM contact_page WHERE id = 1 LIMIT 1');
  return created[0];
}

router.get('/page', async (_req, res) => {
  try {
    const row = await ensureContactPageRow();
    res.json({ success: true, data: parseContactPage(row) });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
});

router.put('/page', requireAdmin, async (req, res) => {
  try {
    await ensureContactPageRow();

    const page_title = String(req.body.page_title || 'Contact Us').trim();
    const intro_html = cleanHtml(req.body.intro_html);
    const form_heading = String(req.body.form_heading || '').trim();
    const form_subtitle = String(req.body.form_subtitle || '').trim();
    const business_hours = String(req.body.business_hours || '').trim() || null;
    const map_embed_url = String(req.body.map_embed_url || '').trim() || null;

    await query(
      `UPDATE contact_page SET
        page_title = ?, intro_html = ?, form_heading = ?, form_subtitle = ?,
        business_hours = ?, map_embed_url = ?
      WHERE id = 1`,
      [page_title, intro_html, form_heading, form_subtitle, business_hours, map_embed_url],
    );

    const rows = await query('SELECT * FROM contact_page WHERE id = 1 LIMIT 1');
    res.json({ success: true, data: parseContactPage(rows[0]), message: 'Contact page saved' });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
});

router.post('/leads', async (req, res) => {
  try {
    const name = String(req.body.name || '').trim();
    const email = String(req.body.email || '').trim().toLowerCase();
    const phone = String(req.body.phone || '').trim() || null;
    const subject = String(req.body.subject || '').trim() || null;
    const message = String(req.body.message || '').trim();

    if (!name) {
      return res.status(400).json({ success: false, message: 'Name is required' });
    }
    if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      return res.status(400).json({ success: false, message: 'Valid email is required' });
    }
    if (!message || message.length < 10) {
      return res.status(400).json({ success: false, message: 'Message must be at least 10 characters' });
    }

    const result = await query(
      `INSERT INTO contact_leads (name, email, phone, subject, message, status)
       VALUES (?, ?, ?, ?, ?, 'new')`,
      [name, email, phone, subject, message],
    );

    const rows = await query('SELECT * FROM contact_leads WHERE id = ? LIMIT 1', [result.insertId]);
    res.status(201).json({
      success: true,
      message: 'Thank you! We received your message and will reply soon.',
      data: parseLead(rows[0]),
    });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
});

router.get('/leads', requireAdmin, async (req, res) => {
  try {
    const status = req.query.status ? String(req.query.status) : '';
    const page = Math.max(1, Number(req.query.page) || 1);
    const limit = Math.min(100, Math.max(1, Number(req.query.limit) || 25));
    const offset = (page - 1) * limit;

    let where = '';
    const params = [];
    if (status && LEAD_STATUSES.has(status)) {
      where = ' WHERE status = ?';
      params.push(status);
    }

    const countRows = await query(`SELECT COUNT(*) AS total FROM contact_leads${where}`, params);
    const rows = await query(
      `SELECT * FROM contact_leads${where} ORDER BY created_at DESC LIMIT ? OFFSET ?`,
      [...params, limit, offset],
    );

    const [newCount] = await query(
      "SELECT COUNT(*) AS total FROM contact_leads WHERE status = 'new'",
    );

    res.json({
      success: true,
      data: rows.map(parseLead),
      meta: {
        page,
        limit,
        total: countRows.total,
        newCount: newCount.total,
      },
    });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
});

router.get('/leads/:id', requireAdmin, async (req, res) => {
  try {
    const id = Number(req.params.id);
    const rows = await query('SELECT * FROM contact_leads WHERE id = ? LIMIT 1', [id]);
    if (!rows.length) {
      return res.status(404).json({ success: false, message: 'Lead not found' });
    }
    res.json({ success: true, data: parseLead(rows[0]) });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
});

router.patch('/leads/:id', requireAdmin, async (req, res) => {
  try {
    const id = Number(req.params.id);
    const rows = await query('SELECT * FROM contact_leads WHERE id = ? LIMIT 1', [id]);
    if (!rows.length) {
      return res.status(404).json({ success: false, message: 'Lead not found' });
    }

    const updates = [];
    const params = [];

    if (req.body.status !== undefined) {
      const status = String(req.body.status);
      if (!LEAD_STATUSES.has(status)) {
        return res.status(400).json({ success: false, message: 'Invalid status' });
      }
      updates.push('status = ?');
      params.push(status);
    }

    if (req.body.admin_notes !== undefined) {
      updates.push('admin_notes = ?');
      params.push(String(req.body.admin_notes || '').trim() || null);
    }

    if (!updates.length) {
      return res.status(400).json({ success: false, message: 'Nothing to update' });
    }

    params.push(id);
    await query(`UPDATE contact_leads SET ${updates.join(', ')} WHERE id = ?`, params);

    const updated = await query('SELECT * FROM contact_leads WHERE id = ? LIMIT 1', [id]);
    res.json({ success: true, data: parseLead(updated[0]), message: 'Lead updated' });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
});

router.delete('/leads/:id', requireAdmin, async (req, res) => {
  try {
    const id = Number(req.params.id);
    const result = await query('DELETE FROM contact_leads WHERE id = ?', [id]);
    if (!result.affectedRows) {
      return res.status(404).json({ success: false, message: 'Lead not found' });
    }
    res.json({ success: true, message: 'Lead deleted' });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
});

export default router;
