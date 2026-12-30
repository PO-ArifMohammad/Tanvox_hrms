import { useQuery } from '@tanstack/react-query';
import { useSearchParams } from 'react-router-dom';
import { useAuth } from '../../auth/auth-context';
import { P } from '../../auth/permissions';
import Page from '../../components/Page';
import { Tabs } from '../../components/ui/Controls';
import { api } from '../../lib/api';
import MyLeave from './MyLeave';
import { Approvals } from './LeaveApprovals';
import AllRequests from './AllRequests';
import WhosOut from './WhosOut';
import LeaveReport from './LeaveReport';
import { Allocation } from './LeaveAllocation';

export default function LeavePage() {
  const { can } = useAuth();
  const [params, setParams] = useSearchParams();
  const tab = params.get('tab') ?? 'mine';
  const canApprove = can(P.LeaveApproveTeam, P.LeaveApproveHr);
  const approvals = useQuery({ queryKey: ['leave', 'approvals'], queryFn: () => api.get('/leave/approvals'), enabled: canApprove });

  return (
    <Page title="Leave" eyebrow="Time off">
      <Tabs active={tab} onChange={(t) => setParams({ tab: t })} tabs={[
        { key: 'mine', label: 'My leave' },
        canApprove && { key: 'approvals', label: 'Approvals', count: approvals.data?.length },
        can(P.LeaveViewAll) && { key: 'all', label: 'All requests' },
        { key: 'out', label: 'Who’s out' },
        can(P.LeaveViewAll) && { key: 'report', label: 'Leaves taken / pending' },
        can(P.LeaveManageBalances) && { key: 'allocation', label: 'Half-yearly allocation' },
      ]} />
      {tab === 'mine' && <MyLeave />}
      {tab === 'approvals' && <Approvals query={approvals} />}
      {tab === 'all' && <AllRequests />}
      {tab === 'out' && <WhosOut />}
      {tab === 'report' && <LeaveReport />}
      {tab === 'allocation' && <Allocation />}
    </Page>
  );
}
