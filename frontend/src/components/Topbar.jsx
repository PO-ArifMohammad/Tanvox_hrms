import { Menu } from 'lucide-react';
import { lazy, Suspense } from 'react';
import { useOutletContext } from 'react-router-dom';
import { useAuth } from '../auth/auth-context';
import GlobalSearch from './GlobalSearch';
import NotificationBell from './NotificationBell';
import './Topbar.css';

const TopbarPunch = lazy(() => import('../features/attendance/TopbarPunch'));

export default function Topbar({ title, eyebrow }) {
  const { company, user, hasNav } = useAuth();
  // Everyone with an employee profile can punch in, whatever their role.
  // Until a temporary password is replaced, only the change-password page works.
  const locked = !!user?.mustChangePassword;
  const canPunch = !locked && !!user?.employee && hasNav('attendance');
  const layout = useOutletContext();
  const dateStr = new Date().toLocaleDateString('en-IN', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric', timeZone: company?.timezone });

  return (
    <header className="topbar">
      <div className="topbar__left">
        <button className="topbar__icon-btn topbar__menu" aria-label="Open navigation" onClick={() => layout?.openNav()}><Menu size={16} /></button>
        <div className="topbar__heading">
          {eyebrow && <span className="topbar__eyebrow">{eyebrow}</span>}
          <h1 className="topbar__title">{title}</h1>
        </div>
      </div>
      <div className="topbar__right">
        {canPunch && <Suspense fallback={null}><TopbarPunch /></Suspense>}
        <span className="topbar__date">{dateStr}</span>
        {!locked && <GlobalSearch />}
        {!locked && <NotificationBell />}
      </div>
    </header>
  );
}
