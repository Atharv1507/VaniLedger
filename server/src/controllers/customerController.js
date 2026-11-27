import Customer from '../models/Customer.js';
import Order from '../models/Order.js';
import Payment from '../models/Payment.js';
import FollowUp from '../models/FollowUp.js';
import WhatsAppMessage from '../models/WhatsAppMessage.js';
import TimelineEvent from '../models/TimelineEvent.js';
import { findDuplicateCustomers } from '../services/dedupe.js';
import { groupOrders } from '../services/orderGroups.js';
import { phoneKey, isValidIndianMobile } from '../services/phone.js';
import { badRequest, notFound } from '../utils/httpError.js';

export function listCustomers(req, res) {
  const customers = Customer.all();
  const duplicates = findDuplicateCustomers(customers, Customer.dismissedPairs()).map((d) => ({
    a: { id: d.a.id, name: d.a.name, display_phone: d.a.display_phone },
    b: { id: d.b.id, name: d.b.name, display_phone: d.b.display_phone },
    score: d.score,
  }));
  res.json({ customers, duplicates });
}

/** Customer profile with the split timeline (calls & voice notes | WhatsApp). */
export function getCustomer(req, res) {
  const id = Number(req.params.id);
  const customer = Customer.findById(id);
  if (!customer) throw notFound('Customer not found');
  const timeline = TimelineEvent.forCustomer(id);
  res.json({
    customer,
    orders: Order.forCustomer(id),
    orderGroups: groupOrders(Order.forCustomer(id)).sort((a, b) => (a.created_at < b.created_at ? 1 : -1)),
    payments: Payment.forCustomer(id),
    followups: FollowUp.forCustomer(id),
    whatsapp: WhatsAppMessage.forCustomer(id),
    timeline,
  });
}

export function createCustomer(req, res) {
  const { name, phone, business, city } = req.body || {};
  if (!name || !String(name).trim()) throw badRequest('Name is required');
  if (!isValidIndianMobile(phone)) throw badRequest('Enter a valid 10-digit mobile number');
  const existing = Customer.findByPhone(phone);
  if (existing) {
    Customer.addAlias(existing.id, name);
    return res.json({ customer: Customer.findById(existing.id), merged: true });
  }
  res.status(201).json({ customer: Customer.create({ name, phone, business, city, createdFrom: 'manual' }), merged: false });
}

/**
 * Import picked phone contacts. One profile per number: a number that already exists is
 * merged (its name becomes an alias) instead of creating a duplicate.
 */
export function importContacts(req, res) {
  const contacts = Array.isArray(req.body?.contacts) ? req.body.contacts : [];
  if (!contacts.length) throw badRequest('No contacts selected');
  const result = { created: [], merged: [], skipped: [] };
  for (const c of contacts.slice(0, 500)) {
    const phone = Array.isArray(c.tel) ? c.tel[0] : (c.phone || c.tel);
    const name = Array.isArray(c.name) ? c.name[0] : c.name;
    if (!name || !isValidIndianMobile(phone)) { result.skipped.push({ name: name || '(no name)', reason: 'invalid-number' }); continue; }
    const existing = Customer.findByPhone(phone);
    if (existing) {
      Customer.addAlias(existing.id, name);
      result.merged.push({ id: existing.id, name: existing.name, as: name });
    } else {
      const created = Customer.create({ name, phone, business: c.business || null, city: c.city || null, createdFrom: 'contacts' });
      result.created.push({ id: created.id, name: created.name, phone_key: phoneKey(phone) });
    }
  }
  res.json(result);
}

export function updateCustomer(req, res) {
  const c = Customer.update(Number(req.params.id), req.body || {});
  if (!c) throw notFound('Customer not found');
  res.json({ customer: c });
}

export function deleteCustomer(req, res) {
  if (!Customer.remove(Number(req.params.id))) throw notFound('Customer not found');
  res.json({ deleted: true });
}

export function mergeCustomers(req, res) {
  const { keepId, dropId } = req.body || {};
  if (!keepId || !dropId || keepId === dropId) throw badRequest('Choose two different customers');
  const merged = Customer.merge(Number(keepId), Number(dropId));
  if (!merged) throw notFound('Customer not found');
  res.json({ customer: merged });
}

export function dismissDuplicate(req, res) {
  const { aId, bId } = req.body || {};
  if (!aId || !bId) throw badRequest('aId and bId are required');
  Customer.dismissPair(Number(aId), Number(bId));
  res.json({ ok: true });
}
