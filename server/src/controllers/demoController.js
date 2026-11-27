import { seedDatabase } from '../db/seed.js';
import Settings from '../models/Settings.js';
import Customer from '../models/Customer.js';
import TimelineEvent from '../models/TimelineEvent.js';
import { clearIgnoredLog } from '../services/whatsappSync.js';
import { badRequest, notFound } from '../utils/httpError.js';

/** Reset to the seeded demo merchant, keeping the chosen language. */
export function resetDemo(req, res) {
  const language = Settings.get('language');
  const onboarded = req.body?.keepOnboarding !== false ? Settings.get('onboarded') : false;
  seedDatabase({ reset: true });
  Settings.set('language', language);
  Settings.set('onboarded', onboarded);
  clearIgnoredLog();
  res.json({ ok: true });
}

/** Log a finished phone call on the customer's timeline (the web stand-in for the call-log trigger). */
export function logCall(req, res) {
  const { customerId, durationSec = 60 } = req.body || {};
  if (!customerId) throw badRequest('customerId is required');
  const customer = Customer.findById(Number(customerId));
  if (!customer) throw notFound('Customer not found');
  const mins = Math.max(1, Math.round(Number(durationSec) / 60));
  TimelineEvent.add({ customerId: customer.id, lane: 'call', kind: 'call', summary: `Call · ${mins} min` });
  res.json({ ok: true, customer: { id: customer.id, name: customer.name } });
}
