import { Warning, Microphone, Keyboard } from '@phosphor-icons/react';
import { useApp } from '../context/AppContext.jsx';

/** Below 75% confidence the app refuses to guess numbers and asks again. */
export default function NoisyCard({ onRetry, onKeypad, confidence }) {
  const { t } = useApp();
  return (
    <section className="noisy" role="alert">
      <div className="noisy__title"><Warning size={24} weight="fill" aria-hidden="true" />{t('noisy.title')}</div>
      <p style={{ color: 'var(--saffron-ink)' }}>{t('noisy.body')}</p>
      {confidence != null && <span className="badge badge--saffron" style={{ justifySelf: 'start' }}>{Math.round(confidence * 100)}% confidence</span>}
      <div style={{ display: 'flex', gap: 8 }}>
        <button type="button" className="btn btn--saffron" style={{ flex: 1 }} onClick={onRetry}><Microphone size={18} weight="fill" aria-hidden="true" />{t('noisy.retry')}</button>
        <button type="button" className="btn btn--ghost" style={{ flex: 1 }} onClick={onKeypad}><Keyboard size={18} aria-hidden="true" />{t('noisy.keypad')}</button>
      </div>
    </section>
  );
}
