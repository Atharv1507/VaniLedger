import { isDigitToken } from './normalize.js';
import { phoneticKey, canon, jaroWinkler } from '../fuzzy.js';
import { addDays, weekdayOf, todayISO } from '../../utils/date.js';

// Units that usually describe a SKU's pack size ("primer 1L", "putty 20kg").
export const SIZE_UNITS = new Map([
  ['l', 'l'], ['ltr', 'l'], ['litre', 'l'], ['liter', 'l'], ['lit', 'l'], ['litar', 'l'], ['litres', 'l'],
  ['ml', 'ml'], ['kg', 'kg'], ['kgs', 'kg'], ['kilo', 'kg'], ['keji', 'kg'], ['gm', 'g'], ['gram', 'g'],
  ['inch', 'in'], ['inc', 'in'], ['in', 'in'], ['grit', 'grit'],
].map(([k, v]) => [canon(k), v]));

const WEAK_MULTIPLIERS = new Set(['so']);
const DAY_SUFFIXES = ['kizhamai', 'kilamai', 'vara', 'var', 'vaar'];

const free = (tk) => tk && !tk.use;

/* ------------------------------------------------------------------ numbers */

/** Tamil/Kannada glue numbers together: ஐந்தாயிரம் → aintaayiram = aintu × aayiram. */
function compoundValue(c, lex) {
  for (const [mult, mv] of lex.multipliers) {
    if (mult.length < 4 || c.length <= mult.length || !c.endsWith(mult)) continue;
    const head = c.slice(0, -mult.length);
    for (const cand of [head, `${head}u`, `${head}a`, head.replace(/t$/, 'tu')]) {
      if (lex.numbers.has(cand)) return lex.numbers.get(cand) * mv;
    }
  }
  return null;
}

function numberValueOf(tokens, i, lex) {
  const tk = tokens[i];
  if (tk.use === 'sku') return null; // an item code ("AP-PRM-1L") is never a number
  if (isDigitToken(tk)) return { value: parseFloat(tk.raw), digit: true };
  const compound = lex.numbers.has(tk.c) ? null : compoundValue(tk.c, lex);
  if (compound != null) return { value: compound, digit: false, compound: true };
  if (!lex.numbers.has(tk.c)) return null;
  if (lex.weakNumbers.has(tk.c)) {
    const next = tokens[i + 1];
    const nextIsUnitish = next && (lex.units.has(next.c) || lex.multipliers.has(next.c) || SIZE_UNITS.has(next.c));
    if (!nextIsUnitish) return null;
  }
  return { value: lex.numbers.get(tk.c), digit: false };
}

/** Find number phrases: "10", "paanch hazaar", "dhai sau", "1.5 lakh", "bees paanch". */
export function extractNumbers(tokens, lex) {
  const found = [];
  let i = 0;
  while (i < tokens.length) {
    const start = i;
    let total = 0;
    let current = 0;
    let has = false;
    let multiplied = false;
    let lastWasValue = false;
    while (i < tokens.length) {
      const tk = tokens[i];
      const nv = numberValueOf(tokens, i, lex);
      if (nv) {
        // "bees paanch" = 25, but "10 5" are two numbers.
        if (lastWasValue && !(current >= 20 && current % 10 === 0 && nv.value < 10 && !nv.digit)) break;
        current += nv.value;
        has = true;
        lastWasValue = !nv.compound;
        if (nv.compound) multiplied = true;
        i += 1;
        continue;
      }
      if (tk.use !== 'sku' && lex.multipliers.has(tk.c) && (has || !WEAK_MULTIPLIERS.has(tk.c))) {
        const mult = lex.multipliers.get(tk.c);
        current = (current || 1) * mult;
        if (mult >= 1000) { total += current; current = 0; }
        has = true;
        multiplied = true;
        lastWasValue = false;
        i += 1;
        continue;
      }
      break;
    }
    if (has) {
      found.push({ value: Math.round((total + current) * 100) / 100, start, end: i - 1, multiplied });
    } else {
      i = start + 1;
    }
  }
  return found;
}

/* --------------------------------------------------------------- quantity */

/** Mark "1 L", "20 kg", "4 inch" as pack sizes when the catalog actually has that size. */
export function markSizes(tokens, numbers, knownSizes) {
  const sizes = [];
  for (const n of numbers) {
    const next = tokens[n.end + 1];
    if (!next || !free(tokens[n.start]) || !SIZE_UNITS.has(next.c)) continue;
    const spec = `${n.value}${SIZE_UNITS.get(next.c)}`;
    if (!knownSizes.has(spec)) continue;
    // "20 kg putty" with a count unit elsewhere → size; "10 l" alone is still a size if catalog has 10L.
    markUsed(tokens, n.start, n.end + 1, 'size');
    sizes.push(spec);
  }
  return sizes;
}

export function sizeSpecsOf(tokens, lex, numbers = extractNumbers(tokens, lex)) {
  const specs = [];
  for (const n of numbers) {
    const next = tokens[n.end + 1];
    if (next && SIZE_UNITS.has(next.c)) specs.push({ spec: `${n.value}${SIZE_UNITS.get(next.c)}`, num: n, unitIdx: n.end + 1 });
  }
  return specs;
}

/**
 * Quantity = number + count unit (box/bag/peti/dabba…). Number + size unit (1L, 20kg) is a
 * pack size when some catalog item has that size (already consumed by markSizes), otherwise
 * it is the quantity.
 */
export function extractQuantity(tokens, numbers, lex, knownSizes) {
  for (const n of numbers) {
    const next = tokens[n.end + 1];
    if (!next || !free(tokens[n.start])) continue;
    const unit = lex.units.get(next.c);
    if (unit && lex.countUnits.has(unit)) {
      markUsed(tokens, n.start, n.end + 1, 'qty');
      return { value: n.value, unit, confidence: 0.95, idx: [n.start, n.end + 1] };
    }
  }
  // Size-unit numbers that are not a known pack size ("50 kg", "3 litre") are the quantity.
  for (const n of numbers) {
    const next = tokens[n.end + 1];
    if (!next || !free(tokens[n.start]) || !free(next) || !SIZE_UNITS.has(next.c)) continue;
    const spec = `${n.value}${SIZE_UNITS.get(next.c)}`;
    if (knownSizes.has(spec)) continue;
    const unit = SIZE_UNITS.get(next.c) === 'l' ? 'litre' : SIZE_UNITS.get(next.c);
    markUsed(tokens, n.start, n.end + 1, 'qty');
    return { value: n.value, unit, confidence: 0.85, idx: [n.start, n.end + 1] };
  }
  return { value: null, unit: null, confidence: 0 };
}

/**
 * "10 <unknown word> primer": a number, then a word we don't know, then a catalog item.
 * The unknown word is almost certainly a local unit ("10 gaddi primer"), so keep the number
 * and the word as the unit instead of asking the merchant to repeat what they already said.
 */
export function inferredQuantity(tokens, numbers, lex, productWords) {
  for (const n of numbers) {
    const unitTok = tokens[n.end + 1];
    const after = tokens[n.end + 2];
    if (!free(tokens[n.start]) || n.multiplied || n.value >= 1000 || !unitTok || !free(unitTok)) continue;
    const c = unitTok.c;
    const known = lex.stopwords.has(c) || lex.numbers.has(c) || lex.multipliers.has(c) || lex.currency.has(c)
      || lex.pending.has(c) || lex.received.has(c) || productWords.has(c) || /^\d/.test(c) || c.length < 3;
    if (known || !after || !productWords.has(after.c)) continue;
    markUsed(tokens, n.start, n.end + 1, 'qty');
    return { value: n.value, unit: unitTok.raw, confidence: 0.8, idx: [n.start, n.end + 1], inferredUnit: true };
  }
  return null;
}

/** A leftover small number with no unit is probably the quantity – but we are not sure. */
export function fallbackQuantity(tokens, numbers, lex) {
  const moneyish = (tk) => tk && lex && (lex.pending.has(tk.c) || lex.received.has(tk.c) || lex.currency.has(tk.c));
  for (const n of numbers) {
    if (!free(tokens[n.start]) || n.multiplied || n.value >= 1000 || n.value <= 0) continue;
    if (moneyish(tokens[n.start - 1]) || moneyish(tokens[n.end + 1]) || moneyish(tokens[n.end + 2])) continue;
    markUsed(tokens, n.start, n.end, 'qty');
    return { value: n.value, unit: null, confidence: 0.6, idx: [n.start, n.end] };
  }
  return null;
}

/* ------------------------------------------------------------------- dates */

function matchPhrase(tokens, i, phrase) {
  for (let k = 0; k < phrase.length; k += 1) {
    const tk = tokens[i + k];
    if (!tk || tk.use || tk.c !== phrase[k]) return false;
  }
  return true;
}

const EN_WEEKDAYS = ['sunday', 'monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday'];
const EN_WEEKDAY_KEYS = EN_WEEKDAYS.map(phoneticKey);

function weekdayIndex(tk, lex) {
  for (let d = 0; d < 7; d += 1) if (lex.weekdays[d].has(tk.c)) return d;
  for (const suffix of DAY_SUFFIXES) {
    if (tk.c.length > suffix.length + 2 && tk.c.endsWith(suffix)) {
      const root = tk.c.slice(0, -suffix.length);
      for (let d = 0; d < 7; d += 1) if (lex.weekdays[d].has(root)) return d;
    }
  }
  // English weekday names written in Indic script ("फ्राइडे" → fraide). Key AND shape must
  // agree, otherwise a name like "Shinde" would read as Sunday.
  if (tk.c.length >= 5) {
    const d = EN_WEEKDAY_KEYS.indexOf(phoneticKey(tk.c));
    if (d >= 0 && jaroWinkler(tk.c, canon(EN_WEEKDAYS[d])) >= 0.78) return d;
  }
  return -1;
}

function resolveDayOfMonth(day, today, month) {
  const [y, m, d] = today.split('-').map(Number);
  let year = y;
  let mon = month || m;
  if (!month && day < d) { mon += 1; }
  if (month && (month < m || (month === m && day < d))) year += 1;
  if (mon > 12) { mon = 1; year += 1; }
  return `${year}-${String(mon).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
}

/** Find relative / weekday / day-of-month expressions and resolve them to YYYY-MM-DD. */
export function extractDates(tokens, numbers, lex, now = new Date()) {
  const today = todayISO(now);
  const dates = [];
  const push = (value, from, to, kind) => {
    markUsed(tokens, from, to, 'date');
    dates.push({ value, idx: [from, to], kind, confidence: 0.95 });
  };

  for (let i = 0; i < tokens.length; i += 1) {
    if (tokens[i].use) continue;
    let hit = false;
    for (const [list, offset, kind] of [[lex.dayAfter, 2, 'dayAfter'], [lex.nextWeek, 7, 'nextWeek'], [lex.today, 0, 'today'], [lex.tomorrow, 1, 'tomorrow']]) {
      const phrase = list.filter((p) => matchPhrase(tokens, i, p)).sort((a, b) => b.length - a.length)[0];
      if (phrase) { push(addDays(today, offset), i, i + phrase.length - 1, kind); hit = true; break; }
    }
    if (hit) continue;
    // "kal tak" heard as "paltak" / "pal tak": a word glued to or followed by "tak" (until)
    // is a deadline, so allow one wrong letter in kal / parso there, and only there.
    // Also "kalta" / "kaltk" (the k of tak swallowed), but only on an exact kal / parso.
    const clipped = /^(kal|parso|parson)(ta|tk)$/.exec(tokens[i].c);
    const glued = clipped ? clipped[1] : tokens[i].c.length >= 5 && tokens[i].c.endsWith('tak') ? tokens[i].c.slice(0, -3) : null;
    const word = glued || (tokens[i + 1] && !tokens[i + 1].use && tokens[i + 1].c === 'tak' ? tokens[i].c : null);
    if (word && !lex.stopwords.has(word)) {
      const end = glued ? i : i + 1;
      const near = (w, target) => w.length === target.length && [...w].filter((ch, k) => ch !== target[k]).length <= 1;
      // Only sound-alike first letters for kal (pal, gal, cal, tal), never "maal" (goods).
      const fuzzy = /^[kgpct]al$/.test(word) ? ['tomorrow', 1] : near(word, 'parso') ? ['dayAfter', 2] : null;
      const wdGlued = glued ? weekdayIndex({ c: glued }, lex) : -1;
      if (fuzzy) { push(addDays(today, fuzzy[1]), i, end, fuzzy[0]); dates[dates.length - 1].confidence = 0.8; continue; }
      if (wdGlued >= 0) {
        let delta = (wdGlued - weekdayOf(today) + 7) % 7;
        if (delta === 0) delta = 7;
        push(addDays(today, delta), i, i, 'weekday');
        continue;
      }
    }
    const wd = weekdayIndex(tokens[i], lex);
    if (wd >= 0) {
      let delta = (wd - weekdayOf(today) + 7) % 7;
      if (delta === 0) delta = 7;
      // "agle somvar" / "next monday"
      const prev = tokens[i - 1];
      if (prev && ['agle', 'agla', 'next', 'pudhchya', 'aavta', 'atutta', 'mundina'].includes(prev.c) && delta < 7) {
        markUsed(tokens, i - 1, i - 1, 'date');
      }
      push(addDays(today, delta), i, i, 'weekday');
    }
  }

  for (const n of numbers) {
    if (tokens[n.start].use) continue;
    const next = tokens[n.end + 1];
    const prev = tokens[n.start - 1];
    const day = n.value;
    if (next && lex.inDays.has(next.c) && day > 0 && day <= 60) {
      push(addDays(today, day), n.start, n.end + 1, 'inDays');
      continue;
    }
    if (prev && free(prev) && prev.c === 'in' && next && lex.inDays.has(next.c)) continue;
    if (!Number.isInteger(day) || day < 1 || day > 31) continue;
    if (next && free(next) && lex.dayOfMonth.has(next.c)) {
      push(resolveDayOfMonth(day, today), n.start, n.end + 1, 'dayOfMonth');
    } else if (next && free(next) && lex.months.has(next.c)) {
      push(resolveDayOfMonth(day, today, lex.months.get(next.c)), n.start, n.end + 1, 'dayOfMonth');
    } else if (prev && free(prev) && lex.months.has(prev.c)) {
      push(resolveDayOfMonth(day, today, lex.months.get(prev.c)), n.start - 1, n.end, 'dayOfMonth');
    }
  }
  return dates.sort((a, b) => a.idx[0] - b.idx[0]);
}

/* ----------------------------------------------------------------- amounts */

function nearby(tokens, from, to, set, window = 3) {
  for (let k = Math.max(0, from - window); k <= Math.min(tokens.length - 1, to + window); k += 1) {
    if (k >= from && k <= to) continue;
    if (set.has(tokens[k].c)) return k;
  }
  return -1;
}

/** Money: a number next to ₹ / rupaye, or near pending/baaki/udhaar/received words. */
export function extractAmounts(tokens, numbers, lex) {
  const amounts = [];
  for (const n of numbers) {
    if (tokens[n.start].use) continue;
    const prev = tokens[n.start - 1];
    const next = tokens[n.end + 1];
    const currency = (prev && lex.currency.has(prev.c)) || (next && lex.currency.has(next.c));
    const pendingAt = nearby(tokens, n.start, n.end, lex.pending, 3);
    const receivedAt = nearby(tokens, n.start, n.end, lex.received, 3);
    let confidence = 0;
    if (currency) confidence = 0.95;
    else if (pendingAt >= 0 || receivedAt >= 0) confidence = 0.9;
    else if (n.multiplied || n.value >= 500) confidence = 0.7;
    if (!confidence) continue;
    const kind = receivedAt >= 0 && (pendingAt < 0 || Math.abs(receivedAt - n.end) < Math.abs(pendingAt - n.end)) ? 'received' : 'pending';
    let from = n.start;
    let to = n.end;
    if (prev && lex.currency.has(prev.c)) from -= 1;
    if (next && lex.currency.has(next.c)) to += 1;
    markUsed(tokens, from, to, 'amount');
    amounts.push({ value: n.value, kind, confidence, idx: [from, to] });
  }
  return amounts;
}

/* ----------------------------------------------------------------- intents */

export function detectIntents(tokens, lex) {
  const hits = {};
  for (const tk of tokens) {
    for (const [intent, words] of Object.entries(lex.intents)) {
      const exact = words.has(tk.c);
      // Prefix hits catch inflections (bhejnaa, mokalvaanaa) but don't consume the token,
      // so a customer called "Ratan" is never swallowed by the word "rate".
      if (exact || [...words].some((w) => w.length >= 4 && tk.c.startsWith(w))) {
        hits[intent] = (hits[intent] || 0) + 1;
        if (exact && !tk.use) tk.use = 'intent';
      }
    }
    if (!tk.use && (lex.pending.has(tk.c) || lex.received.has(tk.c) || lex.currency.has(tk.c))) tk.use = 'money-word';
  }
  return hits;
}

export function markUsed(tokens, from, to, use) {
  for (let k = from; k <= to; k += 1) if (tokens[k] && !tokens[k].use) tokens[k].use = use;
}
