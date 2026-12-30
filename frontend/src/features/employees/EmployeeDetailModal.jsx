import { useQuery } from '@tanstack/react-query';
import { useState } from 'react';
import { useAuth } from '../../auth/auth-context';
import { P } from '../../auth/permissions';
import StatusStamp from '../../components/StatusStamp';
import { Person, Tabs } from '../../components/ui/Controls';
import Modal from '../../components/ui/Modal';
import { QueryState } from '../../components/ui/States';
import { api } from '../../lib/api';
import { fullName } from '../../lib/format';
import { Overview } from './EmployeeOverview';
import EmployeeActions from './EmployeeActions';
import { Salary } from './EmployeeSalary';
import { LeaveBalances } from './EmployeeLeaveBalances';
import { Documents } from './EmployeeDocuments';

export default function EmployeeDetailModal({ id, onClose }) {
  const { can, hasModule } = useAuth();
  const [tab, setTab] = useState('overview');
  const q = useQuery({ queryKey: ['employees', id], queryFn: () => api.get(`/employees/${id}`) });
  const name = q.data ? fullName(q.data) : 'Employee';

  return (
    <Modal title={name} size="xl" onClose={onClose}>
      <QueryState query={q}>
        {(e) => (
          <>
            <div className="inline mb-24">
              <Person name={fullName(e)} sub={`${e.code} · ${e.designation?.name} · ${e.department?.name}`} />
              <StatusStamp status={e.status} />
              <div className="spacer" />
              {(can(P.EmployeesManage) || can(P.LoginsCreate)) && <EmployeeActions e={e} />}
            </div>
            <Tabs
              active={tab}
              onChange={setTab}
              tabs={[
                { key: 'overview', label: 'Overview' },
                can(P.EmployeesSensitive) && hasModule('payroll') && { key: 'salary', label: 'Salary' },
                (can(P.LeaveViewAll) || can(P.LeaveApproveTeam)) && hasModule('leave') && { key: 'leave', label: 'Leave balances' },
                can(P.EmployeesManage) && { key: 'documents', label: 'Documents' },
              ]}
            />
            {tab === 'overview' && <Overview e={e} />}
            {tab === 'salary' && <Salary employee={e} />}
            {tab === 'leave' && <LeaveBalances employee={e} />}
            {tab === 'documents' && <Documents employee={e} />}
          </>
        )}
      </QueryState>
    </Modal>
  );
}
