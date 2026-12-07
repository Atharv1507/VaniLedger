import config from '../../config/index.js';
import { transcribeSarvam, sarvamConfigured } from './sarvamClient.js';

/**
 * Speech engine: Sarvam Saaras v4 (cloud, Indian provider). Needs SARVAM_API_KEY; without it
 * the app still runs, and typed notes, samples and WhatsApp work, but voice notes are off.
 */
export async function sttStatus() {
  if (sarvamConfigured()) return { state: 'ready', provider: 'sarvam', model: config.sarvamModel };
  return { state: 'offline', provider: 'sarvam', model: config.sarvamModel, reason: 'key-not-set' };
}

export async function transcribe(wav, { language, keyterms }) {
  return transcribeSarvam(wav, { language, keyterms });
}
