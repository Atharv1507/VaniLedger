import { getDb } from '../db/connection.js';

const TimelineEvent = {
  add({ customerId, lane, kind, summary, refId = null, ts = null }) {
    getDb().prepare(`INSERT INTO timeline_events (customer_id, lane, kind, summary, ref_id, ts)
      VALUES (?, ?, ?, ?, ?, COALESCE(?, strftime('%Y-%m-%dT%H:%M:%fZ','now')))`).run(customerId, lane, kind, summary, refId, ts);
  },
  forCustomer(customerId) {
    return getDb().prepare('SELECT * FROM timeline_events WHERE customer_id = ? ORDER BY ts DESC, id DESC').all(customerId);
  },
  recent(limit = 8) {
    return getDb().prepare(`SELECT t.*, c.name AS customer_name FROM timeline_events t JOIN customers c ON c.id = t.customer_id ORDER BY t.ts DESC, t.id DESC LIMIT ?`).all(limit);
  },
};

export default TimelineEvent;
