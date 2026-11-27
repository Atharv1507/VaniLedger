import { useEffect, useMemo, useState } from 'react';
import { MagnifyingGlass } from '@phosphor-icons/react';
import Sheet from './Sheet.jsx';
import { api } from '../api/client.js';
import { useApp } from '../context/AppContext.jsx';
import { initials, inr } from '../utils/format.js';

export function CustomerPickerSheet({ onPick, onClose }) {
  const { t } = useApp();
  const [list, setList] = useState([]);
  const [q, setQ] = useState('');
  useEffect(() => { api.customers().then((d) => setList(d.customers)).catch(() => {}); }, []);
  const shown = useMemo(() => list.filter((c) => `${c.name} ${c.display_phone} ${(c.aliases || []).join(' ')}`.toLowerCase().includes(q.toLowerCase())), [list, q]);
  return (
    <Sheet title={t('confirm.pickCustomer')} onClose={onClose}>
      <div style={{ position: 'relative', marginBottom: 10 }}>
        <MagnifyingGlass size={18} style={{ position: 'absolute', left: 12, top: 13, color: 'var(--ink-3)' }} aria-hidden="true" />
        <input className="input" style={{ paddingLeft: 38 }} aria-label={t('customers.search')} placeholder={t('customers.search')} value={q} onChange={(e) => setQ(e.target.value)} />
      </div>
      <div className="list">
        {shown.map((c) => (
          <button type="button" key={c.id} className="card row" onClick={() => onPick(c)}>
            <span className="avatar">{initials(c.name)}</span>
            <span className="row__main"><span className="row__title" style={{ display: 'block' }}>{c.name}</span><span className="row__meta num">{c.display_phone}</span></span>
            {c.pending_amount > 0 && <span className="badge badge--saffron num">₹{inr(c.pending_amount)}</span>}
          </button>
        ))}
      </div>
    </Sheet>
  );
}

const shiftISO = (days) => {
  const d = new Date(Date.now() + days * 86400000);
  return new Date(d.getTime() - d.getTimezoneOffset() * 60000).toISOString().slice(0, 10);
};

export function TextSheet({ title, hint, value, onSave, onClose }) {
  const { t } = useApp();
  const [v, setV] = useState(value || '');
  return (
    <Sheet title={title} onClose={onClose}
      footer={<button type="button" className="btn btn--primary btn--block" disabled={!v.trim()} onClick={() => onSave(v.trim())}>{t('common.save')}</button>}>
      {hint && <p className="screen__sub" style={{ marginBottom: 10 }}>{hint}</p>}
      <label className="label" htmlFor="text-in">{title}</label>
      <input id="text-in" className="input" value={v} onChange={(e) => setV(e.target.value)} autoFocus />
    </Sheet>
  );
}

export function DateSheet({ value, onPick, onClose, title }) {
  const { t } = useApp();
  const [v, setV] = useState(value || shiftISO(1));
  return (
    <Sheet title={title} onClose={onClose}
      footer={<button type="button" className="btn btn--primary btn--block" onClick={() => onPick(v)}>{t('common.save')}</button>}>
      <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', marginBottom: 12 }}>
        {[[0, t('common.today')], [1, t('common.tomorrow')], [2, '+2'], [7, '+7']].map(([d, label]) => (
          <button type="button" key={d} className="chip" aria-pressed={v === shiftISO(d)} onClick={() => setV(shiftISO(d))}
            style={v === shiftISO(d) ? { borderColor: 'var(--green)', color: 'var(--green)', fontWeight: 700 } : undefined}>{label}</button>
        ))}
      </div>
      <label className="label" htmlFor="date-in">{title}</label>
      <input id="date-in" type="date" className="input" value={v} onChange={(e) => setV(e.target.value)} />
    </Sheet>
  );
}
