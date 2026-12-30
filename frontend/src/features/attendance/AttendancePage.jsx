import { useQuery } from '@tanstack/react-query';
import { useSearchParams } from 'react-router-dom';
import { useAuth } from '../../auth/auth-context';
import { P } from '../../auth/permissions';
import Page from '../../components/Page';
import { Tabs } from '../../components/ui/Controls';
import { api } from '../../lib/api';
import './Attendance.css';
import MyAttendance from './MyAttendance';
import DailyRegister from './DailyRegister';
import MonthlyReport from './MonthlyReport';
import { Approvals } from './AttendanceApprovals';

export default function AttendancePage() {
  const { can } = useAuth();
  const [params, setParams] = useSearchParams();
  const canApprove = can(P.AttendanceManage, P.AttendanceTeam);
  const queue = useQuery({ queryKey: ['attendance', 'regularizations', 'queue'], queryFn: () => api.get('/attendance/regularizations'), enabled: canApprove });
  const tab = params.get('tab') ?? 'mine';

  return (
    <Page title="Attendance" eyebrow="Time & presence">
      <Tabs
        active={tab}
        onChange={(t) => setParams({ tab: t })}
        tabs={[
          { key: 'mine', label: 'My attendance' },
          can(P.AttendanceAll, P.AttendanceTeam) && { key: 'daily', label: 'Daily register' },
          can(P.AttendanceAll) && { key: 'report', label: 'Monthly report' },
          canApprove && { key: 'approvals', label: 'Corrections', count: queue.data?.length },
        ]}
      />
      {tab === 'mine' && <MyAttendance />}
      {tab === 'daily' && <DailyRegister />}
      {tab === 'report' && <MonthlyReport />}
      {tab === 'approvals' && <Approvals query={queue} />}
    </Page>
  );
}
