import { canon } from '../fuzzy.js';
import { markSizes, extractQuantity, inferredQuantity, fallbackQuantity } from './slots.js';
import { matchProduct } from './entities.js';
import { productFromCode, quantityNextToCode } from './codes.js';

// Words that join list items: "10 box primer AUR 5 bucket tractor".
const CONJUNCTIONS = new Set(['aur', 'or', 'and', 'plus', 'tatha', 'evam', 'ani', 'aani', 'ane', 'matrum', 'mattrum', 'marrum', 'mattu', 'haagu', 'also', 'saath', 'sath', 'phir'].map(canon))
  .add('|');
CONJUNCTIONS.delete(canon('or')); // "or" usually means either/or, not "and"

/** Split the token stream into item-sized segments at separators and joining words. */
export function splitSegments(tokens, numbers = [], lex = null) {
  const segs = [];
  let start = 0;
  tokens.forEach((tk, i) => {
    if (CONJUNCTIONS.has(tk.c)) {
      if (i > start) segs.push([start, i - 1]);
      start = i + 1;
    }
  });
  if (start < tokens.length) segs.push([start, tokens.length - 1]);
  return lex ? segs.flatMap((seg) => splitAtQuantities(seg, tokens, numbers, lex)) : segs;
}

/**
 * People list items without "aur": "4 bucket tractor 2 darjan brush 20 bag sand".
 * Start a new item at "<number> <count unit>" when an earlier quantity in the same piece
 * already has a name after it, and the new quantity has a name after it too. Sizes
 * ("cement 50 kg wala"), old values in a change ("30 ki jagah 25") and dates never split.
 */
function splitAtQuantities([s, e], tokens, numbers, lex) {
  const qtyStarts = numbers
    .filter((n) => n.start >= s && n.end < e && !tokens[n.start].use)
    .filter((n) => { const u = tokens[n.end + 1]; return u && !u.use && lex.units.has(u.c) && lex.countUnits.has(lex.units.get(u.c)); });
  const hasName = (from, to) => tokens.slice(from, to + 1).some((t) => !t.use && isNameWord(t, lex));
  const out = [];
  let cur = s;
  let prevQtyEnd = null;
  for (const n of qtyStarts) {
    const next = qtyStarts.find((m) => m.start > n.start);
    const nameAfter = hasName(n.end + 2, next ? next.start - 1 : e);
    if (prevQtyEnd != null && hasName(prevQtyEnd + 2, n.start - 1) && nameAfter) {
      out.push([cur, n.start - 1]);
      cur = n.start;
    }
    prevQtyEnd = n.end;
  }
  out.push([cur, e]);
  return out;
}

const emptyQty = { value: null, unit: null, confidence: 0 };

/**
 * Extract every line item ("10 box primer aur 5 bucket tractor, 20 bori putty").
 * Each segment is parsed on its own (other segments are masked), so quantities and
 * products never pair up across items. Customer, date and amount stay order-level.
 */
export function extractItems(tokens, numbers, lex, profiles, { knownSizes, vocab, recent }) {
  const items = [];
  const segments = splitSegments(tokens, numbers, lex).flatMap((seg) => splitAtCodes(seg, tokens, numbers));
  for (const [s, e] of segments) {
    const inSeg = (i) => i >= s && i <= e;
    tokens.forEach((t) => { if (!inSeg(t.i) && !t.use) t.use = '_other'; });
    const segNums = numbers.filter((n) => inSeg(n.start) && inSeg(n.end));
    // An item code ("AP-PRM-1L") names the product exactly; the number beside it is the quantity.
    const code = tokens.find((t) => inSeg(t.i) && t.use === 'sku');
    const sizes = markSizes(tokens, segNums, knownSizes);
    let q = extractQuantity(tokens, segNums, lex, knownSizes);
    if (q.value == null && code) q = quantityNextToCode(tokens, segNums, code.i, lex) || q;
    if (q.value == null) q = inferredQuantity(tokens, segNums, lex, vocab) || q;
    const product = code ? productFromCode(code)
      : matchProduct(tokens, profiles, { sizes, recentProductIds: recent, stopwords: lex.stopwords });
    if (q.value == null && product.candidates.length) q = fallbackQuantity(tokens, segNums, lex) || q;
    // Not in the catalog? "20 bag river sand" → keep the words as a NEW item for the merchant
    // to confirm; it is added to the catalog on confirmation.
    let item = product;
    if (!product.candidates.length && q.value != null) {
      const words = tokens.filter((t) => inSeg(t.i) && !t.use && isNameWord(t, lex)).map((t) => t.raw);
      if (words.length) item = { ...product, newItem: { name: titleCase(words.join(' ')), heard: words.join(' ') } };
    }
    tokens.forEach((t) => { if (t.use === '_other') t.use = null; });
    if (product.candidates.length || q.value != null) {
      items.push({
        product: item,
        quantity: { value: q.value ?? null, unit: q.unit || product.unit || null, confidence: q.confidence || 0, inferredUnit: Boolean(q.inferredUnit) },
        span: [s, e],
      });
    }
  }
  // "10 box, primer" (speech engines add commas) → a quantity-only piece followed by a
  // product-only piece is one item.
  const merged = [];
  for (const it of items) {
    const prev = merged[merged.length - 1];
    const prevQtyOnly = prev && prev.quantity.value != null && !prev.product.candidates.length;
    const prevProductOnly = prev && prev.quantity.value == null && prev.product.candidates.length;
    const qtyOnly = it.quantity.value != null && !it.product.candidates.length;
    const productOnly = it.quantity.value == null && it.product.candidates.length;
    if ((prevQtyOnly && productOnly) || (prevProductOnly && qtyOnly)) {
      const product = prevProductOnly ? prev.product : it.product;
      const quantity = prevQtyOnly ? prev.quantity : it.quantity;
      merged[merged.length - 1] = { product, quantity: { ...quantity, unit: quantity.unit || product.unit || null }, span: [prev.span[0], it.span[1]] };
    } else merged.push(it);
  }
  return merged;
}

/**
 * Several item codes in one piece ("10 AP-PRM-1L 2 AP-PRM-4L", "AP-PRM-1L 10 AP-PRM-4L 2"):
 * one item per code. If a number comes before the first code, quantities lead their codes;
 * otherwise they follow them.
 */
function splitAtCodes([s, e], tokens, numbers) {
  const codes = tokens.filter((t) => t.i >= s && t.i <= e && t.use === 'sku').map((t) => t.i);
  if (codes.length < 2) return [[s, e]];
  const qtyFirst = numbers.some((n) => n.start >= s && n.end < codes[0] && !tokens[n.start].use);
  const out = [];
  let cur = s;
  for (let k = 1; k < codes.length; k += 1) {
    const cut = qtyFirst ? codes[k - 1] : codes[k] - 1;
    out.push([cur, cut]);
    cur = cut + 1;
  }
  out.push([cur, e]);
  return out;
}

/** Could this word be part of an item's name (not a filler, number, unit, date or verb)? */
function isNameWord(tk, lex) {
  const c = tk.c;
  if (!/^[a-z]{2,}$/.test(c) || CONJUNCTIONS.has(c)) return false;
  if (lex.stopwords.has(c) || lex.honorifics.has(c) || lex.numbers.has(c) || lex.multipliers.has(c) || lex.units.has(c)) return false;
  if (lex.currency.has(c) || lex.pending.has(c) || lex.received.has(c) || lex.correction.has(c)) return false;
  for (const words of Object.values(lex.intents)) if (words.has(c) || [...words].some((w) => w.length >= 4 && c.startsWith(w))) return false;
  for (const f of Object.values(lex.fields)) if (f.has(c)) return false;
  return true;
}

const titleCase = (s) => s.replace(/\b([a-z])/g, (m) => m.toUpperCase());

export const EMPTY_PRODUCT = { id: null, name: null, confidence: 0, candidates: [], ambiguous: false, heard: '' };
export const EMPTY_QTY = emptyQty;
