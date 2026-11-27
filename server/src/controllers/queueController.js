import Order from '../models/Order.js';
import Payment from '../models/Payment.js';
import FollowUp from '../models/FollowUp.js';
import TimelineEvent from '../models/TimelineEvent.js';
import { itemsLabel } from '../services/orderGroups.js';
import Product from '../models/Product.js';
import { badRequest, notFound } from '../utils/httpError.js';

const inr = (n) => `₹${Number(n).toLocaleString('en-IN')}`;

export function updateOrder(req, res) {
  const id = Number(req.params.id);
  const before = Order.findById(id);
  if (!before) throw notFound('Order not found');
  const { status, delivery_date: deliveryDate, qty, unit, product_id: productId } = req.body || {};
  if (status && !['pending', 'dispatched', 'cancelled'].includes(status)) throw badRequest('Invalid status');
  if (qty !== undefined && (!Number.isFinite(Number(qty)) || Number(qty) <= 0)) throw badRequest('Quantity must be more than 0');
  const order = Order.update(id, {
    status, delivery_date: deliveryDate === '' ? null : deliveryDate, qty: qty === undefined ? undefined : Number(qty),
    unit: unit === undefined ? undefined : String(unit).trim() || null, product_id: productId === undefined ? undefined : Number(productId),
  });
  const lane = 'call';
  if (status === 'dispatched' && before.status !== 'dispatched') {
    TimelineEvent.add({ customerId: order.customer_id, lane, kind: 'order', refId: id, summary: `Dispatched: ${order.qty} ${order.unit || ''} ${order.product_name}` });
  } else if (status === 'cancelled' && before.status !== 'cancelled') {
    TimelineEvent.add({ customerId: order.customer_id, lane, kind: 'revision', refId: id, summary: `Order cancelled: ${before.qty} ${before.unit || ''} ${before.product_name}` });
  } else {
    const changes = [];
    if (order.qty !== before.qty || order.unit !== before.unit) changes.push(`${before.qty} ${before.unit || ''} → ${order.qty} ${order.unit || ''}`);
    if (order.product_id !== before.product_id) changes.push(`${before.product_name} → ${order.product_name}`);
    if (order.delivery_date !== before.delivery_date) changes.push(`delivery ${before.delivery_date || '–'} → ${order.delivery_date || '–'}`);
    if (status === 'pending' && before.status !== 'pending') changes.push('re-opened');
    if (changes.length) TimelineEvent.add({ customerId: order.customer_id, lane, kind: 'revision', refId: id, summary: `Order edited: ${changes.join(', ')}`.replace(/\s+/g, ' ') });
  }
  res.json({ order });
}

/** Whole-order changes: delivery date, dispatched / cancelled / re-opened. */
export function updateGroup(req, res) {
  const groupId = Number(req.params.groupId);
  const before = Order.group(groupId);
  if (!before.length) throw notFound('Order not found');
  const { status, delivery_date: deliveryDate } = req.body || {};
  if (status && !['pending', 'dispatched', 'cancelled'].includes(status)) throw badRequest('Invalid status');
  const after = Order.updateGroup(groupId, { status, deliveryDate });
  const customerId = before[0].customer_id;
  const label = itemsLabel(before.filter((i) => i.status !== 'cancelled'));
  if (status === 'dispatched') TimelineEvent.add({ customerId, lane: 'call', kind: 'order', refId: groupId, summary: `Dispatched: ${label}` });
  else if (status === 'cancelled') TimelineEvent.add({ customerId, lane: 'call', kind: 'revision', refId: groupId, summary: `Order cancelled: ${label}` });
  else if (status === 'pending') TimelineEvent.add({ customerId, lane: 'call', kind: 'revision', refId: groupId, summary: `Order re-opened: ${label}` });
  if (deliveryDate !== undefined && deliveryDate !== before[0].delivery_date) {
    TimelineEvent.add({ customerId, lane: 'call', kind: 'revision', refId: groupId, summary: `Delivery date changed: ${before[0].delivery_date || '–'} → ${deliveryDate || '–'}` });
  }
  res.json({ items: after });
}

/** Add a line item to an existing order. */
export function addGroupItem(req, res) {
  const groupId = Number(req.params.groupId);
  const rows = Order.group(groupId);
  if (!rows.length) throw notFound('Order not found');
  const { product_id: productIdIn, new_product_name: newName, qty, unit } = req.body || {};
  if (!(productIdIn || newName) || !(Number(qty) > 0)) throw badRequest('Choose an item and a quantity');
  const base = rows[0];
  let productId = productIdIn;
  if (!productId && newName) {
    const res = Product.ensureFromOrder({ name: newName, unit: unit || 'piece' });
    productId = res.product.id;
    if (res.created) TimelineEvent.add({ customerId: base.customer_id, lane: 'call', kind: 'catalog', summary: `New item added to catalog: ${res.product.name}` });
  }
  const item = Order.create({ customerId: base.customer_id, productId: Number(productId), qty: Number(qty), unit: unit || null, deliveryDate: base.delivery_date, source: 'manual', groupId });
  TimelineEvent.add({ customerId: base.customer_id, lane: 'call', kind: 'revision', refId: groupId, summary: `Item added to order: ${item.qty} ${item.unit || ''} ${item.product_name}` });
  res.status(201).json({ item });
}

export function updatePayment(req, res) {
  const id = Number(req.params.id);
  const before = Payment.findById(id);
  if (!before) throw notFound('Payment not found');
  const { status } = req.body || {};
  if (!['pending', 'collected'].includes(status)) throw badRequest('Invalid status');
  const payment = Payment.setStatus(id, status);
  if (status === 'collected' && before.status !== 'collected') {
    TimelineEvent.add({ customerId: payment.customer_id, lane: 'call', kind: 'payment', refId: id, summary: `Payment received ${inr(payment.amount)}` });
  }
  res.json({ payment });
}

export function updateFollowup(req, res) {
  const id = Number(req.params.id);
  if (!FollowUp.findById(id)) throw notFound('Follow-up not found');
  const { status } = req.body || {};
  if (!['open', 'done'].includes(status)) throw badRequest('Invalid status');
  const followup = FollowUp.setStatus(id, status);
  if (status === 'done') TimelineEvent.add({ customerId: followup.customer_id, lane: 'call', kind: 'followup', refId: id, summary: `Done: ${followup.action}` });
  res.json({ followup });
}
