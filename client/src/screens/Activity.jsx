import { useNavigate } from 'react-router-dom';
import { ArrowLeft } from '@phosphor-icons/react';
import { api } from '../api/client.js';
import { useApp, useLoad } from '../context/AppContext.jsx';
import Timeline from '../components/Timeline.jsx';

/** Recent activity across all customers: calls, voice notes, WhatsApp, orders, payments. */
export default function Activity() {
  const { t } = useApp();
  const navigate = useNavigate();
  const { data } = useLoad(() => api.activity());
  return (
    <main className="screen">
      <header className="screen__head">
        <button type="button" className="icon-btn" onClick={() => navigate(-1)} aria-label={t('common.back')}><ArrowLeft size={22} /></button>
        <h1 className="screen__title">{t('home.recent')}</h1>
      </header>
      <p className="screen__sub" style={{ marginTop: -6, marginBottom: 14 }}>{t('activity.lede')}</p>
      {data ? <Timeline events={data.events} showCustomer /> : <div className="empty">{t('common.loading')}</div>}
    </main>
  );
}
