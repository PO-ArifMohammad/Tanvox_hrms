import { useQuery } from '@tanstack/react-query';
import { useState } from 'react';
import { useAuth } from '../../auth/auth-context';
import { P } from '../../auth/permissions';
import DataTable from '../../components/DataTable';
import Page from '../../components/Page';
import { StatCard } from '../../components/Primitives';
import StatusStamp from '../../components/StatusStamp';
import { Person, Tabs } from '../../components/ui/Controls';
import { QueryState } from '../../components/ui/States';
import { api } from '../../lib/api';
import { date, fullName } from '../../lib/format';
import EmployeeDetailModal from './EmployeeDetailModal';
import OrgChart from './OrgChart';

export default function TeamPage() {
  const { user, can, hasModule } = useAuth();
  const [tab, setTab] = useState('team');
  const [open, setOpen] = useState(null);
  const team = useQuery({ queryKey: ['employees', 'team'], queryFn: () => api.get('/employees/team') });
  const showToday = hasModule('attendance') && (can(P.AttendanceTeam) || can(P.AttendanceAll));

  return (
    <Page title="My team" eyebrow="Reporting line & projects">
      <Tabs active={tab} onChange={setTab} tabs={[
        { key: 'team', label: 'Team members' },
        showToday && { key: 'today', label: 'Attendance today' },
        { key: 'org', label: 'Org chart' },
      ]} />
      {tab === 'team' && (
        <QueryState query={team} empty={(d) => !d.length} emptyTitle="Your team is empty" emptyBody="People who report to you (set “Reports to” on their profile) and the members of projects you lead appear here.">
          {(rows) => (
            <>
              <div className="stat-grid">
                <StatCard label="Team size" value={rows.length} />
                <StatCard label="Direct reports" value={rows.filter((r) => r.managerId === user.employee?.id).length} />
              </div>
              <DataTable
                rows={rows}
                onRowClick={(r) => setOpen(r.id)}
                columns={[
                  { key: 'code', label: 'ID', mono: true, sortable: true },
                  { key: 'name', label: 'Name', sortable: true, sortValue: fullName, render: (r) => <Person name={fullName(r)} sub={r.email} /> },
                  { key: 'designation', label: 'Designation', render: (r) => r.designation?.name },
                  { key: 'department', label: 'Department', render: (r) => r.department?.name },
                  { key: 'manager', label: 'Reports to', render: (r) => (r.manager ? fullName(r.manager) : '—') },
                  { key: 'joinedOn', label: 'Joined', render: (r) => date(r.joinedOn) },
                  { key: 'status', label: 'Status', render: (r) => <StatusStamp status={r.status} /> },
                ]}
              />
            </>
          )}
        </QueryState>
      )}
      {tab === 'today' && <TeamToday />}
      {tab === 'org' && <CompanyOrgChart onOpen={(p) => (can(P.EmployeesView) || team.data?.some((t) => t.id === p.id)) && setOpen(p.id)} />}
      {open && <EmployeeDetailModal id={open} onClose={() => setOpen(null)} />}
    </Page>
  );
}

function TeamToday() {
  const q = useQuery({ queryKey: ['attendance', 'daily', 'team'], queryFn: () => api.get('/attendance/daily') });
  return (
    <QueryState query={q}>
      {(d) => (
        <>
          <div className="stat-grid">
            <StatCard label="Present" value={`${d.stats.present}/${d.stats.total}`} tone="approved" />
            <StatCard label="Late" value={d.stats.late} />
            <StatCard label="On leave" value={d.stats.onLeave} tone="ochre" />
            <StatCard label="Not in / absent" value={d.stats.absent} tone={d.stats.absent ? 'clay' : 'ink'} />
          </div>
          <DataTable rowKey="employeeId" rows={d.rows} columns={[
            { key: 'name', label: 'Name', sortable: true, render: (r) => <Person name={r.name} sub={r.code} /> },
            { key: 'department', label: 'Department' },
            { key: 'status', label: 'Status', render: (r) => <StatusStamp status={r.status} /> },
            { key: 'checkIn', label: 'In', mono: true, render: (r) => r.checkIn ?? '—' },
            { key: 'checkOut', label: 'Out', mono: true, render: (r) => r.checkOut ?? '—' },
            { key: 'hours', label: 'Hours', mono: true },
          ]} />
        </>
      )}
    </QueryState>
  );
}

function CompanyOrgChart({ onOpen }) {
  const q = useQuery({ queryKey: ['employees', 'org-chart'], queryFn: async () => (await api.get('/employees', { pageSize: 200, status: 'ACTIVE' })).items });
  return <QueryState query={q}>{(people) => <OrgChart people={people} onOpen={onOpen} />}</QueryState>;
}
