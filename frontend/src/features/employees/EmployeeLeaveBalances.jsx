import { useQuery } from '@tanstack/react-query';
import { useState } from 'react';
import { useAuth } from '../../auth/auth-context';
import { P } from '../../auth/permissions';
import DataTable from '../../components/DataTable';
import { Button, Field, Select } from '../../components/ui/Controls';
import Modal from '../../components/ui/Modal';
import { QueryState } from '../../components/ui/States';
import { api } from '../../lib/api';
import { useSave } from '../../lib/use-save';

export function LeaveBalances({ employee }) {
  const { can } = useAuth();
  const periods = useQuery({ queryKey: ['leave', 'periods'], queryFn: () => api.get('/leave/periods'), staleTime: 5 * 60_000 });
  const [picked, setPicked] = useState(null);
  const period = picked ?? periods.data?.current;
  const periodLabel = periods.data?.periods.find((p) => p.key === period)?.label ?? '';
  const [adjusting, setAdjusting] = useState(null);
  const q = useQuery({ queryKey: ['leave', 'balances', employee.id, period], queryFn: () => api.get(`/leave/balances/${employee.id}`, { period }), enabled: !!period });
  return (
    <div className="stack">
      <div className="inline">
        {periods.data && <Select className="select-sm" value={String(period)} onChange={(v) => setPicked(Number(v))} options={periods.data.periods.map((p) => ({ value: String(p.key), label: p.label }))} />}
      </div>
      <QueryState query={q}>
        {(rows) => (
          <DataTable
            rowKey="leaveTypeId"
            rows={rows}
            columns={[
              { key: 'name', label: 'Leave type', render: (r) => <><strong>{r.name}</strong> <span className="muted mono">{r.code}</span></> },
              { key: 'allocated', label: 'Allocated', align: 'right', render: (r) => (r.unlimited ? '∞' : r.allocated) },
              { key: 'carriedForward', label: 'Carried fwd', align: 'right' },
              { key: 'adjusted', label: 'Adjusted', align: 'right' },
              { key: 'used', label: 'Used', align: 'right' },
              { key: 'pending', label: 'Pending', align: 'right' },
              { key: 'available', label: 'Available', align: 'right', render: (r) => <strong>{r.unlimited ? '∞' : r.available}</strong> },
              can(P.LeaveManageBalances) && { key: 'act', label: '', align: 'right', render: (r) => !r.unlimited && <Button variant="ghost" size="sm" onClick={() => setAdjusting(r)}>Adjust</Button> },
            ].filter(Boolean)}
          />
        )}
      </QueryState>
      {adjusting && <AdjustModal employee={employee} balance={adjusting} period={period} periodLabel={periodLabel} onClose={() => setAdjusting(null)} />}
    </div>
  );
}

function AdjustModal({ employee, balance, period, periodLabel, onClose }) {
  const [days, setDays] = useState('');
  const [reason, setReason] = useState('');
  const [error, setError] = useState(null);
  const save = useSave(() => api.post('/leave/balances/adjust', { employeeId: employee.id, leaveTypeId: balance.leaveTypeId, period, days: Number(days), reason }), {
    refresh: [['leave']],
    message: 'Balance adjusted',
    onDone: onClose,
    onError: (e) => setError(e.message),
  });
  return (
    <Modal title={`Adjust ${balance.name} — ${periodLabel}`} onClose={onClose} footer={<>
      <Button variant="ghost" onClick={onClose}>Cancel</Button>
      <Button loading={save.isPending} disabled={!days || reason.length < 3} onClick={() => save.mutate()}>Apply adjustment</Button>
    </>}>
      {error && <div className="form-error">{error}</div>}
      <div className="form-grid">
        <Field label="Days (+ to credit, − to debit)" hint="Use for comp-off credits or corrections. Half days allowed."><input type="number" step="0.5" value={days} onChange={(e) => setDays(e.target.value)} /></Field>
        <Field label="Currently available"><input value={balance.available} disabled /></Field>
        <Field label="Reason" full><textarea rows={2} value={reason} onChange={(e) => setReason(e.target.value)} placeholder="Worked on Saturday 14 Dec for release" /></Field>
      </div>
    </Modal>
  );
}
