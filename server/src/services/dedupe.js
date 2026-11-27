import { canon, wordSimilarity } from './fuzzy.js';
import { buildLexicon } from './parser/lexicons/index.js';

const GENERIC = new Set(['traders', 'trader', 'hardware', 'paint', 'paints', 'house', 'store', 'stores', 'and',
  'constructions', 'builders', 'interiors', 'contractors', 'sons', 'enterprises', 'agency', 'office', 'shop'].map(canon));

function nameWords(name) {
  const lex = buildLexicon('en');
  return String(name || '').toLowerCase().split(/[^a-z0-9ऀ-೿]+/).map(canon)
    .filter((w) => w.length >= 2 && !lex.honorifics.has(w) && !buildLexicon('hi').honorifics.has(w));
}

/**
 * How alike two customer names are (0..1). Distinctive words ("Patel", "Ramesh") decide;
 * generic words ("Traders", "Paint House") only add a little.
 */
export function nameSimilarity(a, b) {
  const wa = nameWords(a);
  const wb = nameWords(b);
  const da = wa.filter((w) => !GENERIC.has(w));
  const db = wb.filter((w) => !GENERIC.has(w));
  if (!da.length || !db.length) return 0;
  let hits = 0;
  for (const w of da) if (db.some((v) => wordSimilarity(w, v) >= 0.88)) hits += 1;
  const distinct = hits / Math.max(da.length, db.length);
  const ga = wa.filter((w) => GENERIC.has(w));
  const gb = wb.filter((w) => GENERIC.has(w));
  const genericHits = ga.filter((w) => gb.some((v) => wordSimilarity(w, v) >= 0.88)).length;
  const generic = ga.length || gb.length ? genericHits / Math.max(ga.length, gb.length) : 0;
  return Math.round((distinct * 0.8 + generic * 0.2) * 100) / 100;
}

/**
 * Same phone number  → same person (merged automatically on import).
 * Similar name, different number → ask the merchant (Merge / Keep separate).
 */
export function findDuplicateCustomers(customers, dismissed = new Set()) {
  const pairs = [];
  for (let i = 0; i < customers.length; i += 1) {
    for (let j = i + 1; j < customers.length; j += 1) {
      const a = customers[i];
      const b = customers[j];
      if (dismissed.has(`${a.id}:${b.id}`) || dismissed.has(`${b.id}:${a.id}`)) continue;
      const score = Math.max(nameSimilarity(a.name, b.name), nameSimilarity(a.business || a.name, b.business || b.name));
      if (score >= 0.8) pairs.push({ a, b, score, reason: 'similar-name' });
    }
  }
  return pairs.sort((x, y) => y.score - x.score);
}

/**
 * Does today's voice note repeat a WhatsApp quote/order from the last 30 days?
 * Same customer + same catalog item → offer one-tap Merge.
 */
export function findOrderMergeCandidate(draft, recentMessages) {
  if (!draft.customer?.id || !draft.product?.id) return null;
  const match = recentMessages
    .filter((m) => m.product_id === draft.product.id && m.direction === 'in' && ['quote', 'order', 'revision'].includes(m.kind))
    .sort((a, b) => (a.ts < b.ts ? 1 : -1))[0];
  if (!match) return null;
  return {
    messageId: match.id,
    kind: match.kind,
    body: match.body,
    ts: match.ts,
    qty: match.qty,
    price: match.price,
    linkedOrderId: match.linked_order_id || null,
  };
}
