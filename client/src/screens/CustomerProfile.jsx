import { useState } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import { ArrowLeft, Phone, WhatsappLogo, Microphone, Trash, PencilSimple } from '@phosphor-icons/react';
import { api } from '../api/client.js';
import { useApp, useLoad } from '../context/AppContext.jsx';
import OrderSheet from '../components/OrderSheet.jsx';
import Timeline from '../components/Timeline.jsx';
import { inr, dateLabel, timeAgo, initials, waLink, telLink } from '../utils/format.js';

/** One profile per customer: who they are, what they owe, their orders and everything that happened. */
export default function CustomerProfile() {
  const { id } = useParams();
  const navigate = useNavigate();
  const { t, lang, openCapture, toast, bump } = useApp();
  const { data, error } = useLoad(() => api.customer(id), [id]);
  const [editing, setEditing] = useState(null);

  if (error) return <main className="screen"><div className="empty" style={{ marginTop: 40 }}>{error.message}</div></main>;
  if (!data) return <main className="screen"><div className="empty" style={{ marginTop: 40 }}>{t('common.loading')}</div></main>;
  const { customer, orderGroups, followups, timeline } = data;
  const lastTs = timeline[0]?.ts;
  const openFollowups = followups.filter((f) => f.status === 'open');

  const remove = async () => {
    if (!window.confirm(t('profile.deleteConfirm', { name: customer.name }))) return;
    try { await api.deleteCustomer(customer.id); toast(t('profile.deleted')); bump(); navigate('/customers'); } catch (e) { toast(e.message, 'error'); }
  };

  return (
    <main className="screen">
      <header className="screen__head">
        <button type="button" className="icon-btn" onClick={() => navigate(-1)} aria-label={t('common.back')}><ArrowLeft size={22} /></button>
      </header>

      <div className="phead">
        <span className="avatar avatar--lg" aria-hidden="true">{initials(customer.name)}</span>
        <div style={{ minWidth: 0 }}>
          <h1 className="phead__name">{customer.name}</h1>
          <p className="phead__meta num">{customer.display_phone}{customer.city ? ` · ${customer.city}` : ''}</p>
          {customer.aliases?.length > 0 && <p className="phead__meta">{t('profile.aka')}: {customer.aliases.join(', ')}</p>}
        </div>
      </div>

      <div className="pactions">
        <a className="pact" href={telLink(customer.phone_key)}><Phone size={22} aria-hidden="true" /><span>{t('queue.call')}</span></a>
        <a className="pact" href={waLink(customer.phone_key, '')} target="_blank" rel="noreferrer"><WhatsappLogo size={22} aria-hidden="true" /><span>WhatsApp</span></a>
        <button type="button" className="pact pact--primary" onClick={() => openCapture({ customerId: customer.id, customerName: customer.name })}>
          <Microphone size={22} weight="fill" aria-hidden="true" /><span>{t('profile.note')}</span>
        </button>
      </div>

      <div className="ptiles">
        <div className={`ptile ${customer.pending_amount > 0 ? 'ptile--due' : ''}`}><span className="ptile__label">{t('profile.balance')}</span><span className="ptile__value num">₹{inr(customer.pending_amount)}</span></div>
        <div className="ptile"><span className="ptile__label">{t('profile.openOrders')}</span><span className="ptile__value num">{customer.open_orders}</span></div>
        <div className="ptile"><span className="ptile__label">{t('profile.lastActive')}</span><span className="ptile__value ptile__value--sm">{lastTs ? timeAgo(lastTs, lang) : '–'}</span></div>
      </div>

      {openFollowups.length > 0 && (
        <section className="section">
          <h2 className="section__title" style={{ marginBottom: 10 }}>{t('profile.followups')}</h2>
          <div className="card">
            {openFollowups.map((f) => (
              <div key={f.id} className="setting">
                <span className="setting__main"><span className="setting__title">{f.action}</span>
                  <span className="setting__meta" style={{ display: 'block' }}>{f.due_date ? dateLabel(f.due_date, lang, t) : ''}</span></span>
              </div>
            ))}
          </div>
        </section>
      )}

      <section className="section">
        <h2 className="section__title" style={{ marginBottom: 10 }}>{t('profile.orders')}</h2>
        <div style={{ display: 'grid', gap: 10 }}>
          {orderGroups.length ? orderGroups.map((g) => (
            <button type="button" key={g.group_id} className="card order-card" onClick={() => setEditing({ ...g, customer_name: customer.name })}
              aria-label={`${t('order.edit')}: ${g.items.map((l) => l.product_name).join(', ')}`}>
              <span className="order-card__head">
                <span className={`badge ${g.status === 'pending' ? 'badge--saffron' : g.status === 'dispatched' ? 'badge--green' : 'badge--muted'}`}>{t(`order.status.${g.status}`)}</span>
                <span className="setting__meta">{g.delivery_date ? dateLabel(g.delivery_date, lang, t) : t('queue.noDate')}</span>
                <PencilSimple size={16} color="var(--ink-3)" aria-hidden="true" style={{ marginLeft: 'auto' }} />
              </span>
              <ul className="qitem__lines">
                {g.items.map((l) => (
                  <li key={l.id} style={{ textDecoration: l.status === 'cancelled' ? 'line-through' : 'none', opacity: l.status === 'cancelled' ? 0.6 : 1 }}>
                    <strong className="num">{l.qty} {l.unit}</strong> {l.product_name}
                  </li>
                ))}
              </ul>
            </button>
          )) : <div className="empty">{t('profile.noEvents')}</div>}
        </div>
      </section>

      <section className="section">
        <h2 className="section__title" style={{ marginBottom: 10 }}>{t('profile.activity')}</h2>
        <Timeline events={timeline} />
      </section>

      <section className="section">
        <button type="button" className="btn btn--danger btn--block" onClick={remove}><Trash size={18} aria-hidden="true" />{t('profile.delete')}</button>
      </section>
      {editing && <OrderSheet order={editing} onClose={() => setEditing(null)} onSaved={bump} />}
    </main>
  );
}
