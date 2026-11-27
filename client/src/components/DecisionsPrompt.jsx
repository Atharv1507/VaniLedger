import { useEffect, useState } from 'react';
import { useNavigate, useLocation } from 'react-router-dom';
import { ListChecks } from '@phosphor-icons/react';
import Sheet from './Sheet.jsx';
import { api } from '../api/client.js';
import { useApp } from '../context/AppContext.jsx';

/** When the app opens with decisions waiting, say so up front (once per session). */
export default function DecisionsPrompt() {
  const { t } = useApp();
  const navigate = useNavigate();
  const location = useLocation();
  const [items, setItems] = useState(null);

  useEffect(() => {
    if (sessionStorage.getItem('vl.decisionsPrompted')) return;
    api.decisions().then((d) => {
      if (d.count > 0) setItems(d.decisions);
      sessionStorage.setItem('vl.decisionsPrompted', '1');
    }).catch(() => {});
  }, []);

  if (!items || location.pathname === '/decisions') return null;
  const close = () => setItems(null);
  return (
    <Sheet title={t('decisions.promptTitle', { n: items.length })} onClose={close}
      footer={(
        <>
          <button type="button" className="btn btn--ghost" onClick={close}>{t('call.later')}</button>
          <button type="button" className="btn btn--primary" style={{ flex: 1 }} onClick={() => { close(); navigate('/decisions'); }}>
            <ListChecks size={18} aria-hidden="true" />{t('decisions.review')}
          </button>
        </>
      )}>
      <p className="screen__sub" style={{ marginBottom: 10 }}>{t('decisions.promptBody')}</p>
      <ul className="card" style={{ listStyle: 'none', margin: 0, padding: 0 }}>
        {items.slice(0, 5).map((d) => (
          <li key={d.id} className="setting" style={{ alignItems: 'flex-start' }}>
            <span className={`badge ${d.source === 'whatsapp' ? 'badge--wa' : 'badge--indigo'}`}>{d.source === 'whatsapp' ? 'WA' : 'Voice'}</span>
            <span className="setting__main">
              <span className="setting__title" style={{ fontSize: 'var(--fs-sm)' }}>{d.customer_name}</span>
              <span className="setting__meta" style={{ display: 'block' }}>{d.summary}</span>
            </span>
          </li>
        ))}
      </ul>
    </Sheet>
  );
}
