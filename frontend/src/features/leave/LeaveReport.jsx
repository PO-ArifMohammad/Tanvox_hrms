import { useQuery } from '@tanstack/react-query';
import { useState } from 'react';
import DataTable from '../../components/DataTable';
import { StatCard } from '../../components/Primitives';
import { ChipFilter, Person, SearchInput } from '../../components/ui/Controls';
import { QueryState } from '../../components/ui/States';
import { api } from '../../lib/api';
import { label } from '../../lib/labels';
import { usePeriods } from './use-periods';
import PeriodPicker from './PeriodPicker';

const MANAGEMENT = ['CEO', 'CFO', 'COO', 'CTO', 'CIO', 'HR_MANAGER', 'PROJECT_MANAGER', 'PROJECT_LEAD', 'TEAM_LEAD', 'BDM'];

function inGroup(row, group) {
  switch (group) {
    case 'management':
      return MANAGEMENT.includes(row.role);
    case 'employees':
      return !MANAGEMENT.includes(row.role);
    default:
      return true;
  }
}

export default function LeaveReport() {
  const periods = usePeriods();
  const [period, setPeriod] = useState(null);
  const [group, setGroup] = useState('');
  const [search, setSearch] = useState('');
  const current = period ?? periods.data?.current;
  const q = useQuery({ queryKey: ['leave', 'report', current], queryFn: () => api.get('/leave/report', { period: current }), enabled: !!current });
  return (
    <>
      <div className="page-toolbar">
        <div className="page-toolbar__filters">
          <PeriodPicker periods={periods.data} value={current} onChange={setPeriod} />
          <SearchInput value={search} onChange={setSearch} placeholder="Name or employee ID" />
        </div>
        <ChipFilter value={group} onChange={setGroup} options={[{ value: '', label: 'Everyone' }, { value: 'employees', label: 'Employees' }, { value: 'management', label: 'Management' }]} />
      </div>
      <QueryState query={q}>
        {(d) => {
          const needle = search.trim().toLowerCase();
          const rows = d.rows.filter((r) => inGroup(r, group)
            && (!needle || r.name.toLowerCase().includes(needle) || r.code.toLowerCase().includes(needle)));
          return (
            <>
              <div className="stat-grid">
                <StatCard label="Days taken" value={rows.reduce((s, r) => s + r.totalUsed, 0)} />
                <StatCard label="Days pending approval" value={rows.reduce((s, r) => s + r.totalPending, 0)} tone="clay" />
                <StatCard label="People" value={rows.length} />
              </div>
              <p className="muted">{d.label}. Each cell shows taken · pending · left.</p>
              <DataTable rowKey="employeeId" rows={rows} empty="No one matches." columns={[
                { key: 'code', label: 'ID', mono: true, sortable: true },
                { key: 'name', label: 'Employee', sortable: true, render: (r) => <Person name={r.name} sub={`${r.department}${r.role ? ` · ${label(r.role)}` : ''}`} /> },
                ...d.types.map((t) => ({
                  key: t.code, label: t.code, align: 'right', mono: true,
                  render: (r) => { const c = r.types.find((x) => x.leaveTypeId === t.id); return c ? `${c.used} · ${c.pending} · ${c.available ?? '∞'}` : '—'; },
                })),
                { key: 'totalUsed', label: 'Taken', align: 'right', sortable: true },
                { key: 'totalPending', label: 'Pending', align: 'right', sortable: true, render: (r) => <span className={r.totalPending ? 'text-clay' : ''}>{r.totalPending}</span> },
              ]} />
            </>
          );
        }}
      </QueryState>
    </>
  );
}
