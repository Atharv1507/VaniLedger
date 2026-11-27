import Order from '../models/Order.js';
import Product from '../models/Product.js';
import { applyConfidenceRules } from './parser/index.js';

const brief = (o) => ({
  orderId: o.id, groupId: o.group_id, productId: o.product_id, productName: o.product_name, qty: o.qty, unit: o.unit,
  deliveryDate: o.delivery_date, source: o.source,
});

/**
 * For "change" and "cancel" intents: which of this customer's open orders is meant?
 * Scores open orders on product (exact or one of the candidates) and on the old quantity
 * ("30 ki jagah 25" → the order for 30). A matching order also settles an ambiguous product:
 * "cement" + Khan's open order for 30 bag ACC → ACC Gold Cement.
 */
export function resolveTarget(draft) {
  const type = draft.action?.type;
  if (!['revise', 'cancel'].includes(type) || !draft.customer?.id) return draft;
  const open = Order.openForCustomer(draft.customer.id);
  const candIds = new Set((draft.product?.candidates || []).map((c) => c.id));
  const oldQty = draft.revision?.oldQty;

  const scored = open.map((o) => {
    let score = 0.1; // every open order is a possibility
    if (draft.product?.id && o.product_id === draft.product.id) score += 3;
    else if (candIds.has(o.product_id)) score += 2;
    else if (draft.product?.id || candIds.size) score -= 2; // talks about a different item
    if (oldQty != null && Number(o.qty) === Number(oldQty)) score += 2;
    // "kal wala order" → the order due tomorrow
    const said = draft.revision?.oldDate || (type === 'cancel' ? draft.deliveryDate?.value : null);
    if (said && o.delivery_date === said) score += 1;
    return { o, score };
  }).filter((x) => x.score > 0).sort((a, b) => b.score - a.score || (a.o.created_at < b.o.created_at ? 1 : -1));

  const top = scored[0];
  // Lines of the same order are one choice: only a different order counts as a rival.
  const second = scored.find((x) => x.o.group_id !== top?.o.group_id);
  const confident = top && (!second || top.score - second.score >= 1);
  const next = { ...draft, target: null, items: (draft.items || []).map((it) => ({ ...it })) };
  next.targetOptions = scored.slice(0, 6).map((x) => brief(x.o));

  if (top && confident) {
    next.target = brief(top.o);
    const lines = open.filter((o) => o.group_id === top.o.group_id);
    next.target.groupItems = lines.map((o) => `${o.qty} ${o.unit || ''} ${o.product_name}`.replace(/\s+/g, ' '));
    if (type === 'cancel') next.cancelWholeOrder = !(draft.items?.length && draft.items[0]?.product?.candidates?.length);
    // The order pins down the product when the words alone couldn't.
    if (!draft.product?.id || draft.product.id !== top.o.product_id) {
      const p = Product.findById(top.o.product_id);
      if (p && (!draft.product?.id || candIds.has(p.id)) && next.items[0]) {
        next.items[0].product = { ...draft.product, id: p.id, name: p.name, sku: p.sku, unit: p.unit, price: p.price, confidence: 0.9, ambiguous: false, fromOrder: true };
      }
    }
    if (type === 'revise' && next.items[0] && !next.items[0].quantity?.unit) next.items[0].quantity = { ...next.items[0].quantity, unit: top.o.unit };
  }
  const fixed = applyConfidenceRules(next, {});
  if (!next.target) fixed.issues = [...new Set([...fixed.issues, open.length ? 'PICK_ORDER' : 'NO_OPEN_ORDER'])];
  fixed.ready = fixed.ready && Boolean(next.target);
  return fixed;
}

/** One-line description of what a draft will do, for the decisions list and the timeline. */
export function describeDraft(draft) {
  const p = draft.product?.name || (draft.product?.heard ? `“${draft.product.heard}” (which item?)` : 'item not clear');
  const q = draft.quantity?.value != null ? `${draft.quantity.value} ${draft.quantity.unit || ''}`.trim() : 'qty not clear';
  const t = draft.target;
  switch (draft.action?.type) {
    case 'revise':
      return t ? `Change ${t.productName}: ${t.qty} → ${draft.quantity?.value ?? t.qty} ${draft.quantity?.unit || t.unit || ''}${draft.deliveryDate?.value && draft.deliveryDate.value !== t.deliveryDate ? `, deliver ${draft.deliveryDate.value}` : ''}`.trim()
        : `Change an order to ${q} ${p} (which order?)`;
    case 'cancel':
      if (!t) return 'Cancel an order (which one?)';
      return draft.cancelWholeOrder && t.groupItems?.length
        ? `Cancel whole order: ${t.groupItems.join(', ')}`
        : `Cancel item: ${t.qty} ${t.unit || ''} ${t.productName}`.replace(/\s+/g, ' ');
    default: {
      const lines = (draft.items?.length ? draft.items : [{ product: draft.product, quantity: draft.quantity }]).map((it) => {
        const name = it.product?.name || (it.product?.newItem ? `${it.product.newItem.name} (new item, not in catalog)` : it.product?.heard ? `“${it.product.heard}” (which item?)` : 'item not clear');
        const qty = it.quantity?.value != null ? `${it.quantity.value} ${it.quantity.unit || ''}`.trim() : 'qty?';
        return `${qty} ${name}`;
      });
      return `New order${lines.length > 1 ? ` (${lines.length} items)` : ''}: ${lines.join(', ')}${draft.deliveryDate?.value ? `, by ${draft.deliveryDate.value}` : ''}`;
    }
  }
}
