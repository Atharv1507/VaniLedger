import { parseNote, applyCorrection, applyConfidenceRules } from '../services/parser/index.js';
import { parserContext, whisperPrompt, sttKeyterms, sinceIso } from '../services/parserContext.js';
import { findOrderMergeCandidate } from '../services/dedupe.js';
import { confirmDraft } from '../services/orderService.js';
import { sttStatus, transcribe } from '../services/stt/index.js';
import { SUPPORTED_LANGUAGES } from '../services/parser/lexicons/index.js';
import WhatsAppMessage from '../models/WhatsAppMessage.js';
import { resolveTarget } from '../services/intentResolver.js';
import Settings from '../models/Settings.js';
import { badRequest, HttpError } from '../utils/httpError.js';

const langOf = (req) => {
  const l = req.body?.language || Settings.get('language') || 'en';
  return SUPPORTED_LANGUAGES.includes(l) ? l : 'en';
};

function withMerge(rawDraft) {
  const draft = resolveTarget(rawDraft); // change / cancel → which open order?
  const recent = draft.customer?.id ? WhatsAppMessage.recentForCustomer(draft.customer.id, sinceIso()) : [];
  const mergeCandidate = draft.action?.type === 'dispatch' && draft.items?.length === 1 ? findOrderMergeCandidate(draft, recent) : null;
  return { draft, mergeCandidate };
}

export async function getStatus(req, res) {
  res.json({ stt: await sttStatus({ force: req.query.force === '1' }) });
}

/** Audio (16 kHz WAV from the browser) → Sarvam or self-hosted Whisper → text. Audio is never stored. */
export async function transcribeAudio(req, res) {
  if (!req.file?.buffer?.length) throw badRequest('No audio received');
  const language = langOf(req);
  const status = await sttStatus();
  if (status.state !== 'ready') {
    throw new HttpError(503, status.state === 'loading' ? 'Speech engine is still loading' : 'Speech engine is offline', 'STT_UNAVAILABLE');
  }
  try {
    res.json(await transcribe(req.file.buffer, { language, keyterms: sttKeyterms(), prompt: whisperPrompt() }));
  } catch (err) {
    throw new HttpError(503, `Speech engine error: ${err.message}`, 'STT_UNAVAILABLE');
  }
}

/** Transcript → structured draft + WhatsApp merge suggestion. */
export function parseTranscript(req, res) {
  const { text, customerId = null, sttConfidence = null, noisy = false, fromAudio = false } = req.body || {};
  if (!text || !String(text).trim()) throw badRequest('Nothing was heard. Please try again.', 'EMPTY_TRANSCRIPT');
  const language = langOf(req);
  const started = performance.now();
  const draft = parseNote(String(text), parserContext({ language, hintCustomerId: customerId ? Number(customerId) : null, sttConfidence, noisy, fromAudio: Boolean(fromAudio) }));
  const out = withMerge(draft);
  out.parseMs = Math.round((performance.now() - started) * 10) / 10;
  res.json(out);
}

/** "Change quantity to 15" – update one field of an existing draft. */
export function correctDraft(req, res) {
  const { draft, text } = req.body || {};
  if (!draft || !text) throw badRequest('draft and text are required');
  const language = langOf(req);
  const next = applyCorrection(draft, String(text), parserContext({ language }));
  res.json(withMerge(next));
}

/** Manual edits from the confirm card (keypad, SKU picker, customer picker). */
export function patchDraft(req, res) {
  const { draft } = req.body || {};
  if (!draft) throw badRequest('draft is required');
  const language = langOf(req);
  // Manual edits (keypad, pickers) are trusted: the merchant has taken over from the audio.
  const fixed = applyConfidenceRules({ ...draft, sttConfidence: null, fromAudio: false }, { sttConfidence: null });
  res.json(withMerge(fixed));
}

export function confirm(req, res) {
  const { draft, merge = null } = req.body || {};
  if (!draft) throw badRequest('draft is required');
  const result = confirmDraft(draft, { merge });
  res.status(201).json(result);
}
