import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { api } from '../api/client.js';
import { translate } from '../i18n/index.js';

const AppContext = createContext(null);

export function AppProvider({ children }) {
  const [settings, setSettings] = useState(null);
  const [refreshKey, setRefreshKey] = useState(0);
  const [toastState, setToastState] = useState(null);
  const [capture, setCapture] = useState(null);       // { customerId, customerName, presetText }
  const [call, setCall] = useState(null);             // { phase, person, startedAt }
  const [stt, setStt] = useState({ state: 'unknown' });
  const [noisy, setNoisy] = useState(false);
  const [decisionCount, setDecisionCount] = useState(0);
  const toastTimer = useRef(0);

  const lang = settings?.language || 'en';
  const t = useCallback((key, vars) => translate(lang, key, vars), [lang]);

  const loadSettings = useCallback(async () => {
    try {
      const { settings: s } = await api.settings();
      setSettings(s);
    } catch {
      setSettings((prev) => prev || { language: 'en', onboarded: true, merchantName: 'VaniLedger' });
    }
  }, []);

  useEffect(() => { loadSettings(); }, [loadSettings]);
  useEffect(() => { document.documentElement.lang = lang; }, [lang]);

  // Poll the self-hosted Whisper status: fast while it is loading, slow once ready.
  useEffect(() => {
    let timer;
    let alive = true;
    const check = async () => {
      try {
        const { stt: s } = await api.voiceStatus();
        if (alive) setStt(s);
        // Keep polling quickly until the accurate Hinglish model (Apex) has finished downloading too.
        const settling = s.state !== 'ready' || (s.provider === 'whisper' && s.engines?.apex !== 'ready');
        timer = setTimeout(check, settling ? 6000 : 30000);
      } catch {
        if (alive) setStt({ state: 'offline' });
        timer = setTimeout(check, 10000);
      }
    };
    check();
    return () => { alive = false; clearTimeout(timer); };
  }, []);

  // Pending decisions badge: refresh on every data change and every 15 s (WhatsApp can arrive any time).
  useEffect(() => {
    let alive = true;
    const load = () => api.decisionCount().then((d) => alive && setDecisionCount(d.count)).catch(() => {});
    load();
    const id = setInterval(load, 15000);
    return () => { alive = false; clearInterval(id); };
  }, [refreshKey]);

  const updateSettings = useCallback(async (patch) => {
    setSettings((s) => ({ ...s, ...patch }));
    const { settings: s } = await api.updateSettings(patch);
    setSettings(s);
  }, []);

  const toast = useCallback((message, tone = 'ok') => {
    clearTimeout(toastTimer.current);
    setToastState({ message, tone, id: Date.now() });
    toastTimer.current = setTimeout(() => setToastState(null), 3800);
  }, []);

  const bump = useCallback(() => setRefreshKey((k) => k + 1), []);
  const openCapture = useCallback((opts = {}) => { setCall(null); setCapture({ ...opts, id: Date.now() }); }, []);
  const closeCapture = useCallback(() => setCapture(null), []);
  const ringPhone = useCallback((person) => { setCapture(null); setCall({ phase: 'ringing', person, startedAt: null }); }, []);

  const value = useMemo(() => ({
    settings, lang, t, loadSettings, updateSettings, refreshKey, bump, toast, toastState,
    capture, openCapture, closeCapture, call, setCall, ringPhone, stt, setStt, noisy, setNoisy, decisionCount,
  }), [settings, lang, t, loadSettings, updateSettings, refreshKey, bump, toast, toastState, capture, openCapture, closeCapture, call, ringPhone, stt, noisy, decisionCount]);

  return <AppContext.Provider value={value}>{children}</AppContext.Provider>;
}

export const useApp = () => useContext(AppContext);

/** Fetch helper that re-runs when the global refresh key changes. */
export function useLoad(loader, deps = []) {
  const { refreshKey } = useApp();
  const [state, setState] = useState({ data: null, error: null, loading: true });
  const reload = useCallback(async () => {
    try {
      const data = await loader();
      setState({ data, error: null, loading: false });
    } catch (error) {
      setState((s) => ({ ...s, error, loading: false }));
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, deps);
  useEffect(() => { reload(); }, [reload, refreshKey]);
  return { ...state, reload };
}
