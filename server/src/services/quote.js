import Settings from '../models/Settings.js';

const inr = (n) => `₹${Number(n).toLocaleString('en-IN')}`;

/**
 * "Apex ka rate kya hai? 6 bucket chahiye" → a follow-up to send the rate, with a ready
 * WhatsApp reply priced from the merchant's own catalog. Unclear item → list the top matches.
 */
export function buildQuote(draft, customerName) {
  const items = draft.items?.length ? draft.items : [{ product: draft.product, quantity: draft.quantity }];
  const lines = [];
  const titles = [];
  let total = 0;
  let priced = true;
  for (const it of items) {
    const p = it.product || {};
    const qty = it.quantity?.value;
    if (p.id) {
      const unit = it.quantity?.unit || p.unit || '';
      titles.push(`${qty != null ? `${qty} ${unit} ` : ''}${p.name}`.trim());
      if (p.price != null) {
        const sum = qty != null ? qty * p.price : null;
        if (sum != null) total += sum;
        else priced = false;
        lines.push(`${p.name}: ${inr(p.price)} per ${p.unit}${sum != null ? ` × ${qty} = ${inr(sum)}` : ''}`);
      } else {
        priced = false;
        lines.push(`${p.name}: rate to confirm`);
      }
    } else if (p.candidates?.length) {
      titles.push(`${qty != null ? `${qty} ${it.quantity?.unit || ''} ` : ''}"${p.heard || p.candidates[0].name}" (which one?)`.replace(/\s+/g, ' '));
      priced = false;
      lines.push(...p.candidates.map((c) => `${c.name}: ${c.price != null ? `${inr(c.price)} per ${c.unit}` : 'rate to confirm'}`));
    }
  }
  if (!titles.length) return null;
  const first = String(customerName || '').split(' ')[0];
  const merchant = Settings.get('merchantName') || '';
  const message = [
    `Namaste ${first} ji, rates as asked:`,
    ...lines.map((l) => `• ${l}`),
    priced && items.length > 1 ? `Total: ${inr(total)}` : null,
    'Order confirm karein? Delivery same / next day.',
    `– ${merchant}`,
  ].filter(Boolean).join('\n');
  return { action: `Send rate: ${titles.join(', ')}`, message };
}
