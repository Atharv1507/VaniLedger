import { getDb } from '../db/connection.js';

const SELECT = `SELECT p.*, c.name AS customer_name, c.display_phone, c.phone_key FROM payments p JOIN customers c ON c.id = p.customer_id`;

const Payment = {
  create({ customerId, amount, dueDate = null, note = null, status = 'pending', createdAt = null, collectedAt = null }) {
    const info = getDb().prepare(`INSERT INTO payments (customer_id, amount, due_date, note, status, created_at, collected_at)
      VALUES (?, ?, ?, ?, ?, COALESCE(?, strftime('%Y-%m-%dT%H:%M:%fZ','now')), ?)`).run(customerId, amount, dueDate, note, status, createdAt, collectedAt);
    return Payment.findById(info.lastInsertRowid);
  },
  findById(id) {
    return getDb().prepare(`${SELECT} WHERE p.id = ?`).get(id);
  },
  setStatus(id, status) {
    getDb().prepare(`UPDATE payments SET status = ?, collected_at = CASE WHEN ? = 'collected' THEN strftime('%Y-%m-%dT%H:%M:%fZ','now') ELSE NULL END WHERE id = ?`).run(status, status, id);
    return Payment.findById(id);
  },
  /** All money still owed, oldest due date first. */
  pendingQueue() {
    return getDb().prepare(`${SELECT} WHERE p.status = 'pending' ORDER BY p.due_date IS NULL, p.due_date, p.created_at`).all();
  },
  forCustomer(customerId) {
    return getDb().prepare(`${SELECT} WHERE p.customer_id = ? ORDER BY p.created_at DESC`).all(customerId);
  },
  /**
   * Money received: settle pending dues oldest-first, splitting the last one if the
   * payment only covers part of it. Returns how much was applied.
   */
  applyReceipt(customerId, amount) {
    const db = getDb();
    let left = amount;
    db.transaction(() => {
      const dues = db.prepare("SELECT * FROM payments WHERE customer_id = ? AND status = 'pending' ORDER BY due_date IS NULL, due_date, created_at").all(customerId);
      for (const due of dues) {
        if (left <= 0) break;
        if (due.amount <= left) {
          Payment.setStatus(due.id, 'collected');
          left -= due.amount;
        } else {
          db.prepare('UPDATE payments SET amount = ? WHERE id = ?').run(due.amount - left, due.id);
          Payment.create({ customerId, amount: left, dueDate: due.due_date, note: 'Part payment', status: 'collected', collectedAt: new Date().toISOString() });
          left = 0;
        }
      }
    })();
    return amount - left;
  },
};

export default Payment;
