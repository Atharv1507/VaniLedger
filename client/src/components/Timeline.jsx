import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { PhoneCall, Microphone, Package, ArrowsClockwise, CurrencyInr, Bell, ChatCircleText, Tag, ArrowsMerge, Hourglass, PlusCircle, Truck } from '@phosphor-icons/react';
import { useApp } from '../context/AppContext.jsx';
import { dateLabel } from '../utils/format.js';
import { localeOf } from '../i18n/index.js';

const KIND = {
  call: { Icon: PhoneCall, tone: 'indigo' },
  voice_note: { Icon: Microphone, tone: 'indigo' },
  order: { Icon: Package, tone: 'green' },
  revision: { Icon: ArrowsClockwise, tone: 'saffron' },
  payment: { Icon: CurrencyInr, tone: 'saffron' },
  followup: { Icon: Bell, tone: 'green' },
  message: { Icon: ChatCircleText, tone: 'wa' },
  quote: { Icon: Tag, tone: 'wa' },
  merge: { Icon: ArrowsMerge, tone: 'wa' },
  decision: { Icon: Hourglass, tone: 'saffron' },
  catalog: { Icon: PlusCircle, tone: 'green' },
};
const localDay = (ts) => { const d = new Date(ts); return new Date(d.getTime() - d.getTimezoneOffset() * 60000).toISOString().slice(0, 10); };

/** One readable activity feed: day headers, an icon per event, the time on the right, and filters. */
export default function Timeline({ events, showCustomer = false }) {
  const { t, lang } = useApp();
  const [filter, setFilter] = useState('all');
  const shown = events.filter((e) => filter === 'all' || e.lane === filter);
  const days = useMemo(() => {
    const map = new Map();
    for (const e of shown) {
      const k = localDay(e.ts);
      if (!map.has(k)) map.set(k, []);
      map.get(k).push(e);
    }
    return [...map.entries()];
  }, [shown]);
  const time = (ts) => new Intl.DateTimeFormat(localeOf(lang), { hour: 'numeric', minute: '2-digit' }).format(new Date(ts));

  return (
    <div>
      <div className="seg seg--3" role="radiogroup" aria-label={t('profile.timeline')} style={{ marginBottom: 14 }}>
        {[['all', t('profile.all')], ['call', t('profile.calls')], ['whatsapp', t('profile.whatsapp')]].map(([k, label]) => (
          <button type="button" key={k} role="radio" aria-checked={filter === k} className="seg__btn" onClick={() => setFilter(k)}>{label}</button>
        ))}
      </div>
      {!days.length && <div className="empty">{t('profile.noEvents')}</div>}
      {days.map(([day, list]) => (
        <section key={day} className="tday">
          <h3 className="tday__label">{dateLabel(day, lang, t)}</h3>
          <ol className="tlist">
            {list.map((e) => {
              const k = KIND[e.kind] || (e.lane === 'whatsapp' ? KIND.message : KIND.call);
              const isDispatch = e.kind === 'order' && /^Dispatched/.test(e.summary);
              const Icon = isDispatch ? Truck : k.Icon;
              const [who, ...rest] = e.kind === 'message' || e.kind === 'quote' ? e.summary.split(': ') : [null];
              return (
                <li key={e.id} className="titem">
                  <span className={`titem__icon titem__icon--${k.tone}`} aria-hidden="true"><Icon size={18} weight="bold" /></span>
                  <div className="titem__body">
                    {showCustomer && <Link to={`/customers/${e.customer_id}`} className="titem__customer">{e.customer_name}</Link>}
                    {who && rest.length ? (
                      <>
                        <span className="titem__who">{who === 'You' ? t('profile.you') : who} · WhatsApp</span>
                        <p className={`titem__msg ${who === 'You' ? 'titem__msg--out' : ''}`}>{rest.join(': ')}</p>
                      </>
                    ) : <p className="titem__text">{e.summary}</p>}
                  </div>
                  <time className="titem__time" dateTime={e.ts}>{time(e.ts)}</time>
                </li>
              );
            })}
          </ol>
        </section>
      ))}
    </div>
  );
}
