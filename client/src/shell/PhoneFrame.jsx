import { useEffect, useLayoutEffect, useRef, useState } from 'react';

const PHONE_W = 414; // 390 screen + bezel
const PHONE_H = 868;

function Clock() {
  const [now, setNow] = useState(() => new Date());
  useEffect(() => { const id = setInterval(() => setNow(new Date()), 30000); return () => clearInterval(id); }, []);
  return <span>{now.toLocaleTimeString('en-IN', { hour: 'numeric', minute: '2-digit', hour12: false })}</span>;
}

/**
 * A realistic phone around the app on desktop (VaniLedger is a phone-first product).
 * It keeps true phone proportions and scales down to fit whatever space the window gives it.
 */
export default function PhoneFrame({ children }) {
  const box = useRef(null);
  const [scale, setScale] = useState(1);
  useLayoutEffect(() => {
    const el = box.current?.parentElement;
    if (!el) return undefined;
    const fit = () => {
      const { width, height } = el.getBoundingClientRect();
      setScale(Math.min(1, (height - 48) / PHONE_H, (width - 48) / PHONE_W));
    };
    fit();
    const ro = new ResizeObserver(fit);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);
  return (
    <div ref={box} style={{ width: PHONE_W * scale, height: PHONE_H * scale }}>
      <div className="phone" style={{ transform: `scale(${scale})`, transformOrigin: 'top left' }} aria-label="VaniLedger app on a phone">
        <div className="phone__screen">
          <div className="phone__island" aria-hidden="true" />
          <div className="app-frame">
            <div className="phone__status" aria-hidden="true"><Clock /><span>5G ▮▮▮ 82%</span></div>
            {children}
          </div>
        </div>
      </div>
    </div>
  );
}
