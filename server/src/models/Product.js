import { getDb } from '../db/connection.js';
import { parseJSON } from '../utils/json.js';

const hydrate = (row) => row && ({ ...row, aliases: parseJSON(row.aliases, []) });

const Product = {
  all() {
    return getDb().prepare('SELECT * FROM products ORDER BY brand, name').all().map(hydrate);
  },
  findById(id) {
    return hydrate(getDb().prepare('SELECT * FROM products WHERE id = ?').get(id));
  },
  count() {
    return getDb().prepare('SELECT COUNT(*) AS n FROM products').get().n;
  },
  search(q) {
    const like = `%${String(q || '').toLowerCase()}%`;
    return getDb().prepare(`SELECT * FROM products WHERE lower(name) LIKE ? OR lower(sku) LIKE ? OR lower(aliases) LIKE ? OR lower(COALESCE(brand,'')) LIKE ? ORDER BY name`)
      .all(like, like, like, like).map(hydrate);
  },

  /** CSV import: insert new SKUs, update existing ones (aliases are merged, never lost). */
  upsertMany(rows) {
    const db = getDb();
    const find = db.prepare('SELECT * FROM products WHERE sku = ?');
    const insert = db.prepare('INSERT INTO products (sku, name, brand, unit, price, aliases) VALUES (@sku, @name, @brand, @unit, @price, @aliases)');
    const update = db.prepare('UPDATE products SET name = @name, brand = @brand, unit = @unit, price = COALESCE(@price, price), aliases = @aliases WHERE sku = @sku');
    let added = 0;
    let updated = 0;
    db.transaction(() => {
      for (const r of rows) {
        const existing = hydrate(find.get(r.sku));
        if (existing) {
          const aliases = [...new Set([...existing.aliases, ...r.aliases])];
          update.run({ ...r, aliases: JSON.stringify(aliases) });
          updated += 1;
        } else {
          insert.run({ ...r, aliases: JSON.stringify(r.aliases) });
          added += 1;
        }
      }
    })();
    return { added, updated };
  },

  /**
   * An item first seen in an order ("river sand") joins the catalog so it is recognised next time.
   * Re-uses an existing product with the same name instead of duplicating it.
   */
  ensureFromOrder({ name, unit = 'piece', heard = null }) {
    const db = getDb();
    const clean = String(name || '').trim().replace(/\s+/g, ' ').slice(0, 80);
    if (!clean) return null;
    const existing = db.prepare('SELECT * FROM products WHERE lower(name) = lower(?)').get(clean);
    if (existing) return { product: hydrate(existing), created: false };
    const base = `NEW-${clean.toUpperCase().replace(/[^A-Z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 20) || 'ITEM'}`;
    let sku = base;
    for (let n = 2; db.prepare('SELECT 1 FROM products WHERE sku = ?').get(sku); n += 1) sku = `${base}-${n}`;
    // The name as spoken becomes a nickname too, so the next order for it is matched with confidence.
    const aliases = [...new Set([clean.toLowerCase(), heard ? String(heard).toLowerCase() : null].filter(Boolean))];
    const info = db.prepare("INSERT INTO products (sku, name, unit, aliases, origin) VALUES (?, ?, ?, ?, 'order')").run(sku, clean, unit || 'piece', JSON.stringify(aliases));
    return { product: Product.findById(info.lastInsertRowid), created: true };
  },

  setAliases(id, aliases) {
    const clean = [...new Set(aliases.map((a) => String(a).trim()).filter(Boolean))];
    getDb().prepare('UPDATE products SET aliases = ? WHERE id = ?').run(JSON.stringify(clean), id);
    return Product.findById(id);
  },
};

export default Product;
