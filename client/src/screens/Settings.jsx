import { Link } from 'react-router-dom';
import { Package, CaretRight, Translate, Waveform, DownloadSimple, ArrowCounterClockwise, Storefront, ShieldCheck, ArrowClockwise, Play } from '@phosphor-icons/react';
import { api } from '../api/client.js';
import { useApp } from '../context/AppContext.jsx';
import { LANGUAGES } from '../i18n/index.js';

export default function Settings() {
  const { t, lang, settings, updateSettings, stt, setStt, toast, bump, loadSettings } = useApp();
  const sttLabel = { ready: t('settings.ready'), loading: t('settings.loading'), offline: t('settings.offline'), unknown: t('settings.unknown') }[stt.state];
  const sttBadge = { ready: 'badge--green', loading: 'badge--saffron', offline: 'badge--red', unknown: 'badge--muted' }[stt.state];

  const reset = async () => {
    if (!window.confirm(t('settings.resetConfirm'))) return;
    await api.resetDemo(true);
    toast(t('settings.reset'));
    bump();
  };
  const reonboard = async () => { await updateSettings({ onboarded: false }); await loadSettings(); };
  const recheck = async () => { const { stt: s } = await api.voiceStatus(true); setStt(s); };

  return (
    <main className="screen">
      <header className="screen__head"><h1 className="screen__title">{t('settings.title')}</h1></header>

      <section className="section" style={{ marginTop: 4 }}>
        <h2 className="section__title" style={{ marginBottom: 8 }}><Translate size={18} aria-hidden="true" />{t('settings.language')}</h2>
        <div className="lang-grid" style={{ marginTop: 0 }}>
          {LANGUAGES.map((l) => (
            <button type="button" key={l.code} className="lang" aria-pressed={lang === l.code} onClick={() => updateSettings({ language: l.code })}>
              <strong lang={l.code}>{l.native}</strong><span>{l.english}</span>
            </button>
          ))}
        </div>
      </section>

      <section className="section">
        <div className="card">
          <div className="setting">
            <Storefront size={22} aria-hidden="true" />
            <span className="setting__main"><span className="setting__title">{t('settings.merchant')}</span><span className="setting__meta" style={{ display: 'block' }}>{settings?.merchantName}</span></span>
          </div>
          <Link to="/catalog" className="setting" style={{ textDecoration: 'none', color: 'inherit' }}>
            <Package size={22} aria-hidden="true" />
            <span className="setting__main"><span className="setting__title">{t('nav.catalog')}</span><span className="setting__meta" style={{ display: 'block' }}>{t('settings.catalogMeta')}</span></span>
            <CaretRight size={18} aria-hidden="true" />
          </Link>
          <div className="setting">
            <Waveform size={22} aria-hidden="true" />
            <span className="setting__main"><span className="setting__title">{t('settings.speech')}</span><span className="setting__meta" style={{ display: 'block' }}>{stt.provider === 'sarvam' ? `Sarvam · ${stt.model}` : `Self-hosted · ${stt.model || 'whisper'}`}</span></span>
            <span className={`badge ${sttBadge}`}>{sttLabel}</span>
            <button type="button" className="icon-btn" onClick={recheck} aria-label="Re-check speech engine"><ArrowClockwise size={18} /></button>
          </div>
        </div>
      </section>

      <section className="section">
        <h2 className="section__title" style={{ marginBottom: 8 }}><ShieldCheck size={18} aria-hidden="true" />{t('settings.privacy')}</h2>
        <p className="banner banner--ok" style={{ marginBottom: 10 }}>{t('settings.noAi')}</p>
        <div className="card">
          <a className="setting" href="/api/settings/export" download style={{ textDecoration: 'none', color: 'inherit' }}>
            <DownloadSimple size={22} aria-hidden="true" />
            <span className="setting__main"><span className="setting__title">{t('settings.export')}</span><span className="setting__meta" style={{ display: 'block' }}>{t('settings.exportMeta')}</span></span>
          </a>
          <button type="button" className="setting" onClick={reonboard} style={{ width: '100%', border: 0, background: 'none', textAlign: 'left' }}>
            <Play size={22} aria-hidden="true" /><span className="setting__main"><span className="setting__title">{t('settings.onboarding')}</span></span>
          </button>
          <button type="button" className="setting" onClick={reset} style={{ width: '100%', border: 0, borderTop: '1px solid var(--rule)', background: 'none', textAlign: 'left', color: 'var(--red)' }}>
            <ArrowCounterClockwise size={22} aria-hidden="true" /><span className="setting__main"><span className="setting__title">{t('settings.reset')}</span></span>
          </button>
        </div>
      </section>
      <p className="screen__sub" style={{ textAlign: 'center', marginTop: 24 }}>VaniLedger · prototype · {t('app.tagline')}</p>
    </main>
  );
}
