import { Check, X } from 'lucide-react';
import { useState } from 'react';
import DataTable from '../../components/DataTable';
import ConfirmDialog from '../../components/ui/ConfirmDialog';
import { Person } from '../../components/ui/Controls';
import { QueryState } from '../../components/ui/States';
import { api } from '../../lib/api';
import { date, dateTime, fullName } from '../../lib/format';
import { dropRow } from '../../lib/optimistic';
import { useSave } from '../../lib/use-save';

export function Approvals({ query }) {
  const [acting, setActing] = useState(null);
  // The dialog closes and the request leaves the list at once; it comes back if the server refuses.
  const review = useSave(({ r, approve, note }) => api.post(`/attendance/regularizations/${r.id}/review`, { approve, note }), {
    optimistic: [[['attendance', 'regularizations', 'queue'], (old, { r }) => dropRow(r.id)(old)]],
    refresh: [['attendance'], ['dashboard']],
    message: (_res, { approve }) => (approve ? 'Correction approved — attendance updated' : 'Correction rejected'),
  });
  return (
    <QueryState query={query} empty={(d) => !d.length} emptyTitle="No pending corrections" emptyBody="Requests from your team will appear here.">
      {(rows) => (
        <>
          <DataTable rows={rows} columns={[
            { key: 'employee', label: 'Employee', render: (r) => <Person name={fullName(r.employee)} sub={r.employee.code} /> },
            { key: 'date', label: 'Date', render: (r) => date(r.date) },
            { key: 'times', label: 'Requested times', mono: true, render: (r) => `${r.checkInLocal} – ${r.checkOutLocal}` },
            { key: 'reason', label: 'Reason' },
            { key: 'createdAt', label: 'Requested', render: (r) => dateTime(r.createdAt) },
            { key: 'act', label: '', align: 'right', render: (r) => (
              <div className="row-actions">
                <button className="icon-action icon-action--approve" title="Approve" onClick={() => setActing({ r, approve: true })}><Check size={14} /></button>
                <button className="icon-action icon-action--reject" title="Reject" onClick={() => setActing({ r, approve: false })}><X size={14} /></button>
              </div>
            ) },
          ]} />
          {acting && (
            <ConfirmDialog
              title={acting.approve ? 'Approve correction' : 'Reject correction'}
              message={`${fullName(acting.r.employee)} · ${date(acting.r.date)} · ${acting.r.checkInLocal}–${acting.r.checkOutLocal}`}
              confirmLabel={acting.approve ? 'Approve' : 'Reject'}
              danger={!acting.approve}
              noteLabel={acting.approve ? 'Note (optional)' : 'Reason for rejection'}
              noteRequired={!acting.approve}
              onConfirm={(note) => review.mutate({ ...acting, note })}
              onClose={() => setActing(null)}
            />
          )}
        </>
      )}
    </QueryState>
  );
}
