import config from '../config/index.js';

const DAY_MS = 24 * 60 * 60 * 1000;

/** YYYY-MM-DD for a Date in the merchant's timezone. */
export function toISODate(date = new Date()) {
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: config.timezone, year: 'numeric', month: '2-digit', day: '2-digit',
  }).format(date);
  return parts; // en-CA formats as YYYY-MM-DD
}

export function todayISO(now = new Date()) {
  return toISODate(now);
}

/** Add whole days to a YYYY-MM-DD string (timezone-safe, works on UTC noon). */
export function addDays(iso, days) {
  const d = new Date(`${iso}T12:00:00Z`);
  return new Date(d.getTime() + days * DAY_MS).toISOString().slice(0, 10);
}

/** 0 = Sunday … 6 = Saturday, for a YYYY-MM-DD string. */
export function weekdayOf(iso) {
  return new Date(`${iso}T12:00:00Z`).getUTCDay();
}

export function daysBetween(fromIso, toIso) {
  const a = new Date(`${fromIso}T12:00:00Z`).getTime();
  const b = new Date(`${toIso}T12:00:00Z`).getTime();
  return Math.round((b - a) / DAY_MS);
}

/** ISO timestamp n days ago at a given IST hour, for seeding history. */
export function timestampDaysAgo(days, hour = 11, minute = 0) {
  const iso = addDays(todayISO(), -days);
  const hh = String(hour).padStart(2, '0');
  const mm = String(minute).padStart(2, '0');
  return new Date(`${iso}T${hh}:${mm}:00+05:30`).toISOString();
}

const LOCALES = { en: 'en-IN', hi: 'hi-IN', mr: 'mr-IN', gu: 'gu-IN', ta: 'ta-IN', kn: 'kn-IN' };

/** Human label like "Friday, 29 Nov" in the merchant's language. */
export function formatDateLabel(iso, lang = 'en') {
  if (!iso) return '';
  const d = new Date(`${iso}T12:00:00Z`);
  return new Intl.DateTimeFormat(LOCALES[lang] || 'en-IN', {
    weekday: 'long', day: 'numeric', month: 'short', timeZone: 'UTC',
  }).format(d);
}
