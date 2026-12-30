import { useQuery } from '@tanstack/react-query';
import { useState } from 'react';
import DataTable from '../../components/DataTable';
import { StatCard } from '../../components/Primitives';
import StatusStamp from '../../components/StatusStamp';
import { Person, Select } from '../../components/ui/Controls';
import Modal from '../../components/ui/Modal';
import { QueryState } from '../../components/ui/States';
import { api } from '../../lib/api';
import { hours, todayIso } from '../../lib/format';
import { useDepartments } from '../../lib/lookups';
import { useMonth } from './use-month';
import MonthNav from './MonthNav';
import MonthCalendar from './MonthCalendar';

export default function DailyRegister() {
  const [day, setDay] = useState(todayIso());
  const [departmentId, setDepartmentId] = useState('');
  const [person, setPerson] = useState(null);
  const departments = useDepartments();
  const q = useQuery({ queryKey: ['attendance', 'daily', day, departmentId], queryFn: () => api.get('/attendance/daily', { date: day, departmentId }) });
  return (
    <>
      <div className="page-toolbar">
        <div className="page-toolbar__filters">
          <input type="date" className="select-sm" value={day} max={todayIso()} onChange={(e) => setDay(e.target.value)} aria-label="Date" />
          <Select className="select-sm" value={departmentId} onChange={setDepartmentId} placeholder="All departments" options={(departments.data ?? []).map((d) => ({ value: d.id, label: d.name }))} />
        </div>
      </div>
      <QueryState query={q}>
        {(d) => (
          <>
            {!d.isWorkingDay && <div className="banner banner--ochre">{d.holiday ? `Holiday — ${d.holiday}` : 'Weekly off'}</div>}
            <div className="stat-grid">
              <StatCard label="Present" value={`${d.stats.present}/${d.stats.total}`} tone="approved" />
              <StatCard label="Late arrivals" value={d.stats.late} />
              <StatCard label="On leave" value={d.stats.onLeave} tone="ochre" />
              <StatCard label="Absent / not in" value={d.stats.absent} tone={d.stats.absent ? 'clay' : 'ink'} />
            </div>
            <DataTable rowKey="employeeId" rows={d.rows} onRowClick={(r) => setPerson(r)} columns={[
              { key: 'code', label: 'ID', mono: true, sortable: true },
              { key: 'name', label: 'Employee', sortable: true, render: (r) => <Person name={r.name} /> },
              { key: 'department', label: 'Department', sortable: true },
              { key: 'status', label: 'Status', sortable: true, render: (r) => <>{<StatusStamp status={r.status} />}{r.onBreak && <StatusStamp tone="ochre">On break</StatusStamp>}</> },
              { key: 'checkIn', label: 'Check-in', mono: true, render: (r) => r.checkIn ?? '—' },
              { key: 'checkOut', label: 'Check-out', mono: true, render: (r) => r.checkOut ?? '—' },
              { key: 'breakMinutes', label: 'Breaks', mono: true, render: (r) => (r.breakMinutes ? `${Math.floor(r.breakMinutes / 60)}h ${String(r.breakMinutes % 60).padStart(2, '0')}m` : '—') },
              { key: 'hours', label: 'Hours', mono: true, sortable: true, sortValue: (r) => r.workMinutes },
            ]} />
          </>
        )}
      </QueryState>
      {person && <EmployeeMonthModal person={person} onClose={() => setPerson(null)} />}
    </>
  );
}

function EmployeeMonthModal({ person, onClose }) {
  const m = useMonth();
  const q = useQuery({ queryKey: ['attendance', 'employee', person.employeeId, m.year, m.month], queryFn: () => api.get(`/attendance/employees/${person.employeeId}`, { year: m.year, month: m.month }) });
  return (
    <Modal title={`${person.name} — attendance`} size="wide" onClose={onClose}>
      <div className="page-toolbar"><span className="muted mono">{person.code}</span><MonthNav m={m} /></div>
      <QueryState query={q}>
        {(d) => (
          <>
            <div className="stat-grid">
              <StatCard label="Present" value={d.summary.present} tone="approved" />
              <StatCard label="Late" value={d.summary.late} />
              <StatCard label="Absent" value={d.summary.absent} tone={d.summary.absent ? 'clay' : 'ink'} />
              <StatCard label="Avg. hours" value={hours(d.summary.avgWorkMinutes)} />
            </div>
            <MonthCalendar days={d.days} />
          </>
        )}
      </QueryState>
    </Modal>
  );
}
