import Order from '../models/Order.js';
import Payment from '../models/Payment.js';
import FollowUp from '../models/FollowUp.js';
import WhatsAppMessage from '../models/WhatsAppMessage.js';
import TimelineEvent from '../models/TimelineEvent.js';
import VoiceNote from '../models/VoiceNote.js';
import Customer from '../models/Customer.js';
import { getDb } from '../db/connection.js';
import Product from '../models/Product.js';
import { buildQuote } from './quote.js';
import { todayISO, addDays } from '../utils/date.js';
import { badRequest } from '../utils/httpError.js';

const inr = (n) => `₹${Number(n).toLocaleString('en-IN')}`;

/**
 * Turn a confirmed voice draft into ledger records. When the merchant tapped "Merge",
 * the voice note and the WhatsApp quote/order become one order (newest values win,
 * the older message stays in the timeline).
 */
export function confirmDraft(draft, { merge = null, source = 'voice' } = {}) {
  const customerId = draft.customer?.id;
  if (!customerId || !Customer.findById(customerId)) throw badRequest('Pick a customer before confirming', 'CUSTOMER_REQUIRED');
  const today = todayISO();
  const created = { orderId: null, paymentId: null, followupId: null, merged: false };
  const productId = draft.product?.id || null;
  const qty = draft.quantity?.value ?? null;
  const unit = draft.quantity?.unit || draft.product?.unit || null;
  const date = draft.deliveryDate?.value || null;
  const action = draft.action?.type || 'note';
  const lane = source === 'whatsapp' ? 'whatsapp' : 'call';
  if (['revise', 'cancel'].includes(action)) {
    const target = draft.target?.orderId ? Order.findById(draft.target.orderId) : null;
    if (!target || target.customer_id !== customerId) throw badRequest('Pick which order to change', 'ORDER_REQUIRED');
    if (target.status !== 'pending') throw badRequest('That order is no longer open', 'ORDER_CLOSED');
  }

  getDb().transaction(() => {
    if (source === 'voice') {
      const noteId = VoiceNote.create({ customerId, transcript: draft.transcript || '', language: draft.language, fields: {
        product: draft.product?.name, qty, unit, date, amount: draft.amount?.value, action,
      } });
      TimelineEvent.add({ customerId, lane: 'call', kind: 'voice_note', refId: noteId, summary: `Voice note: “${(draft.transcript || '').slice(0, 140)}”` });
    }

    if (action === 'revise') {
      const before = Order.findById(draft.target.orderId);
      const order = Order.update(before.id, {
        qty: qty ?? before.qty, unit: unit || before.unit, product_id: productId || before.product_id, delivery_date: date || before.delivery_date,
      });
      created.orderId = order.id;
      const changes = [];
      if (order.qty !== before.qty) changes.push(`${before.qty} → ${order.qty} ${order.unit || ''}`.trim());
      if (order.product_id !== before.product_id) changes.push(`${before.product_name} → ${order.product_name}`);
      if (order.delivery_date !== before.delivery_date) changes.push(`delivery ${before.delivery_date || '–'} → ${order.delivery_date}`);
      TimelineEvent.add({ customerId, lane, kind: 'revision', refId: order.id, summary: `Order changed (${source === 'whatsapp' ? 'from WhatsApp' : 'by voice'}): ${order.product_name}${changes.length ? ` · ${changes.join(', ')}` : ''}` });
    }
    if (action === 'cancel') {
      const order = Order.findById(draft.target.orderId);
      // "order cancel kar do" (no item named) cancels the whole order; naming an item cancels that line.
      const wholeOrder = draft.cancelWholeOrder ?? !(draft.items?.length && draft.items[0]?.product?.id);
      const rows = wholeOrder ? Order.group(order.group_id).filter((r) => r.status === 'pending') : [order];
      for (const r of rows) Order.update(r.id, { status: 'cancelled' });
      created.orderId = order.group_id;
      const label = rows.map((r) => `${r.qty} ${r.unit || ''} ${r.product_name}`.replace(/\s+/g, ' ')).join(', ');
      TimelineEvent.add({ customerId, lane, kind: 'revision', refId: order.group_id, summary: `${wholeOrder ? 'Order' : 'Item'} cancelled: ${label}` });
    }

    // New items confirmed by the merchant join the catalog first, then go on the order.
    const allLines = draft.items?.length ? draft.items : [{ product: draft.product, quantity: draft.quantity }];
    for (const it of allLines) {
      if (!it.product?.id && it.product?.newItem?.name && it.quantity?.value != null && action === 'dispatch') {
        const res = Product.ensureFromOrder({ name: it.product.newItem.name, unit: it.quantity.unit || 'piece', heard: it.product.newItem.heard });
        if (res) {
          it.product = { ...it.product, id: res.product.id, name: res.product.name, unit: res.product.unit, sku: res.product.sku };
          if (res.created) {
            created.newProducts = [...(created.newProducts || []), res.product.name];
            TimelineEvent.add({ customerId, lane, kind: 'catalog', summary: `New item added to catalog: ${res.product.name}` });
          }
        }
      }
    }
    const lines = allLines.filter((it) => it.product?.id && it.quantity?.value != null);
    if (action === 'dispatch' && lines.length) {
      let first = null;
      // A single item may be merged with the customer's WhatsApp quote/order for it.
      if (lines.length === 1 && merge?.action === 'merge' && merge.messageId) {
        const msg = WhatsAppMessage.findById(merge.messageId);
        if (msg && msg.customer_id === customerId) {
          const it = lines[0];
          const existing = msg.linked_order_id ? Order.findById(msg.linked_order_id) : null;
          if (existing && existing.status === 'pending') {
            first = Order.update(existing.id, { qty: it.quantity.value, unit: it.quantity.unit || it.product.unit, delivery_date: date || existing.delivery_date, merged_from: msg.id });
          } else {
            first = Order.create({ customerId, productId: it.product.id, qty: it.quantity.value, unit: it.quantity.unit || it.product.unit, deliveryDate: date, source, mergedFrom: msg.id });
            WhatsAppMessage.linkOrder(msg.id, first.id);
          }
          created.merged = true;
          TimelineEvent.add({ customerId, lane: 'whatsapp', kind: 'merge', refId: first.id, summary: `Linked with WhatsApp ${msg.kind}: “${msg.body.slice(0, 80)}”` });
        }
      }
      const rows = [];
      for (const it of lines) {
        if (first && rows.length === 0) { rows.push(first); continue; }
        rows.push(Order.create({
          customerId, productId: it.product.id, qty: it.quantity.value, unit: it.quantity.unit || it.product.unit,
          deliveryDate: date, source, groupId: rows[0]?.group_id || null,
        }));
      }
      created.orderId = rows[0].group_id;
      created.items = rows.length;
      const label = rows.map((o) => `${o.qty} ${o.unit || ''} ${o.product_name}`.replace(/\s+/g, ' ')).join(', ');
      TimelineEvent.add({ customerId, lane, kind: 'order', refId: rows[0].group_id, summary: `Order${rows.length > 1 ? ` (${rows.length} items)` : ''}: ${label}${date ? ` · deliver by ${date}` : ''}${created.merged ? ' · merged with WhatsApp' : ''}` });
    }

    if (action === 'quote') {
      const quote = buildQuote(draft, Customer.findById(customerId)?.name);
      const f = FollowUp.create({ customerId, action: quote?.action || 'Send rate', kind: 'quote', dueDate: date || today, message: quote?.message || null });
      created.followupId = f.id;
      TimelineEvent.add({ customerId, lane: 'call', kind: 'followup', refId: f.id, summary: `Follow-up: ${f.action}` });
    }

    const amount = draft.amount?.value;
    if (amount != null && amount > 0) {
      if (draft.amount.kind === 'received') {
        const applied = Payment.applyReceipt(customerId, amount);
        if (applied < amount) Payment.create({ customerId, amount: amount - applied, status: 'collected', note: 'Advance', collectedAt: new Date().toISOString() });
        TimelineEvent.add({ customerId, lane: 'call', kind: 'payment', summary: `Payment received ${inr(amount)}` });
      } else {
        const due = action === 'dispatch' ? (date || addDays(today, 7)) : (date || today);
        const p = Payment.create({ customerId, amount, dueDate: due, note: draft.product?.name ? `For ${draft.product.name}` : null });
        created.paymentId = p.id;
        TimelineEvent.add({ customerId, lane: 'call', kind: 'payment', refId: p.id, summary: `${inr(amount)} pending · due ${due}` });
      }
    }

    if (action === 'followup' || draft.action?.callback) {
      const f = FollowUp.create({ customerId, action: action === 'collect' ? `Call about ${inr(amount)} payment` : 'Call back', kind: 'call', dueDate: date || addDays(today, 1) });
      created.followupId = f.id;
      TimelineEvent.add({ customerId, lane: 'call', kind: 'followup', refId: f.id, summary: `Follow-up: ${f.action}` });
    }
  })();
  return created;
}
