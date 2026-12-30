import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Plus } from 'lucide-react';
import { useState } from 'react';
import DataTable from '../../components/DataTable';
import { Card } from '../../components/Primitives';
import ConfirmDialog from '../../components/ui/ConfirmDialog';
import { Button, Field, Select } from '../../components/ui/Controls';
import Modal from '../../components/ui/Modal';
import { QueryState } from '../../components/ui/States';
import { useToast } from '../../components/ui/toast-context';
import { api } from '../../lib/api';
import { todayIso } from '../../lib/format';
import { useSave } from '../../lib/use-save';
import { range, days, stageOrStatus } from './leave-format';
import { usePeriods } from './use-periods';
import PeriodPicker from './PeriodPicker';

export default function MyLeave() {
  const qc = useQueryClient();
  const toast = useToast();
  const [period, setPeriod] = useState(null);
  const periods = usePeriods();
  const current = period ?? periods.data?.current;
  const [applying, setApplying] = useState(false);
  const [cancelling, setCancelling] = useState(null);
  const balances = useQuery({ queryKey: ['leave', 'balances', 'me', current], queryFn: () => api.get('/leave/balances/me', { period: current }), enabled: !!current });
  const requests = useQuery({ queryKey: ['leave', 'requests', 'me'], queryFn: () => api.get('/leave/requests/me') });
  const today = todayIso();

  return (
    <>
      <div className="page-toolbar">
        <div className="page-toolbar__filters">
          <PeriodPicker periods={periods.data} value={current} onChange={setPeriod} />
          <span className="muted">Leaves are credited every 6 months. Weekends and holidays are not counted.</span>
        </div>
        <Button onClick={() => setApplying(true)}><Plus size={14} /> Apply for leave</Button>
      </div>
      <QueryState query={balances}>
        {(rows) => (
          <div className="leave-balance-grid">
            {rows.map((b) => (
              <Card key={b.leaveTypeId} className="leave-balance-card">
                <span className="leave-balance-card__type">{b.name} · {b.code}</span>
                <span className="leave-balance-card__num">{b.unlimited ? '∞' : b.available} {!b.unlimited && <small>/ {b.total}</small>}</span>
                <span className="muted">{b.used} used{b.pending ? ` · ${b.pending} pending` : ''}{b.carriedForward ? ` · ${b.carriedForward} carried fwd` : ''}</span>
              </Card>
            ))}
          </div>
        )}
      </QueryState>
      <QueryState query={requests}>
        {(rows) => (
          <DataTable rows={rows} empty="You haven’t applied for leave yet." columns={[
            { key: 'code', label: 'Ref', mono: true },
            { key: 'type', label: 'Type', render: (r) => r.leaveType.name },
            { key: 'dates', label: 'Dates', render: range },
            { key: 'days', label: 'Days', render: days },
            { key: 'reason', label: 'Reason' },
            { key: 'status', label: 'Status', render: stageOrStatus },
            { key: 'note', label: 'Note', render: (r) => r.hrNote ?? r.managerNote ?? '—' },
            { key: 'act', label: '', align: 'right', render: (r) => (
              (r.status === 'PENDING' || (r.status === 'APPROVED' && r.fromDate.slice(0, 10) > today)) &&
                <Button variant="ghost" size="sm" onClick={() => setCancelling(r)}>Cancel</Button>
            ) },
          ]} />
        )}
      </QueryState>
      {applying && <ApplyModal balances={balances.data ?? []} onClose={() => setApplying(false)} />}
      {cancelling && (
        <ConfirmDialog title="Cancel leave request" message={`Cancel ${cancelling.code} (${range(cancelling)})? The days return to your balance.`} danger confirmLabel="Cancel request"
          onConfirm={async () => { await api.post(`/leave/requests/${cancelling.id}/cancel`); qc.invalidateQueries({ queryKey: ['leave'] }); qc.invalidateQueries({ queryKey: ['attendance'] }); toast.success('Leave cancelled'); }}
          onClose={() => setCancelling(null)} />
      )}
    </>
  );
}

function ApplyModal({ balances, onClose }) {
  const types = useQuery({ queryKey: ['leave', 'types', false], queryFn: () => api.get('/leave/types') });
  const [f, setF] = useState({ leaveTypeId: '', fromDate: todayIso(), toDate: todayIso(), halfDay: false, reason: '' });
  const [error, setError] = useState(null);
  const type = types.data?.find((t) => t.id === f.leaveTypeId);
  const balance = balances.find((b) => b.leaveTypeId === f.leaveTypeId);
  const save = useSave(() => api.post('/leave/requests', { ...f, toDate: f.halfDay ? f.fromDate : f.toDate, reason: f.reason.trim() }), {
    refresh: [['leave']],
    message: (r) => `${r.code} submitted for approval`,
    onDone: onClose,
    onError: (e) => setError(e.message),
  });
  const set = (k) => (e) => setF((s) => ({ ...s, [k]: e.target.type === 'checkbox' ? e.target.checked : e.target.value }));

  return (
    <Modal title="Apply for leave" onClose={onClose} footer={<>
      <Button variant="ghost" onClick={onClose}>Cancel</Button>
      <Button loading={save.isPending} disabled={!f.leaveTypeId || f.reason.trim().length < 3} onClick={() => save.mutate()}>Submit</Button>
    </>}>
      {error && <div className="form-error">{error}</div>}
      <div className="form-grid">
        <Field label="Leave type" full>
          <Select value={f.leaveTypeId} onChange={(v) => setF((s) => ({ ...s, leaveTypeId: v, halfDay: false }))} placeholder="Select…"
            options={(types.data ?? []).map((t) => {
              const b = balances.find((x) => x.leaveTypeId === t.id);
              return { value: t.id, label: `${t.name} (${t.code})${b && !b.unlimited ? ` — ${b.available} available` : ''}` };
            })} />
        </Field>
        <Field label="From"><input type="date" value={f.fromDate} onChange={(e) => setF((s) => ({ ...s, fromDate: e.target.value, toDate: s.toDate < e.target.value ? e.target.value : s.toDate }))} /></Field>
        <Field label="To"><input type="date" value={f.halfDay ? f.fromDate : f.toDate} min={f.fromDate} disabled={f.halfDay} onChange={set('toDate')} /></Field>
        {type?.allowHalfDay && (
          <Field full><label className="check-row"><input type="checkbox" checked={f.halfDay} onChange={set('halfDay')} /> Half day</label></Field>
        )}
        <Field label="Reason" full><textarea rows={3} value={f.reason} onChange={set('reason')} /></Field>
      </div>
      {type && (
        <p className="muted">
          {type.isPaid ? 'Paid leave.' : 'Unpaid — salary is deducted for these days.'}
          {type.minNoticeHours ? ` Needs ${type.minNoticeHours} hours’ notice.` : ''}
          {balance && !balance.unlimited ? ` ${balance.available} day(s) available.` : ''}
          {' '}Goes to your manager first, then HR.
        </p>
      )}
    </Modal>
  );
}
