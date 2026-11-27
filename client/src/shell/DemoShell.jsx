import { useEffect, useState } from 'react';
import { SlidersHorizontal } from '@phosphor-icons/react';
import PhoneFrame from './PhoneFrame.jsx';
import DemoPanel from './DemoPanel.jsx';
import Sheet from '../components/Sheet.jsx';

function useWide(query = '(min-width: 900px)') {
  const [wide, setWide] = useState(() => window.matchMedia(query).matches);
  useEffect(() => {
    const mq = window.matchMedia(query);
    const on = () => setWide(mq.matches);
    mq.addEventListener('change', on);
    return () => mq.removeEventListener('change', on);
  }, [query]);
  return wide;
}

/**
 * Desktop: demo controls + the app inside a phone frame.
 * Phone: the app full-screen (installable PWA), demo controls behind a small button.
 */
export default function DemoShell({ children }) {
  const wide = useWide();
  const [demoOpen, setDemoOpen] = useState(false);
  if (wide) {
    return (
      <div className="stage">
        <DemoPanel />
        <div className="stage__phone"><PhoneFrame>{children}</PhoneFrame></div>
      </div>
    );
  }
  return (
    <div className="app-frame app-frame--full">
      {children}
      <button type="button" className="demo-fab" onClick={() => setDemoOpen(true)}><SlidersHorizontal size={16} aria-hidden="true" />Demo</button>
      {demoOpen && <Sheet title="Demo controls" onClose={() => setDemoOpen(false)}><DemoPanel /></Sheet>}
    </div>
  );
}
