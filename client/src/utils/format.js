import { localeOf } from '../i18n/index.js';

export const inr = (n) => (n == null ? '' : new Intl.NumberFormat('en-IN', { maximumFractionDigits: 0 }).format(n));

const todayISO = () => {
  const d = new Date();
  return new Date(d.getTime() - d.getTimezoneOffset() * 60000).toISOString().slice(0, 10);
};
const shift = (iso, days) => new Date(new Date(`${iso}T12:00:00Z`).getTime() + days * 86400000).toISOString().slice(0, 10);

/** "Today" / "Tomorrow" / "Fri, 4 Dec" in the merchant's language. */
export function dateLabel(iso, lang, t) {
  if (!iso) return '';
  const today = todayISO();
  if (iso === today) return t('common.today');
  if (iso === shift(today, 1)) return t('common.tomorrow');
  if (iso === shift(today, -1)) return t('common.yesterday');
  return new Intl.DateTimeFormat(localeOf(lang), { weekday: 'short', day: 'numeric', month: 'short', timeZone: 'UTC' }).format(new Date(`${iso}T12:00:00Z`));
}

export function timeAgo(ts, lang) {
  const diff = (new Date(ts).getTime() - Date.now()) / 1000;
  const rtf = new Intl.RelativeTimeFormat(localeOf(lang), { numeric: 'auto' });
  const abs = Math.abs(diff);
  if (abs < 60) return rtf.format(Math.round(diff), 'second');
  if (abs < 3600) return rtf.format(Math.round(diff / 60), 'minute');
  if (abs < 86400) return rtf.format(Math.round(diff / 3600), 'hour');
  return rtf.format(Math.round(diff / 86400), 'day');
}

export const shortTime = (ts, lang) => new Intl.DateTimeFormat(localeOf(lang), { day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' }).format(new Date(ts));

export const initials = (name = '') => name.split(/\s+/).filter(Boolean).slice(0, 2).map((w) => w[0]).join('').toUpperCase();

export const waLink = (phoneKey, text) => `https://wa.me/91${phoneKey}?text=${encodeURIComponent(text)}`;
export const telLink = (phoneKey) => `tel:+91${phoneKey}`;
