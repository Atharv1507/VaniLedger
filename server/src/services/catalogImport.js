import { parse } from 'csv-parse/sync';

export const CSV_COLUMNS = ['sku', 'name', 'brand', 'unit', 'price', 'aliases'];
const ALLOWED_UNITS = new Set(['box', 'bag', 'bucket', 'tin', 'can', 'kg', 'litre', 'piece', 'dozen', 'roll', 'packet', 'drum']);
const MAX_ROWS = 5000;

/**
 * Parse + validate a merchant catalog CSV. Bad rows are skipped with a reason instead of
 * failing the whole upload.
 */
export function parseCatalogCsv(input) {
  let records;
  try {
    records = parse(input, { columns: (h) => h.map((c) => String(c).trim().toLowerCase()), skip_empty_lines: true, trim: true, bom: true, relax_column_count: true });
  } catch (err) {
    return { rows: [], errors: [{ row: 0, reason: `Could not read CSV: ${err.message}` }], missingColumns: [] };
  }
  const header = records.length ? Object.keys(records[0]) : [];
  const missingColumns = ['sku', 'name'].filter((c) => !header.includes(c));
  if (missingColumns.length) return { rows: [], errors: [{ row: 1, reason: `Missing required column(s): ${missingColumns.join(', ')}` }], missingColumns };

  const rows = [];
  const errors = [];
  const seen = new Set();
  records.slice(0, MAX_ROWS).forEach((r, i) => {
    const rowNo = i + 2; // +1 header, +1 human counting
    const sku = String(r.sku || '').trim().toUpperCase();
    const name = String(r.name || '').trim();
    if (!sku) return errors.push({ row: rowNo, reason: 'SKU is empty' });
    if (!name) return errors.push({ row: rowNo, sku, reason: 'Name is empty' });
    if (seen.has(sku)) return errors.push({ row: rowNo, sku, reason: 'Duplicate SKU in this file' });
    let unit = String(r.unit || 'piece').trim().toLowerCase();
    if (!ALLOWED_UNITS.has(unit)) {
      errors.push({ row: rowNo, sku, reason: `Unknown unit "${unit}", saved as "piece"`, warning: true });
      unit = 'piece';
    }
    let price = null;
    if (r.price !== undefined && String(r.price).trim() !== '') {
      price = Number(String(r.price).replace(/[₹,\s]/g, ''));
      if (!Number.isFinite(price) || price < 0) return errors.push({ row: rowNo, sku, reason: `Invalid price "${r.price}"` });
    }
    const aliases = String(r.aliases || '').split('|').map((a) => a.trim()).filter(Boolean);
    seen.add(sku);
    rows.push({ sku, name, brand: String(r.brand || '').trim() || null, unit, price, aliases });
  });
  if (records.length > MAX_ROWS) errors.push({ row: MAX_ROWS + 2, reason: `Only the first ${MAX_ROWS} rows were read` });
  return { rows, errors, missingColumns: [] };
}
