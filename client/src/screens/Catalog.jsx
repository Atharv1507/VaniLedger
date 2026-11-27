import { useState } from 'react';
import { MagnifyingGlass, Plus } from '@phosphor-icons/react';
import { api } from '../api/client.js';
import { useApp, useLoad } from '../context/AppContext.jsx';
import CatalogUpload from '../components/CatalogUpload.jsx';
import { inr } from '../utils/format.js';

function AliasAdder({ product, onSaved }) {
  const { t, toast } = useApp();
  const [open, setOpen] = useState(false);
  const [value, setValue] = useState('');
  const save = async (e) => {
    e.preventDefault();
    if (!value.trim()) return;
    try { await api.updateAliases(product.id, [...product.aliases, value.trim()]); setValue(''); setOpen(false); onSaved(); } catch (err) { toast(err.message, 'error'); }
  };
  if (!open) return <button type="button" className="alias" style={{ border: '1px dashed var(--rule-strong)', cursor: 'pointer' }} onClick={() => setOpen(true)}><Plus size={10} aria-hidden="true" /> {t('catalog.addAlias')}</button>;
  return (
    <form onSubmit={save} style={{ display: 'flex', gap: 6, width: '100%', marginTop: 4 }}>
      <input className="input" style={{ minHeight: 36, padding: '4px 10px', fontSize: 'var(--fs-sm)' }} autoFocus value={value} onChange={(e) => setValue(e.target.value)} aria-label={t('catalog.addAlias')} placeholder="chota primer" />
      <button type="submit" className="btn btn--primary btn--sm">{t('common.save')}</button>
    </form>
  );
}

/** The merchant's catalog + alias dictionary: what lets "chota primer" resolve to a SKU. */
export default function Catalog() {
  const { t, bump } = useApp();
  const [q, setQ] = useState('');
  const { data, reload } = useLoad(() => api.catalog(q), [q]);
  return (
    <main className="screen">
      <header className="screen__head" style={{ justifyContent: 'space-between' }}>
        <h1 className="screen__title">{t('catalog.title')}</h1>
        {data && <span className="badge badge--muted">{t('catalog.items', { n: data.total })}</span>}
      </header>
      <CatalogUpload onImported={() => { reload(); bump(); }} />
      <div style={{ position: 'relative', margin: '16px 0 10px' }}>
        <MagnifyingGlass size={18} style={{ position: 'absolute', left: 12, top: 13, color: 'var(--ink-3)' }} aria-hidden="true" />
        <input className="input" style={{ paddingLeft: 38 }} aria-label={t('catalog.search')} placeholder={t('catalog.search')} value={q} onChange={(e) => setQ(e.target.value)} />
      </div>
      <div className="table-ish">
        {data?.products.map((p) => (
          <article key={p.id} className="card prod">
            <div className="prod__top">
              <span className="prod__name">{p.name}</span>
              {p.price != null && <span className="num" style={{ fontSize: 'var(--fs-sm)', fontWeight: 700, whiteSpace: 'nowrap' }}>₹{inr(p.price)}<span style={{ color: 'var(--ink-3)', fontWeight: 500 }}>/{p.unit}</span></span>}
            </div>
            <span className="prod__sku">{p.sku}{p.brand ? ` · ${p.brand}` : ''}{p.origin === 'order' && <span className="badge badge--saffron" style={{ marginLeft: 6 }}>{t('catalog.fromOrder')}</span>}</span>
            <div className="alias-row" aria-label={t('catalog.aliases')}>
              {p.aliases.map((a) => <span key={a} className="alias">{a}</span>)}
              <AliasAdder product={p} onSaved={reload} />
            </div>
          </article>
        ))}
      </div>
    </main>
  );
}
