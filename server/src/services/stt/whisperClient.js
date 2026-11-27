import config from '../../config/index.js';

/*
 * Self-hosted whisper.cpp, two models:
 *   hinglish (WHISPER_URL)       Hindi2Hinglish-Swift fine-tune: Hindi / Hinglish → Roman Hinglish.
 *                                 Fine-tunes break with an initial prompt, so none is sent.
 *   multi    (WHISPER_MULTI_URL) OpenAI Whisper small: Marathi, Gujarati, Tamil, Kannada, with the
 *                                 merchant's names as the initial prompt.
 */
const ENGINES = {
  hinglish: { url: () => config.whisperUrl, label: 'Hinglish (Hindi2Hinglish-Swift)', prompt: false },
  multi: { url: () => config.whisperMultiUrl, label: `Multilingual (${config.whisperModel})`, prompt: true },
};
const LANG_ENGINE = { en: 'hinglish', hi: 'hinglish', mr: 'multi', gu: 'multi', ta: 'multi', kn: 'multi' };
const WHISPER_CODE = { en: 'en', hi: 'en', mr: 'mr', gu: 'gu', ta: 'ta', kn: 'kn' };

const cache = {};
async function health(name, force) {
  const hit = cache[name];
  if (!force && hit && Date.now() - hit.checkedAt < 5000) return hit.state;
  let state = 'offline';
  try {
    const res = await fetch(`${ENGINES[name].url()}/health`, { signal: AbortSignal.timeout(1500) });
    const body = await res.json().catch(() => ({}));
    state = res.ok && body.status === 'ok' ? 'ready' : 'loading';
  } catch { /* offline */ }
  cache[name] = { state, checkedAt: Date.now() };
  return state;
}

/** Ready as soon as the Hinglish model is up; regional languages need the multilingual one. */
export async function whisperStatus({ force = false } = {}) {
  const [hinglish, multi] = await Promise.all([health('hinglish', force), health('multi', force)]);
  return { state: hinglish, engines: { hinglish, multi }, model: 'hindi2hinglish-swift + whisper-small' };
}

function confidenceOf(data) {
  // Raw word probabilities sit around 0.6–0.7 even for clean speech, so the mean is calibrated
  // (0.30 → 0, 0.60+ → 1); any unclear digit caps it at 0.5 so numbers are withheld.
  const words = (data.segments || []).flatMap((seg) => seg.words || []).filter((w) => typeof w.probability === 'number');
  if (!words.length) return null;
  const mean = words.reduce((a, w) => a + w.probability, 0) / words.length;
  let c = Math.max(0, Math.min(1, (mean - 0.3) / 0.3));
  const numberProbs = words.filter((w) => /\d/.test(w.word)).map((w) => w.probability);
  if (numberProbs.length && Math.min(...numberProbs) < 0.35) c = Math.min(c, 0.5);
  return Math.round(c * 100) / 100;
}

/** 16 kHz mono WAV in, text out. Audio is held in memory only and never written to disk. */
export async function transcribe(wavBuffer, { language = 'en', prompt = '' } = {}) {
  let name = LANG_ENGINE[language] || 'hinglish';
  if (name === 'multi' && (await health('multi')) !== 'ready') name = 'hinglish'; // still downloading
  const engine = ENGINES[name];
  const form = new FormData();
  form.append('file', new Blob([wavBuffer], { type: 'audio/wav' }), 'note.wav');
  form.append('response_format', 'verbose_json');
  form.append('language', name === 'hinglish' ? 'en' : WHISPER_CODE[language] || 'hi');
  form.append('temperature', '0.0');
  form.append('no_language_probabilities', 'true');
  form.append('audio_ctx', '768'); // notes are ≤15 s: half the 30 s window, ~2× faster, same output
  if (engine.prompt && prompt) form.append('prompt', prompt.slice(0, 600));

  const res = await fetch(`${engine.url()}/inference`, { method: 'POST', body: form, signal: AbortSignal.timeout(60000) });
  if (!res.ok) throw new Error(`Whisper returned ${res.status}`);
  const data = await res.json();
  const text = String(data.text || '').replace(/\[[^\]]*\]/g, ' ').replace(/\s+/g, ' ').trim();
  return { text, confidence: confidenceOf(data), language: data.language || language, engine: engine.label };
}
