import { useRef } from 'react';
import { useGSAP } from '@gsap/react';
import gsap from 'gsap';
import { PencilSimple } from '@phosphor-icons/react';
import { useApp } from '../context/AppContext.jsx';
import { inr, dateLabel } from '../utils/format.js';

const THRESHOLD = 0.75;

function Conf({ value }) {
  if (value == null || value === 0) return null;
  const pct = Math.round(value * 100);
  return <span className={`conf ${value >= THRESHOLD ? 'conf--hi' : 'conf--lo'}`} title="Confidence">{pct}%</span>;
}

function Field({ label, children, amber, changed, onClick, confidence, editLabel }) {
  const Tag = onClick ? 'button' : 'div';
  return (
    <Tag type={onClick ? 'button' : undefined} onClick={onClick}
      className={`field ${amber ? 'field--amber' : ''} ${changed ? 'field--changed' : ''}`}
      style={onClick ? { width: '100%', textAlign: 'left', border: 0, borderTop: '1px solid var(--rule)', background: amber ? undefined : 'transparent', font: 'inherit' } : undefined}
      aria-label={onClick ? `${label}: ${editLabel}` : undefined}>
      <span className="field__label">{label}</span>
      <span>{children}</span>
      <span style={{ display: 'flex', gap: 6, alignItems: 'center' }}>
        <Conf value={confidence} />
        {onClick && <PencilSimple size={16} color="var(--ink-3)" aria-hidden="true" />}
      </span>
    </Tag>
  );
}

/**
 * High-contrast confirmation card. Every extracted field shows its confidence; anything
 * uncertain is amber and one tap away from a fix (picker, keypad, date).
 */
export default function ConfirmCard({ draft, changed = [], onPickProduct, onPickCustomer, onEdit }) {
  const { t, lang } = useApp();
  const ref = useRef(null);
  useGSAP(() => {
    const mm = gsap.matchMedia();
    mm.add('(prefers-reduced-motion: no-preference)', () => {
      gsap.from('.field', { opacity: 0, x: -10, duration: 0.32, stagger: 0.05, ease: 'power2.out' });
    });
    return () => mm.revert();
  }, { scope: ref, dependencies: [draft.transcript] });

  const { customer, product, deliveryDate, amount, action, target } = draft;
  const items = draft.items?.length ? draft.items : [{ product: draft.product, quantity: draft.quantity }];
  const missing = <span className="field__value field__value--missing">{t('confirm.missing')}</span>;
  const isFollow = ['followup', 'collect', 'received'].includes(action.type);
  const amountAmber = amount.withheld || (amount.value != null && amount.confidence < THRESHOLD);
  const showProduct = ['dispatch', 'quote', 'revise'].includes(action.type) || items.some((it) => it.product?.candidates?.length);

  return (
    <section className="confirm" ref={ref} aria-label={t('confirm.title')}>
      <div className="confirm__head">
        <h2>{t('confirm.title')}</h2>
      </div>

      <Field label={t('confirm.customer')} amber={!customer.id} changed={changed.includes('customer')} confidence={customer.id ? customer.confidence : null}
        onClick={() => onEdit('customer')} editLabel={t('confirm.tapToFix')}>
        {customer.id ? <span className="field__value">{customer.name}</span>
          : <span className="field__value field__value--missing">{customer.ambiguous ? t('confirm.pickCustomer') : t('confirm.unknownCustomer')}</span>}
      </Field>
      {!customer.id && customer.candidates?.length > 0 && (
        <div className="picks" role="group" aria-label={t('confirm.pickCustomer')}>
          {customer.candidates.map((c) => (
            <button type="button" key={c.id} className="pick" onClick={() => onPickCustomer(c)}>
              <span>{c.name}</span><span className="conf conf--lo">{Math.round(c.score * 100)}%</span>
            </button>
          ))}
        </div>
      )}

      {['revise', 'cancel'].includes(action.type) && (
        <Field label={t('decisions.whichOrder')} amber={!target}>
          {target ? <span className="field__value" style={{ fontSize: 'var(--fs-md)' }}>{target.qty} {target.unit} · {target.productName}</span>
            : <span className="field__value field__value--missing">{t('decisions.chooseOrder')}</span>}
        </Field>
      )}
      {showProduct && action.type !== 'cancel' && items.map((it, idx) => {
        const p = it.product || {};
        const q = it.quantity || {};
        const isNew = !p.id && p.newItem?.name;
        const productAmber = isNew || p.ambiguous || (!p.id && action.type === 'dispatch');
        const qtyAmber = q.withheld || (q.value != null && q.confidence < THRESHOLD) || (action.type === 'dispatch' && q.value == null);
        const n = items.length > 1 ? ` ${idx + 1}` : '';
        return (
          <div key={idx} className={items.length > 1 ? 'confirm__item' : undefined}>
            <Field label={`${t('confirm.product')}${n}`} amber={productAmber} changed={changed.includes('product') && draft.correction?.item === idx}
              confidence={p.id ? p.confidence : null} onClick={isNew ? () => onEdit('newItemName', idx) : undefined} editLabel={t('confirm.tapToFix')}>
              {p.id ? <span className="field__value">{p.name}</span>
                : isNew ? (
                  <span className="field__value">{p.newItem.name}
                    <span className="badge badge--saffron" style={{ marginLeft: 6, verticalAlign: 'middle' }}>{t('newItem.badge')}</span>
                    <span style={{ display: 'block', fontWeight: 500, fontSize: 'var(--fs-xs)', color: 'var(--saffron-ink)' }}>{t('newItem.willAdd')}</span>
                  </span>
                )
                  : p.heard ? <span className="field__value">“{p.heard}”? <span style={{ fontWeight: 500, fontSize: 'var(--fs-sm)' }}>{t('confirm.notSure')}</span></span>
                    : missing}
            </Field>
            {!p.id && p.candidates?.length > 0 && (
              <div className="picks" role="group" aria-label={t('confirm.pickProduct')}>
                {p.candidates.map((c) => (
                  <button type="button" key={c.id} className="pick" onClick={() => onPickProduct(c, idx)}>
                    <span>{c.name}</span>
                    <span style={{ color: 'var(--ink-3)', fontWeight: 500, whiteSpace: 'nowrap' }}>{c.price ? `₹${inr(c.price)}/${c.unit}` : c.unit}</span>
                  </button>
                ))}
              </div>
            )}
            <Field label={`${t('confirm.qty')}${n}`} amber={qtyAmber} changed={changed.includes('quantity') && (draft.correction?.item ?? 0) === idx} confidence={q.value != null ? q.confidence : null}
              onClick={() => onEdit('quantity', idx)} editLabel={t('confirm.tapToFix')}>
              {q.value != null ? <span className="field__value field__value--big num">{q.value} <span style={{ fontFamily: 'var(--font-body)', fontSize: 'var(--fs-md)', fontWeight: 600 }}>{q.unit || ''}</span></span> : missing}
            </Field>
          </div>
        );
      })}

      <Field label={isFollow ? t('confirm.followDate') : t('confirm.date')} changed={changed.includes('deliveryDate')}
        confidence={deliveryDate.value ? deliveryDate.confidence : null} onClick={() => onEdit('deliveryDate')} editLabel={t('confirm.tapToFix')}>
        {deliveryDate.value ? <span className="field__value">{dateLabel(deliveryDate.value, lang, t)}</span> : missing}
      </Field>

      {(amount.value != null || amount.withheld || ['collect', 'received'].includes(action.type)) && (
        <Field label={amount.kind === 'received' ? t('confirm.received') : t('confirm.amount')} amber={amountAmber} changed={changed.includes('amount')}
          confidence={amount.value != null ? amount.confidence : null} onClick={() => onEdit('amount')} editLabel={t('confirm.tapToFix')}>
          {amount.value != null ? <span className="field__value field__value--big num">₹{inr(amount.value)}</span> : missing}
        </Field>
      )}

      <Field label={t('confirm.action')}>
        <span className="field__value" style={{ fontSize: 'var(--fs-md)' }}>
          {t(`action.${action.type}`)} {action.callback && <span className="badge badge--green">{t('action.callback')}</span>}
        </span>
      </Field>
    </section>
  );
}
