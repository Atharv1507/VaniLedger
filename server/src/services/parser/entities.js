import { canon, wordSimilarity } from '../fuzzy.js';
import { tokenize } from './normalize.js';
import { SIZE_UNITS, extractNumbers } from './slots.js';

// Words that appear in many business names; they support a match but never decide it.
const GENERIC_BUSINESS = new Set([
  'traders', 'trader', 'trading', 'hardware', 'hardwares', 'paints', 'paint', 'house', 'store',
  'stores', 'constructions', 'construction', 'builders', 'builder', 'interiors', 'interior',
  'contractors', 'contractor', 'sons', 'enterprises', 'enterprise', 'agency', 'agencies', 'and',
  'co', 'company', 'depot', 'centre', 'center', 'mart', 'suppliers', 'supplier', 'works',
  'industries', 'infra', 'electricals', 'sanitary', 'plywood', 'office', 'shop',
].map(canon));

const GENERIC_PRODUCT = new Set(['paint', 'paints', 'and', 'the', 'generic', 'inch', 'grit'].map(canon));

const TOKEN_MATCH = 0.86;

/*
 * Speech engines get the consonants of an unfamiliar trade word right but not its vowels:
 * "enamel" comes back as "innaamal", "animal", "naamil". For product words only, the same
 * consonants in the same order (vowels ignored, no voicing merges, so "bantu" ≠ "paint")
 * count as a match. Long words only; brands still need a closer spelling (≥ 0.9).
 */
const consonants = (w) => canon(w).replace(/[aeiouyh]/g, '').replace(/([a-z])\1+/g, '$1');
function productWordSimilarity(token, word) {
  const base = wordSimilarity(token, word);
  if (base >= TOKEN_MATCH) return base;
  const a = canon(token);
  const b = canon(word);
  const ka = consonants(a);
  if (a.length >= 5 && b.length >= 5 && Math.abs(a.length - b.length) <= 3 && ka.length >= 3 && ka === consonants(b)) return 0.88;
  return base;
}

/* ---------------------------------------------------------------- customers */

function phraseIn(tokens, phrase) {
  if (phrase.length < 2) return false;
  for (let i = 0; i + phrase.length <= tokens.length; i += 1) {
    if (phrase.every((w, k) => tokens[i + k].c === w)) return true;
  }
  return false;
}

function customerProfile(c, lex) {
  const words = new Set();
  const generic = new Set();
  const names = [c.name, c.business, ...(c.aliases || [])].filter(Boolean);
  for (const n of names) {
    for (const tk of tokenize(n)) {
      if (tk.c.length < 2 || lex.honorifics.has(tk.c) || lex.stopwords.has(tk.c)) continue;
      if (GENERIC_BUSINESS.has(tk.c)) generic.add(tk.c);
      else words.add(tk.c);
    }
  }
  return { ...c, words: [...words], generic: [...generic] };
}

/**
 * Match against the merchant's OWN customers only – a closed list, which is what
 * makes rule-based matching reliable without an LLM.
 */
export function matchCustomer(tokens, customers, lex, { hintId = null, productWords = new Set(), lockHint = false } = {}) {
  const candidates = [];
  const content = tokens.filter((t) => !t.use && !lex.stopwords.has(t.c) && !lex.honorifics.has(t.c) && t.c.length >= 2 && !/^\d/.test(t.c));
  for (const c of customers) {
    const prof = customerProfile(c, lex);
    let best = 0;
    let bestIdx = [];
    let distinctHits = 0;
    for (const w of prof.words) {
      let wBest = 0;
      let wIdx = -1;
      for (const tk of content) {
        // A token that is exactly a product word belongs to the product, not the customer.
        if (productWords.has(tk.c) && tk.c !== w) continue;
        const s = wordSimilarity(tk.c, w);
        if (s > wBest) { wBest = s; wIdx = tk.i; }
      }
      if (wBest >= TOKEN_MATCH) distinctHits += 1;
      if (wBest > best) { best = wBest; bestIdx = [wIdx]; }
      else if (wBest >= TOKEN_MATCH && wIdx >= 0) bestIdx.push(wIdx);
    }
    if (best < 0.75) continue;
    let score = best;
    if (distinctHits >= 2) score += 0.03;
    const genericHit = content.find((tk) => prof.generic.some((g) => wordSimilarity(tk.c, g) >= 0.9));
    if (genericHit) { score += 0.04; bestIdx.push(genericHit.i); }
    // The full saved name said word-for-word ("Ramesh Traders") beats a look-alike
    // ("Ramesh Bhai Traders") that only shares the distinctive words.
    const exact = [c.name, ...(c.aliases || [])].some((n) => phraseIn(tokens, tokenize(n).map((t) => t.c)));
    candidates.push({ id: c.id, name: c.name, score: exact ? 1 : Math.min(0.99, score), idx: bestIdx, exact });
  }
  candidates.sort((a, b) => b.score - a.score);

  const hinted = hintId ? customers.find((c) => c.id === hintId) : null;
  if (hinted) {
    const named = candidates[0];
    const hintedScore = candidates.find((c) => c.id === hinted.id)?.score || 0;
    // A WhatsApp message belongs to its sender (lockHint). After a call, only a clearly named
    // other customer overrides the caller.
    if (lockHint || !(named && named.id !== hinted.id && named.score >= 0.95 && hintedScore < 0.85)) {
      const hit = candidates.find((c) => c.id === hinted.id);
      if (hit) for (const i of hit.idx) if (tokens[i] && !tokens[i].use) tokens[i].use = 'customer';
      return { id: hinted.id, name: hinted.name, confidence: 0.97, candidates: candidates.slice(0, 3), ambiguous: false, source: 'call' };
    }
  }

  const top = candidates[0];
  if (!top) return { id: null, name: null, confidence: 0, candidates: [], ambiguous: false };
  const second = candidates[1];
  const ambiguous = Boolean(second && top.score >= 0.85 && top.score - second.score < 0.03 && !(top.exact && !second.exact));
  const accepted = top.score >= 0.85 && !ambiguous;
  if (accepted) for (const i of top.idx) if (tokens[i] && !tokens[i].use) tokens[i].use = 'customer';
  return {
    id: accepted ? top.id : null,
    name: accepted ? top.name : null,
    confidence: accepted ? top.score : Math.min(top.score, 0.7),
    candidates: candidates.slice(0, 3).map(({ id, name, score }) => ({ id, name, score: Math.round(score * 100) / 100 })),
    ambiguous,
  };
}

/* ----------------------------------------------------------------- products */

export function sizeOfName(name, lex) {
  const tokens = tokenize(name);
  const nums = extractNumbers(tokens, lex);
  const sizes = [];
  const sizeIdx = new Set();
  for (const n of nums) {
    const next = tokens[n.end + 1];
    if (next && SIZE_UNITS.has(next.c)) {
      sizes.push(`${n.value}${SIZE_UNITS.get(next.c)}`);
      for (let k = n.start; k <= n.end + 1; k += 1) sizeIdx.add(k);
    }
  }
  return { tokens, sizes, sizeIdx };
}

export function productProfile(p, lex) {
  const brandWords = tokenize(p.brand || '').map((t) => t.c).filter((c) => c && !GENERIC_PRODUCT.has(c) && c !== 'generic');
  const { tokens, sizes, sizeIdx } = sizeOfName(p.name, lex);
  const keywords = tokens
    .filter((t) => !sizeIdx.has(t.i) && !brandWords.includes(t.c) && !GENERIC_PRODUCT.has(t.c) && t.c.length >= 2 && !/^\d/.test(t.c))
    .map((t) => t.c);
  const aliases = (p.aliases || []).map((a) => tokenize(a).map((t) => t.c)).filter((a) => a.length);
  return { ...p, brandWords, keywords, sizes, aliases };
}

/** All words that identify some product – used so customer matching doesn't steal them. */
export function productVocabulary(profiles) {
  const set = new Set();
  for (const p of profiles) {
    for (const k of p.keywords) set.add(k);
    for (const a of p.aliases) for (const w of a) if (w.length >= 4) set.add(w);
  }
  return set;
}

function aliasHit(tokens, alias, stopwords = new Set()) {
  for (let i = 0; i + alias.length <= tokens.length; i += 1) {
    let ok = true;
    const idx = [];
    for (let k = 0; k < alias.length; k += 1) {
      const tk = tokens[i + k];
      const usable = tk && (!tk.use || tk.use === 'size' || tk.use === 'intent') && (!stopwords.has(tk.c) || tk.c === alias[k]);
      const sim = usable ? (/^\d/.test(alias[k]) ? (tk.c === alias[k] ? 1 : 0) : productWordSimilarity(tk.c, alias[k])) : 0;
      if (sim < TOKEN_MATCH) { ok = false; break; }
      idx.push(tk.i);
    }
    if (ok) return idx;
  }
  return null;
}

/**
 * Score every catalog item: alias phrase hits (from the merchant's alias dictionary / CSV),
 * keyword + brand overlap, pack-size agreement, and a boost for items this customer
 * recently discussed on WhatsApp or ordered.
 */
export function matchProduct(tokens, profiles, { sizes = [], recentProductIds = new Set(), stopwords = new Set() } = {}) {
  // Filler words ("wala", "ka", "hai") never stand for a product ("wala" ≠ WallMaxx).
  const content = tokens.filter((t) => (!t.use || t.use === 'intent') && !stopwords.has(t.c));
  const scored = [];
  // Words that name a whole category ("cement", "putty", "primer"): keywords of 2+ products.
  const keywordOwners = new Map();
  for (const p of profiles) for (const k of new Set(p.keywords)) keywordOwners.set(k, (keywordOwners.get(k) || 0) + 1);
  const isCategoryWord = (w, self) => [...keywordOwners.keys()].some((k) => wordSimilarity(w, k) >= TOKEN_MATCH
    && (keywordOwners.get(k) > 1 || !self.keywords.some((own) => wordSimilarity(own, k) >= TOKEN_MATCH)));
  for (const p of profiles) {
    let score = 0;
    let idx = [];
    for (const alias of p.aliases) {
      // A one-word alias that is really a category word can't single out one SKU.
      if (alias.length === 1 && isCategoryWord(alias[0], p)) continue;
      const hit = aliasHit(tokens, alias, stopwords);
      if (hit) {
        const s = alias.length > 1 ? 0.97 : (alias[0].length >= 4 ? 0.9 : 0.8);
        if (s > score) { score = s; idx = hit; }
      }
    }
    let kwHits = 0;
    const kwIdx = [];
    for (const k of p.keywords) {
      const tk = content.find((t) => productWordSimilarity(t.c, k) >= TOKEN_MATCH);
      if (tk) { kwHits += 1; kwIdx.push(tk.i); }
    }
    let brandHit = 0;
    if (p.brandWords.length) {
      const tk = content.find((t) => wordSimilarity(t.c, p.brandWords[0]) >= 0.9);
      if (tk) { brandHit = 1; kwIdx.push(tk.i); }
    }
    if (kwHits > 0) {
      // +1 slot for brand/variant even when a product has no brand, so a lone generic
      // word ("brush") never scores as high as a deliberate alias ("chota brush").
      const total = p.keywords.length + 1;
      const kwScore = 0.6 + 0.3 * ((kwHits + brandHit) / total);
      if (kwScore > score) { score = kwScore; idx = kwIdx; }
    }
    if (!score) continue;
    if (sizes.length && p.sizes.length) {
      if (p.sizes.some((s) => sizes.includes(s))) score += 0.1;
      else score -= 0.12;
    }
    if (recentProductIds.has(p.id)) score += 0.08;
    scored.push({ id: p.id, name: p.name, sku: p.sku, unit: p.unit, price: p.price, score: Math.min(0.99, score), idx });
  }
  scored.sort((a, b) => b.score - a.score);
  const top = scored[0];
  if (!top) return { id: null, confidence: 0, candidates: [], ambiguous: false, heard: '' };
  const second = scored[1];
  const ambiguous = top.score < 0.75 || Boolean(second && top.score - second.score < 0.06);
  const heard = [...new Set(top.idx)].sort((a, b) => a - b).map((i) => tokens[i]?.raw).filter(Boolean).join(' ');
  if (!ambiguous) for (const i of top.idx) if (tokens[i] && !tokens[i].use) tokens[i].use = 'product';
  const candidates = scored.slice(0, 3).map(({ id, name, sku, unit, price, score }) => ({ id, name, sku, unit, price, score: Math.round(score * 100) / 100 }));
  return {
    id: ambiguous ? null : top.id,
    name: ambiguous ? null : top.name,
    sku: ambiguous ? null : top.sku,
    unit: ambiguous ? null : top.unit,
    price: ambiguous ? null : top.price,
    confidence: Math.round((ambiguous ? Math.min(top.score, 0.7) : top.score) * 100) / 100,
    candidates,
    ambiguous,
    heard,
  };
}
