import { useEffect, useState } from 'react';
import { Phone, PhoneDisconnect, Microphone, UserPlus } from '@phosphor-icons/react';
import Sheet from './Sheet.jsx';
import { api } from '../api/client.js';
import { useApp } from '../context/AppContext.jsx';
import { initials } from '../utils/format.js';

/**
 * Web stand-in for Android's call-log trigger: ringing → on call → ended → "record a
 * 5-second note?" prompt. On a real phone this fires from the call log, not a button.
 */
export default function CallOverlay() {
  const { t, call, setCall, openCapture, toast, bump } = useApp();
  const [secs, setSecs] = useState(0);

  useEffect(() => {
    if (call?.phase !== 'active') return undefined;
    setSecs(0);
    const id = setInterval(() => setSecs((s) => s + 1), 1000);
    return () => clearInterval(id);
  }, [call?.phase]);

  if (!call) return null;
  const { person } = call;

  const end = async () => {
    const duration = Math.max(secs, 45);
    if (person.customerId) await api.logCall(person.customerId, duration).catch(() => {});
    bump();
    setCall({ ...call, phase: 'ended', duration });
  };

  const record = async () => {
    let customerId = person.customerId;
    let customerName = person.name;
    if (!customerId) {
      try {
        const { customer } = await api.createCustomer({ name: person.name, phone: person.phone, business: person.business });
        customerId = customer.id;
        customerName = customer.name;
        await api.logCall(customerId, call.duration || 60);
        bump();
      } catch (e) {
        toast(e.message, 'error');
        return;
      }
    }
    openCapture({ customerId, customerName });
  };

  if (call.phase === 'ended') {
    return (
      <Sheet title={t('call.postTitle', { name: person.name })} onClose={() => setCall(null)}
        footer={(
          <>
            <button type="button" className="btn btn--ghost" onClick={() => setCall(null)}>{t('call.later')}</button>
            <button type="button" className="btn btn--primary" style={{ flex: 1 }} onClick={record}>
              {person.customerId ? <Microphone size={18} weight="fill" aria-hidden="true" /> : <UserPlus size={18} aria-hidden="true" />}
              {person.customerId ? t('call.record') : t('call.addCustomer')}
            </button>
          </>
        )}>
        <p>{t('call.postBody')}</p>
        {!person.customerId && <p className="banner banner--warn" style={{ marginTop: 10 }}>{t('call.notCustomer')}</p>}
      </Sheet>
    );
  }

  return (
    <div className="call" role="dialog" aria-modal="true" aria-label={t('call.incoming')}>
      <div style={{ opacity: 0.75 }}>{call.phase === 'ringing' ? t('call.incoming') : `${t('call.onCall')} · ${Math.floor(secs / 60)}:${String(secs % 60).padStart(2, '0')}`}</div>
      <div className="call__avatar" aria-hidden="true">{initials(person.name)}</div>
      <div className="call__name">{person.name}</div>
      <div className="call__sub num">{person.phone}</div>
      <div className="call__actions">
        {call.phase === 'ringing' ? (
          <>
            <div><button type="button" className="call__btn call__btn--decline" onClick={() => setCall(null)} aria-label={t('call.decline')}><PhoneDisconnect size={32} weight="fill" /></button><div className="call__label">{t('call.decline')}</div></div>
            <div><button type="button" className="call__btn call__btn--accept" onClick={() => setCall({ ...call, phase: 'active' })} aria-label={t('call.accept')}><Phone size={32} weight="fill" /></button><div className="call__label">{t('call.accept')}</div></div>
          </>
        ) : (
          <div><button type="button" className="call__btn call__btn--decline" onClick={end} aria-label={t('call.end')}><PhoneDisconnect size={32} weight="fill" /></button><div className="call__label">{t('call.end')}</div></div>
        )}
      </div>
    </div>
  );
}
