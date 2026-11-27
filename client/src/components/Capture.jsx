import { useCallback, useEffect, useRef, useState } from 'react';
import { X, Microphone, Stop, Keyboard, PaperPlaneRight, ShieldCheck, Check, ArrowCounterClockwise, Waveform } from '@phosphor-icons/react';
import { api } from '../api/client.js';
import { useApp } from '../context/AppContext.jsx';
import { useRecorder } from '../hooks/useRecorder.js';
import ConfirmCard from './ConfirmCard.jsx';
import MergeCard from './MergeCard.jsx';
import NoisyCard from './NoisyCard.jsx';
import Keypad from './Keypad.jsx';
import { CustomerPickerSheet, DateSheet, TextSheet } from './PickerSheets.jsx';
import { SAMPLES } from '../utils/samples.js';

/**
 * The core loop: speak → speech-to-text → rule parser → confirm card.
 * Phases: ready → recording → working → review (→ recording a correction) → saved.
 */
export default function Capture() {
  const { t, lang, capture, closeCapture, stt, noisy, toast, bump } = useApp();
  const recorder = useRecorder({ maxMs: 15000 });
  const [phase, setPhase] = useState('ready');
  const [mode, setMode] = useState('note'); // what the current recording is for: note | correct
  const [result, setResult] = useState(null);
  const [error, setError] = useState(null);
  const [typing, setTyping] = useState(false);
  const [text, setText] = useState('');
  const [decision, setDecision] = useState(null);
  const [changed, setChanged] = useState([]);
  const [editing, setEditing] = useState(null);
  const [saving, setSaving] = useState(false);
  const handled = useRef(null);

  const sttReady = stt.state === 'ready';

  const show = useCallback((res, changedFields = []) => {
    setResult(res);
    setChanged(changedFields);
    setPhase('review');
    setError(null);
  }, []);

  const processText = useCallback(async (noteText, sttConfidence = null, fromAudio = false) => {
    setPhase('working');
    setDecision(null);
    try {
      const res = await api.parse({ text: noteText, language: lang, customerId: capture?.customerId || null, sttConfidence, noisy, fromAudio });
      show(res);
    } catch (e) {
      setError(e.message);
      setPhase(result ? 'review' : 'ready');
    }
  }, [lang, capture?.customerId, noisy, show, result]);

  const correctText = useCallback(async (fix) => {
    setPhase('working');
    try {
      const res = await api.correct({ draft: result.draft, text: fix, language: lang });
      show(res, res.draft.correction?.changed || []);
      if (!res.draft.correction?.changed?.length) setError(t('confirm.editHint'));
    } catch (e) {
      setError(e.message);
      setPhase('review');
    }
  }, [result, lang, show, t]);

  const patch = useCallback(async (draft, field) => {
    try {
      const res = await api.patchDraft({ draft, language: lang });
      show(res, [field]);
    } catch (e) {
      setError(e.message);
    }
  }, [lang, show]);

  // Sample notes from the demo panel arrive as presetText.
  useEffect(() => {
    if (capture?.presetText && handled.current !== capture.id) {
      handled.current = capture.id;
      setText(capture.presetText);
      processText(capture.presetText);
    }
  }, [capture, processText]);

  const finishRecording = useCallback(async (forMode) => {
    setPhase('working');
    try {
      const rec = await recorder.stop();
      if (!rec || rec.duration < 0.6) throw new Error(t('capture.nothingHeard'));
      const { text: heard, confidence } = await api.transcribe(rec.wav, lang);
      if (!heard) throw new Error(t('capture.nothingHeard'));
      setText(heard);
      if (forMode === 'correct') await correctText(heard);
      else await processText(heard, confidence, true);
    } catch (e) {
      setError(e.code === 'STT_UNAVAILABLE' ? t('capture.sttOffline') : e.message);
      setTyping(true);
      setPhase(result ? 'review' : 'ready');
    }
  }, [recorder, lang, t, correctText, processText, result]);

  const startRecording = async (forMode) => {
    setError(null);
    if (!sttReady) {
      setError(stt.state === 'loading' ? t('capture.sttLoading') : t('capture.sttOffline'));
      setTyping(true);
      return;
    }
    try {
      await recorder.start();
      setMode(forMode);
      setPhase('recording');
      recorder.onAutoStop(() => finishRecording(forMode));
    } catch {
      setError(t('capture.micDenied'));
      setTyping(true);
    }
  };

  const onMic = () => (phase === 'recording' ? finishRecording(mode) : startRecording(result ? 'correct' : 'note'));

  const submitTyped = (e) => {
    e.preventDefault();
    if (!text.trim()) return;
    if (result) { correctText(text.trim()); setText(''); } else processText(text.trim());
  };

  const confirm = async () => {
    setSaving(true);
    try {
      const { draft, mergeCandidate } = result;
      const merge = mergeCandidate && decision ? { messageId: mergeCandidate.messageId, action: decision } : null;
      const res = await api.confirm({ draft, merge });
      toast(res.merged ? t('confirm.merged') : t('confirm.saved'));
      bump();
      closeCapture();
    } catch (e) {
      setError(e.message);
    } finally {
      setSaving(false);
    }
  };

  const close = () => { recorder.cancel(); closeCapture(); };
  const draft = result?.draft;
  const isNoisy = draft?.issues?.includes('NOISY_AUDIO');
  const showMerge = result?.mergeCandidate && draft?.customer?.id && draft?.product?.id;
  const samples = [...(SAMPLES[lang] || []), ...(lang === 'en' ? [] : SAMPLES.en.slice(0, 1))];
  const type = draft?.action?.type;
  const lines = draft?.items?.length ? draft.items : (draft ? [{ product: draft.product, quantity: draft.quantity }] : []);
  const canConfirm = draft && draft.customer?.id && !isNoisy && (
    type === 'dispatch' ? lines.length > 0 && lines.every((it) => (it.product?.id || it.product?.newItem?.name) && it.quantity?.value != null)
      : ['revise', 'cancel'].includes(type) ? Boolean(draft.target) : true);

  const setField = (field, value, idx = editing?.idx ?? 0) => {
    const next = structuredClone(draft);
    if (!next.items?.length) next.items = [{ product: next.product, quantity: next.quantity }];
    const it = next.items[idx] || next.items[0];
    if (field === 'quantity') it.quantity = { ...it.quantity, value, confidence: 0.99, withheld: false };
    if (field === 'newItemName') it.product = { ...it.product, newItem: { ...(it.product.newItem || {}), name: value } };
    if (field === 'amount') next.amount = { ...next.amount, value, kind: next.amount.kind || 'pending', confidence: 0.99, withheld: false };
    if (field === 'deliveryDate') next.deliveryDate = { value, confidence: 0.99, kind: 'manual' };
    if (field === 'customer') next.customer = { id: value.id, name: value.name, confidence: 0.99, candidates: [], ambiguous: false };
    if (field === 'product') {
      it.product = { ...it.product, id: value.id, name: value.name, sku: value.sku, unit: value.unit, price: value.price, confidence: 0.99, ambiguous: false, newItem: undefined };
      if (!it.quantity?.unit) it.quantity = { ...it.quantity, unit: value.unit };
    }
    setEditing(null);
    patch(next, field);
  };

  return (
    <div className="capture" role="dialog" aria-modal="true" aria-label={t('nav.record')}>
      <div className="capture__head">
        <div>
          <div className="screen__title" style={{ fontSize: 'var(--fs-lg)' }}>{capture?.customerName ? t('capture.forCustomer', { name: capture.customerName }) : t('nav.record')}</div>
          <div className="screen__sub" style={{ display: 'flex', gap: 6, alignItems: 'center' }}><ShieldCheck size={14} aria-hidden="true" />{t('capture.private')}</div>
        </div>
        <button type="button" className="icon-btn" onClick={close} aria-label={t('common.close')}><X size={24} /></button>
      </div>

      <div className="capture__body">
        {!sttReady && phase !== 'review' && (
          <div className={`banner ${stt.state === 'loading' ? 'banner--warn' : 'banner--info'}`} style={{ marginTop: 10 }}>
            <Waveform size={18} aria-hidden="true" style={{ flex: 'none', marginTop: 2 }} />
            <span>{stt.state === 'loading' ? t('capture.sttLoading') : t('capture.sttOffline')}</span>
          </div>
        )}

        {(phase === 'ready' || phase === 'recording' || (phase === 'working' && !result)) && (
          <div className="listen">
            <button type="button" className={`listen__orb ${phase === 'recording' ? 'listen__orb--rec' : ''}`} onClick={onMic} disabled={phase === 'working'}
              aria-label={phase === 'recording' ? t('capture.stop') : t('capture.tapToSpeak')}>
              {phase === 'recording' && <span className="listen__halo" style={{ transform: `scale(${1 + (recorder.levels.at(-1) || 0) * 0.35})` }} />}
              {phase === 'recording' ? <Stop size={56} weight="fill" aria-hidden="true" /> : <Microphone size={60} weight="fill" aria-hidden="true" />}
            </button>
            {phase === 'recording' ? (
              <>
                <div className="wave" aria-hidden="true">{recorder.levels.map((l, i) => <span key={i} style={{ height: `${Math.round(l * 40)}px` }} />)}</div>
                <div className="listen__timer num" aria-live="polite">{t('capture.listening')} 0:{String(recorder.elapsed).padStart(2, '0')}</div>
              </>
            ) : phase === 'working' ? (
              <div className="listen__timer">{t('capture.transcribing')}</div>
            ) : (
              <p className="listen__hint">{t('capture.speakHint')}</p>
            )}
          </div>
        )}

        {error && <div className="banner banner--danger" role="alert" style={{ marginTop: 12 }}>{error}</div>}

        {result && (
          <div style={{ display: 'grid', gap: 14, marginTop: 12 }}>
            <div className="transcript">
              <strong style={{ display: 'block', fontSize: 'var(--fs-xs)', textTransform: 'uppercase', letterSpacing: '.06em', color: 'var(--ink-3)' }}>
                {t('capture.heard')} {result.parseMs != null && <span style={{ textTransform: 'none', letterSpacing: 0, fontWeight: 500 }}>· {t('capture.parsedIn', { ms: result.parseMs })}</span>}
              </strong>
              <q>{draft.transcript}</q>
              {draft.correction?.text && <div style={{ marginTop: 6 }}>✎ <q>{draft.correction.text}</q></div>}
            </div>
            {isNoisy && (
              <NoisyCard confidence={draft.sttConfidence} onRetry={() => startRecording('correct')}
                onKeypad={() => setEditing({ field: draft.quantity.value == null && ['dispatch', 'quote'].includes(draft.action.type) ? 'quantity' : 'amount', idx: 0 })} />
            )}
            {showMerge && <MergeCard candidate={result.mergeCandidate} productName={draft.product.name} decision={decision} onDecide={setDecision} />}
            <ConfirmCard draft={draft} changed={changed}
              onPickProduct={(c, idx) => setField('product', c, idx)}
              onPickCustomer={(c) => setField('customer', c)}
              onEdit={(field, idx = 0) => setEditing({ field, idx })} />
            {phase === 'recording' && (
              <div className="banner banner--danger" style={{ alignItems: 'center' }}>
                <div className="wave" style={{ height: 24 }} aria-hidden="true">{recorder.levels.slice(-14).map((l, i) => <span key={i} style={{ height: `${Math.round(l * 24)}px`, background: 'var(--red)' }} />)}</div>
                <span>{t('capture.correcting')}</span>
              </div>
            )}
          </div>
        )}

        {(typing || (!sttReady && !result)) && phase !== 'recording' && (
          <form onSubmit={submitTyped} style={{ display: 'grid', gap: 8, marginTop: 14 }}>
            <label className="label" htmlFor="note-text">{result ? t('confirm.editHint') : t('capture.typePlaceholder')}</label>
            <textarea id="note-text" className="textarea" value={text} onChange={(e) => setText(e.target.value)}
              placeholder={result ? 'quantity 15 karo' : 'Ramesh ko 10 box primer bhejna hai Friday tak, 5000 pending'} />
            <button type="submit" className="btn btn--ghost" disabled={!text.trim() || phase === 'working'}><PaperPlaneRight size={18} aria-hidden="true" />{t('capture.submit')}</button>
          </form>
        )}

        {!result && phase !== 'recording' && (
          <div style={{ marginTop: 18 }}>
            <div className="label">{t('capture.samples')}</div>
            <div className="samples">
              {samples.map((s) => (
                <button type="button" key={s} className="chip" style={{ justifyContent: 'flex-start', padding: '8px 12px', lineHeight: 1.35 }} onClick={() => { setText(s); processText(s); }}>
                  “{s}”
                </button>
              ))}
            </div>
          </div>
        )}
      </div>

      <div className="capture__foot">
        {result ? (
          <>
            <button type="button" className="btn btn--primary btn--block" style={{ minHeight: 54, fontSize: 'var(--fs-lg)' }} onClick={confirm} disabled={!canConfirm || saving || phase === 'recording'}>
              <Check size={22} weight="bold" aria-hidden="true" />{t('confirm.confirm')}
            </button>
            <div style={{ display: 'flex', gap: 8 }}>
              <button type="button" className="btn btn--ghost" style={{ flex: 1 }} onClick={onMic}>
                {phase === 'recording' ? <Stop size={18} weight="fill" aria-hidden="true" /> : <Microphone size={18} aria-hidden="true" />}
                {phase === 'recording' ? t('capture.stop') : t('confirm.edit')}
              </button>
              <button type="button" className="btn btn--ghost" onClick={() => { setText(''); setTyping((v) => !v); }} aria-label={t('capture.typeInstead')}><Keyboard size={18} aria-hidden="true" /></button>
              <button type="button" className="btn btn--ghost" onClick={() => { setResult(null); setText(''); setPhase('ready'); setError(null); }} aria-label={t('confirm.cancel')}><ArrowCounterClockwise size={18} aria-hidden="true" /></button>
            </div>
          </>
        ) : (
          <button type="button" className="btn btn--ghost btn--block" onClick={() => setTyping((v) => !v)} disabled={phase === 'recording'}>
            <Keyboard size={18} aria-hidden="true" />{t('capture.typeInstead')}
          </button>
        )}
      </div>

      {editing?.field === 'quantity' && <Keypad field={t('confirm.qty')} initial={lines[editing.idx]?.quantity?.value} onClose={() => setEditing(null)} onDone={(v) => setField('quantity', v)} />}
      {editing?.field === 'amount' && <Keypad money field={t('confirm.amount')} initial={draft.amount.value} onClose={() => setEditing(null)} onDone={(v) => setField('amount', v)} />}
      {editing?.field === 'deliveryDate' && <DateSheet title={t('confirm.date')} value={draft.deliveryDate.value} onClose={() => setEditing(null)} onPick={(v) => setField('deliveryDate', v)} />}
      {editing?.field === 'customer' && <CustomerPickerSheet onClose={() => setEditing(null)} onPick={(c) => setField('customer', c)} />}
      {editing?.field === 'newItemName' && <TextSheet title={t('newItem.nameTitle')} hint={t('newItem.nameHint')} value={lines[editing.idx]?.product?.newItem?.name || ''} onClose={() => setEditing(null)} onSave={(v) => setField('newItemName', v)} />}
    </div>
  );
}
