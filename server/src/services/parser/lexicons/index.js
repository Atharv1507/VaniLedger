import { canon } from '../../fuzzy.js';
import en from './en.js';
import hinglish from './hinglish.js';
import hi from './hi.js';
import mr from './mr.js';
import gu from './gu.js';
import ta from './ta.js';
import kn from './kn.js';
import { UNITS, COUNT_UNITS } from './units.js';

export const LANGUAGES = { en, hi, mr, gu, ta, kn };
export const SUPPORTED_LANGUAGES = Object.keys(LANGUAGES);

// Number words that are also everyday words ("kar do", "so", "be"). They only count
// as numbers when a unit or multiplier follows them.
const WEAK_NUMBERS = new Set(['do', 'so', 'be', 'tin', 'sat', 'che', 'bar', 'aru', 'oru', 'ek', 'nau', 'ath']);

const cache = new Map();

const phraseList = (items) => (items || []).map((p) => (Array.isArray(p) ? p : [p]).map(canon));

/**
 * Merge the merchant's language with Hinglish + English (always on) into lookup maps.
 * Every key is passed through canon() so spelling variants collapse.
 */
export function buildLexicon(language = 'en') {
  const key = language in LANGUAGES ? language : 'en';
  if (cache.has(key)) return cache.get(key);
  const sources = [en, hinglish, LANGUAGES[key]];
  if (key === 'mr') sources.push(hi); // Marathi speakers often use Hindi forms
  if (key === 'hi') sources.push(mr);

  const lex = {
    numbers: new Map(), multipliers: new Map(), units: new Map(), countUnits: new Set(),
    today: [], tomorrow: [], dayAfter: [], nextWeek: [], weekdays: [], months: new Map(),
    dayOfMonth: new Set(), inDays: new Set(), intents: {}, pending: new Set(), received: new Set(),
    currency: new Set(), honorifics: new Set(), stopwords: new Set(), fields: {}, correction: new Set(),
    weakNumbers: WEAK_NUMBERS,
  };
  for (let d = 0; d < 7; d += 1) lex.weekdays[d] = new Set();

  for (const src of sources) {
    for (const [w, v] of Object.entries(src.numbers || {})) lex.numbers.set(canon(w), v);
    for (const [w, v] of Object.entries(src.multipliers || {})) lex.multipliers.set(canon(w), v);
    for (const [unit, words] of Object.entries(src.units || {})) {
      for (const w of words) lex.units.set(canon(w), unit);
    }
    lex.today.push(...phraseList(src.today));
    lex.tomorrow.push(...phraseList(src.tomorrow));
    lex.dayAfter.push(...phraseList(src.dayAfter));
    lex.nextWeek.push(...phraseList(src.nextWeek));
    for (const [d, words] of Object.entries(src.weekdays || {})) {
      for (const w of words) lex.weekdays[Number(d)].add(canon(w));
    }
    for (const [m, words] of Object.entries(src.months || {})) {
      for (const w of words) lex.months.set(canon(w), Number(m));
    }
    for (const w of src.dayOfMonth || []) lex.dayOfMonth.add(canon(w));
    for (const w of src.inDays || []) lex.inDays.add(canon(w));
    for (const [intent, words] of Object.entries(src.intents || {})) {
      lex.intents[intent] = lex.intents[intent] || new Set();
      for (const w of words) lex.intents[intent].add(canon(w));
    }
    for (const w of src.pending || []) lex.pending.add(canon(w));
    for (const w of src.received || []) lex.received.add(canon(w));
    for (const w of src.currency || []) lex.currency.add(canon(w));
    for (const w of src.honorifics || []) lex.honorifics.add(canon(w));
    for (const w of src.stopwords || []) lex.stopwords.add(canon(w));
    for (const [field, words] of Object.entries(src.fields || {})) {
      lex.fields[field] = lex.fields[field] || new Set();
      for (const w of words) lex.fields[field].add(canon(w));
    }
    for (const w of src.correction || []) lex.correction.add(canon(w));
  }
  // Shared GST-based unit dictionary (katta, bori, gaddi, jodi, peti, darjan…), all languages.
  for (const [unit, def] of Object.entries(UNITS)) {
    for (const w of def.words) if (!w.includes(' ')) lex.units.set(canon(w), unit);
  }
  for (const u of COUNT_UNITS) lex.countUnits.add(u);
  cache.set(key, lex);
  return lex;
}
