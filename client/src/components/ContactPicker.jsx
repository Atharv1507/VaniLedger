import { useEffect, useMemo, useState } from 'react';
import { AddressBook, CheckSquare, Square, MagnifyingGlass } from '@phosphor-icons/react';
import Sheet from './Sheet.jsx';
import { api } from '../api/client.js';
import { useApp } from '../context/AppContext.jsx';
import { initials } from '../utils/format.js';

export const hasContactPicker = () => typeof navigator !== 'undefined' && 'contacts' in navigator && 'ContactsManager' in window;

/** Real Android Contact Picker when available; otherwise the simulated phone book. */
export async function pickRealContacts() {
  const picked = await navigator.contacts.select(['name', 'tel'], { multiple: true });
  return picked.flatMap((c) => (c.tel || []).slice(0, 1).map((tel) => ({ name: (c.name || [])[0] || tel, phone: tel })));
}

export default function ContactPicker({ onClose, onImported }) {
  const { t, toast } = useApp();
  const [contacts, setContacts] = useState([]);
  const [selected, setSelected] = useState(() => new Set());
  const [q, setQ] = useState('');
  const [busy, setBusy] = useState(false);

  useEffect(() => { api.contacts().then((d) => setContacts(d.contacts)).catch(() => {}); }, []);
  const shown = useMemo(() => contacts.filter((c) => `${c.name} ${c.phone}`.toLowerCase().includes(q.toLowerCase())), [contacts, q]);
  const toggle = (id) => setSelected((s) => { const n = new Set(s); if (n.has(id)) n.delete(id); else n.add(id); return n; });

  const importList = async (list) => {
    setBusy(true);
    try {
      const res = await api.importContacts(list);
      toast(t('contacts.result', { created: res.created.length, merged: res.merged.length }));
      onImported?.(res);
      onClose();
    } catch (e) {
      toast(e.message, 'error');
    } finally {
      setBusy(false);
    }
  };

  const openReal = async () => {
    try {
      const list = await pickRealContacts();
      if (list.length) await importList(list);
    } catch (e) {
      toast(e.message, 'error');
    }
  };

  const chosen = contacts.filter((c) => selected.has(c.id));
  return (
    <Sheet title={t('contacts.title')} onClose={onClose}
      footer={<button type="button" className="btn btn--primary btn--block" disabled={!chosen.length || busy} onClick={() => importList(chosen.map((c) => ({ name: c.name, phone: c.phone, business: c.business, city: c.city })))}>
        {t('contacts.add', { n: chosen.length })}
      </button>}>
      {hasContactPicker() ? (
        <button type="button" className="btn btn--saffron btn--block" onClick={openReal} style={{ marginBottom: 12 }}>
          <AddressBook size={20} aria-hidden="true" />{t('contacts.real')}
        </button>
      ) : (
        <p className="banner banner--info" style={{ marginBottom: 12 }}>{t('contacts.simulated')}</p>
      )}
      <label className="sr-only" htmlFor="contact-q">{t('contacts.search')}</label>
      <div style={{ position: 'relative', marginBottom: 10 }}>
        <MagnifyingGlass size={18} style={{ position: 'absolute', left: 12, top: 13, color: 'var(--ink-3)' }} aria-hidden="true" />
        <input id="contact-q" className="input" style={{ paddingLeft: 38 }} placeholder={t('contacts.search')} value={q} onChange={(e) => setQ(e.target.value)} />
      </div>
      <div className="list" role="group" aria-label={t('contacts.title')}>
        {shown.map((c) => {
          const on = selected.has(c.id);
          return (
            <button type="button" key={c.id} className="card row" disabled={c.already_customer} aria-pressed={on} onClick={() => toggle(c.id)}
              style={{ opacity: c.already_customer ? 0.6 : 1, borderColor: on ? 'var(--green)' : undefined }}>
              <span className="avatar">{initials(c.name)}</span>
              <span className="row__main">
                <span className="row__title" style={{ display: 'block' }}>{c.name}</span>
                <span className="row__meta num">{c.phone}</span>
              </span>
              {c.already_customer ? <span className="badge badge--green">{t('contacts.already')}</span>
                : on ? <CheckSquare size={26} weight="fill" color="var(--green)" aria-hidden="true" /> : <Square size={26} color="var(--ink-3)" aria-hidden="true" />}
            </button>
          );
        })}
      </div>
      <p className="screen__sub" style={{ marginTop: 10 }}>{t('contacts.selected', { n: chosen.length })}</p>
    </Sheet>
  );
}
