import { useQuery } from '@tanstack/react-query';
import { Download, FileUp, Plus, UsersRound } from 'lucide-react';
import { useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { useAuth } from '../../auth/auth-context';
import { P } from '../../auth/permissions';
import DataTable from '../../components/DataTable';
import Page from '../../components/Page';
import StatusStamp from '../../components/StatusStamp';
import { Button, ChipFilter, Pagination, Person, SearchInput, Select } from '../../components/ui/Controls';
import CredentialsModal from '../../components/ui/CredentialsModal';
import { QueryState } from '../../components/ui/States';
import { api, download } from '../../lib/api';
import { date, fullName } from '../../lib/format';
import { useDepartments } from '../../lib/lookups';
import EmployeeDetailModal from './EmployeeDetailModal';
import EmployeeFormModal from './EmployeeFormModal';
import ImportModal from './ImportModal';

const PAGE_SIZE = 25;

export default function EmployeesPage() {
  const { can } = useAuth();
  const [params, setParams] = useSearchParams();
  const navigate = useNavigate();
  const [search, setSearch] = useState('');
  const [departmentId, setDepartmentId] = useState('');
  const [status, setStatus] = useState('');
  const [page, setPage] = useState(1);
  const [modal, setModal] = useState(null);
  const [created, setCreated] = useState(null);
  const departments = useDepartments();
  const openId = params.get('open');
  const manage = can(P.EmployeesManage);
  const createLogins = can(P.LoginsCreate);

  const q = useQuery({
    queryKey: ['employees', 'list', { search, departmentId, status, page }],
    queryFn: () => api.get('/employees', { search, departmentId, status, page, pageSize: PAGE_SIZE }),
    placeholderData: (prev) => prev,
  });
  const filter = (fn) => (v) => { fn(v); setPage(1); };

  return (
    <Page
      title="Employees"
      eyebrow="People directory"
      actions={<>
        {can(P.TeamView) && <Button variant="ghost" onClick={() => navigate('/team')}><UsersRound size={14} /> My team</Button>}
        <Button variant="ghost" onClick={() => download('/employees/export', 'employees.csv')}><Download size={14} /> Export CSV</Button>
        {manage && <Button variant="ghost" onClick={() => setModal('import')}><FileUp size={14} /> Import CSV</Button>}
        {createLogins && <Button onClick={() => setModal('create')}><Plus size={14} /> {manage ? 'Add employee' : 'Create login'}</Button>}
      </>}
    >
      <div className="page-toolbar">
        <div className="page-toolbar__filters">
          <SearchInput value={search} onChange={filter(setSearch)} placeholder="Name, email or employee ID" />
          <Select className="select-sm" value={departmentId} onChange={filter(setDepartmentId)} placeholder="All departments" options={(departments.data ?? []).map((d) => ({ value: d.id, label: d.name }))} />
        </div>
        <ChipFilter value={status} onChange={filter(setStatus)} options={[{ value: '', label: 'Current' }, { value: 'ACTIVE', label: 'Active' }, { value: 'INACTIVE', label: 'Inactive' }, { value: 'EXITED', label: 'Exited' }]} />
      </div>

      <QueryState query={q}>
        {(d) => (
          <>
            <DataTable
              rows={d.items}
              onRowClick={(r) => setParams({ open: r.id })}
              columns={[
                { key: 'code', label: 'ID', mono: true, sortable: true },
                { key: 'name', label: 'Employee', sortable: true, sortValue: fullName, render: (r) => <Person name={fullName(r)} sub={r.email} /> },
                { key: 'department', label: 'Department', sortable: true, sortValue: (r) => r.department?.name, render: (r) => r.department?.name },
                { key: 'designation', label: 'Designation', render: (r) => r.designation?.name },
                { key: 'manager', label: 'Reports to', render: (r) => (r.manager ? fullName(r.manager) : '—') },
                { key: 'joinedOn', label: 'Joined', sortable: true, render: (r) => date(r.joinedOn) },
                { key: 'status', label: 'Status', render: (r) => <StatusStamp status={r.status} /> },
              ]}
            />
            <Pagination page={d.page} pageSize={d.pageSize} total={d.total} onPage={setPage} />
          </>
        )}
      </QueryState>

      {openId && <EmployeeDetailModal id={openId} onClose={() => setParams({})} />}
      {modal === 'create' && <EmployeeFormModal onClose={() => setModal(null)} onCreated={(r) => setCreated(r)} />}
      {modal === 'import' && <ImportModal onClose={() => setModal(null)} />}
      {created && <CredentialsModal email={created.account.email} password={created.account.tempPassword} title={`${created.employee.code} created`} onClose={() => setCreated(null)} />}
    </Page>
  );
}
