import { useEffect, useState } from 'react';
import { ShieldCheck, Lock, WhatsappLogo, DownloadSimple, AddressBook, CheckCircle } from '@phosphor-icons/react';
import { api } from '../api/client.js';
import { useApp } from '../context/AppContext.jsx';
import { LANGUAGES } from '../i18n/index.js';
import ContactPicker from '../components/ContactPicker.jsx';
import CatalogUpload from '../components/CatalogUpload.jsx';

const TOTAL = 4;

/** Language → privacy promise → contacts → (optional) catalog CSV. */
export default function Onboarding() {
  const { t, lang, updateSettings, bump } = useApp();
  const [step, setStep] = useState(1);
  const [picking, setPicking] = useState(false);
  const [added, setAdded] = useState(null);
  const [catalogCount, setCatalogCount] = useState(null);

  useEffect(() => { api.catalog().then((d) => setCatalogCount(d.total)).catch(() => {}); }, [step]);
  const finish = async () => { await updateSettings({ onboarded: true }); bump(); };

  return (
    <div className="onboard">
      <div className="progress" aria-hidden="true">{Array.from({ length: TOTAL }, (_, i) => <span key={i} data-on={i < step} />)}</div>
      <div className="onboard__step">{t('onboard.step', { n: step, total: TOTAL })}</div>

      {step === 1 && (
        <>
          <img src="/logo.svg" alt="" className="hero-mark" />
          <h1 className="onboard__title">{t('onboard.welcome')}</h1>
          <p className="onboard__body">{t('onboard.chooseLang')}</p>
          <div className="lang-grid" role="group" aria-label={t('onboard.chooseLang')}>
            {LANGUAGES.map((l) => (
              <button type="button" key={l.code} className="lang" aria-pressed={lang === l.code} onClick={() => updateSettings({ language: l.code })}>
                <strong lang={l.code}>{l.native}</strong><span>{l.english}</span>
              </button>
            ))}
          </div>
          <p className="screen__sub" style={{ marginTop: 12 }}>{t('onboard.langHint')}</p>
          <div className="onboard__foot"><button type="button" className="btn btn--primary btn--block" onClick={() => setStep(2)}>{t('onboard.continue')}</button></div>
        </>
      )}

      {step === 2 && (
        <>
          <h1 className="onboard__title">{t('onboard.privacyTitle')}</h1>
          <div className="promise">
            <ul>
              {[[ShieldCheck, 'onboard.privacy1'], [Lock, 'onboard.privacy2'], [WhatsappLogo, 'onboard.privacy3'], [DownloadSimple, 'onboard.privacy4']].map(([Icon, key]) => (
                <li key={key}><span className="promise__icon" aria-hidden="true"><Icon size={20} weight="bold" /></span><span>{t(key)}</span></li>
              ))}
            </ul>
          </div>
          <div className="onboard__foot"><button type="button" className="btn btn--primary btn--block" onClick={() => setStep(3)}>{t('onboard.agree')}</button></div>
        </>
      )}

      {step === 3 && (
        <>
          <h1 className="onboard__title">{t('onboard.contactsTitle')}</h1>
          <p className="onboard__body">{t('onboard.contactsBody')}</p>
          {added && (
            <p className="banner banner--ok" style={{ marginTop: 14 }}>
              <CheckCircle size={18} weight="fill" aria-hidden="true" />{t('contacts.result', { created: added.created.length, merged: added.merged.length })}
            </p>
          )}
          <div className="onboard__foot">
            <button type="button" className="btn btn--saffron btn--block" onClick={() => setPicking(true)}><AddressBook size={20} aria-hidden="true" />{t('onboard.pickContacts')}</button>
            <button type="button" className={`btn btn--block ${added ? 'btn--primary' : 'btn--ghost'}`} onClick={() => setStep(4)}>{added ? t('onboard.continue') : t('onboard.skip')}</button>
          </div>
          {picking && <ContactPicker onClose={() => setPicking(false)} onImported={(res) => setAdded(res)} />}
        </>
      )}

      {step === 4 && (
        <>
          <span className="badge badge--muted" style={{ justifySelf: 'start', marginTop: 6 }}>{t('onboard.optional')}</span>
          <h1 className="onboard__title">{t('onboard.catalogTitle')}</h1>
          <p className="onboard__body" style={{ marginBottom: 14 }}>{t('onboard.catalogBody')}</p>
          <CatalogUpload onImported={(res) => setCatalogCount(res.total)} />
          <div className="onboard__foot">
            <button type="button" className="btn btn--primary btn--block" onClick={finish}>{t('onboard.done')}</button>
            {catalogCount != null && <p className="screen__sub" style={{ textAlign: 'center' }}>{t('onboard.useDemo', { n: catalogCount })}</p>}
          </div>
        </>
      )}
    </div>
  );
}
