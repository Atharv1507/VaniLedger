import en from './en.js';
import hi from './hi.js';
import mr from './mr.js';
import gu from './gu.js';
import ta from './ta.js';
import kn from './kn.js';

export const DICTS = { en, hi, mr, gu, ta, kn };

export const LANGUAGES = [
  { code: 'en', native: 'English', english: 'English', locale: 'en-IN' },
  { code: 'hi', native: 'हिन्दी', english: 'Hindi', locale: 'hi-IN' },
  { code: 'mr', native: 'मराठी', english: 'Marathi', locale: 'mr-IN' },
  { code: 'gu', native: 'ગુજરાતી', english: 'Gujarati', locale: 'gu-IN' },
  { code: 'ta', native: 'தமிழ்', english: 'Tamil', locale: 'ta-IN' },
  { code: 'kn', native: 'ಕನ್ನಡ', english: 'Kannada', locale: 'kn-IN' },
];

export const localeOf = (code) => LANGUAGES.find((l) => l.code === code)?.locale || 'en-IN';

/** Look up a key in the chosen language, fall back to English, then fill {placeholders}. */
export function translate(lang, key, vars = {}) {
  const raw = DICTS[lang]?.[key] ?? DICTS.en[key] ?? key;
  return raw.replace(/\{(\w+)\}/g, (_, k) => (vars[k] ?? ''));
}
