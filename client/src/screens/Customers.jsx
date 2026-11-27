import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { MagnifyingGlass, UserPlus, ArrowsMerge } from '@phosphor-icons/react';
import { api } from '../api/client.js';
import { useApp, useLoad } from '../context/AppContext.jsx';
import ContactPicker from '../components/ContactPicker.jsx';
import { inr, initials, timeAgo } from '../utils/format.js';

export default function Customers() {
  const { t, lang, toast, bump } = useApp();
  const { data } = useLoad(() => api.customers());
  const [q, setQ] = useState('');
  const [picking, setPicking] = useState(false);

  const shown = useMemo(() => (data?.customers || []).filter((c) => `${c.name} ${c.display_phone} ${c.phone_key} ${(c.aliases || []).join(' ')}`.toLowerCase().includes(q.toLowerCase())), [data, q]);

  const merge = async (d) => {
    try { await api.mergeCustomers(d.a.id, d.b.id); toast(t('customers.merged')); bump(); } catch (e) { toast(e.message, 'error'); }
  };
  const keep = async (d) => { await api.dismissDuplicate(d.a.id, d.b.id).catch(() => {}); bump(); };

  return (
    <main className="screen">
      <header className="screen__head" style={{ justifyContent: 'space-between' }}>
        <h1 className="screen__title">{t('customers.title')}</h1>
        <button type="button" className="btn btn--primary btn--sm" onClick={() => setPicking(true)}><UserPlus size={18} aria-hidden="true" />{t('customers.add')}</button>
      </header>

      <div style={{ position: 'relative' }}>
        <MagnifyingGlass size={18} style={{ position: 'absolute', left: 12, top: 13, color: 'var(--ink-3)' }} aria-hidden="true" />
        <input className="input" style={{ paddingLeft: 38 }} aria-label={t('customers.search')} placeholder={t('customers.search')} value={q} onChange={(e) => setQ(e.target.value)} />
      </div>

      {data?.duplicates?.map((d) => (
        <section key={`${d.a.id}-${d.b.id}`} className="card" style={{ marginTop: 12, padding: 14, borderColor: 'var(--amber-line)', background: 'var(--saffron-soft)' }}>
          <h2 style={{ fontSize: 'var(--fs-md)', display: 'flex', gap: 8, alignItems: 'center', color: 'var(--saffron-ink)' }}><ArrowsMerge size={20} aria-hidden="true" />{t('customers.dupTitle')}</h2>
          <p style={{ fontSize: 'var(--fs-sm)', margin: '6px 0 10px' }}>{t('customers.dupBody', { a: d.a.name, b: d.b.name })}</p>
          <div style={{ fontSize: 'var(--fs-xs)', color: 'var(--ink-2)', marginBottom: 10 }} className="num">{d.a.display_phone} · {d.b.display_phone}</div>
          <div style={{ display: 'flex', gap: 8 }}>
            <button type="button" className="btn btn--primary btn--sm" style={{ flex: 1 }} onClick={() => merge(d)}>{t('customers.merge')}</button>
            <button type="button" className="btn btn--ghost btn--sm" style={{ flex: 1 }} onClick={() => keep(d)}>{t('customers.keep')}</button>
          </div>
        </section>
      ))}

      <div className="list" style={{ marginTop: 14 }}>
        {shown.map((c) => (
          <Link key={c.id} to={`/customers/${c.id}`} className="card row">
            <span className="avatar">{initials(c.name)}</span>
            <span className="row__main">
              <span className="row__title" style={{ display: 'block' }}>{c.name}</span>
              <span className="row__meta" style={{ display: 'block' }}>
                <span className="num">{c.display_phone}</span>
                {c.open_orders > 0 && <> · {t('customers.openOrders', { n: c.open_orders })}</>}
                {c.last_activity && <> · {timeAgo(c.last_activity, lang)}</>}
              </span>
            </span>
            {c.pending_amount > 0 && <span className="badge badge--saffron num">₹{inr(c.pending_amount)}</span>}
          </Link>
        ))}
        {data && !shown.length && <div className="empty">{t('customers.empty')}</div>}
      </div>
      {picking && <ContactPicker onClose={() => setPicking(false)} onImported={() => bump()} />}
    </main>
  );
}
