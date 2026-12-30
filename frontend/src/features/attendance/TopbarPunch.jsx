import { useState } from 'react';
import { Link } from 'react-router-dom';
import { CheckOutConfirm, PunchButtons } from './CheckInCard';
import { hms, useLiveTimer, useToday } from './punch';
import './Attendance.css';

/** Compact check-in / break / check-out control shown in the top bar on every page. */
export default function TopbarPunch() {
  const q = useToday();
  const { worked, onBreak } = useLiveTimer(q.data);
  const [confirmOut, setConfirmOut] = useState(false);
  if (!q.data) return null;
  const t = q.data;
  return (
    <div className={`topbar-punch topbar-punch--${t.state.toLowerCase()}`}>
      {t.state !== 'NOT_CHECKED_IN' && t.state !== 'ON_LEAVE' && (
        <Link to="/attendance" className="topbar-punch__timer" title={t.state === 'ON_BREAK' ? `On break — worked ${hms(worked)}` : 'Worked today'}>
          <span className="topbar-punch__dot" />
          {t.state === 'ON_BREAK' ? `Break ${hms(onBreak)}` : hms(worked)}
        </Link>
      )}
      <PunchButtons t={t} size="sm" onCheckOut={() => setConfirmOut(true)} />
      {confirmOut && <CheckOutConfirm worked={worked} onClose={() => setConfirmOut(false)} />}
    </div>
  );
}
