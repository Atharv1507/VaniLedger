import { useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { useGSAP } from '@gsap/react';
import gsap from 'gsap';
import { Truck, PhoneCall, CurrencyInr, Microphone, ArrowRight, ClockCounterClockwise } from '@phosphor-icons/react';
import { api } from '../api/client.js';
import { useApp, useLoad } from '../context/AppContext.jsx';
import QueueItem from '../components/QueueItem.jsx';
import OrderSheet from '../components/OrderSheet.jsx';
import { inr, dateLabel } from '../utils/format.js';
import { localeOf } from '../i18n/index.js';

function Section({ id, icon: Icon, title, count, children, empty }) {
  return (
    <section className="section" id={id} style={{ scrollMarginTop: 12 }}>
      <div className="section__head">
        <h2 className="section__title"><Icon size={18} weight="bold" aria-hidden="true" />{title}</h2>
        <span className="section__count num">{count}</span>
      </div>
      {count ? <div className="queue">{children}</div> : <div className="empty">{empty}</div>}
    </section>
  );
}

/** Home: today's dispatch queue, follow-ups due, and money to collect, on the first screen. */
export default function Home() {
  const { t, lang, openCapture, bump, toast } = useApp();
  const { data } = useLoad(() => api.dashboard());
  const [busy, setBusy] = useState(null);
  const [editing, setEditing] = useState(null);
  const ref = useRef(null);

  useGSAP(() => {
    if (!data) return;
    const mm = gsap.matchMedia();
    mm.add('(prefers-reduced-motion: no-preference)', () => {
      gsap.from('.qitem', { opacity: 0, y: 14, duration: 0.4, stagger: 0.05, ease: 'power2.out', clearProps: 'all' });
    });
    return () => mm.revert();
  }, { scope: ref, dependencies: [Boolean(data)] });

  const act = (fn, msg) => async (item) => {
    setBusy(item.id);
    try { await fn(item); toast(msg); bump(); } catch (e) { toast(e.message, 'error'); } finally { setBusy(null); }
  };

  const today = new Intl.DateTimeFormat(localeOf(lang), { weekday: 'long', day: 'numeric', month: 'long' }).format(new Date());
  return (
    <main className="screen" ref={ref}>
      <header className="screen__head" style={{ justifyContent: 'space-between', alignItems: 'flex-start' }}>
        <div style={{ minWidth: 0 }}>
          <div className="screen__sub">{t('home.greeting')} · {today}</div>
          <h1 className="screen__title">{data?.merchant?.name || 'VaniLedger'}</h1>
        </div>
        <Link to="/activity" className="head-btn" aria-label={t('home.recent')}><ClockCounterClockwise size={20} aria-hidden="true" />{t('activity.button')}</Link>
      </header>

      <div className="khata">
        <div className="khata__label">{t('home.toCollect')}</div>
        <div className="khata__amount num"><small>₹</small>{data ? inr(data.totals.toCollect) : '—'}</div>
        <div className="khata__stats">
          {data?.totals.overdueAmount > 0 ? <span className="badge badge--red num">₹{inr(data.totals.overdueAmount)} {t('home.overdue')}</span> : <span>{t('home.noOverdue')}</span>}
        </div>
      </div>

      {data && (
        <div className="htiles">
          <a href="#dispatch" className="htile"><span className="htile__n num">{data.totals.dispatchCount}</span><span className="htile__l">{t('home.dispatchToday')}</span></a>
          <a href="#followups" className="htile"><span className="htile__n num">{data.totals.followupCount}</span><span className="htile__l">{t('home.followups')}</span></a>
          <Link to="/decisions" className={`htile ${data.totals.decisions ? 'htile--alert' : ''}`}><span className="htile__n num">{data.totals.decisions}</span><span className="htile__l">{t('home.toDecide')}</span></Link>
        </div>
      )}

      <button type="button" className="card" onClick={() => openCapture()} style={{ width: '100%', marginTop: 12, padding: '12px 14px', display: 'flex', gap: 12, alignItems: 'center', textAlign: 'left', border: '1px dashed var(--rule-strong)', background: 'transparent' }}>
        <span className="qitem__icon" style={{ background: 'var(--green)', color: 'var(--on-dark)' }} aria-hidden="true"><Microphone size={20} weight="fill" /></span>
        <span style={{ flex: 1, fontSize: 'var(--fs-sm)', color: 'var(--ink-2)' }}>{t('home.tapMic')}</span>
        <ArrowRight size={18} color="var(--ink-3)" aria-hidden="true" />
      </button>

      {data && (
        <>
          <Section id="dispatch" icon={Truck} title={t('home.dispatchToday')} count={data.dispatch.length} empty={t('home.emptyDispatch')}>
            {data.dispatch.map((o) => (
              <QueueItem key={o.id} kind="dispatch" item={o} busy={busy === o.id} onEdit={setEditing}
                onDone={act((i) => api.updateGroup(i.group_id, { status: 'dispatched' }), t('queue.dispatched'))} />
            ))}
          </Section>
          <Section id="followups" icon={PhoneCall} title={t('home.followups')} count={data.followups.length} empty={t('home.emptyFollowups')}>
            {data.followups.map((f) => (
              <QueueItem key={f.id} kind="followup" item={f} busy={busy === f.id}
                onDone={act((i) => api.updateFollowup(i.id, { status: 'done' }), t('queue.done'))} />
            ))}
          </Section>
          <Section icon={CurrencyInr} title={t('home.payments')} count={data.payments.length} empty={t('home.emptyPayments')}>
            {data.payments.map((p) => (
              <QueueItem key={p.id} kind="payment" item={p} busy={busy === p.id}
                onDone={act((i) => api.updatePayment(i.id, { status: 'collected' }), t('queue.collected'))} />
            ))}
          </Section>

          {data.laterPayments.length > 0 && (
            <section className="section">
              <h2 className="section__title" style={{ marginBottom: 8 }}>{t('home.later')}</h2>
              <div className="card">
                {data.laterPayments.map((p) => (
                  <Link key={p.id} to={`/customers/${p.customer_id}`} className="setting" style={{ textDecoration: 'none', color: 'inherit' }}>
                    <span className="setting__main"><span className="setting__title">{p.customer_name}</span><span className="setting__meta" style={{ display: 'block' }}>{t('queue.due', { date: dateLabel(p.due_date, lang, t) })}</span></span>
                    <span className="num" style={{ fontWeight: 700 }}>₹{inr(p.amount)}</span>
                  </Link>
                ))}
              </div>
            </section>
          )}

          {data.upcoming.length > 0 && (
            <section className="section">
              <h2 className="section__title" style={{ marginBottom: 8 }}>{t('home.upcoming')}</h2>
              <div className="card">
                {data.upcoming.map((o) => (
                  <Link key={o.id} to={`/customers/${o.customer_id}`} className="setting" style={{ textDecoration: 'none', color: 'inherit' }}>
                    <span className="setting__main"><span className="setting__title">{o.customer_name}</span><span className="setting__meta" style={{ display: 'block' }}>{o.items.map((l) => `${l.qty} ${l.unit} ${l.product_name}`).join(' · ')}</span></span>
                    <span className="badge badge--indigo">{dateLabel(o.delivery_date, lang, t)}</span>
                  </Link>
                ))}
              </div>
            </section>
          )}

        </>
      )}
      {editing && <OrderSheet order={editing} onClose={() => setEditing(null)} onSaved={bump} />}
    </main>
  );
}
