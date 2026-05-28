/**
 * Wipe all products and seed 100 demo products (covers + cables + chargers + stands).
 * Run: node scripts/seed-products.mjs
 */
import pool, { query } from '../src/config/db.js';
import { slugify } from '../src/utils/slug.js';

const COVER_IMAGES = [
  'https://wecoverit.shop/cdn/shop/files/0001_Layer2_dd24c858-e752-45d8-9049-818a89031c07.jpg?v=1748815983&width=533',
  'https://wecoverit.shop/cdn/shop/files/0002_Layer3_b612aa53-afed-4481-b76d-f42497b5ecc8.jpg?v=1748813958&width=533',
  'https://wecoverit.shop/cdn/shop/files/0027_Layer28_36ae52ce-9b5b-48ba-a586-28e8b361a308.jpg?v=1748814839&width=533',
  'https://wecoverit.shop/cdn/shop/files/AllMockups_4dbdcf54-a2c5-4c91-aa4c-cc40c49dba4d.jpg?v=1748814089&width=533',
  'https://wecoverit.shop/cdn/shop/files/Girl.jpg?v=1750622755&width=533',
  'https://wecoverit.shop/cdn/shop/files/0009_Layer10_237462cc-07d3-45d5-831b-bc4c37191cc0.jpg?v=1748816243&width=533',
  'https://wecoverit.shop/cdn/shop/files/0000_Layer1_ca83620f-9a6f-4792-b3f4-b67bf86ea706.jpg?v=1748815609&width=533',
  'https://wecoverit.shop/cdn/shop/files/0020_Layer-21_ec81802b-b887-4663-9ba4-799b8c30f5d8.png?v=1744959395&width=533',
  'https://wecoverit.shop/cdn/shop/files/SinglePolaroidMobileCover.jpg?v=1750967168&width=533',
  'https://wecoverit.shop/cdn/shop/files/0025_Layer26_f301983f-dafe-4906-b936-a73ba426854c.jpg?v=1748814796&width=533',
  'https://wecoverit.shop/cdn/shop/files/0006_Layer7_d59fdfff-2615-40cb-927b-604de7639d5d.jpg?v=1748816107&width=533',
  'https://wecoverit.shop/cdn/shop/files/0007_Layer8_d07ec95d-f955-45e6-b9cb-c76fdee37b22.jpg?v=1748814093&width=533',
];

const CABLE_IMAGES = [
  'https://i0.wp.com/zapvi.in/wp-content/uploads/2024/09/Untitled-4scdsxcd-1.jpg?w=1080&quality=100&ssl=1',
  'https://i0.wp.com/zapvi.in/wp-content/uploads/2025/10/CTOIPHONE-4-scaled.jpg?w=1920&quality=100&ssl=1',
  'https://i0.wp.com/zapvi.in/wp-content/uploads/2025/09/Generative-Fill-2.jpg?w=1080&quality=100&ssl=1',
  'https://i0.wp.com/zapvi.in/wp-content/uploads/2025/09/RGBCABLETYPEC-4.jpg?w=1080&quality=100&ssl=1',
  'https://i0.wp.com/zapvi.in/wp-content/uploads/2024/07/6.png?w=1080&quality=100&ssl=1',
];

const COVER_TITLES = [
  'Sage Botanical Line Art Cover',
  'Black White Urban Collage Cover',
  'Lavender Girl Mirror Selfie Cover',
  'Pastel Rainbow Heart Minimal Cover',
  'Sunset Cityscape Illustration Cover',
  'Purple Textured Floral Impasto Cover',
  'Clear Blue Bow Aesthetic Cover',
  'Polaroid Photo Style Cover',
  'Blue Sky Aesthetic Collage Cover',
  'Mandala Custom Name Cover',
  'Abstract Modern Art Cover',
  'Neon Love City Night Cover',
  'Vintage Floral Print Cover',
  'Tropical Leaf Premium Cover',
  'Matte Black Classic Cover',
  'Glitter Sparkle Party Cover',
  'Anime Pop Culture Cover',
  'Typography Quote Cover',
  'Marble Gold Luxury Cover',
  'Gradient Aurora Cover',
  'Cute Panda Doodle Cover',
  'Space Galaxy Nebula Cover',
  'Retro Wave 80s Cover',
  'Minimal Line Face Cover',
  'Boho Sun & Moon Cover',
  'Cherry Blossom Sakura Cover',
  'Skull Street Art Cover',
  'Camera Lens Print Cover',
  'Music Vinyl Retro Cover',
  'Sports Jersey Number Cover',
  'Couple Photo Custom Cover',
  'Best Friends Illustration Cover',
  'Motivational Hustle Cover',
  'Coffee Lover Cover',
  'Travel Passport Stamp Cover',
  'Beach Vibes Summer Cover',
  'Winter Snowflake Cover',
  'Halloween Spooky Cover',
  'Christmas Festive Cover',
  'Valentine Hearts Cover',
  'Dog Lover Paw Print Cover',
  'Cat Whiskers Cute Cover',
  'Gaming Controller Cover',
  'Cricket Fan Cover',
  'Bollywood Poster Style Cover',
  'Temple Mandala Spiritual Cover',
  'Om Symbol Minimal Cover',
  'Flag Patriotic Cover',
  'Camo Military Cover',
  'Carbon Fiber Texture Cover',
  'Leather Stitch Luxury Cover',
  'Transparent Crystal Clear Cover',
  'Shockproof Rugged Cover',
  'Ring Holder Stand Cover',
  'MagSafe Compatible Cover',
  'Silicone Soft Touch Cover',
  'Hard Case Slim Cover',
  'Flip Wallet Cover',
  'Mirror Selfie Cover',
  'LED Light Up Cover',
  'Glitter Liquid Moving Cover',
  '3D Cartoon Character Cover',
  'Name Initial Monogram Cover',
  'Photo Print Custom Cover',
  'Couple Name Matching Cover',
  'Bestie Squad Cover',
  'Boss Lady Cover',
  'King Crown Cover',
  'Queen Tiara Cover',
  'Ride or Die Biker Cover',
  'Peace Sign Hippie Cover',
];

const CABLE_TITLES = [
  '3-in-1 Multi Connector Braided Cable',
  'USB-C to Lightning Fast Charge Cable',
  'Braided 65W PD Type-C Cable',
  'RGB Glowing Type-C Charge Cable',
  'Flexible PVC Pull-Resistant Cable',
  '2m Nylon Braided Data Sync Cable',
  'Magnetic 3-in-1 Charging Cable',
  '120W Super Fast Type-C Cable',
  'iPhone Lightning 1m Cable',
  'Dual USB Splitter Charge Cable',
  'Car Charger Cable Combo',
  'Desktop USB Extension Cable',
];

const CHARGER_TITLES = [
  '20W PD Fast Wall Charger',
  '33W Dual Port USB Charger',
  '65W GaN Type-C Charger',
  'Wireless 15W Pad Charger',
  'Car Dual USB Fast Charger',
  '3-in-1 Wireless Charging Stand',
  'MagSafe Compatible Charger',
  '18W Quick Charge Adapter',
  '100W Laptop USB-C Charger',
];

const STAND_TITLES = [
  'Adjustable Aluminum Phone Stand',
  'Desktop Foldable Mobile Holder',
  'Bedside Lazy Phone Stand',
  'Car Dashboard Phone Mount',
  'Ring Light Tripod Stand',
  'Magnetic Car Vent Mount',
  'Wireless Charge Stand Dock',
  'Tablet & Phone Dual Stand',
  'Portable Pocket Phone Kickstand',
];

async function ensureCategory(name, sortOrder, parentId = null) {
  const slug = slugify(name);
  const rows = await query('SELECT id FROM categories WHERE slug = ? LIMIT 1', [slug]);
  if (rows[0]) return rows[0].id;
  const ins = await query(
    'INSERT INTO categories (parent_id, name, slug, sort_order, is_active) VALUES (?, ?, ?, ?, 1)',
    [parentId, name, slug, sortOrder],
  );
  return ins.insertId;
}

async function uniqueSlug(base, used) {
  let slug = slugify(base);
  let n = 1;
  while (used.has(slug)) {
    n += 1;
    slug = `${slugify(base)}-${n}`;
  }
  used.add(slug);
  return slug;
}

async function wipeProducts() {
  await query('DELETE FROM cover_categories');
  await query('DELETE FROM cover_device_models');
  await query('DELETE FROM cover_images');
  await query('DELETE FROM product_reels');
  await query('DELETE FROM covers');
  console.log('[seed] All existing products removed');
}

async function getCategoryMap() {
  const printed = await query("SELECT id FROM categories WHERE slug = 'printed' LIMIT 1");
  const floral = await query("SELECT id FROM categories WHERE slug = 'floral' LIMIT 1");
  const abstract = await query("SELECT id FROM categories WHERE slug = 'abstract' LIMIT 1");
  const newArr = await query("SELECT id FROM categories WHERE slug = 'new-arrivals' LIMIT 1");
  const trending = await query("SELECT id FROM categories WHERE slug = 'trending-now' LIMIT 1");
  const offers = await query("SELECT id FROM categories WHERE slug = 'offers' LIMIT 1");
  const anime = await query("SELECT id FROM categories WHERE slug = 'anime-pop-culture' LIMIT 1");

  const cablesId = await ensureCategory('Cables', 20);
  const chargersId = await ensureCategory('Chargers', 21);
  const standsId = await ensureCategory('Stands', 22);

  let coverCats = [printed[0]?.id, floral[0]?.id, abstract[0]?.id, newArr[0]?.id, anime[0]?.id, offers[0]?.id].filter(
    Boolean,
  );
  if (!coverCats.length) {
    const fallback = await query(
      `SELECT id FROM categories
       WHERE slug IN ('by-design', 'printed', 'floral', 'new-arrivals')
       OR parent_id IS NULL
       ORDER BY sort_order LIMIT 6`,
    );
    coverCats = fallback.map((r) => r.id);
  }

  return {
    coverCats,
    trendingCat: trending[0]?.id,
    cablesId,
    chargersId,
    standsId,
  };
}

async function getPopularModelIds() {
  const rows = await query(
    `SELECT id FROM device_models
     WHERE is_active = 1
     AND (
       name LIKE '%iPhone 15%' OR name LIKE '%iPhone 14%' OR name LIKE '%iPhone 13%'
       OR name LIKE '%Galaxy S24%' OR name LIKE '%Galaxy S23%'
       OR name LIKE '%OnePlus 12%' OR name LIKE '%Pixel 8%'
     )
     ORDER BY name ASC
     LIMIT 80`,
  );
  if (rows.length >= 20) return rows.map((r) => r.id);
  const fallback = await query('SELECT id FROM device_models WHERE is_active = 1 ORDER BY id ASC LIMIT 80');
  return fallback.map((r) => r.id);
}

async function resolveCoverDisplay(modelIds) {
  if (!modelIds.length) return { brand: null, model: 'Universal' };
  if (modelIds.length > 1) {
    const first = await query(
      `SELECT dm.name AS model_name, b.name AS brand_name
       FROM device_models dm INNER JOIN brands b ON b.id = dm.brand_id WHERE dm.id = ?`,
      [modelIds[0]],
    );
    return { brand: first[0]?.brand_name || null, model: 'Multiple models' };
  }
  const row = await query(
    `SELECT dm.name AS model_name, b.name AS brand_name
     FROM device_models dm INNER JOIN brands b ON b.id = dm.brand_id WHERE dm.id = ?`,
    [modelIds[0]],
  );
  return { brand: row[0]?.brand_name || null, model: row[0]?.model_name || '' };
}

async function insertProduct(row, usedSlugs) {
  const slug = await uniqueSlug(row.title, usedSlugs);
  const ins = await query(
    `INSERT INTO covers (
      category_id, device_model_id, title, slug, brand, model, description,
      price, sale_price, image_url, stock, applies_all_models, is_cover,
      is_featured, is_trending, is_bestseller, is_active
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 1)`,
    [
      row.category_id ?? null,
      row.device_model_id ?? null,
      row.title,
      slug,
      row.brand ?? null,
      row.model ?? 'Universal',
      row.description ?? null,
      row.price,
      row.sale_price ?? null,
      row.image_url ?? null,
      row.stock ?? 0,
      row.applies_all_models ? 1 : 0,
      row.is_cover ? 1 : 0,
      row.is_featured ? 1 : 0,
      row.is_trending ? 1 : 0,
      row.is_bestseller ? 1 : 0,
    ],
  );
  const coverId = ins.insertId;

  if (row.category_ids?.length) {
    for (const catId of row.category_ids) {
      await query('INSERT IGNORE INTO cover_categories (cover_id, category_id) VALUES (?, ?)', [coverId, catId]);
    }
  }

  if (row.is_cover && row.device_model_ids?.length) {
    for (const dmId of row.device_model_ids) {
      await query('INSERT IGNORE INTO cover_device_models (cover_id, device_model_id) VALUES (?, ?)', [
        coverId,
        dmId,
      ]);
    }
  }

  return coverId;
}

async function main() {
  await wipeProducts();

  const cats = await getCategoryMap();
  const modelPool = await getPopularModelIds();
  const usedSlugs = new Set();
  let count = 0;

  const coverCount = 70;
  const cableCount = 12;
  const chargerCount = 9;
  const standCount = 9;

  for (let i = 0; i < coverCount; i++) {
    const title = COVER_TITLES[i % COVER_TITLES.length] + (i >= COVER_TITLES.length ? ` ${Math.floor(i / COVER_TITLES.length) + 1}` : '');
    const image = COVER_IMAGES[i % COVER_IMAGES.length];
    const m1 = modelPool[i % modelPool.length];
    const m2 = modelPool[(i + 7) % modelPool.length];
    const modelIds = i % 5 === 0 ? [m1, m2] : [m1];
    const display = await resolveCoverDisplay(modelIds);
    const price = 349 + (i % 8) * 50;
    const sale = i % 3 === 0 ? price - 80 : null;
    const catPick = cats.coverCats[i % cats.coverCats.length] ?? cats.cablesId;
    const extra = i % 4 === 0 ? cats.coverCats[(i + 1) % cats.coverCats.length] : null;
    const categoryIds = [...new Set([catPick, extra, cats.trendingCat && i % 10 === 0 ? cats.trendingCat : null].filter(Boolean))];

    await insertProduct(
      {
        title,
        image_url: image,
        price,
        sale_price: sale,
        stock: 40 + (i % 30),
        is_cover: 1,
        applies_all_models: 0,
        device_model_ids: modelIds,
        device_model_id: modelIds[0],
        brand: display.brand,
        model: display.model,
        category_id: catPick,
        category_ids: categoryIds,
        description: `<p>Premium printed phone cover — ${title}. Scratch-resistant print, precise cutouts, slim fit.</p>`,
        is_featured: i % 7 === 0,
        is_trending: i < 10,
        is_bestseller: i >= 10 && i < 20,
      },
      usedSlugs,
    );
    count += 1;
  }

  for (let i = 0; i < cableCount; i++) {
    const title = CABLE_TITLES[i % CABLE_TITLES.length];
    const image = CABLE_IMAGES[i % CABLE_IMAGES.length];
    const price = 299 + (i % 5) * 100;
    await insertProduct(
      {
        title,
        image_url: image,
        price,
        sale_price: i % 2 === 0 ? price - 50 : null,
        stock: 60 + i * 3,
        is_cover: 0,
        applies_all_models: 0,
        device_model_ids: [],
        brand: null,
        model: 'Universal',
        category_id: cats.cablesId,
        category_ids: [cats.cablesId],
        description: `<p>Durable charging & data cable — ${title}. Fast charge support, reinforced connectors.</p>`,
        is_featured: i % 4 === 0,
        is_trending: false,
        is_bestseller: i < 3,
      },
      usedSlugs,
    );
    count += 1;
  }

  for (let i = 0; i < chargerCount; i++) {
    const title = CHARGER_TITLES[i % CHARGER_TITLES.length];
    const image = CABLE_IMAGES[i % CABLE_IMAGES.length];
    const price = 499 + (i % 6) * 150;
    await insertProduct(
      {
        title,
        image_url: image,
        price,
        sale_price: i % 3 === 0 ? price - 100 : null,
        stock: 35 + i * 2,
        is_cover: 0,
        applies_all_models: 0,
        device_model_ids: [],
        brand: null,
        model: 'Universal',
        category_id: cats.chargersId,
        category_ids: [cats.chargersId],
        description: `<p>Fast wall / wireless charger — ${title}. Safe charging with over-voltage protection.</p>`,
        is_featured: i % 3 === 0,
        is_trending: false,
        is_bestseller: false,
      },
      usedSlugs,
    );
    count += 1;
  }

  for (let i = 0; i < standCount; i++) {
    const title = STAND_TITLES[i % STAND_TITLES.length];
    const image = CABLE_IMAGES[(i + 2) % CABLE_IMAGES.length];
    const price = 399 + (i % 5) * 80;
    await insertProduct(
      {
        title,
        image_url: image,
        price,
        sale_price: null,
        stock: 25 + i * 2,
        is_cover: 0,
        applies_all_models: 0,
        device_model_ids: [],
        brand: null,
        model: 'Universal',
        category_id: cats.standsId,
        category_ids: [cats.standsId],
        description: `<p>Phone stand & holder — ${title}. Stable grip for desk, bed, or car use.</p>`,
        is_featured: false,
        is_trending: false,
        is_bestseller: false,
      },
      usedSlugs,
    );
    count += 1;
  }

  console.log(`[seed] Created ${count} products (70 covers, 12 cables, 9 chargers, 9 stands)`);
  await pool.end();
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
