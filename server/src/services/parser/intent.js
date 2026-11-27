import { canon } from '../fuzzy.js';

/*
 * Intent layer: what does the merchant / customer actually want to happen?
 *   revise  "30 bag ki jagah 25 bag", "10 nahi 12 box", "change 30 to 25", "kal ki jagah parso"
 *   cancel  "cancel kar do", "mat bhejna", "nahi chahiye", "rehne do", "vendaam", "beda", "nako"
 * Deterministic rules on the token stream, shared by voice notes and WhatsApp messages.
 */

// "OLD <marker> NEW": ki jagah / ke badle / ki bajaye / nahi / se…kar / ko…kar / to / aivaji / badle / pathilaaga
const REPLACE_BETWEEN = new Set(['jagah', 'jgah', 'jaga', 'badle', 'badla', 'bajaye', 'bajay', 'bajae', 'nahi', 'nhi', 'nahin', 'naahi', 'nai',
  'aivaji', 'aivji', 'badale', 'patilaka', 'pathilaga', 'badali', 'badalu', 'badalige', 'to', 'se', 'ko', 'illa', 'illai', 'alla', 'not'].map(canon));
// "NEW instead of OLD"
const NEW_FIRST = new Set(['instead'].map(canon));
// Verbs that confirm a "se/ko/to … " pair is a change ("30 se 25 kar do", "change 30 to 25")
const CHANGE_VERBS = new Set(['kar', 'karo', 'kardo', 'karna', 'karde', 'kara', 'karaa', 'change', 'update', 'badlo', 'badal', 'maadi', 'madi', 'pannu', 'karvu', 'karjo'].map(canon));
const WEAK_MARKERS = new Set(['to', 'se', 'ko'].map(canon));

const CANCEL_WORDS = new Set(['cancel', 'cancle', 'cancelled', 'radd', 'rad', 'raddh', 'hold', 'ventam', 'vendam', 'venam', 'beda', 'bedа', 'nako', 'nakko', 'nathi'].map(canon));
const CANCEL_PHRASES = [['mat', 'bhejna'], ['mat', 'bhejo'], ['mat', 'bhej'], ['nahi', 'chahiye'], ['nhi', 'chahiye'], ['nahi', 'bhejna'], ['rehne', 'do'], ['rahne', 'do'], ['band', 'karo'], ['band', 'kar'], ['nahi', 'pahije'], ['joitu', 'nathi'], ['nahi', 'joie']].map((p) => p.map(canon));

function between(tokens, a, b) {
  return tokens.slice(a + 1, b).map((t) => t.c);
}

/**
 * Find "old → new" among the quantity-like numbers. Returns { oldIdx, newIdx } as indexes into
 * `numbers`, or null. Old-value tokens get marked so the quantity extractor picks the new one.
 */
export function detectReplacement(tokens, numbers) {
  const cands = numbers.filter((n) => n.value > 0 && n.value < 100000 && !tokens[n.start].use);
  for (let i = 0; i < cands.length - 1; i += 1) {
    const a = cands[i];
    const b = cands[i + 1];
    const mid = between(tokens, a.end, b.start);
    if (mid.length > 5) continue;
    const before = tokens.slice(Math.max(0, a.start - 3), a.start).map((t) => t.c);
    const after = tokens.slice(b.end + 1, b.end + 5).map((t) => t.c);
    if (mid.some((w) => NEW_FIRST.has(w))) return { old: b, next: a };
    if (before.some((w) => NEW_FIRST.has(w))) return { old: a, next: b }; // "instead of 30, 25"
    const strong = mid.some((w) => REPLACE_BETWEEN.has(w) && !WEAK_MARKERS.has(w));
    const weak = mid.some((w) => WEAK_MARKERS.has(w)) && (after.some((w) => CHANGE_VERBS.has(w)) || before.some((w) => CHANGE_VERBS.has(w) || w === 'from'));
    if (strong || weak) return { old: a, next: b };
  }
  return null;
}

/** Same idea for dates: "kal ki jagah parso", "Friday nahi Monday". */
export function detectDateReplacement(tokens, dates) {
  for (let i = 0; i < dates.length - 1; i += 1) {
    const mid = between(tokens, dates[i].idx[1], dates[i + 1].idx[0]);
    if (mid.length <= 4 && mid.some((w) => REPLACE_BETWEEN.has(w) || NEW_FIRST.has(w))) {
      return mid.some((w) => NEW_FIRST.has(w)) ? { old: dates[i + 1], next: dates[i] } : { old: dates[i], next: dates[i + 1] };
    }
  }
  return null;
}

export function detectCancel(tokens) {
  if (tokens.some((t) => CANCEL_WORDS.has(t.c))) return true;
  for (let i = 0; i < tokens.length - 1; i += 1) {
    if (CANCEL_PHRASES.some((p) => p.every((w, k) => tokens[i + k]?.c === w))) return true;
  }
  return false;
}

/** Mark a replaced (old) number so later extractors ignore it. */
export function markOld(tokens, num) {
  for (let k = num.start; k <= num.end; k += 1) if (!tokens[k].use) tokens[k].use = 'old';
  const unit = tokens[num.end + 1];
  if (unit && !unit.use && /^[a-z]+$/.test(unit.c)) unit.use = 'old-unit';
}
