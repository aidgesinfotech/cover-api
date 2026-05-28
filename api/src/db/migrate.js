import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import bcrypt from 'bcryptjs';
import pool, { query } from '../config/db.js';
import { POLICY_SEEDS } from './policySeeds.js';
import { parseCatalogHtml } from '../utils/parseCatalogHtml.js';
import { NESTED_CATEGORY_ROOTS } from './categorySeeds.js';
import { slugify } from '../utils/slug.js';
import { getDescendantIds } from '../utils/categoryTree.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));

async function runSchema() {
  const schemaPath = path.join(__dirname, '../../sql/schema.sql');
  const schema = fs.readFileSync(schemaPath, 'utf8');
  const statements = schema
    .split(';')
    .map((s) => s.trim())
    .filter(Boolean);

  for (const statement of statements) {
    await pool.query(statement);
  }
}

async function seedDefaults() {
  const admins = await query('SELECT id FROM admins LIMIT 1');
  if (!admins.length) {
    const hash = await bcrypt.hash('admin123', 10);
    await query(
      'INSERT INTO admins (name, email, password_hash) VALUES (?, ?, ?)',
      ['Super Admin', 'admin@cover.com', hash]
    );
    console.log('[db] Default admin created: admin@cover.com / admin123');
  }

  // Flat default categories replaced by nested seed (see seedNestedCategories)

  const covers = await query('SELECT id FROM covers LIMIT 1');
  if (!covers.length) {
    const cats = await query('SELECT id FROM categories ORDER BY sort_order LIMIT 1');
    const categoryId = cats[0]?.id ?? null;
    await query(
      `INSERT INTO covers (category_id, title, slug, brand, model, description, price, sale_price, image_url, stock, is_featured, is_active) VALUES
      (?, 'Galaxy Floral Print', 'galaxy-floral-print', 'Samsung', 'Galaxy S24', 'Premium printed mobile back cover.', 299, 249, 'https://images.unsplash.com/photo-1601784551446-20c9e07cdbdb?w=600&q=80', 50, 1, 1),
      (?, 'Neon Wave Case', 'neon-wave-case', 'Apple', 'iPhone 15', 'Vibrant neon wave design cover.', 399, NULL, 'https://images.unsplash.com/photo-1511707171634-5f897ff02aa9?w=600&q=80', 35, 1, 1),
      (?, 'Matte Black Classic', 'matte-black-classic', 'OnePlus', 'OnePlus 12', 'Minimal matte finish printed cover.', 349, 299, 'https://images.unsplash.com/photo-1556656793-08538906a9f8?w=600&q=80', 40, 0, 1)`,
      [categoryId, categoryId, categoryId]
    );
    console.log('[db] Sample covers seeded');
  }

  const policies = await query('SELECT id FROM policies LIMIT 1');
  if (!policies.length) {
    for (const p of POLICY_SEEDS) {
      await query(
        'INSERT INTO policies (slug, title, content_html, sort_order) VALUES (?, ?, ?, ?)',
        [p.slug, p.title, p.content_html, p.sort_order]
      );
    }
    console.log('[db] Default policies seeded');
  }

  const settings = await query('SELECT id FROM general_settings WHERE id = 1 LIMIT 1');
  if (!settings.length) {
    const defaultTags = JSON.stringify([
      'Free delivery on orders above ₹499',
      'Premium printed mobile covers',
      'New designs every week',
      'Samsung · Apple · OnePlus · Vivo',
    ]);
    await query(
      `INSERT INTO general_settings (id, store_name, email, mobile, tagline, footer_text, marquee_tags)
       VALUES (1, 'COVER', 'support@cover.com', '+91 9876543210',
       'Premium printed mobile covers', 'Premium printed mobile covers for every phone.', ?)`,
      [defaultTags]
    );
    console.log('[db] General settings seeded');
  }

  const paymentMethods = await query('SELECT id FROM payment_methods LIMIT 1');
  if (!paymentMethods.length) {
    await query(
      `INSERT INTO payment_methods (method_key, label, enabled, sort_order) VALUES
       ('cod', 'Cash on Delivery', 1, 1),
       ('razorpay', 'Razorpay', 0, 2)`,
    );
    console.log('[db] Default payment methods seeded');
  }
}

async function seedCatalogFromHtml() {
  const existing = await query('SELECT id FROM brands LIMIT 1');
  if (existing.length) return;

  const htmlPath = path.join(__dirname, '../../data/catalog.html');
  if (!fs.existsSync(htmlPath)) {
    console.log('[db] No catalog.html — skip brand/model seed (run: npm run seed:catalog)');
    return;
  }

  const html = fs.readFileSync(htmlPath, 'utf8');
  const brands = parseCatalogHtml(html);
  if (!brands.length) return;

  let modelCount = 0;
  for (let i = 0; i < brands.length; i++) {
    const b = brands[i];
    const ins = await query(
      'INSERT INTO brands (name, slug, sort_order, is_active) VALUES (?, ?, ?, 1)',
      [b.name, b.slug, i + 1]
    );
    const brandId = ins.insertId;
    for (let j = 0; j < b.models.length; j++) {
      const m = b.models[j];
      await query(
        'INSERT INTO device_models (brand_id, name, slug, sort_order, is_active) VALUES (?, ?, ?, ?, 1)',
        [brandId, m.name, m.slug, j + 1]
      );
      modelCount++;
    }
  }
  console.log(`[db] Catalog seeded: ${brands.length} brands, ${modelCount} models`);
}

async function ensureColumns() {
  const alters = [
    'ALTER TABLE general_settings ADD COLUMN primary_color VARCHAR(20) DEFAULT "#111111"',
    'ALTER TABLE covers ADD COLUMN device_model_id INT UNSIGNED NULL',
    'ALTER TABLE covers ADD COLUMN product_template_id INT UNSIGNED NULL',
    'ALTER TABLE covers ADD COLUMN applies_all_models TINYINT(1) DEFAULT 0',
    'ALTER TABLE covers ADD COLUMN is_trending TINYINT(1) DEFAULT 0',
    'ALTER TABLE covers ADD COLUMN is_bestseller TINYINT(1) DEFAULT 0',
    'ALTER TABLE categories ADD COLUMN parent_id INT UNSIGNED NULL',
    'ALTER TABLE categories ADD COLUMN image_url VARCHAR(500) DEFAULT NULL',
    'ALTER TABLE categories ADD COLUMN show_on_header TINYINT(1) NOT NULL DEFAULT 1',
    'ALTER TABLE covers ADD COLUMN is_cover TINYINT(1) NOT NULL DEFAULT 1',
    'ALTER TABLE orders ADD COLUMN customer_id INT UNSIGNED NULL',
    'ALTER TABLE customers ADD COLUMN address TEXT DEFAULT NULL',
    'ALTER TABLE customers ADD COLUMN landmark VARCHAR(300) DEFAULT NULL',
    'ALTER TABLE customers ADD COLUMN pincode VARCHAR(10) DEFAULT NULL',
    'ALTER TABLE customers ADD COLUMN state VARCHAR(100) DEFAULT NULL',
    'ALTER TABLE customers ADD COLUMN city VARCHAR(100) DEFAULT NULL',
    'ALTER TABLE orders ADD COLUMN pm_type VARCHAR(40) DEFAULT "cod"',
    'ALTER TABLE payment_methods ADD COLUMN config_json TEXT DEFAULT NULL',
  ];
  for (const sql of alters) {
    try {
      await pool.query(sql);
    } catch (err) {
      if (err.code !== 'ER_DUP_FIELDNAME') throw err;
    }
  }

  try {
    await pool.query(
      `ALTER TABLE categories
       ADD CONSTRAINT fk_categories_parent
       FOREIGN KEY (parent_id) REFERENCES categories(id) ON DELETE CASCADE`,
    );
  } catch (err) {
    if (err.code !== 'ER_DUP_KEYNAME' && err.code !== 'ER_CANT_CREATE_TABLE' && err.errno !== 1826) {
      // ignore if FK already exists
    }
  }

  try {
    await pool.query(`CREATE INDEX idx_orders_customer ON orders (customer_id)`);
  } catch (err) {
    if (err.code !== 'ER_DUP_KEYNAME') throw err;
  }

  try {
    await pool.query(`
      CREATE TABLE IF NOT EXISTS about_page (
        id INT UNSIGNED NOT NULL PRIMARY KEY DEFAULT 1,
        page_title VARCHAR(200) NOT NULL DEFAULT 'About Us',
        hero_title VARCHAR(300) DEFAULT NULL,
        hero_subtitle TEXT,
        hero_image_url VARCHAR(500) DEFAULT NULL,
        story_html MEDIUMTEXT,
        mission_title VARCHAR(200) DEFAULT NULL,
        mission_html MEDIUMTEXT,
        vision_title VARCHAR(200) DEFAULT NULL,
        vision_html MEDIUMTEXT,
        values_json JSON,
        why_title VARCHAR(200) DEFAULT NULL,
        why_html MEDIUMTEXT,
        updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
      )`);
  } catch (err) {
    if (err.code !== 'ER_TABLE_EXISTS_ERROR') throw err;
  }

  try {
    await pool.query(`
      CREATE TABLE IF NOT EXISTS contact_page (
        id INT UNSIGNED NOT NULL PRIMARY KEY DEFAULT 1,
        page_title VARCHAR(200) NOT NULL DEFAULT 'Contact Us',
        intro_html MEDIUMTEXT,
        form_heading VARCHAR(200) DEFAULT NULL,
        form_subtitle TEXT,
        business_hours VARCHAR(300) DEFAULT NULL,
        map_embed_url VARCHAR(500) DEFAULT NULL,
        updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
      )`);
  } catch (err) {
    if (err.code !== 'ER_TABLE_EXISTS_ERROR') throw err;
  }

  try {
    await pool.query(`
      CREATE TABLE IF NOT EXISTS quick_orders (
        id INT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
        first_name VARCHAR(100) NOT NULL,
        last_name VARCHAR(100) NOT NULL,
        phone VARCHAR(30) NOT NULL,
        phone_dial_code VARCHAR(12) DEFAULT '+91',
        phone_country VARCHAR(5) DEFAULT 'in',
        address TEXT NOT NULL,
        landmark VARCHAR(300) DEFAULT NULL,
        pincode VARCHAR(10) NOT NULL,
        state VARCHAR(100) NOT NULL,
        city VARCHAR(100) NOT NULL,
        product_id INT UNSIGNED DEFAULT NULL,
        product_title VARCHAR(200) NOT NULL,
        product_slug VARCHAR(220) DEFAULT NULL,
        variant_label VARCHAR(200) DEFAULT NULL,
        qty INT UNSIGNED NOT NULL DEFAULT 1,
        unit_price DECIMAL(10, 2) NOT NULL DEFAULT 0,
        total DECIMAL(10, 2) NOT NULL DEFAULT 0,
        status ENUM('new', 'confirmed', 'shipped', 'cancelled') NOT NULL DEFAULT 'new',
        created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
        updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
        INDEX idx_quick_orders_status (status),
        INDEX idx_quick_orders_created (created_at)
      )`);
  } catch (err) {
    if (err.code !== 'ER_TABLE_EXISTS_ERROR') throw err;
  }

  try {
    await pool.query(`
      CREATE TABLE IF NOT EXISTS customers (
        id INT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
        first_name VARCHAR(100) NOT NULL,
        last_name VARCHAR(100) NOT NULL,
        email VARCHAR(200) NOT NULL,
        phone VARCHAR(30) NOT NULL,
        password_hash VARCHAR(255) NOT NULL,
        is_active TINYINT(1) NOT NULL DEFAULT 1,
        created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
        updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
        UNIQUE KEY uq_customers_email (email),
        UNIQUE KEY uq_customers_phone (phone),
        INDEX idx_customers_active (is_active),
        INDEX idx_customers_created (created_at)
      )`);
  } catch (err) {
    if (err.code !== 'ER_TABLE_EXISTS_ERROR') throw err;
  }

  try {
    await pool.query(`
      CREATE TABLE IF NOT EXISTS orders (
        id INT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
        order_number VARCHAR(32) DEFAULT NULL,
        customer_id INT UNSIGNED DEFAULT NULL,
        first_name VARCHAR(100) NOT NULL,
        last_name VARCHAR(100) NOT NULL,
        phone VARCHAR(30) NOT NULL,
        phone_dial_code VARCHAR(12) DEFAULT '+91',
        phone_country VARCHAR(5) DEFAULT 'in',
        address TEXT NOT NULL,
        landmark VARCHAR(300) DEFAULT NULL,
        pincode VARCHAR(10) NOT NULL,
        state VARCHAR(100) NOT NULL,
        city VARCHAR(100) NOT NULL,
        coupon_code VARCHAR(40) DEFAULT NULL,
        pm_type VARCHAR(40) DEFAULT 'cod',
        discount DECIMAL(10, 2) NOT NULL DEFAULT 0,
        subtotal DECIMAL(10, 2) NOT NULL DEFAULT 0,
        shipping DECIMAL(10, 2) NOT NULL DEFAULT 0,
        total DECIMAL(10, 2) NOT NULL DEFAULT 0,
        status ENUM('new', 'confirmed', 'shipped', 'cancelled') NOT NULL DEFAULT 'new',
        source ENUM('cart', 'quick') NOT NULL DEFAULT 'cart',
        notes TEXT DEFAULT NULL,
        created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
        updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
        INDEX idx_orders_status (status),
        INDEX idx_orders_created (created_at),
        INDEX idx_orders_customer (customer_id)
      )`);
  } catch (err) {
    if (err.code !== 'ER_TABLE_EXISTS_ERROR') throw err;
  }

  try {
    await pool.query(`
      CREATE TABLE IF NOT EXISTS payment_methods (
        id INT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
        method_key VARCHAR(40) NOT NULL,
        label VARCHAR(120) NOT NULL,
        config_json TEXT DEFAULT NULL,
        enabled TINYINT(1) NOT NULL DEFAULT 1,
        sort_order INT NOT NULL DEFAULT 1,
        created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
        updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
        UNIQUE KEY uq_payment_methods_key (method_key),
        INDEX idx_payment_methods_enabled (enabled),
        INDEX idx_payment_methods_sort (sort_order)
      )`);
  } catch (err) {
    if (err.code !== 'ER_TABLE_EXISTS_ERROR') throw err;
  }

  try {
    await pool.query(`
      CREATE TABLE IF NOT EXISTS coupons (
        id INT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
        code VARCHAR(40) NOT NULL,
        type ENUM('percent', 'flat') NOT NULL DEFAULT 'percent',
        value DECIMAL(10, 2) NOT NULL DEFAULT 0,
        min_subtotal DECIMAL(10, 2) NOT NULL DEFAULT 0,
        max_discount DECIMAL(10, 2) DEFAULT NULL,
        starts_at DATETIME DEFAULT NULL,
        ends_at DATETIME DEFAULT NULL,
        usage_limit INT UNSIGNED DEFAULT NULL,
        used_count INT UNSIGNED NOT NULL DEFAULT 0,
        is_active TINYINT(1) NOT NULL DEFAULT 1,
        created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
        updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
        UNIQUE KEY uq_coupons_code (code),
        INDEX idx_coupons_active (is_active),
        INDEX idx_coupons_dates (starts_at, ends_at)
      )`);
  } catch (err) {
    if (err.code !== 'ER_TABLE_EXISTS_ERROR') throw err;
  }

  try {
    await pool.query(`
      CREATE TABLE IF NOT EXISTS order_items (
        id INT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
        order_id INT UNSIGNED NOT NULL,
        product_id INT UNSIGNED DEFAULT NULL,
        product_title VARCHAR(200) NOT NULL,
        product_slug VARCHAR(220) DEFAULT NULL,
        variant_label VARCHAR(200) DEFAULT NULL,
        selected_device_model_id INT UNSIGNED DEFAULT NULL,
        qty INT UNSIGNED NOT NULL DEFAULT 1,
        unit_price DECIMAL(10, 2) NOT NULL DEFAULT 0,
        line_total DECIMAL(10, 2) NOT NULL DEFAULT 0,
        created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
        INDEX idx_order_items_order (order_id),
        CONSTRAINT fk_order_items_order FOREIGN KEY (order_id) REFERENCES orders(id) ON DELETE CASCADE
      )`);
  } catch (err) {
    if (err.code !== 'ER_TABLE_EXISTS_ERROR') throw err;
  }

  try {
    await pool.query(`
      CREATE TABLE IF NOT EXISTS contact_leads (
        id INT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
        name VARCHAR(150) NOT NULL,
        email VARCHAR(200) NOT NULL,
        phone VARCHAR(30) DEFAULT NULL,
        subject VARCHAR(200) DEFAULT NULL,
        message TEXT NOT NULL,
        status ENUM('new', 'read', 'replied', 'archived') NOT NULL DEFAULT 'new',
        admin_notes TEXT,
        created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
        updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
        INDEX idx_contact_leads_status (status),
        INDEX idx_contact_leads_created (created_at)
      )`);
  } catch (err) {
    if (err.code !== 'ER_TABLE_EXISTS_ERROR') throw err;
  }

  try {
    await pool.query(`
      CREATE TABLE IF NOT EXISTS cover_categories (
        cover_id INT UNSIGNED NOT NULL,
        category_id INT UNSIGNED NOT NULL,
        PRIMARY KEY (cover_id, category_id),
        INDEX idx_cover_categories_category (category_id),
        CONSTRAINT fk_cover_categories_cover FOREIGN KEY (cover_id) REFERENCES covers(id) ON DELETE CASCADE,
        CONSTRAINT fk_cover_categories_category FOREIGN KEY (category_id) REFERENCES categories(id) ON DELETE CASCADE
      )`);
  } catch (err) {
    if (err.code !== 'ER_TABLE_EXISTS_ERROR') throw err;
  }

  const linked = await query('SELECT cover_id FROM cover_categories LIMIT 1');
  if (!linked.length) {
    await query(`
      INSERT IGNORE INTO cover_categories (cover_id, category_id)
      SELECT id, category_id FROM covers WHERE category_id IS NOT NULL`);
  }
}

async function uniqueCategorySlug(name) {
  let base = slugify(name);
  if (!base) base = 'category';
  let slug = base;
  let n = 1;
  for (;;) {
    const rows = await query('SELECT id FROM categories WHERE slug = ? LIMIT 1', [slug]);
    if (!rows.length) return slug;
    n += 1;
    slug = `${base}-${n}`;
  }
}

async function insertCategoryNode(node, parentId = null) {
  const slug = await uniqueCategorySlug(node.name);
  const result = await query(
    `INSERT INTO categories (parent_id, name, slug, image_url, sort_order, is_active) VALUES (?, ?, ?, ?, ?, 1)`,
    [parentId, node.name, slug, node.image_url || null, node.sort_order ?? 0],
  );
  const id = result.insertId;
  for (const child of node.children || []) {
    await insertCategoryNode(child, id);
  }
  return id;
}

async function seedNestedCategories() {
  const nested = await query('SELECT id FROM categories WHERE parent_id IS NOT NULL LIMIT 1');
  if (nested.length) return;

  const marker = await query("SELECT id FROM categories WHERE slug = 'by-design' LIMIT 1");
  if (marker.length) return;

  const countRow = await query('SELECT COUNT(*) AS c FROM categories');
  const count = countRow[0]?.c ?? 0;

  if (count > 0 && count <= 6) {
    await query('UPDATE covers SET category_id = NULL');
    await query('DELETE FROM cover_categories');
    await query('DELETE FROM categories');
    console.log('[db] Replaced flat categories with nested tree');
  } else if (count > 6) {
    console.log('[db] Skipping nested category auto-seed (custom categories exist)');
    return;
  }

  for (const root of NESTED_CATEGORY_ROOTS) {
    await insertCategoryNode(root, null);
  }
  console.log('[db] Nested categories seeded');
}

/** Remove legacy "Shop" / "Phone Covers" wrappers; promote inner categories to roots. */
async function removeShopPhoneCoversWrappers() {
  const wrappers = await query(
    `SELECT id, slug, name FROM categories
     WHERE slug IN ('shop', 'phone-covers', 'phone-cover')
        OR name IN ('Shop', 'Phone Covers')`,
  );
  if (!wrappers.length) return;

  const phoneCovers = wrappers.find(
    (w) => w.slug === 'phone-covers' || w.slug === 'phone-cover' || w.name === 'Phone Covers',
  );
  const shop = wrappers.find((w) => w.slug === 'shop' || w.name === 'Shop');

  async function dropWrapper(row) {
    if (!row) return;
    await query('UPDATE categories SET parent_id = NULL WHERE parent_id = ?', [row.id]);

    const linked = await query('SELECT cover_id FROM cover_categories WHERE category_id = ?', [row.id]);
    if (linked.length) {
      const fallback = await query(
        'SELECT id FROM categories WHERE id <> ? ORDER BY parent_id IS NULL DESC, sort_order LIMIT 1',
        [row.id],
      );
      const fallbackId = fallback[0]?.id;
      if (fallbackId) {
        await query('UPDATE cover_categories SET category_id = ? WHERE category_id = ?', [fallbackId, row.id]);
        await query('UPDATE covers SET category_id = ? WHERE category_id = ?', [fallbackId, row.id]);
      } else {
        await query('DELETE FROM cover_categories WHERE category_id = ?', [row.id]);
        await query('UPDATE covers SET category_id = NULL WHERE category_id = ?', [row.id]);
      }
    }

    await query('DELETE FROM categories WHERE id = ?', [row.id]);
  }

  await dropWrapper(phoneCovers);
  await dropWrapper(shop);

  console.log('[db] Removed Shop / Phone Covers category wrappers');
}

/** Removed: phone model categories under "By Phone Model" — use /models browse instead. */
async function seedModelCategoryLeaves() {
  return;
}

/** Delete "By Phone Model" root and all nested sub-categories (CASCADE). */
async function removeByPhoneModelBranch() {
  const roots = await query(
    `SELECT id, slug, name FROM categories
     WHERE slug = 'by-phone-model'
        OR slug LIKE 'by-phone-model-%'
        OR name = 'By Phone Model'`,
  );
  if (!roots.length) return;

  const flat = await query('SELECT id, parent_id FROM categories');
  const idsToRemove = new Set();

  for (const root of roots) {
    for (const id of getDescendantIds(flat, root.id)) {
      idsToRemove.add(id);
    }
  }

  const idList = [...idsToRemove];
  if (!idList.length) return;

  const placeholders = idList.map(() => '?').join(',');
  await query(`DELETE FROM cover_categories WHERE category_id IN (${placeholders})`, idList);
  await query(`UPDATE covers SET category_id = NULL WHERE category_id IN (${placeholders})`, idList);

  for (const root of roots) {
    await query('DELETE FROM categories WHERE id = ?', [root.id]);
  }

  console.log(`[db] Removed By Phone Model branch (${idList.length} categories)`);
}

/** Creates missing tables & default rows on every API start. */
export async function runMigrations() {
  await runSchema();
  await ensureColumns();
  await seedDefaults();
  await seedNestedCategories();
  await removeShopPhoneCoversWrappers();
  await removeByPhoneModelBranch();
  await seedCatalogFromHtml();
  await seedModelCategoryLeaves();
  await syncCategoryImagesFromModels();
  return true;
}

/** Copy phone model images onto matching category leaves (by slug). */
async function syncCategoryImagesFromModels() {
  try {
    const result = await pool.query(`
      UPDATE categories c
      INNER JOIN device_models dm ON dm.slug = c.slug
      SET c.image_url = dm.image_url
      WHERE (c.image_url IS NULL OR c.image_url = '') AND dm.image_url IS NOT NULL AND dm.image_url <> ''`);
    if (result[0]?.affectedRows) {
      console.log(`[db] Synced ${result[0].affectedRows} category images from device models`);
    }
  } catch (err) {
    if (err.code !== 'ER_BAD_FIELD_ERROR') throw err;
  }
}
