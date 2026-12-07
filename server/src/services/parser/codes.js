/*
 * Item codes: "AP-PRM-1L x 10", "10 APPRM1L", "ap prm 1l ka rate". A code from the merchant's
 * own catalog is the most exact way to name an item, so it is matched on the raw text before
 * tokenizing (which would otherwise split "AP-PRM-1L" into "ap prm 1 l" and read "1 l" as a
 * pack size) and replaced by one placeholder token that the parser treats as a known product.
 *
 * Rules that keep everyday words from being read as codes:
 *  - parts may be joined by "-", "_", "/", "." or nothing; spaces are allowed only for codes
 *    of 3+ parts ("ap prm 1 l"), so "bag 20" never matches a code BAG-20;
 *  - a code that is one plain word (no digits) is never matched: it can't be told from a word;
 *  - an all-digit code needs a marker in front: "code 1023", "item 1023", "#1023".
 */

import { canon } from '../fuzzy.js';

const PLACEHOLDER = 'qxsku';
const SEP = '[-_/.]?';
const SPACED_SEP = '\\s*[-_/.]?\\s*';
const BEFORE = '(?<=^|[^a-z0-9]|\\dx)';
const AFTER = '(?=$|[^a-z0-9]|x\\s*\\d)';
const MARKER = '(?:code|item|sku|art|#)\\s*(?:no\\.?|number)?\\s*[:#.-]?\\s*';

const cache = new Map();

const partsOf = (sku) => String(sku || '').toLowerCase().match(/[a-z]+|\d+/g) || [];

function patternFor(sku) {
  if (cache.has(sku)) return cache.get(sku);
  const parts = partsOf(sku);
  const compact = parts.join('');
  const hasDigit = /\d/.test(compact);
  const allDigits = /^\d+$/.test(compact);
  let pattern = null;
  if (compact.length >= 3 && (hasDigit || parts.length >= 2)) {
    const strict = parts.join(SEP);
    const spaced = parts.length >= 3 ? parts.join(SPACED_SEP) : null;
    const body = spaced ? `(?:${strict}|${spaced})` : strict;
    pattern = {
      compact,
      re: new RegExp(`${BEFORE}${allDigits ? MARKER : ''}${body}${AFTER}`, 'gi'),
    };
  }
  cache.set(sku, pattern);
  return pattern;
}

const encode = (n) => {
  let s = '';
  let k = n;
  do { s = String.fromCharCode(97 + (k % 26)) + s; k = Math.floor(k / 26) - 1; } while (k >= 0);
  return s;
};

/**
 * Replace every catalog code in `text` with a placeholder word. Longer codes are tried first,
 * so AP-PRM-1L wins over a shorter code that is part of it.
 * Returns { text, hits: [{ product, raw }] }; hit i is behind the placeholder `qxsku<enc(i)>`.
 */
export function markItemCodes(text, products = []) {
  const hits = [];
  if (!products?.length || !text) return { text, hits };
  const compactText = text.toLowerCase().replace(/[^a-z0-9]/g, '');
  const codes = products
    .map((p) => ({ p, pat: patternFor(p.sku) }))
    .filter(({ pat }) => pat && compactText.includes(pat.compact))
    .sort((a, b) => b.pat.compact.length - a.pat.compact.length);
  let out = text;
  for (const { p, pat } of codes) {
    out = out.replace(pat.re, (raw) => {
      hits.push({ product: p, raw: raw.trim() });
      return ` ${PLACEHOLDER}${encode(hits.length - 1)} `;
    });
  }
  return { text: out, hits };
}

/** After tokenizing: turn placeholder tokens back into item-code tokens (use = 'sku'). */
export function attachItemCodes(tokens, hits) {
  if (!hits.length) return tokens;
  for (const tk of tokens) {
    const m = tk.raw.startsWith(PLACEHOLDER) ? /^qxsku([a-z]+)$/.exec(tk.raw) : null;
    const hit = m ? hits[decodeIndex(m[1])] : null;
    if (!hit) continue;
    tk.raw = hit.raw;
    tk.c = PLACEHOLDER;
    tk.use = 'sku';
    tk.code = hit.product;
  }
  return tokens;
}

function decodeIndex(s) {
  let n = 0;
  for (const ch of s) n = n * 26 + (ch.charCodeAt(0) - 97) + 1;
  return n - 1;
}

/** A product named by its code: exact, so it is never ambiguous. */
export function productFromCode(tk) {
  const p = tk.code;
  const pick = { id: p.id, name: p.name, sku: p.sku, unit: p.unit, price: p.price };
  return { ...pick, confidence: 0.99, candidates: [{ ...pick, score: 0.99 }], ambiguous: false, heard: tk.raw, byCode: true };
}

// Words that may sit between a code and its quantity: "AP-PRM-1L x 10", "qty 10", "10 nos".
const QTY_FILLERS = new Set(['x', 'qty', 'quantity', 'nos', 'no', 'pcs', 'pc', 'into', 'ka', 'ke', 'ki'].map(canon));

/**
 * The quantity next to an item code: "10 AP-PRM-1L", "AP-PRM-1L x 10", "AP-PRM-1L qty 10".
 * A bare number right beside an exact code is a deliberate quantity, so it is trusted (0.9)
 * where a loose number elsewhere would not be.
 */
export function quantityNextToCode(tokens, numbers, codeIdx, lex) {
  const free = (i) => tokens[i] && !tokens[i].use;
  const filler = (i) => tokens[i] && (!tokens[i].use || tokens[i].use === 'field' || tokens[i].use === 'intent') && QTY_FILLERS.has(tokens[i].c);
  const moneyish = (tk) => tk && (lex.pending.has(tk.c) || lex.received.has(tk.c) || lex.currency.has(tk.c));
  for (const n of numbers) {
    if (!free(n.start) || n.value <= 0 || n.value >= 100000) continue;
    if (moneyish(tokens[n.start - 1]) || moneyish(tokens[n.end + 1])) continue;
    let gap = null;
    if (n.end === codeIdx - 1 || n.start === codeIdx + 1) gap = [];
    else if (n.end === codeIdx - 2 && filler(codeIdx - 1)) gap = [codeIdx - 1];
    else if (n.start === codeIdx + 2 && filler(codeIdx + 1)) gap = [codeIdx + 1];
    if (!gap) continue;
    for (let k = n.start; k <= n.end; k += 1) tokens[k].use = 'qty';
    for (const k of gap) tokens[k].use = 'qty';
    return { value: n.value, unit: null, confidence: 0.9, idx: [n.start, n.end] };
  }
  return null;
}
