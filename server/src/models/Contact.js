import { getDb } from '../db/connection.js';
import { phoneKey } from '../services/phone.js';

/** The simulated phone address book shown when the real Contact Picker isn't available. */
const Contact = {
  all() {
    const rows = getDb().prepare('SELECT * FROM contacts ORDER BY name').all();
    const customerKeys = new Set();
    for (const c of getDb().prepare('SELECT phone_key, alt_phones FROM customers').all()) {
      customerKeys.add(c.phone_key);
      for (const p of JSON.parse(c.alt_phones || '[]')) customerKeys.add(p);
    }
    return rows.map((r) => ({ ...r, already_customer: customerKeys.has(phoneKey(r.phone)) }));
  },
  create({ name, phone, business = null, city = null }) {
    return getDb().prepare('INSERT INTO contacts (name, phone, business, city) VALUES (?, ?, ?, ?)').run(name, phone, business, city);
  },
};

export default Contact;
