import config from '../../config/index.js';
import { buildLexicon } from './lexicons/index.js';
import { tokenize } from './normalize.js';
import {
  extractNumbers, extractDates, extractAmounts, detectIntents,
} from './slots.js';
import { matchCustomer, matchProduct, productProfile, productVocabulary } from './entities.js';
import { detectReplacement, detectDateReplacement, detectCancel, markOld } from './intent.js';
import { extractItems, EMPTY_PRODUCT } from './items.js';

export { buildLexicon } from './lexicons/index.js';

/**
 * Rule-based extraction of an order/follow-up from one free-form voice note.
 * No LLM: a closed vocabulary (the merchant's customers + catalog + per-language
 * lexicons) makes this deterministic, fast (<5 ms) and private.
 *
 * ctx: { language, customers, products, hintCustomerId, recentProductIds(customerId)→Set,
 *        sttConfidence, noisy, now }
 */
export function parseNote(text, ctx = {}) {
  const language = ctx.language || 'en';
  const lex = buildLexicon(language);
  const tokens = tokenize(text, { products: ctx.products });
  const profiles = (ctx.products || []).map((p) => productProfile(p, lex));
  const knownSizes = new Set(profiles.flatMap((p) => p.sizes));

  const numbers = extractNumbers(tokens, lex);
  const dates = extractDates(tokens, numbers, lex, ctx.now);
  // Intent: "30 bag ki jagah 25 bag" → the 30 is the OLD value, 25 is the new quantity.
  const replacement = detectReplacement(tokens, numbers);
  if (replacement) markOld(tokens, replacement.old);
  const dateReplacement = detectDateReplacement(tokens, dates);
  const cancel = detectCancel(tokens);
  const intents = detectIntents(tokens, lex);

  const vocab = productVocabulary(profiles);
  const customer = matchCustomer(tokens, ctx.customers || [], lex, {
    hintId: ctx.hintCustomerId || null,
    lockHint: Boolean(ctx.lockCustomer),
    productWords: vocab,
  });
  const recent = customer.id && ctx.recentProductIds ? ctx.recentProductIds(customer.id) : new Set();

  // Line items: "10 box primer aur 5 bucket tractor" → two items on one order.
  const items = extractItems(tokens, numbers, lex, profiles, { knownSizes, vocab, recent });
  const amounts = extractAmounts(tokens, numbers, lex);
  const product = items[0]?.product || EMPTY_PRODUCT;
  const quantity = items[0]?.quantity || { value: null, unit: null, confidence: 0 };

  const amount = amounts.find((a) => a.kind === 'pending') || amounts[0] || null;
  const date = dateReplacement ? dateReplacement.next : dates[0] || null;

  // What should happen next?
  let action = 'note';
  if (cancel) action = 'cancel';
  else if (replacement || dateReplacement) action = 'revise';
  else if (intents.quote && product.candidates.length) action = 'quote';
  else if (items.length) action = 'dispatch';
  else if (amount && (intents.collect || amount.kind === 'pending')) action = 'collect';
  else if (amount && amount.kind === 'received') action = 'received';
  else if (intents.followup) action = 'followup';
  const wantsCallback = Boolean(intents.followup) && action !== 'followup';

  const draft = {
    transcript: String(text || '').trim(),
    language,
    customer,
    items: items.map(({ product: p, quantity: q }) => ({ product: p, quantity: q })),
    product,
    quantity,
    deliveryDate: { value: date ? date.value : null, confidence: date ? date.confidence : 0, kind: date?.kind || null },
    amount: { value: amount ? amount.value : null, kind: amount ? amount.kind : null, confidence: amount ? amount.confidence : 0 },
    action: { type: action, callback: wantsCallback },
    revision: replacement || dateReplacement ? {
      oldQty: replacement ? replacement.old.value : null,
      oldDate: dateReplacement ? dateReplacement.old.value : null,
    } : null,
    issues: [],
    sttConfidence: ctx.sttConfidence ?? null,
    fromAudio: Boolean(ctx.fromAudio || ctx.sttConfidence != null),
    unmatched: tokens.filter((t) => !t.use && !lex.stopwords.has(t.c) && !lex.honorifics.has(t.c)).map((t) => t.raw),
    coverage: coverageOf(tokens, lex, items),
  };
  return applyConfidenceRules(draft, ctx);
}

/**
 * Share of meaningful words the parser recognised. Speech engines can hallucinate fluently on very
 * noisy audio (high probability, nonsense words), so a transcript that is mostly unknown words
 * is treated as noisy no matter how confident the recogniser was.
 */
function coverageOf(tokens, lex, items) {
  const meaningful = tokens.filter((t) => t.c !== '|' && !lex.stopwords.has(t.c) && !lex.honorifics.has(t.c));
  if (!meaningful.length) return 0;
  let known = meaningful.filter((t) => t.use).length;
  for (const it of items) if (it.product.ambiguous && it.product.heard) known += it.product.heard.split(' ').length;
  return Math.min(1, Math.round((known / meaningful.length) * 100) / 100);
}

/**
 * Brief rule: never guess numbers or SKUs. Below the threshold a value is withheld and
 * the UI asks the merchant to repeat or use the keypad / top-3 picker.
 */
export function applyConfidenceRules(draft, ctx = {}) {
  const threshold = config.confidenceThreshold;
  const issues = new Set();
  // Items are the source of truth; draft.product / draft.quantity mirror the first item.
  if (!Array.isArray(draft.items) || !draft.items.length) {
    draft.items = draft.product?.id || draft.product?.candidates?.length || draft.quantity?.value != null
      ? [{ product: draft.product || { ...EMPTY_PRODUCT }, quantity: draft.quantity || { value: null, unit: null, confidence: 0 } }] : [];
  }
  const stt = ctx.sttConfidence ?? draft.sttConfidence ?? null;
  // The coverage check applies only to notes that came from audio, never to typed text.
  const fromAudio = Boolean(ctx.fromAudio ?? draft.fromAudio) || stt != null;
  const nothingKnown = !draft.customer?.id && !draft.customer?.candidates?.length && !draft.items.some((it) => it.product?.candidates?.length);
  const garbled = fromAudio && ((draft.coverage != null && draft.coverage < 0.45) || nothingKnown);
  const noisy = Boolean(ctx.noisy) || (stt != null && stt < threshold) || garbled;
  const type = draft.action?.type;

  if (noisy) {
    issues.add('NOISY_AUDIO');
    draft.items = draft.items.map((it) => ({
      product: it.product?.id && it.product.confidence < 0.95
        ? { ...it.product, id: null, name: null, ambiguous: true, confidence: Math.min(it.product.confidence, 0.6) } : it.product,
      quantity: it.quantity?.value != null
        ? { ...it.quantity, value: null, withheld: true, confidence: Math.min(it.quantity.confidence, stt ?? 0.5) } : it.quantity,
    }));
    if (draft.amount?.value != null) {
      draft.amount = { ...draft.amount, value: null, withheld: true, confidence: Math.min(draft.amount.confidence, stt ?? 0.5) };
    }
  }
  for (const it of draft.items) {
    if (it.quantity?.value != null && it.quantity.confidence < threshold) issues.add('LOW_CONFIDENCE_QTY');
    if (it.product?.ambiguous) issues.add('AMBIGUOUS_PRODUCT');
    if (!it.product?.id && it.product?.newItem?.name && type === 'dispatch') issues.add('NEW_ITEM');
    else if (!it.product?.id && !it.product?.candidates?.length && type === 'dispatch') issues.add('UNKNOWN_PRODUCT');
    if (type === 'dispatch' && it.quantity?.value == null && !noisy) issues.add('MISSING_QTY');
  }
  if (!draft.items.length && type === 'dispatch') issues.add('UNKNOWN_PRODUCT');
  if (draft.amount?.value != null && draft.amount.confidence < threshold) issues.add('LOW_CONFIDENCE_AMOUNT');
  if (draft.customer?.ambiguous) issues.add('AMBIGUOUS_CUSTOMER');
  else if (!draft.customer?.id) issues.add('UNKNOWN_CUSTOMER');
  if (type === 'revise' && draft.items[0]?.quantity?.value == null && !draft.deliveryDate?.value && !noisy) issues.add('MISSING_QTY');
  draft.issues = [...issues];

  draft.product = draft.items[0]?.product || { ...EMPTY_PRODUCT };
  draft.quantity = draft.items[0]?.quantity || { value: null, unit: null, confidence: 0 };

  const parts = [draft.customer?.confidence || 0];
  if (['dispatch', 'quote', 'revise'].includes(type)) for (const it of draft.items) parts.push(it.product?.confidence || 0, it.quantity?.confidence || 0);
  if (draft.amount?.value != null || draft.amount?.withheld) parts.push(draft.amount.confidence || 0);
  draft.overallConfidence = Math.round(Math.min(...parts) * 100) / 100;
  draft.ready = draft.issues.filter((i) => i !== 'LOW_CONFIDENCE_AMOUNT').length === 0;
  return draft;
}

export { applyCorrection } from './correction.js';
