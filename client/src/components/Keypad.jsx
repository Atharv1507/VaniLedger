import { useState } from 'react';
import { Backspace } from '@phosphor-icons/react';
import Sheet from './Sheet.jsx';
import { useApp } from '../context/AppContext.jsx';
import { inr } from '../utils/format.js';

/** Manual number entry: the fallback whenever audio is too noisy to trust a number. */
export default function Keypad({ field, initial, onDone, onClose, money }) {
  const { t } = useApp();
  const [value, setValue] = useState(initial != null ? String(initial) : '');
  const press = (k) => setValue((v) => (k === 'del' ? v.slice(0, -1) : (v + k).replace(/^0+(?=\d)/, '').slice(0, 9)));
  const keys = ['1', '2', '3', '4', '5', '6', '7', '8', '9', '00', '0', 'del'];
  return (
    <Sheet title={t('keypad.title', { field })} onClose={onClose}
      footer={<button type="button" className="btn btn--primary btn--block" disabled={!value} onClick={() => onDone(Number(value))}>{t('keypad.done')}</button>}>
      <div className="keypad__display num" aria-live="polite">{money && value ? '₹' : ''}{value ? (money ? inr(Number(value)) : value) : '–'}</div>
      <div className="keypad__grid">
        {keys.map((k) => (
          <button type="button" key={k} className="keypad__key" onClick={() => press(k)} aria-label={k === 'del' ? 'Delete' : k}>
            {k === 'del' ? <Backspace size={24} aria-hidden="true" /> : k}
          </button>
        ))}
      </div>
    </Sheet>
  );
}
