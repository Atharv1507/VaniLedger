import config from '../../config/index.js';
import { transcribeSarvam, sarvamConfigured } from './sarvamClient.js';
import { whisperStatus, transcribe as transcribeWhisper } from './whisperClient.js';

/**
 * Speech engine selection:
 *   SARVAM_API_KEY set → Sarvam Saaras v4 (best Hinglish / Indic accuracy), Whisper as backup
 *   no key             → self-hosted Whisper only (the app still starts with zero keys)
 */
export async function sttStatus({ force = false } = {}) {
  const whisper = await whisperStatus({ force });
  if (sarvamConfigured()) {
    return { state: 'ready', provider: 'sarvam', model: config.sarvamModel, fallback: whisper.state };
  }
  return { state: whisper.state, provider: 'whisper', model: whisper.model, engines: whisper.engines, sarvam: 'key-not-set' };
}

export async function transcribe(wav, { language, keyterms, prompt }) {
  if (sarvamConfigured()) {
    try {
      return await transcribeSarvam(wav, { language, keyterms });
    } catch (err) {
      const whisper = await whisperStatus();
      if (whisper.state !== 'ready') throw err;
      console.warn(`[stt] Sarvam failed (${err.code || err.message}); falling back to Whisper`);
    }
  }
  const out = await transcribeWhisper(wav, { language, prompt });
  return { ...out, provider: 'whisper' };
}
