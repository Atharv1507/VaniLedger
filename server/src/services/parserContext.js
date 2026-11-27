import Customer from '../models/Customer.js';
import Product from '../models/Product.js';
import Order from '../models/Order.js';
import WhatsAppMessage from '../models/WhatsAppMessage.js';
import Settings from '../models/Settings.js';

export const WINDOW_DAYS = 30;
export const sinceIso = (days = WINDOW_DAYS) => new Date(Date.now() - days * 86400000).toISOString();

/** Everything the rule parser needs: the merchant's own customers, catalog and recent history. */
export function parserContext(overrides = {}) {
  return {
    language: overrides.language || Settings.get('language') || 'en',
    customers: Customer.vocabulary(),
    products: Product.all(),
    recentProductIds(customerId) {
      const ids = new Set(Order.recentProductIds(customerId, sinceIso()));
      for (const m of WhatsAppMessage.recentForCustomer(customerId, sinceIso())) if (m.product_id) ids.add(m.product_id);
      return ids;
    },
    ...overrides,
  };
}

/** Customer + product names (max 50) that bias Sarvam's recognition toward this merchant's words. */
export function sttKeyterms() {
  const customers = Customer.vocabulary().map((c) => c.name);
  const products = Product.all().flatMap((p) => [p.name.replace(/\s\d.*$/, ''), ...(p.aliases || []).slice(0, 1)]);
  return [...new Set([...customers, ...products])].slice(0, 50);
}

/** Initial prompt for Whisper: biases recognition toward names this merchant actually uses. */
export function whisperPrompt() {
  const names = Customer.vocabulary().map((c) => c.name);
  const products = Product.all().flatMap((p) => [p.name.replace(/\s\d.*$/, ''), ...(p.aliases || []).slice(0, 1)]);
  return [...new Set([...names, ...products])].join(', ');
}
