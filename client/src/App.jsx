import { Routes, Route, Navigate } from 'react-router-dom';
import { useApp } from './context/AppContext.jsx';
import BottomNav from './components/BottomNav.jsx';
import Toast from './components/Toast.jsx';
import Capture from './components/Capture.jsx';
import CallOverlay from './components/CallOverlay.jsx';
import Home from './screens/Home.jsx';
import Customers from './screens/Customers.jsx';
import CustomerProfile from './screens/CustomerProfile.jsx';
import Catalog from './screens/Catalog.jsx';
import Settings from './screens/Settings.jsx';
import Onboarding from './screens/Onboarding.jsx';
import Decisions from './screens/Decisions.jsx';
import Activity from './screens/Activity.jsx';
import DecisionsPrompt from './components/DecisionsPrompt.jsx';

export default function App() {
  const { settings, capture, t } = useApp();
  if (!settings) return <div className="screen" style={{ display: 'grid', placeItems: 'center' }}>{t('common.loading')}</div>;
  if (!settings.onboarded) {
    return (<><Onboarding /><Toast /></>);
  }
  return (
    <>
      <Routes>
        <Route path="/" element={<Home />} />
        <Route path="/customers" element={<Customers />} />
        <Route path="/customers/:id" element={<CustomerProfile />} />
        <Route path="/catalog" element={<Catalog />} />
        <Route path="/settings" element={<Settings />} />
        <Route path="/decisions" element={<Decisions />} />
        <Route path="/activity" element={<Activity />} />
        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
      <BottomNav />
      {capture && <Capture key={capture.id} />}
      <CallOverlay />
      {!capture && <DecisionsPrompt />}
      <Toast />
    </>
  );
}
