import { buildLexicon } from './lexicons/index.js';
import { tokenize } from './normalize.js';
import { extractNumbers, extractDates, extractQuantity, extractAmounts, detectIntents, markSizes } from './slots.js';
import { matchCustomer, matchProduct, productProfile, productVocabulary } from './entities.js';
import { applyConfidenceRules } from './index.js';
import { productFromCode } from './codes.js';

const FIELD_ORDER = ['qty', 'date', 'amount', 'product', 'customer'];

/**
 * Partial voice edits: "change quantity to 15", "quantity 15 karo", "15 box kar do",
 * "date Monday", "pending 3000", "product tractor". Only the named field changes.
 */
export function applyCorrection(draft, text, ctx = {}) {
  const lex = buildLexicon(ctx.language || draft.language || 'en');
  const tokens = tokenize(text, { products: ctx.products });
  const profiles = (ctx.products || []).map((p) => productProfile(p, lex));
  const knownSizes = new Set(profiles.flatMap((p) => p.sizes));

  let field = null;
  for (const f of FIELD_ORDER) {
    const tk = tokens.find((t) => !t.use && lex.fields[f]?.has(t.c));
    if (tk) { field = f; tk.use = 'field'; break; }
  }

  const numbers = extractNumbers(tokens, lex);
  const dates = extractDates(tokens, numbers, lex, ctx.now);
  const sizes = markSizes(tokens, numbers, knownSizes);
  const qty = extractQuantity(tokens, numbers, lex, knownSizes);
  const amounts = field === 'amount' ? [] : extractAmounts(tokens, numbers, lex);
  detectIntents(tokens, lex);

  const next = structuredClone(draft);
  if (!Array.isArray(next.items) || !next.items.length) {
    next.items = [{ product: next.product || { id: null, candidates: [] }, quantity: next.quantity || { value: null, unit: null, confidence: 0 } }];
  }
  const changed = [];
  const freeNumber = () => numbers.find((n) => !tokens[n.start].use || tokens[n.start].use === 'qty' || tokens[n.start].use === 'amount');

  // Which item is meant? With several items, naming one ("primer 15 box karo") targets it.
  // "product AP-PRM-4L" / "AP-PRM-4L kar do": an item code names the product exactly.
  const codeTk = tokens.find((t) => t.use === 'sku');
  const mentioned = codeTk ? productFromCode(codeTk) : matchProduct(tokens, profiles, { sizes, stopwords: lex.stopwords });
  let idx = 0;
  if (next.items.length > 1) {
    const ids = [mentioned.id, ...mentioned.candidates.map((c) => c.id)].filter(Boolean);
    const hit = next.items.findIndex((it) => ids.includes(it.product?.id) || it.product?.candidates?.some((c) => c.id === mentioned.id));
    if (hit >= 0) idx = hit;
  }
  const targetsExistingItem = next.items.length > 1 && mentioned.id && next.items[idx].product?.id === mentioned.id;
  const item = next.items[idx];

  if (field === 'qty' || (!field && qty.value != null)) {
    const value = qty.value ?? freeNumber()?.value;
    if (value != null) {
      item.quantity = { value, unit: qty.unit || item.quantity?.unit, confidence: 0.95 };
      changed.push('quantity');
    }
  }
  if (field === 'date' || (!field && dates.length)) {
    if (dates.length) {
      next.deliveryDate = { value: dates[0].value, confidence: 0.95, kind: dates[0].kind };
      changed.push('deliveryDate');
    }
  }
  if (field === 'amount' || (!field && amounts.length)) {
    const value = amounts[0]?.value ?? freeNumber()?.value;
    if (value != null) {
      next.amount = { value, kind: amounts[0]?.kind || draft.amount?.kind || 'pending', confidence: 0.95 };
      changed.push('amount');
    }
  }
  if (!targetsExistingItem && (field === 'product' || (!field && !changed.length))) {
    if (mentioned.id && (field === 'product' || mentioned.confidence >= 0.85)) {
      const oldUnit = item.product?.unit;
      item.product = mentioned;
      if (!item.quantity?.unit || item.quantity.unit === oldUnit) item.quantity = { ...item.quantity, unit: mentioned.unit };
      changed.push('product');
    } else if (field === 'product' && mentioned.candidates.length) {
      item.product = mentioned;
      changed.push('product');
    }
  }
  if (field === 'customer' || (!field && !changed.length)) {
    const customer = matchCustomer(tokens, ctx.customers || [], lex, { productWords: productVocabulary(profiles) });
    if (customer.id || (field === 'customer' && customer.candidates.length)) {
      next.customer = customer;
      changed.push('customer');
    }
  }
  next.items[idx] = item;
  for (const key of ['quantity', 'product']) if (item[key]) delete item[key].withheld;
  if (next.amount) delete next.amount.withheld;

  // A corrected value is spoken deliberately, so clear the noisy-audio withhold for it, and
  // stop applying the first recording's low confidence to the whole draft.
  next.sttConfidence = null;
  next.fromAudio = false;
  const fixed = applyConfidenceRules(next, { sttConfidence: ctx.sttConfidence ?? null });
  if (changed.length && fixed.issues.includes('NOISY_AUDIO')) fixed.issues = fixed.issues.filter((i) => i !== 'NOISY_AUDIO');
  fixed.correction = { text, field, changed, item: idx };
  return fixed;
}
