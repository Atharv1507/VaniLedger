import { useEffect, useState } from 'react';
import { CheckCircle } from '@phosphor-icons/react';
import { api } from '../api/client.js';
import { useApp, useLoad } from '../context/AppContext.jsx';
import DecisionCard from '../components/DecisionCard.jsx';

/** Everything VaniLedger wasn't sure about, waiting for one tap. */
export default function Decisions() {
  const { t, toast, bump } = useApp();
  const { data, reload } = useLoad(() => api.decisions());
  const [products, setProducts] = useState([]);
  const [busy, setBusy] = useState(null);
  useEffect(() => { api.catalog().then((d) => setProducts(d.products)).catch(() => {}); }, []);

  const confirm = async (decision, draft) => {
    setBusy(decision.id);
    try { await api.confirmDecision(decision.id, draft); toast(t('decisions.done')); bump(); reload(); } catch (e) { toast(e.message, 'error'); } finally { setBusy(null); }
  };
  const dismiss = async (decision) => {
    setBusy(decision.id);
    try { await api.dismissDecision(decision.id); toast(t('decisions.dismissed')); bump(); reload(); } catch (e) { toast(e.message, 'error'); } finally { setBusy(null); }
  };

  return (
    <main className="screen">
      <header className="screen__head" style={{ justifyContent: 'space-between' }}>
        <h1 className="screen__title">{t('decisions.title')}</h1>
        {data && <span className="badge badge--saffron">{data.count}</span>}
      </header>
      <p className="screen__sub" style={{ marginTop: -6, marginBottom: 12 }}>{t('decisions.lede')}</p>
      <div style={{ display: 'grid', gap: 14 }}>
        {data?.decisions.map((d) => (
          <DecisionCard key={d.id} decision={d} products={products} busy={busy === d.id} onConfirm={confirm} onDismiss={dismiss} />
        ))}
      </div>
      {data && !data.decisions.length && (
        <div className="empty" style={{ marginTop: 20, display: 'grid', justifyItems: 'center', gap: 8 }}>
          <CheckCircle size={32} color="var(--green)" weight="fill" aria-hidden="true" />{t('decisions.empty')}
        </div>
      )}
    </main>
  );
}
