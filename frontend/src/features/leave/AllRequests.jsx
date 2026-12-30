import { useQuery } from '@tanstack/react-query';
import { useState } from 'react';
import DataTable from '../../components/DataTable';
import { ChipFilter, Pagination, Person, SearchInput, Select } from '../../components/ui/Controls';
import { QueryState } from '../../components/ui/States';
import { api } from '../../lib/api';
import { date, fullName } from '../../lib/format';
import { label } from '../../lib/labels';
import { range, days, stageOrStatus } from './leave-format';

export default function AllRequests() {
  const [status, setStatus] = useState('');
  const [search, setSearch] = useState('');
  const [year, setYear] = useState(new Date().getFullYear());
  const [page, setPage] = useState(1);
  const q = useQuery({
    queryKey: ['leave', 'requests', 'all', { status, search, year, page }],
    queryFn: () => api.get('/leave/requests', { status, search, year, page, pageSize: 25 }),
    placeholderData: (p) => p,
  });
  return (
    <>
      <div className="page-toolbar">
        <div className="page-toolbar__filters">
          <SearchInput value={search} onChange={(v) => { setSearch(v); setPage(1); }} placeholder="Search employee or ref" />
          <Select className="select-sm" value={String(year)} onChange={(v) => { setYear(Number(v)); setPage(1); }} options={[0, 1, 2].map((i) => String(new Date().getFullYear() + 1 - i))} />
        </div>
        <ChipFilter value={status} onChange={(v) => { setStatus(v); setPage(1); }} options={['', 'PENDING', 'APPROVED', 'REJECTED', 'CANCELLED'].map((s) => ({ value: s, label: s ? label(s) : 'All' }))} />
      </div>
      <QueryState query={q}>
        {(d) => (
          <>
            <DataTable rows={d.items} columns={[
              { key: 'code', label: 'Ref', mono: true },
              { key: 'employee', label: 'Employee', render: (r) => <Person name={fullName(r.employee)} sub={r.employee.code} /> },
              { key: 'type', label: 'Type', render: (r) => r.leaveType.name },
              { key: 'dates', label: 'Dates', render: range },
              { key: 'days', label: 'Days', render: days },
              { key: 'status', label: 'Status', render: stageOrStatus },
              { key: 'createdAt', label: 'Applied', render: (r) => date(r.createdAt) },
            ]} />
            <Pagination page={d.page} pageSize={d.pageSize} total={d.total} onPage={setPage} />
          </>
        )}
      </QueryState>
    </>
  );
}
