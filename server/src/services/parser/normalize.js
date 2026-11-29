import { transliterate } from './transliterate.js';
import { canon } from '../fuzzy.js';

/**
 * Turn any transcript (Roman Hinglish, Devanagari, Gujarati, Tamil, Kannada, or a mix)
 * into Roman tokens the slot extractors understand.
 *   "रमेश को ₹5,000 बाकी, 10box"  →  ramesh ko rs 5000 baaki 10 box
 */
export function tokenize(text) {
  // List bullets at line starts ("1. Apex 4 bucket", "2) putty", "- roller") are not quantities.
  const raw = String(text || '').normalize('NFC').replace(/^[ \t]*(?:\d{1,2}[.)]|[-•*])[ \t]+/gm, '');
  let t = transliterate(raw).toLowerCase();
  // Multi-word mishearings of common trade items ("river sand" → "river se end", "riversani").
  t = t.replace(/\briver\s*s[ae]?\s*(?:end|and|ani|aand|en)\b|\briversani\b|\breverse\s+(?:end|and)\b/g, 'river sand');
  // Strip Latin accents ("Bhéjo" → bhejo) after transliteration, so Indic vowel signs stay intact.
  t = t.normalize('NFD').replace(/[\u0300-\u036f]/g, '');
  t = t.replace(/₹/g, ' rs ');
  // Indian digit grouping: 1,50,000 and 5,000 → plain digits
  while (/(\d),(\d)/.test(t)) t = t.replace(/(\d),(\d)/g, '$1$2');
  t = t.replace(/(\d+(?:\.\d+)?)\s*k\b/g, (_, n) => String(Math.round(parseFloat(n) * 1000)));
  // Item separators survive as "|" tokens so multi-item notes can be split.
  t = t.replace(/[,;\n\r।]+/g, ' | ');
  t = t.replace(/(\d)([a-z])/g, '$1 $2').replace(/([a-z])(\d)/g, '$1 $2');
  t = t.replace(/[^a-z0-9.\s|]/g, ' ');
  return t
    .split(/\s+/)
    .map((w) => w.replace(/^\.+|\.+$/g, ''))
    .filter(Boolean)
    .map((word, i) => ({ raw: word, c: word === '|' ? '|' : canon(word), i, use: word === '|' ? 'sep' : null }));
}

export const isDigitToken = (tk) => Boolean(tk) && /^\d+(\.\d+)?$/.test(tk.raw);

export const isSeparator = (tk) => Boolean(tk) && tk.c === '|';
