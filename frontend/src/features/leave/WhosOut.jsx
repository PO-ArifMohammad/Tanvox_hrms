import { useQuery } from '@tanstack/react-query';
import { useState } from 'react';
import DataTable from '../../components/DataTable';
import { Person } from '../../components/ui/Controls';
import { QueryState } from '../../components/ui/States';
import { api } from '../../lib/api';
import { fullName, todayIso } from '../../lib/format';
import { range, days } from './leave-format';

export default function WhosOut() {
  const [day, setDay] = useState(todayIso());
  const q = useQuery({ queryKey: ['leave', 'on-leave', day], queryFn: () => api.get('/leave/on-leave', { date: day }) });
  return (
    <>
      <div className="page-toolbar">
        <input type="date" className="select-sm" value={day} onChange={(e) => setDay(e.target.value)} aria-label="Date" />
      </div>
      <QueryState query={q} empty={(d) => !d.length} emptyTitle="Everyone’s in" emptyBody="No approved leave on this date.">
        {(rows) => (
          <DataTable rows={rows} columns={[
            { key: 'employee', label: 'Employee', render: (r) => <Person name={r.employee ? fullName(r.employee) : r.name} sub={r.employee?.department?.name ?? r.department} /> },
            { key: 'type', label: 'Type', render: (r) => r.leaveType?.name ?? r.type },
            { key: 'dates', label: 'Dates', render: (r) => (r.fromDate ? range(r) : '—') },
            { key: 'days', label: 'Days', render: (r) => (r.days !== undefined ? days(r) : '—') },
          ]} />
        )}
      </QueryState>
    </>
  );
}
