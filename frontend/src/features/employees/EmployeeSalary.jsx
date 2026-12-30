import { useQuery } from '@tanstack/react-query';
import { useState } from 'react';
import { useAuth } from '../../auth/auth-context';
import { P } from '../../auth/permissions';
import DataTable from '../../components/DataTable';
import { Button, Field } from '../../components/ui/Controls';
import Modal from '../../components/ui/Modal';
import { QueryState } from '../../components/ui/States';
import { api } from '../../lib/api';
import { date, money, todayIso } from '../../lib/format';
import { useSave } from '../../lib/use-save';

export function Salary({ employee }) {
  const { can, user } = useAuth();
  // Nobody sets their own salary; the CEO or CFO sets it for people in HR.
  const canRevise = employee.id !== user?.employee?.id && (can(P.PayrollProcess) || (can(P.PayrollApprove) && employee.portalRole === 'HR_MANAGER'));
  const [adding, setAdding] = useState(false);
  const q = useQuery({ queryKey: ['salary', employee.id], queryFn: () => api.get(`/payroll/salary/${employee.id}`) });
  return (
    <QueryState query={q} empty={(d) => !d.length && !canRevise} emptyTitle="No salary structure">
      {(rows) => (
        <div className="stack">
          {canRevise && employee.status !== 'EXITED' && <div><Button size="sm" onClick={() => setAdding(true)}>Add salary revision</Button></div>}
          <DataTable
            rows={rows}
            empty="No salary structure yet — add one before running payroll."
            columns={[
              { key: 'effectiveFrom', label: 'Effective from', render: (r) => date(r.effectiveFrom) },
              { key: 'monthlyGross', label: 'Monthly gross', align: 'right', render: (r) => <strong>{money(r.monthlyGross)}</strong> },
              { key: 'basic', label: 'Basic', align: 'right', render: (r) => money(r.basic) },
              { key: 'hra', label: 'HRA', align: 'right', render: (r) => money(r.hra) },
              { key: 'conveyance', label: 'Conveyance', align: 'right', render: (r) => money(r.conveyance) },
              { key: 'otherAllowance', label: 'Other', align: 'right', render: (r) => money(r.otherAllowance) },
              { key: 'specialAllowance', label: 'Special', align: 'right', render: (r) => money(r.specialAllowance) },
              { key: 'annual', label: 'Annual CTC (gross)', align: 'right', render: (r) => money(r.monthlyGross * 12) },
            ]}
          />
          {adding && <SalaryRevisionModal employee={employee} onClose={() => setAdding(false)} />}
        </div>
      )}
    </QueryState>
  );
}

function SalaryRevisionModal({ employee, onClose }) {
  const [f, setF] = useState({ effectiveFrom: todayIso(), monthlyGross: '', basic: '', hra: '', conveyance: '', otherAllowance: '' });
  const [error, setError] = useState(null);
  const num = (v) => (v === '' ? undefined : Number(v));
  const save = useSave(() => api.post(`/payroll/salary/${employee.id}`, {
      effectiveFrom: f.effectiveFrom, monthlyGross: Number(f.monthlyGross), basic: num(f.basic), hra: num(f.hra), conveyance: num(f.conveyance), otherAllowance: num(f.otherAllowance),
    }), {
    refresh: [['salary', employee.id]],
    message: 'Salary revision saved',
    onDone: onClose,
    onError: (e) => setError(e.message),
  });
  const set = (k) => (e) => setF({ ...f, [k]: e.target.value });
  return (
    <Modal title="Salary revision" onClose={onClose} footer={<>
      <Button variant="ghost" onClick={onClose}>Cancel</Button>
      <Button loading={save.isPending} disabled={!f.monthlyGross} onClick={() => save.mutate()}>Save</Button>
    </>}>
      {error && <div className="form-error">{error}</div>}
      <div className="form-grid">
        <Field label="Effective from"><input type="date" value={f.effectiveFrom} onChange={set('effectiveFrom')} /></Field>
        <Field label="Monthly gross (₹) *"><input type="number" min="0" value={f.monthlyGross} onChange={set('monthlyGross')} /></Field>
        <Field label="Basic" hint="Blank = company default split"><input type="number" min="0" value={f.basic} onChange={set('basic')} /></Field>
        <Field label="HRA"><input type="number" min="0" value={f.hra} onChange={set('hra')} /></Field>
        <Field label="Conveyance"><input type="number" min="0" value={f.conveyance} onChange={set('conveyance')} /></Field>
        <Field label="Other allowance"><input type="number" min="0" value={f.otherAllowance} onChange={set('otherAllowance')} /></Field>
      </div>
      <p className="muted">Any remainder becomes Special Allowance. Payroll uses the structure in effect for each month.</p>
    </Modal>
  );
}
