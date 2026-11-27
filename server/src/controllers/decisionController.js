import Decision from '../models/Decision.js';
import Order from '../models/Order.js';
import TimelineEvent from '../models/TimelineEvent.js';
import { confirmDraft } from '../services/orderService.js';
import { resolveTarget, describeDraft } from '../services/intentResolver.js';
import { applyConfidenceRules } from '../services/parser/index.js';
import { badRequest, notFound } from '../utils/httpError.js';

/** Pending decisions + each customer's open orders (so the merchant can re-point a change). */
export function listDecisions(req, res) {
  const decisions = Decision.pending().map((d) => ({ ...d, openOrders: Order.openForCustomer(d.customer_id) }));
  res.json({ decisions, count: decisions.length });
}

export function countDecisions(req, res) {
  res.json({ count: Decision.pendingCount() });
}

/** Re-check an edited decision draft (e.g. the merchant picked another order or product). */
export function previewDecision(req, res) {
  const { draft } = req.body || {};
  if (!draft) throw badRequest('draft is required');
  const fixed = resolveTarget(applyConfidenceRules({ ...draft, sttConfidence: null, fromAudio: false }, {}));
  if (draft.target?.orderId) fixed.target = draft.target; // an explicit choice wins
  res.json({ draft: fixed, summary: describeDraft(fixed) });
}

export function confirmDecision(req, res) {
  const decision = Decision.findById(Number(req.params.id));
  if (!decision) throw notFound('Decision not found');
  if (decision.status !== 'pending') throw badRequest('Already decided');
  const draft = req.body?.draft || decision.draft;
  const type = draft.action?.type;
  const lines = draft.items?.length ? draft.items : [{ product: draft.product, quantity: draft.quantity }];
  if (type === 'dispatch' && (!lines.length || lines.some((it) => !(it.product?.id || it.product?.newItem?.name) || !(it.quantity?.value > 0)))) throw badRequest('Choose the item and quantity for every line', 'INCOMPLETE');
  if (type === 'revise' && draft.quantity?.value == null && !draft.deliveryDate?.value) throw badRequest('Enter the new quantity or date', 'INCOMPLETE');
  const result = confirmDraft(draft, { source: decision.source });
  if (decision.message_id && result.orderId && type === 'dispatch') {
    // keep the WhatsApp message linked to the order it produced
  }
  const done = Decision.resolve(decision.id, 'confirmed', draft);
  res.json({ decision: done, result });
}

export function dismissDecision(req, res) {
  const decision = Decision.findById(Number(req.params.id));
  if (!decision) throw notFound('Decision not found');
  Decision.resolve(decision.id, 'dismissed');
  TimelineEvent.add({ customerId: decision.customer_id, lane: decision.source === 'whatsapp' ? 'whatsapp' : 'call', kind: 'decision', refId: decision.id, summary: `Dismissed: ${decision.summary}` });
  res.json({ ok: true });
}
