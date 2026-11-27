import { CheckCircle, WarningCircle } from '@phosphor-icons/react';
import { useApp } from '../context/AppContext.jsx';

export default function Toast() {
  const { toastState } = useApp();
  return (
    <div aria-live="polite" role="status">
      {toastState && (
        <div className="toast" key={toastState.id}>
          {toastState.tone === 'error' ? <WarningCircle size={20} weight="fill" color="#f3a29a" /> : <CheckCircle size={20} weight="fill" color="#8fd3b0" />}
          <span>{toastState.message}</span>
        </div>
      )}
    </div>
  );
}
