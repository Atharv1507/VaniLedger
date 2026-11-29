import config from '../../config/index.js';

/*
 * Self-hosted whisper.cpp, three models:
 *   apex     (WHISPER_APEX_URL)  Hindi2Hinglish-Apex (large-v3-turbo fine-tune): accurate Hindi /
 *                                 Hinglish / Indian English → Roman Hinglish. Used once downloaded.
 *   hinglish (WHISPER_URL)       Hindi2Hinglish-Swift: small and quick; ready in seconds, so it covers
 *                                 Hindi / English until Apex is up (and if Apex ever fails).
 *                                 Fine-tunes break with an initial prompt, so neither gets one.
 *   multi    (WHISPER_MULTI_URL) OpenAI Whisper small: Marathi, Gujarati, Tamil, Kannada, with the
 *                                 merchant's names as the initial prompt.
 */
const ENGINES = {
  apex: { url: () => config.whisperApexUrl, label: 'Hinglish (Hindi2Hinglish-Apex)', prompt: false },
  hinglish: { url: () => config.whisperUrl, label: 'Hinglish quick (Hindi2Hinglish-Swift)', prompt: false },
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

/** Ready as soon as a Hinglish model is up; regional languages need the multilingual one. */
export async function whisperStatus({ force = false } = {}) {
  const [apex, hinglish, multi] = await Promise.all([health('apex', force), health('hinglish', force), health('multi', force)]);
  const state = apex === 'ready' || hinglish === 'ready' ? 'ready' : hinglish;
  const model = apex === 'ready' ? 'hindi2hinglish-apex + whisper-small' : 'hindi2hinglish-swift + whisper-small';
  return { state, engines: { apex, hinglish, multi }, model };
}

/**
 * Encoder window sized to the note: whisper.cpp's audio_ctx counts 20 ms frames (1500 = 30 s).
 * A 6 s note in a ~10 s window is about 2× faster than a fixed 15 s one, with the same text;
 * longer notes get a longer window so nothing is cut off.
 */
function audioCtxFor(wavBuffer) {
  const seconds = Math.max(0, (wavBuffer.length - 44) / 32000); // 16 kHz, mono, 16-bit
  const frames = Math.ceil((seconds + 1.5) * 50 / 64) * 64;
  return Math.min(1500, Math.max(512, frames));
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
  if (name === 'hinglish' && (await health('apex')) === 'ready') name = 'apex';
  try {
    return await infer(name, wavBuffer, { language, prompt });
  } catch (err) {
    if (name !== 'apex') throw err;
    console.warn(`[stt] Apex failed (${err.message}); using the quick Hinglish model`);
    return infer('hinglish', wavBuffer, { language, prompt });
  }
}

async function infer(name, wavBuffer, { language, prompt }) {
  const engine = ENGINES[name];
  const form = new FormData();
  form.append('file', new Blob([wavBuffer], { type: 'audio/wav' }), 'note.wav');
  form.append('response_format', 'verbose_json');
  form.append('language', name === 'multi' ? WHISPER_CODE[language] || 'hi' : 'en');
  form.append('temperature', '0.0');
  form.append('no_language_probabilities', 'true');
  form.append('audio_ctx', String(audioCtxFor(wavBuffer)));
  if (engine.prompt && prompt) form.append('prompt', prompt.slice(0, 600));

  const res = await fetch(`${engine.url()}/inference`, { method: 'POST', body: form, signal: AbortSignal.timeout(60000) });
  if (!res.ok) throw new Error(`Whisper returned ${res.status}`);
  const data = await res.json();
  const text = String(data.text || '').replace(/\[[^\]]*\]/g, ' ').replace(/\s+/g, ' ').trim();
  return { text, confidence: confidenceOf(data), language: data.language || language, engine: engine.label };
}
