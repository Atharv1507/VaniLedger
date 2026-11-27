import { useEffect, useState } from 'react';
import { Trash, ArrowCounterClockwise, Truck, Plus, X } from '@phosphor-icons/react';
import Sheet from './Sheet.jsx';
import { api } from '../api/client.js';
import { useApp } from '../context/AppContext.jsx';

export const UNITS = ['box', 'bag', 'bucket', 'tin', 'can', 'carton', 'bundle', 'dozen', 'piece', 'packet', 'roll', 'drum', 'kg', 'litre'];
let tmpId = 0;

/**
 * Edit a whole order: every line item (item, quantity, unit), add or remove lines,
 * the delivery date, and order-level actions (dispatch, cancel, re-open).
 */
export default function OrderSheet({ order, onClose, onSaved }) {
  const { t, toast } = useApp();
  const [products, setProducts] = useState([]);
  const open = order.status === 'pending';
  const [rows, setRows] = useState(() => order.items.filter((i) => i.status === 'pending')
    .map((i) => ({ key: `r${i.id}`, id: i.id, product_id: i.product_id || '', qty: i.qty ?? '', unit: i.unit || '', orig: i, removed: false })));
  const closedLines = order.items.filter((i) => i.status !== 'pending');
  const [date, setDate] = useState(order.delivery_date || '');
  const [confirmCancel, setConfirmCancel] = useState(false);
  const [busy, setBusy] = useState(false);
  useEffect(() => { api.catalog().then((d) => setProducts(d.products)).catch(() => {}); }, []);

  const setRow = (key, patch) => setRows((rs) => rs.map((r) => (r.key === key ? { ...r, ...patch } : r)));
  const addRow = () => setRows((rs) => [...rs, { key: `n${tmpId += 1}`, id: null, product_id: '', newName: '', qty: '', unit: '', removed: false }]);
  const live = rows.filter((r) => !r.removed);
  const valid = live.length > 0 && live.every((r) => r.product_id && (r.product_id !== 'new' || r.newName?.trim()) && Number(r.qty) > 0);

  const run = async (fn, msg) => {
    setBusy(true);
    try { await fn(); toast(msg); onSaved?.(); onClose(); } catch (e) { toast(e.message, 'error'); } finally { setBusy(false); }
  };

  const save = () => run(async () => {
    for (const r of rows) {
      if (r.id && r.removed) await api.updateOrder(r.id, { status: 'cancelled' });
      else if (r.id) {
        const changed = Number(r.product_id) !== r.orig.product_id || Number(r.qty) !== r.orig.qty || (r.unit || null) !== (r.orig.unit || null);
        if (changed) await api.updateOrder(r.id, { product_id: Number(r.product_id), qty: Number(r.qty), unit: r.unit });
      } else if (!r.removed) {
        await api.addGroupItem(order.group_id, r.product_id === 'new'
          ? { new_product_name: r.newName.trim(), qty: Number(r.qty), unit: r.unit || 'piece' }
          : { product_id: Number(r.product_id), qty: Number(r.qty), unit: r.unit || products.find((p) => p.id === Number(r.product_id))?.unit });
      }
    }
    if ((date || null) !== (order.delivery_date || null)) await api.updateGroup(order.group_id, { delivery_date: date || '' });
  }, t('order.saved'));

  return (
    <Sheet title={`${t('order.edit')} · ${order.customer_name || ''}`} onClose={onClose}
      footer={open ? (
        <button type="button" className="btn btn--primary btn--block" disabled={busy || !valid} onClick={save}>{t('common.save')}</button>
      ) : (
        <button type="button" className="btn btn--ghost btn--block" disabled={busy} onClick={() => run(() => api.updateGroup(order.group_id, { status: 'pending' }), t('order.reopened'))}>
          <ArrowCounterClockwise size={18} aria-hidden="true" />{t('order.reopen')}
        </button>
      )}>
      <div style={{ display: 'grid', gap: 12 }}>
        <span className={`badge ${order.status === 'pending' ? 'badge--saffron' : order.status === 'dispatched' ? 'badge--green' : 'badge--muted'}`} style={{ justifySelf: 'start' }}>
          {t(`order.status.${order.status}`)} · {t('order.itemCount', { n: order.items.length })}
        </span>

        {open && (
          <div className="line-items">
            {rows.map((r, idx) => (
              <div key={r.key} className={`line-item ${r.removed ? 'line-item--removed' : ''}`}>
                <div className="line-item__head">
                  <span className="line-item__n">{idx + 1}</span>
                  <select className="select" aria-label={`${t('confirm.product')} ${idx + 1}`} value={r.product_id} disabled={r.removed}
                    onChange={(e) => { const p = products.find((x) => x.id === Number(e.target.value)); setRow(r.key, { product_id: e.target.value, unit: r.unit || p?.unit || '' }); }}>
                    <option value="">{t('decisions.chooseItem')}</option>
                    {!r.id && <option value="new">＋ {t('newItem.option')}</option>}
                    {products.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
                  </select>
                  <button type="button" className="icon-btn" onClick={() => setRow(r.key, { removed: !r.removed })}
                    aria-label={r.removed ? t('order.restoreItem') : t('order.removeItem')}>
                    {r.removed ? <ArrowCounterClockwise size={18} /> : <X size={18} />}
                  </button>
                </div>
                {!r.removed && r.product_id === 'new' && (
                  <div style={{ paddingLeft: 32 }}>
                    <input className="input" aria-label={t('newItem.nameTitle')} placeholder={t('newItem.namePlaceholder')} value={r.newName} onChange={(e) => setRow(r.key, { newName: e.target.value })} />
                    <p style={{ fontSize: 'var(--fs-xs)', color: 'var(--saffron-ink)', margin: '4px 0 0' }}>{t('newItem.willAdd')}</p>
                  </div>
                )}
                {!r.removed && (
                  <div className="line-item__qty">
                    <input className="input num" type="number" inputMode="decimal" min="0" aria-label={`${t('confirm.qty')} ${idx + 1}`} value={r.qty} onChange={(e) => setRow(r.key, { qty: e.target.value })} />
                    <select className="select" aria-label={`${t('order.unit')} ${idx + 1}`} value={r.unit} onChange={(e) => setRow(r.key, { unit: e.target.value })}>
                      {[...new Set([r.unit, ...UNITS].filter(Boolean))].map((u) => <option key={u} value={u}>{u}</option>)}
                    </select>
                  </div>
                )}
              </div>
            ))}
            <button type="button" className="btn btn--ghost btn--sm" style={{ justifySelf: 'start' }} onClick={addRow}><Plus size={16} aria-hidden="true" />{t('order.addItem')}</button>
          </div>
        )}

        {closedLines.length > 0 && (
          <ul className="closed-lines">
            {closedLines.map((i) => (
              <li key={i.id}><span style={{ textDecoration: i.status === 'cancelled' ? 'line-through' : 'none' }}>{i.qty} {i.unit} · {i.product_name}</span>
                <span className={`badge ${i.status === 'dispatched' ? 'badge--green' : 'badge--muted'}`}>{t(`order.status.${i.status}`)}</span></li>
            ))}
          </ul>
        )}

        <div>
          <label className="label" htmlFor="o-date">{t('confirm.date')}</label>
          <input id="o-date" className="input" type="date" value={date} onChange={(e) => setDate(e.target.value)} disabled={!open} />
        </div>
        {open && (
          <div style={{ display: 'flex', gap: 8, marginTop: 4 }}>
            <button type="button" className="btn btn--ghost" style={{ flex: 1 }} disabled={busy} onClick={() => run(() => api.updateGroup(order.group_id, { status: 'dispatched' }), t('queue.dispatched'))}>
              <Truck size={18} aria-hidden="true" />{t('queue.dispatched')}
            </button>
            <button type="button" className="btn btn--danger" style={{ flex: 1 }} disabled={busy}
              onClick={() => (confirmCancel ? run(() => api.updateGroup(order.group_id, { status: 'cancelled' }), t('order.cancelled')) : setConfirmCancel(true))}>
              <Trash size={18} aria-hidden="true" />{confirmCancel ? t('order.cancelConfirm') : t('order.cancel')}
            </button>
          </div>
        )}
      </div>
    </Sheet>
  );
}
