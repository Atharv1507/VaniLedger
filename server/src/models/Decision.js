import { getDb } from '../db/connection.js';
import { parseJSON } from '../utils/json.js';

const SELECT = `
  SELECT d.*, c.name AS customer_name, c.display_phone, c.phone_key, m.body AS message_body, m.ts AS message_ts
  FROM decisions d
  JOIN customers c ON c.id = d.customer_id
  LEFT JOIN whatsapp_messages m ON m.id = d.message_id`;

const hydrate = (row) => row && ({ ...row, draft: parseJSON(row.draft, {}) });

const Decision = {
  create({ customerId, source = 'whatsapp', kind, messageId = null, draft, summary, reason = null }) {
    const info = getDb().prepare(`INSERT INTO decisions (customer_id, source, kind, message_id, draft, summary, reason)
      VALUES (?, ?, ?, ?, ?, ?, ?)`).run(customerId, source, kind, messageId, JSON.stringify(draft), summary, reason);
    return Decision.findById(info.lastInsertRowid);
  },
  findById(id) {
    return hydrate(getDb().prepare(`${SELECT} WHERE d.id = ?`).get(id));
  },
  pending() {
    return getDb().prepare(`${SELECT} WHERE d.status = 'pending' ORDER BY d.created_at DESC`).all().map(hydrate);
  },
  pendingCount() {
    return getDb().prepare("SELECT COUNT(*) AS n FROM decisions WHERE status = 'pending'").get().n;
  },
  resolve(id, status, draft = null) {
    getDb().prepare(`UPDATE decisions SET status = ?, resolved_at = strftime('%Y-%m-%dT%H:%M:%fZ','now')${draft ? ', draft = ?' : ''} WHERE id = ?`)
      .run(...(draft ? [status, JSON.stringify(draft), id] : [status, id]));
    return Decision.findById(id);
  },
};

export default Decision;
