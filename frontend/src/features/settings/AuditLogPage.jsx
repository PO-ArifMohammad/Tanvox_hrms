import { useQuery } from '@tanstack/react-query';
import { useState } from 'react';
import { useAuth } from '../../auth/auth-context';
import DataTable from '../../components/DataTable';
import Page from '../../components/Page';
import { Pagination, SearchInput, Select } from '../../components/ui/Controls';
import Modal from '../../components/ui/Modal';
import { QueryState } from '../../components/ui/States';
import { api } from '../../lib/api';
import { dateTime } from '../../lib/format';

const COMPANY_ENTITIES = ['Employee', 'User', 'Department', 'Holiday', 'LeaveType', 'LeaveRequest', 'LeaveBalance', 'AttendanceRecord', 'PayrollRun', 'PayrollConfig', 'ExpenseClaim', 'Project', 'Announcement', 'Company'];
const PLATFORM_ENTITIES = ['Company', 'Plan', 'User'];

export default function AuditLogPage() {
  const { user } = useAuth();
  const platform = user.role === 'SUPER_ADMIN';
  const [entity, setEntity] = useState('');
  const [search, setSearch] = useState('');
  const [page, setPage] = useState(1);
  const [open, setOpen] = useState(null);
  const q = useQuery({
    queryKey: ['audit', entity, search, page],
    queryFn: () => api.get('/audit-logs', { entity, search, page, pageSize: 50 }),
    placeholderData: (p) => p,
  });
  return (
    <Page title="Audit log" eyebrow={platform ? 'Platform activity' : 'Who changed what, and when'}>
      <div className="page-toolbar">
        <div className="page-toolbar__filters">
          <SearchInput value={search} onChange={(v) => { setSearch(v); setPage(1); }} placeholder="Search action, summary or person" />
          <Select className="select-sm" value={entity} onChange={(v) => { setEntity(v); setPage(1); }} placeholder="All records" options={platform ? PLATFORM_ENTITIES : COMPANY_ENTITIES} />
        </div>
      </div>
      <QueryState query={q}>
        {(d) => (
          <>
            <DataTable rows={d.items} onRowClick={(r) => (r.before || r.after ? setOpen(r) : null)} empty="No activity recorded." columns={[
              { key: 'createdAt', label: 'When', render: (r) => <span className="mono">{dateTime(r.createdAt)}</span> },
              { key: 'actorName', label: 'By', render: (r) => r.actorName ?? <span className="muted">System</span> },
              { key: 'action', label: 'Action', mono: true },
              { key: 'entity', label: 'Record' },
              { key: 'summary', label: 'Summary', render: (r) => r.summary ?? '—' },
              { key: 'ip', label: 'IP', mono: true, render: (r) => r.ip ?? '—' },
            ]} />
            <Pagination page={d.page} pageSize={d.pageSize} total={d.total} onPage={setPage} />
          </>
        )}
      </QueryState>
      {open && (
        <Modal title={`${open.action} · ${dateTime(open.createdAt)}`} size="wide" onClose={() => setOpen(null)}>
          <p style={{ marginTop: 0 }}>{open.summary}</p>
          <div className="dash-grid-2">
            <div><h4 className="muted">Before</h4><pre className="code-block">{open.before ? JSON.stringify(open.before, null, 2) : '—'}</pre></div>
            <div><h4 className="muted">After</h4><pre className="code-block">{open.after ? JSON.stringify(open.after, null, 2) : '—'}</pre></div>
          </div>
        </Modal>
      )}
    </Page>
  );
}
