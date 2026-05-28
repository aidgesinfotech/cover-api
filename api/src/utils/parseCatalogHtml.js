import { slugify } from './slug.js';

/**
 * Parse zapvi-style accordion HTML into [{ name, slug, models: [{ name, slug }] }]
 */
export function parseCatalogHtml(html) {
  if (!html || typeof html !== 'string') return [];

  const brands = [];
  const blocks = html.split(/class="accordion-item"/i).slice(1);

  for (const block of blocks) {
    const titleMatch = block.match(/class="accordion-title[\s\S]*?<span>([^<]+)<\/span>/i);
    const brandName = titleMatch?.[1]?.trim();
    if (!brandName) continue;

    const brandSlug = slugify(brandName);
    const models = [];
    const linkRegex = /<a\s+href="[^"]*\/([^"/]+)\/">([^<]+)<\/a>/gi;
    let m;
    const seen = new Set();

    while ((m = linkRegex.exec(block)) !== null) {
      let pathSlug = m[1].trim().toLowerCase();
      if (pathSlug.endsWith('-back-cover')) {
        pathSlug = pathSlug.slice(0, -'-back-cover'.length);
      }
      const name = m[2].trim().replace(/\s+/g, ' ');
      if (!pathSlug || seen.has(pathSlug)) continue;
      seen.add(pathSlug);
      models.push({ name, slug: pathSlug });
    }

    if (models.length) {
      brands.push({
        name: brandName,
        slug: brandSlug,
        models,
      });
    }
  }

  return brands;
}
