import { useQuery } from '@tanstack/react-query';
import { Pencil, Plus } from 'lucide-react';
import { useState } from 'react';
import DataTable from '../../components/DataTable';
import StatusStamp from '../../components/StatusStamp';
import { Button, Field } from '../../components/ui/Controls';
import Modal from '../../components/ui/Modal';
import { QueryState } from '../../components/ui/States';
import { api } from '../../lib/api';
import { patchRow } from '../../lib/optimistic';
import { useSave } from '../../lib/use-save';

export default function LeaveTypesTab() {
  const [editing, setEditing] = useState(null);
  const q = useQuery({ queryKey: ['leave', 'types', true], queryFn: () => api.get('/leave/types', { all: true }) });
  const toggle = useSave((t) => api.patch(`/leave/types/${t.id}`, { isActive: !t.isActive }), {
    optimistic: [[['leave', 'types'], (old, t) => patchRow(t.id, { isActive: !t.isActive })(old)]],
    refresh: [['leave']],
  });
  const yes = (v) => (v ? '✓' : '—');
  return (
    <>
      <div className="page-toolbar"><span className="muted">Leave is allocated for each half of the financial year; carry-forward applies when a new half starts.</span><Button onClick={() => setEditing({})}><Plus size={14} /> Add leave type</Button></div>
      <QueryState query={q}>
        {(rows) => (
          <DataTable rows={rows} columns={[
            { key: 'code', label: 'Code', mono: true },
            { key: 'name', label: 'Leave type', render: (t) => <strong>{t.name}</strong> },
            { key: 'annualQuota', label: 'Quota / yr', align: 'right', render: (t) => (t.unlimited ? '∞' : t.annualQuota) },
            { key: 'isPaid', label: 'Paid', align: 'center', render: (t) => yes(t.isPaid) },
            { key: 'carry', label: 'Carry fwd', align: 'center', render: (t) => (t.carryForward ? `up to ${t.maxCarryForward}` : '—') },
            { key: 'allowHalfDay', label: 'Half day', align: 'center', render: (t) => yes(t.allowHalfDay) },
            { key: 'minNoticeHours', label: 'Notice', align: 'right', render: (t) => (t.minNoticeHours ? `${t.minNoticeHours}h` : '—') },
            { key: 'isActive', label: 'Status', render: (t) => <StatusStamp status={t.isActive ? 'ACTIVE' : 'INACTIVE'} /> },
            { key: 'act', label: '', align: 'right', render: (t) => (
              <div className="row-actions">
                <button className="icon-action" title="Edit" onClick={() => setEditing(t)}><Pencil size={13} /></button>
                <Button variant="ghost" size="sm" onClick={() => toggle.mutate(t)}>{t.isActive ? 'Deactivate' : 'Activate'}</Button>
              </div>
            ) },
          ]} />
        )}
      </QueryState>
      {editing && <LeaveTypeModal t={editing.id ? editing : null} onClose={() => setEditing(null)} />}
    </>
  );
}

function LeaveTypeModal({ t, onClose }) {
  const [f, setF] = useState({
    code: t?.code ?? '', name: t?.name ?? '', annualQuota: t?.annualQuota ?? 12, isPaid: t?.isPaid ?? true, unlimited: t?.unlimited ?? false,
    carryForward: t?.carryForward ?? false, maxCarryForward: t?.maxCarryForward ?? 0, allowHalfDay: t?.allowHalfDay ?? true,
    minNoticeHours: t?.minNoticeHours ?? 0, countsAsPresent: t?.countsAsPresent ?? false,
  });
  const [error, setError] = useState(null);
  const save = useSave(() => {
    const body = { ...f, code: f.code.toUpperCase(), name: f.name.trim(), annualQuota: Number(f.annualQuota), maxCarryForward: Number(f.maxCarryForward), minNoticeHours: Number(f.minNoticeHours) };
    return t ? api.patch(`/leave/types/${t.id}`, body) : api.post('/leave/types', body);
  }, {
    refresh: [['leave']],
    message: t ? 'Leave type updated' : 'Leave type added — balances created for everyone',
    onDone: onClose,
    onError: (e) => setError(e.message),
  });
  const chk = (k) => (e) => setF({ ...f, [k]: e.target.checked });
  return (
    <Modal title={t ? `Edit ${t.name}` : 'Add leave type'} onClose={onClose} footer={<>
      <Button variant="ghost" onClick={onClose}>Cancel</Button>
      <Button loading={save.isPending} disabled={!/^[A-Za-z]{2,6}$/.test(f.code) || f.name.trim().length < 2} onClick={() => save.mutate()}>Save</Button>
    </>}>
      {error && <div className="form-error">{error}</div>}
      <div className="form-grid">
        <Field label="Code" hint="2–6 letters, e.g. CL"><input className="mono" value={f.code} onChange={(e) => setF({ ...f, code: e.target.value.toUpperCase() })} maxLength={6} /></Field>
        <Field label="Name"><input value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} maxLength={40} /></Field>
        <Field label="Annual quota (days)"><input type="number" min="0" max="365" step="0.5" value={f.annualQuota} disabled={f.unlimited} onChange={(e) => setF({ ...f, annualQuota: e.target.value })} /></Field>
        <Field label="Minimum notice (hours)"><input type="number" min="0" max="720" value={f.minNoticeHours} onChange={(e) => setF({ ...f, minNoticeHours: e.target.value })} /></Field>
        <Field full>
          <div className="stack" style={{ gap: 8 }}>
            <label className="check-row"><input type="checkbox" checked={f.isPaid} onChange={chk('isPaid')} /> Paid leave (unpaid leave is deducted as LOP in payroll)</label>
            <label className="check-row"><input type="checkbox" checked={f.unlimited} onChange={chk('unlimited')} /> No quota limit</label>
            <label className="check-row"><input type="checkbox" checked={f.allowHalfDay} onChange={chk('allowHalfDay')} /> Allow half days</label>
            <label className="check-row"><input type="checkbox" checked={f.countsAsPresent} onChange={chk('countsAsPresent')} /> Counts as present (e.g. on-duty / work from home)</label>
            <label className="check-row"><input type="checkbox" checked={f.carryForward} onChange={chk('carryForward')} /> Unused days carry forward</label>
          </div>
        </Field>
        {f.carryForward && <Field label="Max days carried forward"><input type="number" min="0" max="365" value={f.maxCarryForward} onChange={(e) => setF({ ...f, maxCarryForward: e.target.value })} /></Field>}
      </div>
    </Modal>
  );
}
