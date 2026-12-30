import { Coffee, LogIn, LogOut, Play } from 'lucide-react';
import { useState } from 'react';
import { Card, SectionLabel } from '../../components/Primitives';
import StatusStamp from '../../components/StatusStamp';
import ConfirmDialog from '../../components/ui/ConfirmDialog';
import { Button } from '../../components/ui/Controls';
import { QueryState } from '../../components/ui/States';
import { hms, useLiveTimer, usePunch, useServerClock, useToday } from './punch';
import './Attendance.css';
const STATE_TONE = { WORKING: 'approved', ON_BREAK: 'ochre' };

function breakSummary(record) {
  if (record?.breakStartedLocal) return `since ${record.breakStartedLocal}`;
  return record?.breakCount ? `${record.breakCount}×` : '—';
}

const STATE_LABEL = {
  NOT_CHECKED_IN: 'Not checked in',
  WORKING: 'Working',
  ON_BREAK: 'On break',
  CHECKED_OUT: 'Day complete',
  ON_LEAVE: 'On leave',
};

export function PunchButtons({ t, size, onCheckOut }) {
  const punch = usePunch();
  const busy = (a) => punch.isPending && punch.variables === a;
  return (
    <>
      {t.canCheckIn && <Button size={size} loading={busy('check-in')} disabled={punch.isPending} onClick={() => punch.mutate('check-in')}><LogIn size={14} /> Check in</Button>}
      {t.canStartBreak && <Button size={size} variant="ghost" loading={busy('break/start')} disabled={punch.isPending} onClick={() => punch.mutate('break/start')}><Coffee size={14} /> Take a break</Button>}
      {t.canEndBreak && <Button size={size} loading={busy('break/end')} disabled={punch.isPending} onClick={() => punch.mutate('break/end')}><Play size={14} /> Resume work</Button>}
      {t.canCheckOut && <Button size={size} variant="ghost" disabled={punch.isPending} onClick={onCheckOut}><LogOut size={14} /> Check out</Button>}
    </>
  );
}

export function CheckOutConfirm({ worked, onClose }) {
  const punch = usePunch();
  return (
    <ConfirmDialog
      title="Check out for the day?"
      message={`You have worked ${hms(worked)} today. Check-in is available once a day, so you won't be able to check in again until tomorrow. To step away for a while, take a break instead.`}
      confirmLabel="Check out"
      onConfirm={() => punch.mutate('check-out')}
      onClose={onClose}
    />
  );
}

function Clock({ t }) {
  const now = useServerClock(t);
  return <span className="clock">{now.toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit', second: '2-digit', timeZone: t.policy.timezone })}</span>;
}

function Body({ t }) {
  const { worked, onBreak } = useLiveTimer(t);
  const [confirmOut, setConfirmOut] = useState(false);
  const r = t.record;
  return (
    <div className="checkin__body">
      <div className="checkin__top">
        <div>
          <Clock t={t} />
          <div className="muted">Shift {t.policy.workStart}–{t.policy.workEnd} · grace {t.policy.lateGraceMinutes} min</div>
        </div>
        <div className={`punch-timer punch-timer--${t.state.toLowerCase()}`}>
          <span className="punch-timer__label">{t.state === 'ON_BREAK' ? 'On break' : 'Worked today'}</span>
          <span className="punch-timer__value">{hms(t.state === 'ON_BREAK' ? onBreak : worked)}</span>
          {t.state === 'ON_BREAK' && <span className="punch-timer__sub">worked {hms(worked)}</span>}
          {t.state !== 'ON_BREAK' && onBreak > 0 && <span className="punch-timer__sub">breaks {hms(onBreak)}</span>}
        </div>
      </div>

      {!t.isWorkingDay && <div><StatusStamp status={t.holiday ? 'HOLIDAY' : 'WEEKLY_OFF'}>{t.holiday ?? 'Weekly off'}</StatusStamp> <span className="muted">You can still check in if you’re working today.</span></div>}

      <div className="checkin__status">
        <StatusStamp tone={STATE_TONE[t.state] ?? 'slate'}>{STATE_LABEL[t.state]}</StatusStamp>
        {r?.status && r.checkIn && <StatusStamp status={r.status} />}
        <dl className="checkin__times">
          <div><dt>In</dt><dd>{r?.checkInLocal ?? '—'}</dd></div>
          <div><dt>Break</dt><dd>{breakSummary(r)}</dd></div>
          <div><dt>Out</dt><dd>{r?.checkOutLocal ?? '—'}</dd></div>
        </dl>
      </div>

      <div className="checkin__actions">
        <PunchButtons t={t} onCheckOut={() => setConfirmOut(true)} />
        {t.state === 'CHECKED_OUT' && <span className="muted">Checked out at {r.checkOutLocal}. Check-in opens again tomorrow.</span>}
        {t.halfDayLeave && t.state === 'NOT_CHECKED_IN' && <span className="muted">You’re on half-day leave today. Check in for the half you work.</span>}
        {t.state === 'ON_LEAVE' && <span className="muted">You’re on approved leave today.</span>}
      </div>
      {confirmOut && <CheckOutConfirm worked={worked} onClose={() => setConfirmOut(false)} />}
    </div>
  );
}

export default function CheckInCard({ index = '01' }) {
  const q = useToday();
  return (
    <Card className="card-pad checkin">
      <SectionLabel index={index}>Today’s attendance</SectionLabel>
      <QueryState query={q}>{(t) => <Body t={t} />}</QueryState>
    </Card>
  );
}
