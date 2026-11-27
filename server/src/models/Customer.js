import { getDb } from '../db/connection.js';
import { parseJSON } from '../utils/json.js';
import { phoneKey, displayPhone } from '../services/phone.js';

const hydrate = (row) => row && ({
  ...row,
  aliases: parseJSON(row.aliases, []),
  alt_phones: parseJSON(row.alt_phones, []),
});

const LIST_SQL = `
  SELECT c.*,
    COALESCE((SELECT SUM(amount) FROM payments p WHERE p.customer_id = c.id AND p.status = 'pending'), 0) AS pending_amount,
    (SELECT COUNT(*) FROM orders o WHERE o.customer_id = c.id AND o.status = 'pending') AS open_orders,
    (SELECT MAX(ts) FROM timeline_events t WHERE t.customer_id = c.id) AS last_activity
  FROM customers c`;

const Customer = {
  all() {
    return getDb().prepare(`${LIST_SQL} ORDER BY COALESCE(last_activity, c.created_at) DESC`).all().map(hydrate);
  },

  /** Lightweight list for the parser (names + aliases only). */
  vocabulary() {
    return getDb().prepare('SELECT id, name, business, aliases FROM customers').all().map(hydrate);
  },

  findById(id) {
    return hydrate(getDb().prepare(`${LIST_SQL} WHERE c.id = ?`).get(id));
  },

  /** Match on the main number or any number absorbed through a merge. */
  findByPhone(raw) {
    const key = phoneKey(raw);
    if (!key) return null;
    const row = getDb().prepare(`
      SELECT * FROM customers
      WHERE phone_key = @key OR EXISTS (SELECT 1 FROM json_each(customers.alt_phones) WHERE value = @key)`).get({ key });
    return hydrate(row);
  },

  create({ name, phone, business = null, city = null, createdFrom = 'manual', aliases = [] }) {
    const info = getDb().prepare(`
      INSERT INTO customers (name, business, city, phone_key, display_phone, aliases, created_from)
      VALUES (?, ?, ?, ?, ?, ?, ?)`).run(name.trim(), business, city, phoneKey(phone), displayPhone(phone), JSON.stringify(aliases), createdFrom);
    return Customer.findById(info.lastInsertRowid);
  },

  addAlias(id, alias) {
    const c = Customer.findById(id);
    if (!c || !alias) return c;
    const clean = alias.trim();
    if (clean.toLowerCase() === c.name.toLowerCase() || c.aliases.some((a) => a.toLowerCase() === clean.toLowerCase())) return c;
    getDb().prepare('UPDATE customers SET aliases = ? WHERE id = ?').run(JSON.stringify([...c.aliases, clean]), id);
    return Customer.findById(id);
  },

  update(id, fields) {
    const allowed = ['name', 'business', 'city'];
    const sets = Object.keys(fields).filter((k) => allowed.includes(k));
    if (!sets.length) return Customer.findById(id);
    getDb().prepare(`UPDATE customers SET ${sets.map((k) => `${k} = @${k}`).join(', ')} WHERE id = @id`).run({ ...fields, id });
    return Customer.findById(id);
  },

  /** Right to erasure: removes the customer and (via cascade) every record about them. */
  remove(id) {
    return getDb().prepare('DELETE FROM customers WHERE id = ?').run(id).changes > 0;
  },

  /** Fold `dropId` into `keepId`: history moves over, names/numbers become aliases. */
  merge(keepId, dropId) {
    const db = getDb();
    const keep = Customer.findById(keepId);
    const drop = Customer.findById(dropId);
    if (!keep || !drop) return null;
    db.transaction(() => {
      for (const table of ['orders', 'payments', 'followups', 'whatsapp_messages', 'voice_notes', 'timeline_events']) {
        db.prepare(`UPDATE ${table} SET customer_id = ? WHERE customer_id = ?`).run(keepId, dropId);
      }
      const aliases = [...new Set([...keep.aliases, drop.name, ...drop.aliases])].filter((a) => a !== keep.name);
      const phones = [...new Set([...keep.alt_phones, drop.phone_key, ...drop.alt_phones])].filter((p) => p !== keep.phone_key);
      db.prepare('UPDATE customers SET aliases = ?, alt_phones = ? WHERE id = ?').run(JSON.stringify(aliases), JSON.stringify(phones), keepId);
      db.prepare('DELETE FROM customers WHERE id = ?').run(dropId);
    })();
    return Customer.findById(keepId);
  },

  dismissedPairs() {
    return new Set(getDb().prepare('SELECT a_id, b_id FROM duplicate_dismissals').all().map((r) => `${r.a_id}:${r.b_id}`));
  },

  dismissPair(aId, bId) {
    getDb().prepare('INSERT OR IGNORE INTO duplicate_dismissals (a_id, b_id) VALUES (?, ?)').run(Math.min(aId, bId), Math.max(aId, bId));
  },
};

export default Customer;
