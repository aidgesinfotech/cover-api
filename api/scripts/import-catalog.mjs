import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import dotenv from 'dotenv';
import { parseCatalogHtml } from '../src/utils/parseCatalogHtml.js';
import { query } from '../src/config/db.js';
import pool from '../src/config/db.js';
import { runMigrations } from '../src/db/migrate.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
dotenv.config({ path: path.join(__dirname, '../.env') });

async function importCatalog() {
  await runMigrations();

  const htmlPath = path.join(__dirname, '../data/catalog.html');
  if (!fs.existsSync(htmlPath)) {
    console.error('Missing api/data/catalog.html — paste your accordion HTML there first.');
    process.exit(1);
  }

  const html = fs.readFileSync(htmlPath, 'utf8');
  const brands = parseCatalogHtml(html);
  console.log(`Parsed ${brands.length} brands`);

  const existingBrands = await query('SELECT id, slug FROM brands');
  const brandBySlug = new Map(existingBrands.map((b) => [b.slug, b.id]));

  const existingModels = await query('SELECT brand_id, slug FROM device_models');
  const modelKey = new Set(existingModels.map((m) => `${m.brand_id}:${m.slug}`));

  let brandCount = 0;
  let modelCount = 0;
  const modelRows = [];

  for (let i = 0; i < brands.length; i++) {
    const b = brands[i];
    let brandId = brandBySlug.get(b.slug);

    if (!brandId) {
      const ins = await query(
        'INSERT INTO brands (name, slug, sort_order, is_active) VALUES (?, ?, ?, 1)',
        [b.name, b.slug, i + 1]
      );
      brandId = ins.insertId;
      brandBySlug.set(b.slug, brandId);
      brandCount++;
    }

    const seenInBrand = new Set();
    for (let j = 0; j < b.models.length; j++) {
      const m = b.models[j];
      const key = `${brandId}:${m.slug}`;
      if (modelKey.has(key) || seenInBrand.has(m.slug)) continue;
      modelKey.add(key);
      seenInBrand.add(m.slug);
      modelRows.push([brandId, m.name, m.slug, j + 1]);
      modelCount++;
    }
  }

  const BATCH = 200;
  for (let i = 0; i < modelRows.length; i += BATCH) {
    const chunk = modelRows.slice(i, i + BATCH);
    const placeholders = chunk.map(() => '(?, ?, ?, ?, 1)').join(', ');
    const flat = chunk.flat();
    await query(
      `INSERT INTO device_models (brand_id, name, slug, sort_order, is_active) VALUES ${placeholders}`,
      flat
    );
  }

  console.log(`Import done: ${brandCount} new brands, ${modelCount} new models`);
  await pool.end();
}

importCatalog().catch((err) => {
  console.error(err);
  process.exit(1);
});
