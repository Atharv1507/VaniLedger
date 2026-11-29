import { useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { PhoneIncoming, WhatsappLogo, Microphone, ArrowCounterClockwise, CheckCircle, Prohibit, Hourglass, ArrowRight, Waveform } from '@phosphor-icons/react';
import { api } from '../api/client.js';
import { useApp } from '../context/AppContext.jsx';
import { SAMPLES } from '../utils/samples.js';
import { LANGUAGES } from '../i18n/index.js';

const VOICE_TRIES = [
  { title: 'Order linked to WhatsApp', hint: 'Ramesh asked for this rate on WhatsApp this morning; the app offers to link them.', text: SAMPLES.en[0] },
  { title: 'One order, three items', hint: 'Tractor, brushes and river sand (not in your catalog yet).', text: SAMPLES.en[1] },
  { title: 'Unclear item', hint: 'You stock three enamels, so the app asks which one instead of guessing.', text: SAMPLES.en[2] },
  { title: 'Money to collect', hint: '₹12,500 pending plus a call-back reminder for tomorrow.', text: SAMPLES.en[3] },
];

const WA_TRIES = [
  { title: 'Order list (3 items)', hint: 'A numbered list; one item is new to your catalog.', to: 'Murugan Constructions', text: 'Bhai ye maal bhej do kal:\n1. Apex 4 bucket\n2. putty 10 bori\n3. river sand 20 bag' },
  { title: 'Change a quantity', hint: '“30 ki jagah 25”: matched to his open cement order.', to: 'Khan Contractors', text: '30 bag ki jagah 25 bag cement, 50 kg wala' },
  { title: 'Cancel an order', hint: 'Finds the Apex order and asks before cancelling.', to: 'Patel Paint House', text: 'Apex wala order cancel kar do' },
  { title: 'Ask for a rate', hint: 'Becomes a “send rate” follow-up with the price ready.', to: 'Patel Paint House', text: 'Apex ka rate kya hai? 6 bucket chahiye' },
  { title: 'A clear new order', hint: 'Nothing unclear, so it goes straight into the dispatch list.', to: 'Gowda Interiors', text: '2 bucket tractor emulsion bhej do Monday tak' },
  { title: 'Unknown number', hint: 'Not one of your customers: ignored and never stored.', to: null, text: 'Hi, aapke paas cement milega?' },
];

function Outcome({ result, onOpen }) {
  if (!result) return null;
  const Icon = result.tone === 'ok' ? CheckCircle : result.tone === 'wait' ? Hourglass : Prohibit;
  return (
    <div className={`outcome outcome--${result.tone}`} role="status">
      <Icon size={22} weight="fill" aria-hidden="true" style={{ flex: 'none', marginTop: 1 }} />
      <div style={{ flex: 1 }}>
        <strong>{result.title}</strong>
        {result.detail && <div style={{ color: 'var(--ink-2)', marginTop: 2 }}>{result.detail}</div>}
      </div>
      {result.link && (
        <button type="button" className="btn btn--ghost btn--sm" style={{ flex: 'none', background: 'var(--card-raised)' }} onClick={() => onOpen(result.link)}>
          {result.linkLabel}<ArrowRight size={14} aria-hidden="true" />
        </button>
      )}
    </div>
  );
}

/**
 * Judges' guide (desktop only). Each scenario stands in for something that would happen on the
 * merchant's phone by itself: a voice note, a phone call ending, a WhatsApp message arriving.
 */
export default function DemoPanel() {
  const { lang, ringPhone, openCapture, noisy, setNoisy, stt, toast, bump, refreshKey, updateSettings } = useApp();
  const navigate = useNavigate();
  const [customers, setCustomers] = useState([]);
  const [contacts, setContacts] = useState([]);
  const [caller, setCaller] = useState('');
  const [waResult, setWaResult] = useState(null);
  const [customTo, setCustomTo] = useState('');
  const [customText, setCustomText] = useState('');

  useEffect(() => {
    api.customers().then((d) => setCustomers(d.customers)).catch(() => {});
    api.contacts().then((d) => setContacts(d.contacts)).catch(() => {});
  }, [refreshKey]);

  const callers = useMemo(() => [
    ...customers.map((c) => ({ key: `c${c.id}`, label: c.name, person: { customerId: c.id, name: c.name, phone: c.display_phone } })),
    ...contacts.filter((c) => !c.already_customer).map((c) => ({ key: `k${c.id}`, label: `${c.name} (not a customer yet)`, person: { customerId: null, name: c.name, phone: c.phone, business: c.business } })),
  ], [customers, contacts]);

  const open = (link) => { navigate(link); };

  const send = async (toName, text) => {
    const target = toName ? customers.find((c) => c.name === toName) : null;
    const phone = target ? `91${target.phone_key}` : '919000011111';
    const name = target?.name || 'Unknown number';
    try {
      const { results } = await api.whatsapp({
        object: 'whatsapp_business_account',
        entry: [{ changes: [{ value: { contacts: [{ profile: { name }, wa_id: phone }], messages: [{ from: phone, id: `wamid.${Date.now()}`, timestamp: String(Math.floor(Date.now() / 1000)), type: 'text', text: { body: text } }] } }] }],
      });
      const r = results[0];
      let res;
      if (r.status === 'ignored') res = { tone: 'no', title: 'Ignored: not one of your customers', detail: 'The message was not read or stored.' };
      else if (r.status === 'needs-decision') res = { tone: 'wait', title: `${r.customer.name}: waiting for your OK in Decisions`, detail: r.summary, link: '/decisions', linkLabel: 'Open Decisions' };
      else if (r.followupId) res = { tone: 'ok', title: `${r.customer.name}: “send rate” follow-up added`, detail: r.summary, link: '/', linkLabel: 'See on Home' };
      else if (r.orderId) res = { tone: 'ok', title: `${r.customer.name}: order created`, detail: 'It is in today’s dispatch list / the customer’s profile.', link: `/customers/${r.customer.id}`, linkLabel: 'Open profile' };
      else res = { tone: 'ok', title: `${r.customer.name}: saved on their WhatsApp timeline`, link: `/customers/${r.customer.id}`, linkLabel: 'Open profile' };
      setWaResult(res);
      bump();
    } catch (e) {
      toast(e.message, 'error');
    }
  };

  const sttReady = stt.state === 'ready';
  const engine = stt.provider === 'sarvam' ? 'Sarvam speech-to-text' : 'Self-hosted speech engine';
  const apexPending = sttReady && stt.provider === 'whisper' && stt.engines?.apex !== 'ready';

  return (
    <aside className="demo" aria-label="Demo guide">
      <div className="demo__inner">
        <div className="demo__brand"><img src="/logo.svg" alt="" /><h1>VaniLedger</h1></div>
        <p className="demo__lede">A voice-first order book for Indian merchants. Speak for five seconds after a call, and the order, the WhatsApp chat and the payment follow-up all line up by themselves.</p>

        <div className="demo__how">
          <div><strong>Right side: the app</strong>Exactly what the merchant sees on their phone. Tap around freely.</div>
          <div><strong>Left side: the outside world</strong>Things that would happen on their phone by themselves, like a call ending or a WhatsApp arriving.</div>
        </div>

        <div className="demo__status">
          <span style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
            <Waveform size={20} aria-hidden="true" />
            <span className={`badge ${sttReady ? 'badge--green' : stt.state === 'loading' ? 'badge--saffron' : 'badge--red'}`} style={{ fontSize: 13 }}>
              {engine}: {sttReady ? 'ready' : stt.state === 'loading' ? 'loading…' : 'not running'}
            </span>
          </span>
          {apexPending && (
            <span style={{ flexBasis: '100%', color: 'var(--ink-2)', fontSize: '0.95rem', lineHeight: 1.5 }}>
              The accurate Hindi/English model (834 MB) is still downloading on first start. Voice works now with the quick model; accuracy improves automatically once it is ready.
            </span>
          )}
          <label style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
            App language
            <select className="select" style={{ minHeight: 38, padding: '4px 10px', width: 'auto' }} value={lang} onChange={(e) => updateSettings({ language: e.target.value })}>
              {LANGUAGES.map((l) => <option key={l.code} value={l.code}>{l.english}</option>)}
            </select>
          </label>
        </div>

        <section className="scenario">
          <div className="scenario__top">
            <span className="scenario__num">1</span>
            <div>
              <h2><Microphone size={22} aria-hidden="true" style={{ verticalAlign: '-3px', marginRight: 6 }} />Speak a voice note</h2>
              <p className="scenario__what">Tap the big green mic in the phone and talk, or pick an example below. The app shows a card to check, and nothing is saved until you tap Confirm.</p>
            </div>
          </div>
          <div className="scenario__body">
            <div className="try-grid">
              {VOICE_TRIES.map((v) => (
                <button type="button" key={v.title} className="try" onClick={() => openCapture({ presetText: v.text })}>
                  <strong>{v.title}</strong><span>{v.hint}</span>
                </button>
              ))}
            </div>
            <label style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 12, fontSize: '1rem' }}>
              <span><strong>Noisy market</strong>: the app refuses to guess numbers and asks again</span>
              <button type="button" role="switch" className="switch" aria-checked={noisy} aria-label="Simulate noisy audio" onClick={() => setNoisy(!noisy)} />
            </label>
            <details>
              <summary>Why this matters</summary>
              <p>Merchants take 20–40 calls a day and won’t type into a form after each one. Speech is turned into text on our own server (or by Sarvam if a key is added), and plain code, not an AI chatbot, pulls out the customer, items, quantities, date and amount.</p>
            </details>
          </div>
        </section>

        <section className="scenario">
          <div className="scenario__top">
            <span className="scenario__num">2</span>
            <div>
              <h2><PhoneIncoming size={22} aria-hidden="true" style={{ verticalAlign: '-3px', marginRight: 6 }} />A customer calls</h2>
              <p className="scenario__what">On a real phone, VaniLedger notices when a call ends (it never records calls) and asks for a 5-second note, already tagged to that customer.</p>
            </div>
          </div>
          <div className="scenario__body">
            <div className="demo__row">
              <select className="select" style={{ flex: 1, minHeight: 46 }} value={caller} onChange={(e) => setCaller(e.target.value)} aria-label="Who is calling">
                {callers.map((c) => <option key={c.key} value={c.key}>{c.label}</option>)}
              </select>
              <button type="button" className="btn btn--primary" onClick={() => { const pick = callers.find((c) => c.key === caller) || callers[0]; if (pick) ringPhone(pick.person); }}>Ring the phone</button>
            </div>
            <p style={{ fontSize: '0.95rem', color: 'var(--ink-3)' }}>Accept, then end the call: the “record a note?” prompt appears.</p>
          </div>
        </section>

        <section className="scenario">
          <div className="scenario__top">
            <span className="scenario__num">3</span>
            <div>
              <h2><WhatsappLogo size={22} aria-hidden="true" style={{ verticalAlign: '-3px', marginRight: 6 }} />A WhatsApp message arrives</h2>
              <p className="scenario__what">Pick a message a customer might send. Clear orders go straight in; anything unclear, and every change or cancellation, waits in <strong>Decisions</strong> for your OK.</p>
            </div>
          </div>
          <div className="scenario__body">
            <div className="try-grid">
              {WA_TRIES.map((w) => (
                <button type="button" key={w.title} className="try" onClick={() => send(w.to, w.text)}>
                  <strong>{w.title}</strong><span>{w.to || '+91 90000 11111'} · {w.hint}</span>
                </button>
              ))}
            </div>
            <Outcome result={waResult} onOpen={open} />
            <details>
              <summary>Write your own message</summary>
              <div style={{ display: 'grid', gap: 8, marginTop: 8 }}>
                <select className="select" value={customTo} onChange={(e) => setCustomTo(e.target.value)} aria-label="From">
                  <option value="">From…</option>
                  {customers.map((c) => <option key={c.id} value={c.name}>{c.name}</option>)}
                  <option value="__unknown">Unknown number</option>
                </select>
                <textarea className="textarea" value={customText} onChange={(e) => setCustomText(e.target.value)} placeholder="e.g. 5 bucket tractor aur 10 bori putty kal tak" aria-label="Message" />
                <button type="button" className="btn btn--wa" disabled={!customText.trim() || !customTo} onClick={() => send(customTo === '__unknown' ? null : customTo, customText.trim())}>
                  <WhatsappLogo size={18} aria-hidden="true" />Deliver message
                </button>
              </div>
            </details>
            <details>
              <summary>How this works in production</summary>
              <p>Meta’s WhatsApp Business Cloud API posts each incoming message to VaniLedger’s webhook; these buttons send that same payload. Only numbers saved as customers are read.</p>
            </details>
          </div>
        </section>

        <div className="demo__row" style={{ justifyContent: 'space-between', marginTop: 8 }}>
          <button type="button" className="btn btn--ghost btn--sm" onClick={async () => { await api.resetDemo(true); setWaResult(null); bump(); toast('Demo data reset'); navigate('/'); }}>
            <ArrowCounterClockwise size={16} aria-hidden="true" />Reset demo data
          </button>
          <button type="button" className="btn btn--ghost btn--sm" onClick={() => updateSettings({ onboarded: false })}>Replay onboarding</button>
        </div>
      </div>
    </aside>
  );
}
