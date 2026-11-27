import { getDb } from '../db/connection.js';

const SELECT = `SELECT f.*, c.name AS customer_name, c.display_phone, c.phone_key FROM followups f JOIN customers c ON c.id = f.customer_id`;

const FollowUp = {
  create({ customerId, action, kind = 'call', dueDate = null, createdAt = null, message = null }) {
    const info = getDb().prepare(`INSERT INTO followups (customer_id, action, kind, due_date, created_at, message)
      VALUES (?, ?, ?, ?, COALESCE(?, strftime('%Y-%m-%dT%H:%M:%fZ','now')), ?)`).run(customerId, action, kind, dueDate, createdAt, message);
    return FollowUp.findById(info.lastInsertRowid);
  },
  findById(id) {
    return getDb().prepare(`${SELECT} WHERE f.id = ?`).get(id);
  },
  setStatus(id, status) {
    getDb().prepare('UPDATE followups SET status = ? WHERE id = ?').run(status, id);
    return FollowUp.findById(id);
  },
  dueQueue(today) {
    return getDb().prepare(`${SELECT} WHERE f.status = 'open' AND (f.due_date IS NULL OR f.due_date <= ?) ORDER BY f.due_date IS NULL, f.due_date`).all(today);
  },
  forCustomer(customerId) {
    return getDb().prepare(`${SELECT} WHERE f.customer_id = ? ORDER BY f.status = 'done', f.due_date`).all(customerId);
  },
};

export default FollowUp;
