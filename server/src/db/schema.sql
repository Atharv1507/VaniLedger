-- VaniLedger schema. Audio is never stored: only transcripts and structured fields.
CREATE TABLE IF NOT EXISTS settings (
  key   TEXT PRIMARY KEY,
  value TEXT
);

CREATE TABLE IF NOT EXISTS customers (
  id            INTEGER PRIMARY KEY AUTOINCREMENT,
  name          TEXT NOT NULL,
  business      TEXT,
  city          TEXT,
  phone_key     TEXT NOT NULL UNIQUE,      -- normalised 10-digit number, the identity key
  display_phone TEXT,
  aliases       TEXT NOT NULL DEFAULT '[]', -- other names this person was saved / spoken as
  alt_phones    TEXT NOT NULL DEFAULT '[]', -- numbers absorbed through merges
  created_from  TEXT NOT NULL DEFAULT 'manual', -- contacts | call | whatsapp | manual | seed
  created_at    TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now'))
);

-- Simulated phone address book (stands in for the device contact list on desktop).
CREATE TABLE IF NOT EXISTS contacts (
  id       INTEGER PRIMARY KEY AUTOINCREMENT,
  name     TEXT NOT NULL,
  phone    TEXT NOT NULL,
  business TEXT,
  city     TEXT
);

CREATE TABLE IF NOT EXISTS products (
  id         INTEGER PRIMARY KEY AUTOINCREMENT,
  sku        TEXT NOT NULL UNIQUE,
  name       TEXT NOT NULL,
  brand      TEXT,
  unit       TEXT NOT NULL DEFAULT 'piece',
  price      REAL,
  aliases    TEXT NOT NULL DEFAULT '[]',
  origin     TEXT NOT NULL DEFAULT 'catalog',     -- catalog | order (added from an order)
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now'))
);

CREATE TABLE IF NOT EXISTS orders (
  id            INTEGER PRIMARY KEY AUTOINCREMENT,
  customer_id   INTEGER NOT NULL REFERENCES customers(id) ON DELETE CASCADE,
  product_id    INTEGER REFERENCES products(id) ON DELETE SET NULL,
  qty           REAL,
  unit          TEXT,
  delivery_date TEXT,
  status        TEXT NOT NULL DEFAULT 'pending',  -- pending | dispatched | cancelled
  source        TEXT NOT NULL DEFAULT 'voice',    -- voice | whatsapp | manual | seed
  note          TEXT,
  merged_from   INTEGER,                          -- whatsapp_messages.id it was linked with
  group_id      INTEGER,                          -- line items of one order share a group_id
  created_at    TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')),
  updated_at    TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now'))
);

CREATE TABLE IF NOT EXISTS payments (
  id          INTEGER PRIMARY KEY AUTOINCREMENT,
  customer_id INTEGER NOT NULL REFERENCES customers(id) ON DELETE CASCADE,
  amount      REAL NOT NULL,
  due_date    TEXT,
  status      TEXT NOT NULL DEFAULT 'pending',    -- pending | collected
  note        TEXT,
  created_at  TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')),
  collected_at TEXT
);

CREATE TABLE IF NOT EXISTS followups (
  id          INTEGER PRIMARY KEY AUTOINCREMENT,
  customer_id INTEGER NOT NULL REFERENCES customers(id) ON DELETE CASCADE,
  action      TEXT NOT NULL,
  kind        TEXT NOT NULL DEFAULT 'call',       -- call | quote | collect | visit
  message     TEXT,                               -- ready-to-send WhatsApp reply (e.g. the rate)
  due_date    TEXT,
  status      TEXT NOT NULL DEFAULT 'open',       -- open | done
  created_at  TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now'))
);

-- Only messages from numbers that belong to a customer in the app are ever stored.
CREATE TABLE IF NOT EXISTS whatsapp_messages (
  id              INTEGER PRIMARY KEY AUTOINCREMENT,
  customer_id     INTEGER NOT NULL REFERENCES customers(id) ON DELETE CASCADE,
  direction       TEXT NOT NULL DEFAULT 'in',     -- in | out
  body            TEXT NOT NULL,
  kind            TEXT NOT NULL DEFAULT 'chat',   -- chat | quote | order | revision | payment
  product_id      INTEGER REFERENCES products(id) ON DELETE SET NULL,
  qty             REAL,
  price           REAL,
  linked_order_id INTEGER REFERENCES orders(id) ON DELETE SET NULL,
  ts              TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now'))
);

CREATE TABLE IF NOT EXISTS voice_notes (
  id          INTEGER PRIMARY KEY AUTOINCREMENT,
  customer_id INTEGER REFERENCES customers(id) ON DELETE CASCADE,
  transcript  TEXT NOT NULL,
  language    TEXT,
  fields      TEXT NOT NULL DEFAULT '{}',
  created_at  TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now'))
);

-- Split timeline: lane "call" (calls + voice notes) vs lane "whatsapp".
CREATE TABLE IF NOT EXISTS timeline_events (
  id          INTEGER PRIMARY KEY AUTOINCREMENT,
  customer_id INTEGER NOT NULL REFERENCES customers(id) ON DELETE CASCADE,
  lane        TEXT NOT NULL,                      -- call | whatsapp
  kind        TEXT NOT NULL,                      -- call | voice_note | order | revision | payment | quote | merge | message | followup
  summary     TEXT NOT NULL,
  ref_id      INTEGER,
  ts          TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now'))
);

CREATE TABLE IF NOT EXISTS duplicate_dismissals (
  a_id INTEGER NOT NULL,
  b_id INTEGER NOT NULL,
  PRIMARY KEY (a_id, b_id)
);

CREATE INDEX IF NOT EXISTS idx_orders_customer   ON orders(customer_id);
CREATE INDEX IF NOT EXISTS idx_payments_customer ON payments(customer_id);
CREATE INDEX IF NOT EXISTS idx_wa_customer_ts    ON whatsapp_messages(customer_id, ts);
CREATE INDEX IF NOT EXISTS idx_timeline_customer ON timeline_events(customer_id, ts);

-- Pending decisions: anything the app is not sure about waits here for the merchant.
CREATE TABLE IF NOT EXISTS decisions (
  id              INTEGER PRIMARY KEY AUTOINCREMENT,
  customer_id     INTEGER NOT NULL REFERENCES customers(id) ON DELETE CASCADE,
  source          TEXT NOT NULL DEFAULT 'whatsapp',   -- whatsapp | voice
  kind            TEXT NOT NULL,                      -- new_order | revise_order | cancel_order
  message_id      INTEGER REFERENCES whatsapp_messages(id) ON DELETE SET NULL,
  draft           TEXT NOT NULL,                      -- parsed fields (JSON), edited by the merchant before confirming
  summary         TEXT NOT NULL,
  reason          TEXT,                               -- why it needs a human
  status          TEXT NOT NULL DEFAULT 'pending',    -- pending | confirmed | dismissed
  created_at      TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')),
  resolved_at     TEXT
);
CREATE INDEX IF NOT EXISTS idx_decisions_status ON decisions(status, created_at);
