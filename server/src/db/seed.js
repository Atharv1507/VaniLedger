import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import config from '../config/index.js';
import { getDb, clearAll } from './connection.js';
import Customer from '../models/Customer.js';
import Contact from '../models/Contact.js';
import Product from '../models/Product.js';
import Order from '../models/Order.js';
import Payment from '../models/Payment.js';
import FollowUp from '../models/FollowUp.js';
import WhatsAppMessage from '../models/WhatsAppMessage.js';
import TimelineEvent from '../models/TimelineEvent.js';
import Settings from '../models/Settings.js';
import { parseCatalogCsv } from '../services/catalogImport.js';
import { todayISO, addDays, timestampDaysAgo } from '../utils/date.js';

/*
 * Demo merchant: a paint & hardware distributor in Indore who has used VaniLedger for a
 * month. All dates are relative to "today" so the dashboard is always populated.
 * Phone numbers are fictional.
 */

const CUSTOMERS = [
  { key: 'ramesh', name: 'Ramesh Traders', business: 'Ramesh Traders', city: 'Indore', phone: '+91 98260 41001', aliases: ['Ramesh Gupta'] },
  { key: 'suresh', name: 'Suresh Hardware', business: 'Suresh Hardware', city: 'Dewas', phone: '98260 41002', aliases: ['Suresh Jain'] },
  { key: 'patel', name: 'Patel Paint House', business: 'Patel Paint House', city: 'Ujjain', phone: '98250 41003', aliases: ['Kirit Patel'] },
  { key: 'patel2', name: 'Patel Paints House', business: 'Patel Paints House', city: 'Ujjain', phone: '99090 41004', aliases: [] },
  { key: 'shinde', name: 'Shinde Builders', business: 'Shinde Builders', city: 'Indore', phone: '98220 41005', aliases: ['Mahesh Shinde'] },
  { key: 'murugan', name: 'Murugan Constructions', business: 'Murugan Constructions', city: 'Indore', phone: '98400 41006', aliases: ['Murugan Anna'] },
  { key: 'gowda', name: 'Gowda Interiors', business: 'Gowda Interiors', city: 'Indore', phone: '98450 41007', aliases: ['Prakash Gowda'] },
  { key: 'khan', name: 'Khan Contractors', business: 'Khan Contractors', city: 'Mhow', phone: '98270 41008', aliases: ['Imran Khan'] },
];

const EXTRA_CONTACTS = [
  { name: 'Ramesh Traders (Office)', phone: '0982 604 1001', business: 'Ramesh Traders' }, // same number → auto-merge
  { name: 'Agarwal Sons Hardware', phone: '98930 52011', business: 'Agarwal Sons' },
  { name: 'Anil Tiles & Sanitary', phone: '98931 52012', business: 'Anil Tiles' },
  { name: 'Deepak Plywood', phone: '98932 52013', business: 'Deepak Plywood' },
  { name: 'Joshi Electricals', phone: '98933 52014', business: 'Joshi Electricals' },
  { name: 'Kulkarni Furniture', phone: '98224 52015', business: 'Kulkarni Furniture' },
  { name: 'Lakshmi Agencies', phone: '98404 52016', business: 'Lakshmi Agencies' },
  { name: 'Mehta Steel Traders', phone: '98255 52017', business: 'Mehta Steel' },
  { name: 'Naik Constructions', phone: '98456 52018', business: 'Naik Constructions' },
  { name: 'Reddy Infra Projects', phone: '98497 52019', business: 'Reddy Infra' },
  { name: 'Singh Painting Contractor', phone: '98938 52020', business: 'Singh Painters' },
  { name: 'Iyer Interiors', phone: '98409 52021', business: 'Iyer Interiors' },
  { name: 'Desai Hardware', phone: '98250 52022', business: 'Desai Hardware' },
  { name: 'Verma Glass House', phone: '98931 52023', business: 'Verma Glass' },
  { name: 'Rakesh Transport (Tempo)', phone: '98935 52024', business: 'Rakesh Transport' },
  { name: 'Ramesh Bhai Traders', phone: '98939 52025', business: 'Ramesh Bhai Traders' }, // similar name, new number → duplicate card
];

export function loadCatalogFile() {
  const file = path.join(config.seedDir, 'catalog.csv');
  return fs.readFileSync(file, 'utf8');
}

export function seedDatabase({ reset = false } = {}) {
  const db = getDb();
  if (reset) clearAll();
  if (db.prepare('SELECT COUNT(*) AS n FROM products').get().n > 0) return { seeded: false };

  const today = todayISO();
  const { rows } = parseCatalogCsv(loadCatalogFile());
  Product.upsertMany(rows);
  const sku = (s) => db.prepare('SELECT * FROM products WHERE sku = ?').get(s);

  const c = {};
  db.transaction(() => {
    for (const cu of CUSTOMERS) {
      Contact.create({ name: cu.name, phone: cu.phone, business: cu.business, city: cu.city });
      c[cu.key] = Customer.create({ name: cu.name, phone: cu.phone, business: cu.business, city: cu.city, createdFrom: 'seed', aliases: cu.aliases });
    }
    for (const ct of EXTRA_CONTACTS) Contact.create(ct);

    const order = (cust, s, qty, unit, deliveryOffset, daysAgo, status = 'pending', source = 'voice', hour = 11) => {
      const product = sku(s);
      const o = Order.create({
        customerId: cust.id, productId: product.id, qty, unit, deliveryDate: deliveryOffset == null ? null : addDays(today, deliveryOffset),
        source, status, createdAt: timestampDaysAgo(daysAgo, hour),
      });
      TimelineEvent.add({
        customerId: cust.id, lane: source === 'whatsapp' ? 'whatsapp' : 'call', kind: 'order', refId: o.id,
        summary: `Order: ${qty} ${unit} ${product.name}${status === 'dispatched' ? ' · dispatched' : ''}`, ts: timestampDaysAgo(daysAgo, hour, 5),
      });
      return o;
    };
    const pay = (cust, amount, dueOffset, daysAgo, status = 'pending', note = null) => {
      Payment.create({ customerId: cust.id, amount, dueDate: addDays(today, dueOffset), status, note, createdAt: timestampDaysAgo(daysAgo, 12), collectedAt: status === 'collected' ? timestampDaysAgo(Math.max(0, daysAgo - 3), 17) : null });
      TimelineEvent.add({ customerId: cust.id, lane: 'call', kind: 'payment', summary: status === 'collected' ? `Payment received ₹${amount.toLocaleString('en-IN')}` : `₹${amount.toLocaleString('en-IN')} pending`, ts: timestampDaysAgo(daysAgo, 12, 2) });
    };
    const wa = (cust, body, daysAgo, hour, extra = {}) => {
      const m = WhatsAppMessage.create({ customerId: cust.id, body, ts: timestampDaysAgo(daysAgo, hour, 10), ...extra, productId: extra.sku ? sku(extra.sku).id : null });
      TimelineEvent.add({ customerId: cust.id, lane: 'whatsapp', kind: extra.kind === 'quote' ? 'quote' : 'message', refId: m.id, summary: `${extra.direction === 'out' ? 'You' : cust.name.split(' ')[0]}: ${body}`, ts: timestampDaysAgo(daysAgo, hour, 10) });
      return m;
    };
    const call = (cust, daysAgo, hour, mins) => TimelineEvent.add({ customerId: cust.id, lane: 'call', kind: 'call', summary: `Call · ${mins} min`, ts: timestampDaysAgo(daysAgo, hour) });
    const fu = (cust, action, kind, dueOffset, daysAgo) => {
      FollowUp.create({ customerId: cust.id, action, kind, dueDate: addDays(today, dueOffset), createdAt: timestampDaysAgo(daysAgo, 10) });
      TimelineEvent.add({ customerId: cust.id, lane: 'call', kind: 'followup', summary: `Follow-up: ${action}`, ts: timestampDaysAgo(daysAgo, 10, 1) });
    };

    // Ramesh: overdue balance + this morning's WhatsApp quote request for primer 1L (the merge demo)
    order(c.ramesh, 'AP-TRC-10L', 6, 'bucket', -12, 14, 'dispatched');
    pay(c.ramesh, 12500, -3, 14);
    call(c.ramesh, 6, 16, 4);
    wa(c.ramesh, 'Bhai Asian Paints primer 1L ka rate bhejo, 10 box chahiye', 0, 9, { kind: 'quote', sku: 'AP-PRM-1L', qty: 10 });
    wa(c.ramesh, 'Primer 1L ₹1,850 per box (12 x 1L). Same as last time.', 0, 9, { direction: 'out', kind: 'quote', sku: 'AP-PRM-1L', price: 1850 });

    // Suresh: one order with three items due today, payment due today
    const sureshOrder = order(c.suresh, 'JK-PTY-20KG', 20, 'bag', 0, 2);
    for (const [s, q, u] of [['GN-ROL-9IN', 12, 'piece'], ['GN-BRS-4IN', 2, 'dozen']]) {
      Order.create({ customerId: c.suresh.id, productId: sku(s).id, qty: q, unit: u, deliveryDate: today, source: 'voice', groupId: sureshOrder.group_id, createdAt: timestampDaysAgo(2, 11) });
    }
    pay(c.suresh, 8000, 0, 9);
    wa(c.suresh, 'Putty kal tak pahuncha dena please, site pe kaam ruka hai', 1, 18, { kind: 'chat', sku: 'JK-PTY-20KG' });

    // Patel: Apex order revised on WhatsApp from 5 to 8 buckets
    const apex = order(c.patel, 'AP-APX-20L', 5, 'bucket', 0, 3, 'pending', 'voice');
    const rev = wa(c.patel, 'Apex 5 nahi 8 bucket kar dena, naya site mila hai', 1, 15, { kind: 'revision', sku: 'AP-APX-20L', qty: 8 });
    Order.update(apex.id, { qty: 8 });
    WhatsAppMessage.linkOrder(rev.id, apex.id);
    TimelineEvent.add({ customerId: c.patel.id, lane: 'whatsapp', kind: 'revision', refId: apex.id, summary: 'Order updated from WhatsApp: Apex 5 → 8 bucket', ts: timestampDaysAgo(1, 15, 12) });
    pay(c.patel, 18000, 5, 3);

    // Shinde: quote follow-up today, cement delivery tomorrow
    order(c.shinde, 'UT-CEM-50KG', 50, 'bag', 1, 1);
    fu(c.shinde, 'Share quote for 200 bag cement (new site)', 'quote', 0, 1);
    call(c.shinde, 1, 11, 7);

    // Murugan: payment due in 2 days, enamel delivered last week
    order(c.murugan, 'AP-ENM-1L', 10, 'tin', -5, 7, 'dispatched');
    pay(c.murugan, 22000, 2, 7);
    pay(c.murugan, 9500, -20, 25, 'collected');
    wa(c.murugan, 'Payment next week anna, client se aana baaki hai', 2, 19, { kind: 'payment' });

    // Gowda: overdue shade-card follow-up
    fu(c.gowda, 'Send Royale shade card + rate for 4L', 'quote', -1, 3);
    order(c.gowda, 'AP-ROY-4L', 12, 'can', -9, 10, 'dispatched');
    pay(c.gowda, 34800, -2, 10, 'collected');

    // Khan: yesterday's cement dispatch still pending (overdue), small payment due today
    order(c.khan, 'AC-CEM-50KG', 30, 'bag', -1, 2);
    pay(c.khan, 4500, 0, 6);
    call(c.khan, 2, 10, 3);

    // Older history so profiles feel lived-in
    order(c.suresh, 'GN-ROL-9IN', 24, 'piece', -18, 20, 'dispatched');
    pay(c.suresh, 4320, -15, 20, 'collected');
    order(c.patel, 'BG-WCO-10L', 6, 'bucket', -22, 24, 'dispatched', 'whatsapp');
    order(c.ramesh, 'PD-FIX-1KG', 2, 'box', -26, 28, 'dispatched');
  })();

  Settings.set('merchantName', 'Shree Ganesh Paints & Hardware');
  Settings.set('merchantCity', 'Indore');
  return { seeded: true };
}

// `npm run seed` → wipe and re-seed
if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const result = seedDatabase({ reset: process.argv.includes('--reset') });
  console.log(result.seeded ? 'Database seeded.' : 'Database already has data (use --reset).');
}
