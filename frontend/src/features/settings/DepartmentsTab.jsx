import { useQuery } from '@tanstack/react-query';
import { Pencil, Plus } from 'lucide-react';
import { useState } from 'react';
import DataTable from '../../components/DataTable';
import StatusStamp from '../../components/StatusStamp';
import { Button, Field, Select } from '../../components/ui/Controls';
import Modal from '../../components/ui/Modal';
import { QueryState } from '../../components/ui/States';
import { api } from '../../lib/api';
import { fullName } from '../../lib/format';
import { peopleOptions, usePeople } from '../../lib/lookups';
import { patchRow } from '../../lib/optimistic';
import { useSave } from '../../lib/use-save';

export default function DepartmentsTab() {
  const [editing, setEditing] = useState(null);
  const q = useQuery({ queryKey: ['org', 'departments', 'all'], queryFn: () => api.get('/organization/departments', { all: true }) });
  const toggle = useSave((d) => api.patch(`/organization/departments/${d.id}`, { isActive: !d.isActive }), {
    optimistic: [[['org', 'departments'], (old, d) => patchRow(d.id, { isActive: !d.isActive })(old)]],
    refresh: [['org']],
  });
  return (
    <>
      <div className="page-toolbar"><span className="muted">Inactive departments are hidden from forms but keep their history.</span><Button onClick={() => setEditing({})}><Plus size={14} /> Add department</Button></div>
      <QueryState query={q}>
        {(rows) => (
          <DataTable rows={rows} columns={[
            { key: 'code', label: 'Code', mono: true },
            { key: 'name', label: 'Department', sortable: true, render: (d) => <strong>{d.name}</strong> },
            { key: 'head', label: 'Head', render: (d) => (d.head ? fullName(d.head) : <span className="muted">—</span>) },
            { key: 'employees', label: 'Employees', align: 'right', render: (d) => d._count?.employees ?? 0 },
            { key: 'isActive', label: 'Status', render: (d) => <StatusStamp status={d.isActive ? 'ACTIVE' : 'INACTIVE'} /> },
            { key: 'act', label: '', align: 'right', render: (d) => (
              <div className="row-actions">
                <button className="icon-action" title="Edit" onClick={() => setEditing(d)}><Pencil size={13} /></button>
                <Button variant="ghost" size="sm" onClick={() => toggle.mutate(d)}>{d.isActive ? 'Deactivate' : 'Activate'}</Button>
              </div>
            ) },
          ]} />
        )}
      </QueryState>
      {editing && <DepartmentModal d={editing.id ? editing : null} onClose={() => setEditing(null)} />}
    </>
  );
}

function DepartmentModal({ d, onClose }) {
  const people = usePeople();
  const [f, setF] = useState({ name: d?.name ?? '', code: d?.code ?? '', headId: d?.headId ?? '' });
  const [error, setError] = useState(null);
  const save = useSave(() => {
    const body = { name: f.name.trim(), code: f.code.trim().toUpperCase(), headId: f.headId || (d ? null : undefined) };
    return d ? api.patch(`/organization/departments/${d.id}`, body) : api.post('/organization/departments', body);
  }, {
    refresh: [['org']],
    message: d ? 'Department updated' : 'Department added',
    onDone: onClose,
    onError: (e) => setError(e.message),
  });
  return (
    <Modal title={d ? `Edit ${d.name}` : 'Add department'} onClose={onClose} footer={<>
      <Button variant="ghost" onClick={onClose}>Cancel</Button>
      <Button loading={save.isPending} disabled={f.name.trim().length < 2 || !/^[A-Za-z]{2,6}$/.test(f.code.trim())} onClick={() => save.mutate()}>Save</Button>
    </>}>
      {error && <div className="form-error">{error}</div>}
      <div className="form-grid">
        <Field label="Name"><input value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} maxLength={60} /></Field>
        <Field label="Code" hint="2–6 letters, e.g. ENG"><input className="mono" value={f.code} onChange={(e) => setF({ ...f, code: e.target.value.toUpperCase() })} maxLength={6} /></Field>
        <Field label="Department head" full><Select value={f.headId} onChange={(v) => setF({ ...f, headId: v })} placeholder="— None —" options={peopleOptions(people.data)} /></Field>
      </div>
    </Modal>
  );
}
