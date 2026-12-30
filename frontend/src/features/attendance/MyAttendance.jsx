import { useQuery } from '@tanstack/react-query';
import { useState } from 'react';
import DataTable from '../../components/DataTable';
import { Card, SectionLabel, StatCard } from '../../components/Primitives';
import StatusStamp from '../../components/StatusStamp';
import { Button, Field } from '../../components/ui/Controls';
import Modal from '../../components/ui/Modal';
import { QueryState } from '../../components/ui/States';
import { api } from '../../lib/api';
import { date, hours, todayIso } from '../../lib/format';
import { useSave } from '../../lib/use-save';
import CheckInCard from './CheckInCard';
import { useMonth } from './use-month';
import MonthNav from './MonthNav';
import MonthCalendar from './MonthCalendar';

export default function MyAttendance() {
  const m = useMonth();
  const [correcting, setCorrecting] = useState(null);
  const q = useQuery({ queryKey: ['attendance', 'me', m.year, m.month], queryFn: () => api.get('/attendance/me', { year: m.year, month: m.month }) });
  const mine = useQuery({ queryKey: ['attendance', 'regularizations', 'me'], queryFn: () => api.get('/attendance/regularizations/me') });

  return (
    <>
      <div className="dash-grid-2">
        <CheckInCard />
        <Card className="card-pad">
          <SectionLabel index="02">Missed a check-in or check-out?</SectionLabel>
          <p style={{ fontSize: 13, marginTop: 0, color: 'var(--ink-soft)' }}>Request a correction and your manager (or HR) will review it. Click any past day in the calendar to start.</p>
          <Button variant="ghost" onClick={() => setCorrecting({ date: '' })}>Request correction</Button>
        </Card>
      </div>

      <Card className="card-pad mb-24">
        <div className="page-toolbar">
          <SectionLabel index="03">Monthly record</SectionLabel>
          <MonthNav m={m} />
        </div>
        <QueryState query={q}>
          {(d) => (
            <>
              <div className="stat-grid">
                <StatCard label="Present" value={d.summary.present} tone="approved" sub={`${d.summary.late} late · ${d.summary.halfDays} half days`} />
                <StatCard label="Leave / WFH" value={d.summary.onLeave + d.summary.wfh} sub={`${d.summary.onLeave} leave · ${d.summary.wfh} WFH`} />
                <StatCard label="Absent" value={d.summary.absent} tone={d.summary.absent ? 'clay' : 'ink'} />
                <StatCard label="Avg. hours / day" value={hours(d.summary.avgWorkMinutes)} sub={`Total ${hours(d.summary.totalWorkMinutes)}`} />
              </div>
              <MonthCalendar days={d.days} onPick={(day) => setCorrecting(day)} />
            </>
          )}
        </QueryState>
      </Card>

      <SectionLabel index="04">My correction requests</SectionLabel>
      <QueryState query={mine}>
        {(rows) => (
          <DataTable rows={rows} empty="No correction requests." columns={[
            { key: 'date', label: 'Date', render: (r) => date(r.date) },
            { key: 'times', label: 'Requested', mono: true, render: (r) => `${r.checkInLocal} – ${r.checkOutLocal}` },
            { key: 'reason', label: 'Reason' },
            { key: 'status', label: 'Status', render: (r) => <StatusStamp status={r.status} /> },
            { key: 'reviewNote', label: 'Reviewer note', render: (r) => r.reviewNote ?? '—' },
          ]} />
        )}
      </QueryState>

      {correcting && <RegularizeModal day={correcting} onClose={() => setCorrecting(null)} />}
    </>
  );
}

function RegularizeModal({ day, onClose }) {
  const [f, setF] = useState({ date: day.date ?? '', checkIn: day.checkIn ?? '09:30', checkOut: day.checkOut ?? '18:30', reason: '' });
  const [error, setError] = useState(null);
  const save = useSave(() => api.post('/attendance/regularizations', f), {
    refresh: [['attendance']],
    message: 'Correction requested',
    onDone: onClose,
    onError: (e) => setError(e.message),
  });
  const set = (k) => (e) => setF({ ...f, [k]: e.target.value });
  return (
    <Modal title="Request attendance correction" onClose={onClose} footer={<>
      <Button variant="ghost" onClick={onClose}>Cancel</Button>
      <Button loading={save.isPending} disabled={!f.date || f.reason.length < 5} onClick={() => save.mutate()}>Submit request</Button>
    </>}>
      {error && <div className="form-error">{error}</div>}
      <div className="form-grid">
        <Field label="Date" full><input type="date" max={todayIso()} value={f.date} onChange={set('date')} /></Field>
        <Field label="Actual check-in"><input type="time" value={f.checkIn} onChange={set('checkIn')} /></Field>
        <Field label="Actual check-out"><input type="time" value={f.checkOut} onChange={set('checkOut')} /></Field>
        <Field label="Reason" full hint="At least 5 characters."><textarea rows={3} value={f.reason} onChange={set('reason')} placeholder="Forgot to check out after the client call" /></Field>
      </div>
    </Modal>
  );
}
