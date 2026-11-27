import Product from '../models/Product.js';
import { parseCatalogCsv, CSV_COLUMNS } from '../services/catalogImport.js';
import { loadCatalogFile } from '../db/seed.js';
import { badRequest, notFound } from '../utils/httpError.js';

export function listCatalog(req, res) {
  const products = req.query.q ? Product.search(req.query.q) : Product.all();
  res.json({ products, total: Product.count(), columns: CSV_COLUMNS });
}

const csvText = (req) => {
  if (req.file?.buffer) return req.file.buffer.toString('utf8');
  if (typeof req.body?.csv === 'string') return req.body.csv;
  throw badRequest('Attach a .csv file');
};

/** Validate without saving – powers the preview step before import. */
export function previewCsv(req, res) {
  const { rows, errors } = parseCatalogCsv(csvText(req));
  res.json({ rows: rows.slice(0, 8), validCount: rows.length, errors });
}

export function importCsv(req, res) {
  const { rows, errors } = parseCatalogCsv(csvText(req));
  if (!rows.length) return res.status(400).json({ error: 'No valid rows to import', code: 'NO_VALID_ROWS', errors });
  const { added, updated } = Product.upsertMany(rows);
  res.json({ added, updated, skipped: errors.filter((e) => !e.warning).length, errors, total: Product.count() });
}

export function sampleCsv(req, res) {
  res.setHeader('Content-Type', 'text/csv; charset=utf-8');
  res.setHeader('Content-Disposition', 'attachment; filename="vaniledger-catalog-sample.csv"');
  res.send(loadCatalogFile());
}

export function updateAliases(req, res) {
  const { aliases } = req.body || {};
  if (!Array.isArray(aliases)) throw badRequest('aliases must be a list');
  const p = Product.setAliases(Number(req.params.id), aliases);
  if (!p) throw notFound('Product not found');
  res.json({ product: p });
}
