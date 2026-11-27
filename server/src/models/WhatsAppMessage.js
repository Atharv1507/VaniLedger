import { getDb } from '../db/connection.js';

const SELECT = `SELECT m.*, p.name AS product_name FROM whatsapp_messages m LEFT JOIN products p ON p.id = m.product_id`;

const WhatsAppMessage = {
  create({ customerId, direction = 'in', body, kind = 'chat', productId = null, qty = null, price = null, linkedOrderId = null, ts = null }) {
    const info = getDb().prepare(`INSERT INTO whatsapp_messages (customer_id, direction, body, kind, product_id, qty, price, linked_order_id, ts)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, COALESCE(?, strftime('%Y-%m-%dT%H:%M:%fZ','now')))`).run(customerId, direction, body, kind, productId, qty, price, linkedOrderId, ts);
    return WhatsAppMessage.findById(info.lastInsertRowid);
  },
  findById(id) {
    return getDb().prepare(`${SELECT} WHERE m.id = ?`).get(id);
  },
  linkOrder(id, orderId) {
    getDb().prepare('UPDATE whatsapp_messages SET linked_order_id = ? WHERE id = ?').run(orderId, id);
  },
  /** The 30-day window the voice note is cross-referenced against. */
  recentForCustomer(customerId, sinceIso) {
    return getDb().prepare(`${SELECT} WHERE m.customer_id = ? AND m.ts >= ? ORDER BY m.ts DESC`).all(customerId, sinceIso);
  },
  forCustomer(customerId) {
    return getDb().prepare(`${SELECT} WHERE m.customer_id = ? ORDER BY m.ts ASC`).all(customerId);
  },
};

export default WhatsAppMessage;
