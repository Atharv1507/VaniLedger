/**
 * Phone numbers are the identity key for a customer. Contacts arrive as
 * "+91 98260-41001", "098260 41001", "9826041001" – all must collapse to one key.
 */
export function phoneKey(raw) {
  if (raw == null) return '';
  let digits = String(raw).replace(/\D/g, '');
  if (digits.length === 12 && digits.startsWith('91')) digits = digits.slice(2);
  else if (digits.length === 11 && digits.startsWith('0')) digits = digits.slice(1);
  else if (digits.length > 10) digits = digits.slice(-10);
  return digits;
}

export function isValidIndianMobile(raw) {
  return /^[6-9]\d{9}$/.test(phoneKey(raw));
}

/** "+91 98260 41001" for display. */
export function displayPhone(raw) {
  const key = phoneKey(raw);
  if (key.length !== 10) return String(raw || '');
  return `+91 ${key.slice(0, 5)} ${key.slice(5)}`;
}

/** wa.me wants country code + number without symbols. */
export function waNumber(raw) {
  const key = phoneKey(raw);
  return key.length === 10 ? `91${key}` : key;
}
