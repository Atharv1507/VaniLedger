import Settings from '../models/Settings.js';
import Customer from '../models/Customer.js';
import Order from '../models/Order.js';
import Payment from '../models/Payment.js';
import FollowUp from '../models/FollowUp.js';
import WhatsAppMessage from '../models/WhatsAppMessage.js';
import Product from '../models/Product.js';
import { SUPPORTED_LANGUAGES } from '../services/parser/lexicons/index.js';
import { badRequest } from '../utils/httpError.js';

export function getSettings(req, res) {
  res.json({ settings: Settings.all(), languages: SUPPORTED_LANGUAGES });
}

export function updateSettings(req, res) {
  const { language, onboarded, merchantName } = req.body || {};
  if (language !== undefined) {
    if (!SUPPORTED_LANGUAGES.includes(language)) throw badRequest('Unsupported language');
    Settings.set('language', language);
  }
  if (onboarded !== undefined) Settings.set('onboarded', Boolean(onboarded));
  if (merchantName !== undefined && String(merchantName).trim()) Settings.set('merchantName', String(merchantName).trim().slice(0, 80));
  res.json({ settings: Settings.all() });
}

/** Data portability: everything VaniLedger holds, as one JSON file. */
export function exportData(req, res) {
  const customers = Customer.all();
  const data = {
    exportedAt: new Date().toISOString(),
    note: 'VaniLedger stores transcripts and structured fields only. Voice audio is never stored.',
    settings: Settings.all(),
    customers: customers.map((c) => ({
      ...c,
      orders: Order.forCustomer(c.id),
      payments: Payment.forCustomer(c.id),
      followups: FollowUp.forCustomer(c.id),
      whatsapp: WhatsAppMessage.forCustomer(c.id),
    })),
    catalog: Product.all(),
  };
  res.setHeader('Content-Disposition', `attachment; filename="vaniledger-export-${data.exportedAt.slice(0, 10)}.json"`);
  res.json(data);
}
