import { WhatsappLogo, ArrowsMerge, CheckCircle } from '@phosphor-icons/react';
import { useApp } from '../context/AppContext.jsx';
import { timeAgo } from '../utils/format.js';

/** "Link with today's WhatsApp quote for Asian Paints 1L?" with one-tap Merge / Keep separate. */
export default function MergeCard({ candidate, productName, decision, onDecide }) {
  const { t, lang } = useApp();
  const kind = t(`merge.${candidate.kind}`) || candidate.kind;
  return (
    <section className="merge" aria-label={t('merge.title')}>
      <div className="merge__title"><WhatsappLogo size={22} weight="fill" aria-hidden="true" />{t('merge.title')}</div>
      <p style={{ fontSize: 'var(--fs-sm)' }}>{t('merge.body', { kind, product: productName })}</p>
      <div className="merge__quote">
        “{candidate.body}”
        <div style={{ fontSize: 11, color: 'var(--ink-3)', marginTop: 4 }}>{timeAgo(candidate.ts, lang)}</div>
      </div>
      {decision ? (
        <div className="banner banner--ok" style={{ justifyContent: 'space-between', alignItems: 'center' }}>
          <span style={{ display: 'flex', gap: 8, alignItems: 'center' }}><CheckCircle size={18} weight="fill" aria-hidden="true" />{decision === 'merge' ? t('merge.linked') : t('merge.kept')}</span>
          <button type="button" className="btn btn--ghost btn--sm" onClick={() => onDecide(null)}>{t('common.back')}</button>
        </div>
      ) : (
        <div style={{ display: 'flex', gap: 8 }}>
          <button type="button" className="btn btn--wa" style={{ flex: 1 }} onClick={() => onDecide('merge')}><ArrowsMerge size={18} aria-hidden="true" />{t('merge.merge')}</button>
          <button type="button" className="btn btn--ghost" style={{ flex: 1 }} onClick={() => onDecide('separate')}>{t('merge.separate')}</button>
        </div>
      )}
    </section>
  );
}
