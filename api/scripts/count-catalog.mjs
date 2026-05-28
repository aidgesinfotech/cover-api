import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { parseCatalogHtml } from '../src/utils/parseCatalogHtml.js';

const html = fs.readFileSync(path.join(path.dirname(fileURLToPath(import.meta.url)), '../data/catalog.html'), 'utf8');
const items = (html.match(/accordion-item/gi) || []).length;
const brands = parseCatalogHtml(html);
console.log({ htmlBytes: html.length, accordionItems: items, parsedBrands: brands.length, parsedModels: brands.reduce((s, b) => s + b.models.length, 0) });
