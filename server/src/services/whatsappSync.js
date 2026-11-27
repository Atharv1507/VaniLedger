import Customer from '../models/Customer.js';
import Decision from '../models/Decision.js';
import WhatsAppMessage from '../models/WhatsAppMessage.js';
import TimelineEvent from '../models/TimelineEvent.js';
import { parseNote } from './parser/index.js';
import { resolveTarget, describeDraft } from './intentResolver.js';
import { confirmDraft } from './orderService.js';
import { buildQuote } from './quote.js';
import FollowUp from '../models/FollowUp.js';
import { todayISO } from '../utils/date.js';
import { parserContext } from './parserContext.js';
import { phoneKey } from './phone.js';

const ignoredLog = [];

/** Accept both the WhatsApp Business Cloud API webhook shape and a simple {from, text}. */
export function extractMessages(payload) {
  if (payload?.entry) {
    const out = [];
    for (const entry of payload.entry) {
      for (const change of entry.changes || []) {
        const value = change.value || {};
        const names = Object.fromEntries((value.contacts || []).map((c) => [c.wa_id, c.profile?.name]));
        for (const m of value.messages || []) {
          if (m.type !== 'text') continue;
          out.push({ from: m.from, name: names[m.from] || null, body: m.text?.body || '', ts: m.timestamp ? new Date(Number(m.timestamp) * 1000).toISOString() : null });
        }
      }
    }
    return out;
  }
  if (payload?.from && (payload.text || payload.body)) return [{ from: payload.from, name: payload.name || null, body: payload.text || payload.body, ts: null }];
  return [];
}

const mask = (key) => (key.length >= 4 ? `+91 ••••• •${key.slice(-4)}` : '••••');

/**
 * The privacy rule: only numbers that belong to a customer the merchant added are read.
 * Everything else is dropped immediately – not stored, not parsed.
 */
export function processIncoming({ from, body, ts = null }) {
  const customer = Customer.findByPhone(from);
  if (!customer) {
    ignoredLog.unshift({ phone: mask(phoneKey(from)), at: new Date().toISOString(), reason: 'not-a-customer' });
    ignoredLog.length = Math.min(ignoredLog.length, 15);
    return { status: 'ignored', reason: 'not-a-customer' };
  }

  const ctx = parserContext({ hintCustomerId: customer.id, lockCustomer: true });
  const draft = resolveTarget(parseNote(body, ctx));
  const type = draft.action.type;
  const productId = draft.product.id;
  const qty = draft.quantity.value;
  const firstName = customer.name.split(' ')[0];

  // What does this message mean? Chat and quotes are only logged; anything that would create,
  // change or cancel an order is applied automatically ONLY when it is a brand-new order and
  // every field is certain. Changes and cancellations always wait for the merchant.
  let kind = 'chat';
  let decisionKind = null;
  let orderId = null;
  if (type === 'revise') { kind = 'revision'; decisionKind = 'revise_order'; }
  else if (type === 'cancel') { kind = 'cancel'; decisionKind = 'cancel_order'; }
  else if (type === 'quote') kind = 'quote';
  else if (type === 'dispatch' && draft.items.length) {
    kind = 'order';
    const certain = draft.ready && draft.items.every((it) => it.product?.id && it.quantity?.value != null && it.product.confidence >= 0.85 && it.quantity.confidence >= 0.85);
    if (!certain) decisionKind = 'new_order';
  } else if (draft.amount.value != null) kind = 'payment';

  const msg = WhatsAppMessage.create({ customerId: customer.id, body, kind, productId: productId || draft.product.candidates[0]?.id || null, qty, ts });
  TimelineEvent.add({ customerId: customer.id, lane: 'whatsapp', kind: kind === 'quote' ? 'quote' : 'message', refId: msg.id, summary: `${firstName}: ${body}`, ts });

  if (decisionKind) {
    const summary = describeDraft(draft);
    const reason = decisionKind === 'new_order' ? `Not sure: ${draft.issues.map((i) => i.toLowerCase().replace(/_/g, ' ')).join(', ') || 'low confidence'}`
      : 'Changes to existing orders always need your OK';
    const decision = Decision.create({ customerId: customer.id, source: 'whatsapp', kind: decisionKind, messageId: msg.id, draft, summary, reason });
    TimelineEvent.add({ customerId: customer.id, lane: 'whatsapp', kind: 'decision', refId: decision.id, summary: `Waiting for your decision: ${summary}`, ts });
    return { status: 'needs-decision', customer: { id: customer.id, name: customer.name }, kind, messageId: msg.id, decisionId: decision.id, summary };
  }
  if (kind === 'quote') {
    // A rate question is a promise to reply: it becomes a follow-up with the reply ready.
    const quote = buildQuote(draft, customer.name);
    if (quote) {
      const f = FollowUp.create({ customerId: customer.id, action: quote.action, kind: 'quote', dueDate: todayISO(), message: quote.message });
      TimelineEvent.add({ customerId: customer.id, lane: 'whatsapp', kind: 'followup', refId: f.id, summary: `Follow-up: ${quote.action}`, ts });
      return { status: 'logged', customer: { id: customer.id, name: customer.name }, kind, messageId: msg.id, followupId: f.id, summary: quote.action };
    }
  }
  if (kind === 'order') {
    const created = confirmDraft(draft, { source: 'whatsapp' });
    orderId = created.orderId;
    WhatsAppMessage.linkOrder(msg.id, orderId);
  }
  return { status: 'logged', customer: { id: customer.id, name: customer.name }, kind, messageId: msg.id, orderId };
}

export const getIgnoredLog = () => ignoredLog.slice();
export const clearIgnoredLog = () => { ignoredLog.length = 0; };
