import config from '../../config/index.js';

// UI language → Sarvam BCP-47 code. English-UI merchants usually speak Hinglish, so let
// Sarvam auto-detect instead of forcing English.
const LANG = { en: 'unknown', hi: 'hi-IN', mr: 'mr-IN', gu: 'gu-IN', ta: 'ta-IN', kn: 'kn-IN' };

export const sarvamConfigured = () => Boolean(config.sarvamApiKey);

/**
 * Sarvam Saaras v4 speech-to-text.
 * mode "codemix" keeps English business words in Latin script ("primer", "box", "pending")
 * and Indian-language words in their own script; the parser's transliterator handles both.
 * keyterms = the merchant's own customer and product names, to bias recognition.
 * The audio is sent once for transcription and never stored by VaniLedger.
 */
export async function transcribeSarvam(wavBuffer, { language = 'en', keyterms = [] } = {}) {
  const form = new FormData();
  form.append('file', new Blob([wavBuffer], { type: 'audio/wav' }), 'note.wav');
  form.append('model', config.sarvamModel);
  form.append('mode', config.sarvamMode);
  form.append('language_code', LANG[language] || 'unknown');
  const terms = [...new Set(keyterms.map((k) => String(k).trim().slice(0, 64)).filter(Boolean))].slice(0, 50);
  if (terms.length && config.sarvamModel.startsWith('saaras:v4')) form.append('keyterms', JSON.stringify(terms));

  const res = await fetch(config.sarvamUrl, {
    method: 'POST',
    headers: { 'api-subscription-key': config.sarvamApiKey },
    body: form,
    signal: AbortSignal.timeout(30000),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    const err = new Error(data?.error?.message || `Sarvam returned ${res.status}`);
    err.code = data?.error?.code || 'SARVAM_ERROR';
    err.status = res.status;
    throw err;
  }
  return {
    text: String(data.transcript || '').trim(),
    // Sarvam gives no per-word confidence; noise is judged by the parser (coverage check).
    confidence: null,
    language: data.language_code || LANG[language],
    provider: 'sarvam',
  };
}
