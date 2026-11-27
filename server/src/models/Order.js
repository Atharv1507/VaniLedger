import { getDb } from '../db/connection.js';

const SELECT = `
  SELECT o.*, p.name AS product_name, p.sku, p.price AS unit_price, c.name AS customer_name, c.display_phone, c.phone_key
  FROM orders o
  JOIN customers c ON c.id = o.customer_id
  LEFT JOIN products p ON p.id = o.product_id`;

const Order = {
  create({ customerId, productId = null, qty = null, unit = null, deliveryDate = null, source = 'voice', note = null, mergedFrom = null, status = 'pending', createdAt = null, groupId = null }) {
    const db = getDb();
    const info = db.prepare(`
      INSERT INTO orders (customer_id, product_id, qty, unit, delivery_date, source, note, merged_from, status, created_at, updated_at, group_id)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, COALESCE(?, strftime('%Y-%m-%dT%H:%M:%fZ','now')), COALESCE(?, strftime('%Y-%m-%dT%H:%M:%fZ','now')), ?)`)
      .run(customerId, productId, qty, unit, deliveryDate, source, note, mergedFrom, status, createdAt, createdAt, groupId);
    if (!groupId) db.prepare('UPDATE orders SET group_id = id WHERE id = ?').run(info.lastInsertRowid);
    return Order.findById(info.lastInsertRowid);
  },
  findById(id) {
    return getDb().prepare(`${SELECT} WHERE o.id = ?`).get(id);
  },
  update(id, fields) {
    const allowed = ['product_id', 'qty', 'unit', 'delivery_date', 'status', 'note', 'merged_from', 'group_id'];
    const keys = Object.keys(fields).filter((k) => allowed.includes(k) && fields[k] !== undefined);
    if (!keys.length) return Order.findById(id);
    getDb().prepare(`UPDATE orders SET ${keys.map((k) => `${k} = @${k}`).join(', ')}, updated_at = strftime('%Y-%m-%dT%H:%M:%fZ','now') WHERE id = @id`).run({ ...fields, id });
    return Order.findById(id);
  },
  /** Latest open order for this customer + product (WhatsApp revisions update it). */
  openFor(customerId, productId) {
    return getDb().prepare(`${SELECT} WHERE o.customer_id = ? AND o.product_id = ? AND o.status = 'pending' ORDER BY o.created_at DESC LIMIT 1`).get(customerId, productId);
  },
  /** All line items of one order. */
  group(groupId) {
    return getDb().prepare(`${SELECT} WHERE o.group_id = ? ORDER BY o.id`).all(groupId);
  },
  /** Status / delivery date apply to the whole order; cancelled lines stay cancelled. */
  updateGroup(groupId, { status, deliveryDate }) {
    const db = getDb();
    db.transaction(() => {
      if (deliveryDate !== undefined) db.prepare("UPDATE orders SET delivery_date = ?, updated_at = strftime('%Y-%m-%dT%H:%M:%fZ','now') WHERE group_id = ?").run(deliveryDate || null, groupId);
      if (status) {
        // dispatch / cancel touch only open lines; re-open brings every line back.
        const from = status === 'pending' ? "status IN ('dispatched','cancelled')" : "status = 'pending'";
        db.prepare(`UPDATE orders SET status = ?, updated_at = strftime('%Y-%m-%dT%H:%M:%fZ','now') WHERE group_id = ? AND ${from}`).run(status, groupId);
      }
    })();
    return Order.group(groupId);
  },
  openForCustomer(customerId) {
    return getDb().prepare(`${SELECT} WHERE o.customer_id = ? AND o.status = 'pending' ORDER BY o.created_at DESC`).all(customerId);
  },
  /** Due today, overdue, or not yet scheduled. */
  dispatchQueue(today) {
    return getDb().prepare(`${SELECT} WHERE o.status = 'pending' AND (o.delivery_date IS NULL OR o.delivery_date <= ?) ORDER BY o.delivery_date IS NULL, o.delivery_date, o.created_at`).all(today);
  },
  upcoming(today, limit = 5) {
    return getDb().prepare(`${SELECT} WHERE o.status = 'pending' AND o.delivery_date > ? ORDER BY o.delivery_date LIMIT ?`).all(today, limit);
  },
  forCustomer(customerId) {
    return getDb().prepare(`${SELECT} WHERE o.customer_id = ? ORDER BY o.created_at DESC`).all(customerId);
  },
  recentProductIds(customerId, sinceIso) {
    return getDb().prepare('SELECT DISTINCT product_id FROM orders WHERE customer_id = ? AND product_id IS NOT NULL AND created_at >= ?').all(customerId, sinceIso).map((r) => r.product_id);
  },
};

export default Order;
