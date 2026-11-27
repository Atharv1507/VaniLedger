import { NavLink } from 'react-router-dom';
import { House, UsersThree, ListChecks, GearSix, Microphone } from '@phosphor-icons/react';
import { useApp } from '../context/AppContext.jsx';

const Item = ({ to, icon: Icon, label, end, badge }) => (
  <NavLink to={to} end={end} className="nav-item" aria-label={badge ? `${label} (${badge})` : undefined}>
    {({ isActive }) => (
      <>
        <span style={{ position: 'relative', display: 'inline-flex' }}>
          <Icon size={24} weight={isActive ? 'fill' : 'regular'} aria-hidden="true" />
          {badge > 0 && <span className="nav-badge" aria-hidden="true">{badge}</span>}
        </span>
        <span>{label}</span>
      </>
    )}
  </NavLink>
);

/** Four destinations around one big, always-reachable mic: the product's primary action. */
export default function BottomNav() {
  const { t, openCapture, decisionCount } = useApp();
  return (
    <nav className="bottom-nav" aria-label="Main">
      <Item to="/" end icon={House} label={t('nav.home')} />
      <Item to="/customers" icon={UsersThree} label={t('nav.customers')} />
      <button type="button" className="mic-fab" onClick={() => openCapture()} aria-label={t('nav.record')}>
        <Microphone size={34} weight="fill" aria-hidden="true" />
      </button>
      <Item to="/decisions" icon={ListChecks} label={t('nav.decisions')} badge={decisionCount} />
      <Item to="/settings" icon={GearSix} label={t('nav.settings')} />
    </nav>
  );
}
