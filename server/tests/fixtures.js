import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseCatalogCsv } from '../src/services/catalogImport.js';

const here = path.dirname(fileURLToPath(import.meta.url));
const { rows } = parseCatalogCsv(fs.readFileSync(path.join(here, '../src/db/seed/catalog.csv'), 'utf8'));
export const products = rows.map((r, i) => ({ id: i + 1, ...r }));
export const productId = (sku) => products.find((p) => p.sku === sku).id;

export const customers = [
  { id: 1, name: 'Ramesh Traders', business: 'Ramesh Traders', aliases: ['Ramesh Gupta'] },
  { id: 2, name: 'Suresh Hardware', aliases: [] },
  { id: 3, name: 'Patel Paint House', aliases: [] },
  { id: 4, name: 'Patel Paints House', aliases: [] },
  { id: 5, name: 'Shinde Builders', aliases: [] },
  { id: 6, name: 'Murugan Constructions', aliases: [] },
  { id: 7, name: 'Gowda Interiors', aliases: [] },
  { id: 8, name: 'Khan Contractors', aliases: [] },
];

// Fixed "now": Friday 27 Nov 2026, 11:00 IST
export const NOW = new Date('2026-11-27T05:30:00Z');
export const ctx = (language = 'en', extra = {}) => ({
  language, customers, products, now: NOW,
  // Recent purchases (as in the demo seed): history is what settles a generic word like "cement".
  recentProductIds: (id) => new Set({
    1: [productId('AP-PRM-1L')], 2: [productId('JK-PTY-20KG')], 5: [productId('UT-CEM-50KG')],
    7: [productId('AP-ROY-4L')], 8: [productId('AC-CEM-50KG')],
  }[id] || []),
  ...extra,
});
