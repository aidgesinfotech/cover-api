import { Router } from 'express';
import { query } from '../config/db.js';
import { requireAdmin } from '../middleware/auth.js';
import { cleanHtml } from '../utils/sanitizeHtml.js';
import { DEFAULT_ABOUT } from '../db/aboutSeeds.js';

const router = Router();

function parseValues(raw) {
  if (!raw) return [];
  if (typeof raw === 'string') {
    try {
      const parsed = JSON.parse(raw);
      return Array.isArray(parsed) ? parsed : [];
    } catch {
      return [];
    }
  }
  return Array.isArray(raw) ? raw : [];
}

function parseRow(row) {
  if (!row) return null;
  return {
    id: row.id,
    page_title: row.page_title || '',
    hero_title: row.hero_title || '',
    hero_subtitle: row.hero_subtitle || '',
    hero_image_url: row.hero_image_url || '',
    story_html: row.story_html || '',
    mission_title: row.mission_title || '',
    mission_html: row.mission_html || '',
    vision_title: row.vision_title || '',
    vision_html: row.vision_html || '',
    values: parseValues(row.values_json),
    why_title: row.why_title || '',
    why_html: row.why_html || '',
    updated_at: row.updated_at,
  };
}

async function ensureAboutRow() {
  const rows = await query('SELECT * FROM about_page WHERE id = 1 LIMIT 1');
  if (rows[0]) return rows[0];

  const d = DEFAULT_ABOUT;
  await query(
    `INSERT INTO about_page (
      id, page_title, hero_title, hero_subtitle, hero_image_url,
      story_html, mission_title, mission_html, vision_title, vision_html,
      values_json, why_title, why_html
    ) VALUES (1, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    [
      d.page_title,
      d.hero_title,
      d.hero_subtitle,
      d.hero_image_url,
      d.story_html,
      d.mission_title,
      d.mission_html,
      d.vision_title,
      d.vision_html,
      JSON.stringify(d.values_json),
      d.why_title,
      d.why_html,
    ],
  );
  const created = await query('SELECT * FROM about_page WHERE id = 1 LIMIT 1');
  return created[0];
}

function normalizeValues(values) {
  if (!Array.isArray(values)) return [];
  return values
    .map((v) => ({
      title: String(v?.title || '').trim(),
      description: String(v?.description || v?.text || '').trim(),
    }))
    .filter((v) => v.title || v.description);
}

router.get('/', async (_req, res) => {
  try {
    const row = await ensureAboutRow();
    res.json({ success: true, data: parseRow(row) });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
});

router.put('/', requireAdmin, async (req, res) => {
  try {
    await ensureAboutRow();

    const page_title = String(req.body.page_title || 'About Us').trim();
    const hero_title = String(req.body.hero_title || '').trim();
    const hero_subtitle = String(req.body.hero_subtitle || '').trim();
    const hero_image_url = String(req.body.hero_image_url || '').trim() || null;
    const story_html = cleanHtml(req.body.story_html);
    const mission_title = String(req.body.mission_title || '').trim();
    const mission_html = cleanHtml(req.body.mission_html);
    const vision_title = String(req.body.vision_title || '').trim();
    const vision_html = cleanHtml(req.body.vision_html);
    const why_title = String(req.body.why_title || '').trim();
    const why_html = cleanHtml(req.body.why_html);
    const values_json = JSON.stringify(normalizeValues(req.body.values));

    await query(
      `UPDATE about_page SET
        page_title = ?, hero_title = ?, hero_subtitle = ?, hero_image_url = ?,
        story_html = ?, mission_title = ?, mission_html = ?,
        vision_title = ?, vision_html = ?, values_json = ?,
        why_title = ?, why_html = ?
      WHERE id = 1`,
      [
        page_title,
        hero_title,
        hero_subtitle,
        hero_image_url,
        story_html,
        mission_title,
        mission_html,
        vision_title,
        vision_html,
        values_json,
        why_title,
        why_html,
      ],
    );

    const rows = await query('SELECT * FROM about_page WHERE id = 1 LIMIT 1');
    res.json({ success: true, data: parseRow(rows[0]), message: 'About page saved' });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
});

export default router;
