import { useMemo, useState } from 'react';
import { WhatsappLogo, Microphone, Check, X, Plus, Question, ArrowRight, Truck, PencilSimple, Prohibit, ArrowsClockwise, ArrowCounterClockwise, CalendarBlank } from '@phosphor-icons/react';
import Sheet from './Sheet.jsx';
import { useApp } from '../context/AppContext.jsx';
import { timeAgo, dateLabel, initials, inr } from '../utils/format.js';
import { UNITS } from './OrderSheet.jsx';

const TYPES = [['dispatch', 'decisions.new'], ['revise', 'decisions.change'], ['cancel', 'decisions.cancel']];
const NEW = '__new__';
let seq = 0;

const rowFrom = (it) => ({
  key: `r${seq += 1}`,
  productId: it.product?.id ? String(it.product.id) : (it.product?.newItem?.name ? NEW : ''),
  newName: it.product?.newItem?.name || '',
  heard: it.product?.newItem?.heard || it.product?.heard || null,
  candidates: (it.product?.candidates || []).map((c) => c.id),
  qty: it.quantity?.value ?? '',
  unit: it.quantity?.unit || it.product?.unit || '',
  removed: false,
});

/**
 * A pending decision, readable at a glance:
 *   They wrote → VaniLedger understood (one line per item, with a clear status) → one button.
 * Unclear items are fixed by tapping a choice right on the card; everything else is in "Edit details".
 */
export default function DecisionCard({ decision, products, onConfirm, onDismiss, busy }) {
  const { t, lang } = useApp();
  const d = decision.draft;
  const [type, setType] = useState(d.action?.type === 'revise' || d.action?.type === 'cancel' ? d.action.type : 'dispatch');
  const [orderId, setOrderId] = useState(d.target?.orderId || '');
  const [wholeOrder, setWholeOrder] = useState(d.cancelWholeOrder ?? true);
  const [rows, setRows] = useState(() => (d.items?.length ? d.items : [{ product: d.product, quantity: d.quantity }]).filter((it) => it.product || it.quantity).map(rowFrom));
  const [date, setDate] = useState(d.deliveryDate?.value || '');
  const [editing, setEditing] = useState(false);

  const byId = useMemo(() => new Map(products.map((p) => [p.id, p])), [products]);
  const orders = decision.openOrders || [];
  const order = orders.find((o) => o.id === Number(orderId));
  const groupLines = order ? orders.filter((o) => o.group_id === order.group_id) : [];
  const setRow = (key, patch) => setRows((rs) => rs.map((r) => (r.key === key ? { ...r, ...patch } : r)));
  const live = rows.filter((r) => !r.removed);

  const info = (r) => {
    if (r.productId === NEW) return { status: r.newName.trim() ? (Number(r.qty) > 0 ? 'new' : 'qty') : 'pick', name: r.newName || r.heard };
    const p = byId.get(Number(r.productId));
    if (p) return { status: Number(r.qty) > 0 ? 'ok' : 'qty', name: p.name, product: p };
    return { status: 'pick', name: r.heard, choices: r.candidates.map((id) => byId.get(id)).filter(Boolean) };
  };

  const valid = type === 'cancel' ? Boolean(order)
    : type === 'revise' ? Boolean(order) && (Number(live[0]?.qty) > 0 || Boolean(date))
      : live.length > 0 && live.every((r) => ['ok', 'new'].includes(info(r).status));

  const firstProblem = (() => {
    if (type !== 'dispatch' && !order) return t('decisions.todoOrder');
    if (type === 'dispatch') {
      const bad = live.find((r) => !['ok', 'new'].includes(info(r).status));
      if (bad) return info(bad).status === 'qty' ? t('decisions.todoQty') : t('decisions.todoPick', { word: bad.heard || t('confirm.product').toLowerCase() });
    }
    return null;
  })();

  const confirm = () => {
    const items = (type === 'revise' ? live.slice(0, 1) : live).filter((r) => r.productId).map((r) => {
      const p = byId.get(Number(r.productId));
      const product = r.productId === NEW
        ? { id: null, name: null, candidates: [], newItem: { name: r.newName.trim(), heard: r.heard } }
        : { id: p.id, name: p.name, sku: p.sku, unit: p.unit, price: p.price, confidence: 1, candidates: [], ambiguous: false };
      return { product, quantity: { value: r.qty === '' ? null : Number(r.qty), unit: r.unit || p?.unit || null, confidence: 1 } };
    });
    onConfirm(decision, {
      ...d,
      action: { ...d.action, type },
      items: type === 'cancel' && wholeOrder ? [] : items,
      deliveryDate: { value: date || null, confidence: 1 },
      cancelWholeOrder: type === 'cancel' ? wholeOrder : undefined,
      target: order ? { orderId: order.id, groupId: order.group_id, productId: order.product_id, productName: order.product_name, qty: order.qty, unit: order.unit, deliveryDate: order.delivery_date } : null,
      issues: [],
    });
  };

  const intent = {
    dispatch: { Icon: Truck, label: t('decisions.intentNew', { n: live.length }) },
    revise: { Icon: ArrowsClockwise, label: t('decisions.change') },
    cancel: { Icon: Prohibit, label: t('decisions.cancel') },
  }[type];
  const cta = type === 'dispatch' ? t('decisions.ctaCreate', { n: live.length }) : type === 'revise' ? t('decisions.ctaApply') : t('decisions.ctaCancel');

  return (
    <article className="dcard">
      <header className="dcard__head">
        <span className="avatar" aria-hidden="true">{initials(decision.customer_name)}</span>
        <div className="dcard__who">
          <strong>{decision.customer_name}</strong>
          <span>
            {decision.source === 'whatsapp' ? <WhatsappLogo size={15} weight="fill" color="var(--wa)" aria-hidden="true" /> : <Microphone size={15} aria-hidden="true" />}
            {decision.source === 'whatsapp' ? 'WhatsApp' : t('decisions.voice')} · {timeAgo(decision.message_ts || decision.created_at, lang)}
          </span>
        </div>
      </header>

      {decision.message_body && (
        <div>
          <p className="dcard__label">{t('decisions.theyWrote')}</p>
          <p className="bubble">{decision.message_body}</p>
        </div>
      )}

      <div>
        <p className="dcard__label">{t('decisions.understood')}</p>
        <div className="dcard__intent">
          <intent.Icon size={20} weight="bold" aria-hidden="true" />
          <span>{intent.label}</span>
          {type !== 'cancel' && date && <span className="chip-date"><CalendarBlank size={14} aria-hidden="true" />{dateLabel(date, lang, t)}</span>}
        </div>

        {type === 'dispatch' && (
          <ul className="ilines">
            {live.map((r) => {
              const i = info(r);
              const Icon = i.status === 'ok' ? Check : i.status === 'new' ? Plus : Question;
              return (
                <li key={r.key} className={`iline iline--${i.status}`}>
                  <span className="iline__icon" aria-hidden="true"><Icon size={16} weight="bold" /></span>
                  <div className="iline__main">
                    <p className="iline__top">
                      <span className="iline__qty num">{r.qty !== '' ? `${r.qty} ${r.unit}` : '?'}</span>
                      <span className="iline__name">{i.status === 'pick' ? `“${i.name || '…'}”` : i.name}</span>
                    </p>
                    {i.status === 'new' && <p className="iline__hint">{t('newItem.willAdd')}</p>}
                    {i.status === 'qty' && <p className="iline__hint">{t('decisions.needQty')}</p>}
                    {i.status === 'pick' && (
                      <>
                        <p className="iline__hint">{t('decisions.whichOne')}</p>
                        <div className="choices">
                          {i.choices.map((c) => (
                            <button type="button" key={c.id} className="choice" onClick={() => setRow(r.key, { productId: String(c.id), unit: r.unit || c.unit })}>
                              <span>{c.name}</span>{c.price != null && <small>₹{inr(c.price)}/{c.unit}</small>}
                            </button>
                          ))}
                          <button type="button" className="choice choice--ghost" onClick={() => setEditing(true)}>{t('decisions.other')}</button>
                        </div>
                      </>
                    )}
                  </div>
                </li>
              );
            })}
          </ul>
        )}

        {type === 'revise' && (
          order ? (
            <div className="change">
              <p className="change__what">{order.product_name}</p>
              <p className="change__line">
                {Number(live[0]?.qty) > 0 && Number(live[0].qty) !== order.qty
                  ? <><s>{order.qty} {order.unit}</s><ArrowRight size={18} aria-hidden="true" /><strong>{live[0].qty} {live[0].unit || order.unit}</strong></>
                  : <span>{order.qty} {order.unit}</span>}
              </p>
              {date && date !== order.delivery_date && (
                <p className="change__line change__line--small"><s>{order.delivery_date ? dateLabel(order.delivery_date, lang, t) : '–'}</s><ArrowRight size={14} aria-hidden="true" /><strong>{dateLabel(date, lang, t)}</strong></p>
              )}
            </div>
          ) : <OrderChoices orders={orders} onPick={setOrderId} t={t} lang={lang} />
        )}

        {type === 'cancel' && (
          order ? (
            <div className="change change--cancel">
              {(wholeOrder ? groupLines : [order]).map((o) => <p key={o.id} className="change__line"><s>{o.qty} {o.unit} · {o.product_name}</s></p>)}
              {groupLines.length > 1 && (
                <label className="dcard__check"><input type="checkbox" checked={wholeOrder} onChange={(e) => setWholeOrder(e.target.checked)} />{t('decisions.cancelWhole')}</label>
              )}
            </div>
          ) : <OrderChoices orders={orders} onPick={setOrderId} t={t} lang={lang} />
        )}
      </div>

      {firstProblem && <p className="dcard__todo"><Question size={18} weight="bold" aria-hidden="true" />{firstProblem}</p>}

      <footer className="dcard__actions">
        <button type="button" className={`btn btn--block ${type === 'cancel' ? 'btn--danger-solid' : 'btn--primary'}`} style={{ minHeight: 52, fontSize: '1.05rem' }} disabled={!valid || busy} onClick={confirm}>
          <Check size={20} weight="bold" aria-hidden="true" />{cta}
        </button>
        <div className="dcard__secondary">
          <button type="button" className="btn btn--ghost btn--sm" onClick={() => setEditing(true)}><PencilSimple size={16} aria-hidden="true" />{t('decisions.editDetails')}</button>
          <button type="button" className="btn btn--sm dcard__dismiss" disabled={busy} onClick={() => onDismiss(decision)}><X size={16} aria-hidden="true" />{t('decisions.dismiss')}</button>
        </div>
      </footer>

      {editing && (
        <Sheet title={t('decisions.editDetails')} onClose={() => setEditing(false)}
          footer={<button type="button" className="btn btn--primary btn--block" onClick={() => setEditing(false)}>{t('decisions.done2')}</button>}>
          <div className="decision__fields">
            <p className="label">{t('decisions.whatToDo')}</p>
            <div className="seg" role="radiogroup" aria-label={t('decisions.whatToDo')}>
              {TYPES.map(([k, label]) => <button type="button" key={k} role="radio" aria-checked={type === k} className="seg__btn" onClick={() => setType(k)}>{t(label)}</button>)}
            </div>
            {type !== 'dispatch' && (
              <div>
                <label className="label" htmlFor={`o-${decision.id}`}>{t('decisions.whichOrder')}</label>
                <select id={`o-${decision.id}`} className="select" value={orderId} onChange={(e) => setOrderId(e.target.value)}>
                  <option value="">{orders.length ? t('decisions.chooseOrder') : t('decisions.noOpenOrders')}</option>
                  {orders.map((o) => <option key={o.id} value={o.id}>{o.qty} {o.unit} · {o.product_name}{o.delivery_date ? ` · ${dateLabel(o.delivery_date, lang, t)}` : ''}</option>)}
                </select>
              </div>
            )}
            {type !== 'cancel' && (
              <div className="line-items">
                {(type === 'revise' ? live.slice(0, 1) : live).map((r, idx) => (
                  <div key={r.key} className="line-item">
                    <div className="line-item__head">
                      <span className="line-item__n">{idx + 1}</span>
                      <select className="select" aria-label={`${t('confirm.product')} ${idx + 1}`} value={r.productId}
                        onChange={(e) => { const p = byId.get(Number(e.target.value)); setRow(r.key, { productId: e.target.value, unit: r.unit || p?.unit || '' }); }}>
                        <option value="">{t('decisions.chooseItem')}</option>
                        <option value={NEW}>{r.newName ? `＋ ${t('newItem.badge')}: ${r.newName}` : `＋ ${t('newItem.option')}`}</option>
                        {products.map((p) => <option key={p.id} value={p.id}>{r.candidates.includes(p.id) ? '★ ' : ''}{p.name}</option>)}
                      </select>
                      {type === 'dispatch' && live.length > 1 && <button type="button" className="icon-btn" onClick={() => setRow(r.key, { removed: true })} aria-label={t('order.removeItem')}><X size={18} /></button>}
                    </div>
                    {r.productId === NEW && (
                      <div style={{ paddingLeft: 32 }}>
                        <input className="input" aria-label={t('newItem.nameTitle')} placeholder={t('newItem.namePlaceholder')} value={r.newName} onChange={(e) => setRow(r.key, { newName: e.target.value })} />
                      </div>
                    )}
                    <div className="line-item__qty">
                      <input className="input num" type="number" inputMode="decimal" min="0" aria-label={`${t('confirm.qty')} ${idx + 1}`} value={r.qty} onChange={(e) => setRow(r.key, { qty: e.target.value })} />
                      <select className="select" aria-label={`${t('order.unit')} ${idx + 1}`} value={r.unit} onChange={(e) => setRow(r.key, { unit: e.target.value })}>
                        {[...new Set([r.unit, ...UNITS].filter(Boolean))].map((u) => <option key={u} value={u}>{u}</option>)}
                      </select>
                    </div>
                  </div>
                ))}
                {rows.some((r) => r.removed) && type === 'dispatch' && (
                  <button type="button" className="btn btn--ghost btn--sm" style={{ justifySelf: 'start' }} onClick={() => setRows((rs) => rs.map((r) => ({ ...r, removed: false })))}>
                    <ArrowCounterClockwise size={16} aria-hidden="true" />{t('order.restoreItem')}
                  </button>
                )}
                {type === 'dispatch' && (
                  <button type="button" className="btn btn--ghost btn--sm" style={{ justifySelf: 'start' }} onClick={() => setRows((rs) => [...rs, rowFrom({})])}>
                    <Plus size={16} aria-hidden="true" />{t('order.addItem')}
                  </button>
                )}
              </div>
            )}
            {type !== 'cancel' && (
              <div>
                <label className="label" htmlFor={`d-${decision.id}`}>{t('confirm.date')}</label>
                <input id={`d-${decision.id}`} className="input" type="date" value={date} onChange={(e) => setDate(e.target.value)} />
              </div>
            )}
          </div>
        </Sheet>
      )}
    </article>
  );
}

function OrderChoices({ orders, onPick, t, lang }) {
  if (!orders.length) return <p className="iline__hint">{t('decisions.noOpenOrders')}</p>;
  return (
    <div className="choices" style={{ marginTop: 8 }}>
      {orders.map((o) => (
        <button type="button" key={o.id} className="choice" onClick={() => onPick(o.id)}>
          <span>{o.qty} {o.unit} · {o.product_name}</span>{o.delivery_date && <small>{dateLabel(o.delivery_date, lang, t)}</small>}
        </button>
      ))}
    </div>
  );
}
