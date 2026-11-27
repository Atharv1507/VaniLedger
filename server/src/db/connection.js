import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import Database from 'better-sqlite3';
import config from '../config/index.js';

const here = path.dirname(fileURLToPath(import.meta.url));
let db;

export function getDb() {
  if (db) return db;
  if (config.dbPath !== ':memory:') fs.mkdirSync(path.dirname(config.dbPath), { recursive: true });
  db = new Database(config.dbPath);
  db.pragma('journal_mode = WAL');
  db.pragma('foreign_keys = ON');
  db.exec(fs.readFileSync(path.join(here, 'schema.sql'), 'utf8'));
  migrate(db);
  return db;
}

/** Small forward-only migrations for databases created by earlier versions. */
function migrate(d) {
  const cols = d.prepare('PRAGMA table_info(orders)').all().map((c) => c.name);
  if (!cols.includes('group_id')) d.exec('ALTER TABLE orders ADD COLUMN group_id INTEGER');
  d.exec('UPDATE orders SET group_id = id WHERE group_id IS NULL');
  d.exec('CREATE INDEX IF NOT EXISTS idx_orders_group ON orders(group_id)');
  const pcols = d.prepare('PRAGMA table_info(products)').all().map((c) => c.name);
  const fcols = d.prepare('PRAGMA table_info(followups)').all().map((c) => c.name);
  if (!fcols.includes('message')) d.exec('ALTER TABLE followups ADD COLUMN message TEXT');
  if (!pcols.includes('origin')) d.exec("ALTER TABLE products ADD COLUMN origin TEXT NOT NULL DEFAULT 'catalog'");
}

/** Wipe every table (used by demo reset and the seed script). */
export function clearAll() {
  const d = getDb();
  const tables = ['decisions', 'timeline_events', 'voice_notes', 'whatsapp_messages', 'followups', 'payments',
    'orders', 'duplicate_dismissals', 'customers', 'contacts', 'products', 'settings'];
  d.transaction(() => {
    for (const t of tables) d.prepare(`DELETE FROM ${t}`).run();
    d.prepare("DELETE FROM sqlite_sequence").run();
  })();
}

export function closeDb() {
  if (db) { db.close(); db = undefined; }
}
