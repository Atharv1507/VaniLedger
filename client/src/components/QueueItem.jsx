import { Link } from 'react-router-dom';
import { Truck, CurrencyInr, PhoneCall, Phone, WhatsappLogo, Check, Notebook, PencilSimple } from '@phosphor-icons/react';
import { useApp } from '../context/AppContext.jsx';
import { inr, dateLabel, waLink, telLink } from '../utils/format.js';

const ICONS = {
  dispatch: { Icon: Truck, bg: 'var(--indigo-soft)', fg: 'var(--indigo)' },
  payment: { Icon: CurrencyInr, bg: 'var(--saffron-soft)', fg: 'var(--saffron-ink)' },
  followup: { Icon: PhoneCall, bg: 'var(--green-soft)', fg: 'var(--green)' },
  quote: { Icon: Notebook, bg: 'var(--green-soft)', fg: 'var(--green)' },
};

/** One row in a home-screen queue, with the one-tap actions a merchant needs. */
export default function QueueItem({ kind, item, onDone, onEdit, busy }) {
  const { t, lang, settings } = useApp();
  const style = ICONS[kind === 'followup' && item.kind === 'quote' ? 'quote' : kind];
  const merchant = settings?.merchantName || '';
  const firstName = item.customer_name?.split(' ')[0];

  let title;
  let meta;
  let status = null;
  let remindText = null;
  if (kind === 'dispatch') {
    title = item.customer_name;
    meta = null;
    status = item.unscheduled ? <span className="badge badge--muted">{t('queue.noDate')}</span>
      : item.overdue ? <span className="badge badge--red">{t('queue.late', { n: item.daysLate })}</span>
        : <span className="badge badge--saffron">{t('queue.dueToday')}</span>;
  } else if (kind === 'payment') {
    title = item.customer_name;
    meta = item.note || (item.due_date ? t('queue.due', { date: dateLabel(item.due_date, lang, t) }) : '');
    status = item.overdue ? <span className="badge badge--red">{t('queue.late', { n: item.daysLate })}</span>
      : item.dueToday ? <span className="badge badge--saffron">{t('queue.dueToday')}</span>
        : item.dueSoon ? <span className="badge badge--muted">{t('queue.due', { date: dateLabel(item.due_date, lang, t) })}</span> : null;
    const due = item.due_date ? t('remind.due', { date: dateLabel(item.due_date, lang, t) }) : '';
    remindText = t('remind.payment', { name: firstName, amount: inr(item.amount), due, merchant });
  } else {
    title = item.action;
    meta = item.customer_name;
    status = item.overdue ? <span className="badge badge--red">{t('home.overdue')}</span> : <span className="badge badge--saffron">{t('queue.dueToday')}</span>;
    remindText = item.message || t('remind.followup', { name: firstName, action: item.action, merchant });
  }
  const tone = item.overdue ? 'qitem--overdue' : (item.dueToday || (kind !== 'payment' && !item.unscheduled)) ? 'qitem--today' : '';
  const doneLabel = kind === 'dispatch' ? t('queue.dispatched') : kind === 'payment' ? t('queue.collected') : t('queue.done');

  return (
    <article className={`card qitem ${tone}`}>
      <Link to={`/customers/${item.customer_id}`} className="qitem__top qitem__link" aria-label={`${title}, ${item.customer_name}: ${t('queue.openProfile')}`}>
        <span className="qitem__icon" style={{ background: style.bg, color: style.fg }} aria-hidden="true"><style.Icon size={20} weight="bold" /></span>
        <div className="qitem__main">
          <div className="qitem__title">{title}</div>
          {meta && <div className="qitem__meta">{meta}</div>}
          {kind === 'followup' && item.message && <pre className="qitem__reply">{item.message}</pre>}
          {kind === 'dispatch' && (
            <ul className="qitem__lines">
              {item.items.map((l) => <li key={l.id}><strong className="num">{l.qty} {l.unit}</strong> {l.product_name}</li>)}
            </ul>
          )}
          {status && <div style={{ marginTop: 4 }}>{status}</div>}
        </div>
        {kind === 'payment' && <div className="qitem__amount num"><small style={{ fontSize: '0.7em' }}>₹</small>{inr(item.amount)}</div>}
      </Link>
      <div className="qitem__actions">
        <button type="button" className="btn btn--primary btn--sm qitem__done" onClick={() => onDone(item)} disabled={busy}>
          <Check size={16} weight="bold" aria-hidden="true" />{doneLabel}
        </button>
        {onEdit && (
          <button type="button" className="qbtn" onClick={() => onEdit(item)} aria-label={`${t('order.edit')}: ${title}`} title={t('order.edit')}>
            <PencilSimple size={20} aria-hidden="true" /><span>{t('order.editShort')}</span>
          </button>
        )}
        <a className="qbtn" href={telLink(item.phone_key)} aria-label={`${t('queue.call')} ${item.customer_name}`} title={t('queue.call')}>
          <Phone size={20} aria-hidden="true" /><span>{t('queue.call')}</span>
        </a>
        {remindText && (
          <a className="qbtn qbtn--wa" href={waLink(item.phone_key, remindText)} target="_blank" rel="noreferrer" title={kind === 'followup' && item.kind === 'quote' ? t('queue.sendRate') : t('queue.remind')}>
            <WhatsappLogo size={20} aria-hidden="true" /><span>{kind === 'followup' && item.kind === 'quote' ? t('queue.sendRate') : t('queue.remind')}</span>
          </a>
        )}
      </div>
    </article>
  );
}
