import { extractMessages, processIncoming, getIgnoredLog } from '../services/whatsappSync.js';
import { badRequest } from '../utils/httpError.js';

/**
 * Webhook shaped like the WhatsApp Business Cloud API. In the prototype the demo panel
 * posts here; in production Meta would, with the 15-minute rolling sync as backup.
 */
export function receiveWebhook(req, res) {
  const messages = extractMessages(req.body);
  if (!messages.length) throw badRequest('No text messages in payload');
  const results = messages.map((m) => processIncoming(m));
  res.json({ results });
}

export function ignoredLog(req, res) {
  res.json({ ignored: getIgnoredLog() });
}
