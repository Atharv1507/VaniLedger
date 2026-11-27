import { getDb } from '../db/connection.js';
import { parseJSON } from '../utils/json.js';

const DEFAULTS = {
  language: 'en',
  onboarded: false,
  merchantName: 'Shree Ganesh Paints & Hardware',
  merchantCity: 'Indore',
};

const Settings = {
  all() {
    const out = { ...DEFAULTS };
    for (const r of getDb().prepare('SELECT key, value FROM settings').all()) out[r.key] = parseJSON(r.value, r.value);
    return out;
  },
  get(key) {
    const row = getDb().prepare('SELECT value FROM settings WHERE key = ?').get(key);
    return row ? parseJSON(row.value, row.value) : DEFAULTS[key];
  },
  set(key, value) {
    getDb().prepare('INSERT INTO settings (key, value) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value').run(key, JSON.stringify(value));
  },
};

export default Settings;
