import { Check, X } from 'lucide-react';
import { useState } from 'react';
import { useAuth } from '../../auth/auth-context';
import { P } from '../../auth/permissions';
import DataTable from '../../components/DataTable';
import ConfirmDialog from '../../components/ui/ConfirmDialog';
import { Person } from '../../components/ui/Controls';
import { QueryState } from '../../components/ui/States';
import { api } from '../../lib/api';
import { fullName } from '../../lib/format';
import { dropRow } from '../../lib/optimistic';
import { useSave } from '../../lib/use-save';
import { range, days, stageOrStatus } from './leave-format';

export function Approvals({ query }) {
  const { can } = useAuth();
  const [acting, setActing] = useState(null);
  // The dialog closes and the request leaves the list at once; it comes back if the server refuses.
  const decide = useSave(({ r, approve, note }) => api.post(`/leave/requests/${r.id}/${approve ? 'approve' : 'reject'}`, { note }), {
    optimistic: [[['leave', 'approvals'], (old, { r }) => dropRow(r.id)(old)]],
    refresh: [['leave'], ['dashboard']],
    message: (_res, { r, approve }) => {
      if (!approve) return 'Leave rejected';
      return r.stage === 'MANAGER_REVIEW' && !can(P.LeaveApproveHr) ? 'Approved — sent to HR' : 'Leave approved';
    },
  });
  return (
    <QueryState query={query} empty={(d) => !d.length} emptyTitle="No requests waiting" emptyBody="Leave requests that need your decision appear here.">
      {(rows) => (
        <>
          <DataTable rows={rows} columns={[
            { key: 'employee', label: 'Employee', render: (r) => <Person name={fullName(r.employee)} sub={`${r.employee.code} · ${r.employee.department?.name ?? ''}`} /> },
            { key: 'type', label: 'Type', render: (r) => r.leaveType.name },
            { key: 'dates', label: 'Dates', render: range },
            { key: 'days', label: 'Days', render: days },
            { key: 'reason', label: 'Reason' },
            { key: 'stage', label: 'Stage', render: stageOrStatus },
            { key: 'act', label: '', align: 'right', render: (r) => (
              <div className="row-actions">
                <button className="icon-action icon-action--approve" title="Approve" onClick={() => setActing({ r, approve: true })}><Check size={14} /></button>
                <button className="icon-action icon-action--reject" title="Reject" onClick={() => setActing({ r, approve: false })}><X size={14} /></button>
              </div>
            ) },
          ]} />
          {acting && (
            <ConfirmDialog
              title={acting.approve ? 'Approve leave' : 'Reject leave'}
              message={`${fullName(acting.r.employee)} — ${acting.r.leaveType.name}, ${range(acting.r)} (${days(acting.r)}). “${acting.r.reason}”`}
              confirmLabel={acting.approve ? 'Approve' : 'Reject'}
              danger={!acting.approve}
              noteLabel={acting.approve ? 'Note (optional)' : 'Reason for rejection'}
              noteRequired={!acting.approve}
              onConfirm={(note) => decide.mutate({ ...acting, note })}
              onClose={() => setActing(null)}
            />
          )}
        </>
      )}
    </QueryState>
  );
}
