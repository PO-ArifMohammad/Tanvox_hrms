import { Suspense, useMemo, useState } from 'react';
import { Navigate, Outlet, useLocation } from 'react-router-dom';
import { useAuth } from '../auth/auth-context';
import ErrorBoundary from './ui/ErrorBoundary';
import { Loading } from './ui/States';
import Sidebar from './Sidebar';
import './AppLayout.css';

const dayMonth = (d) => d.toLocaleDateString('en-IN', { day: 'numeric', month: 'short' });

/** Before the end date: when it ends. After it: until when the portal keeps working. */
function trialText({ trialEndsAt, trialGraceDays = 0 }) {
  const ends = new Date(trialEndsAt);
  if (ends > new Date()) return `Trial plan — ends ${dayMonth(ends)}.`;
  return `Your trial ended on ${dayMonth(ends)}. The portal stops working after ${dayMonth(new Date(ends.getTime() + trialGraceDays * 86_400_000))}.`;
}

export default function AppLayout() {
  const { status, user, company } = useAuth();
  const location = useLocation();
  const [navOpen, setNavOpen] = useState(false);
  const ctx = useMemo(() => ({ openNav: () => setNavOpen(true) }), []);

  if (status === 'loading') return <Loading label="Restoring your session…" />;
  if (status !== 'authenticated') return <Navigate to="/login" replace state={{ from: location }} />;
  if (user.mustChangePassword && location.pathname !== '/change-password') return <Navigate to="/change-password" replace />;

  return (
    <div className="app-shell">
      <Sidebar open={navOpen} onNavigate={() => setNavOpen(false)} />
      {navOpen && <div className="app-shell__scrim" onClick={() => setNavOpen(false)} />}
      <main className="app-shell__content">
        {company?.status === 'TRIAL' && company.trialEndsAt && (
          <div className="trial-strip">{trialText(company)} Contact the platform administrator to activate.</div>
        )}
        <ErrorBoundary key={location.pathname}>
          <Suspense fallback={<Loading />}>
            <Outlet context={ctx} />
          </Suspense>
        </ErrorBoundary>
      </main>
    </div>
  );
}
