import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Pencil, Plus } from 'lucide-react';
import { useState } from 'react';
import DataTable from '../../components/DataTable';
import StatusStamp from '../../components/StatusStamp';
import { Button } from '../../components/ui/Controls';
import { QueryState } from '../../components/ui/States';
import { api } from '../../lib/api';
import { patchRow } from '../../lib/optimistic';
import { useSave } from '../../lib/use-save';

export default function DesignationsTab() {
  const qc = useQueryClient();
  const [name, setName] = useState('');
  const [renaming, setRenaming] = useState(null);
  const q = useQuery({ queryKey: ['org', 'designations', 'all'], queryFn: () => api.get('/organization/designations', { all: true }) });
  const refresh = () => qc.invalidateQueries({ queryKey: ['org'] });
  const add = useSave(() => api.post('/organization/designations', { name: name.trim() }), {
    message: 'Designation added',
    onDone: () => { setName(''); refresh(); },
  });
  const patch = useSave(({ id, ...body }) => api.patch(`/organization/designations/${id}`, body), {
    optimistic: [[['org', 'designations'], (old, { id, ...body }) => { setRenaming(null); return patchRow(id, body)(old); }]],
    refresh: [['org']],
  });
  return (
    <>
      <div className="page-toolbar">
        <div className="inline">
          <input placeholder="New designation, e.g. Senior Analyst" value={name} onChange={(e) => setName(e.target.value)} maxLength={80} style={{ minWidth: 280 }}
            onKeyDown={(e) => e.key === 'Enter' && name.trim().length >= 2 && add.mutate()} />
          <Button loading={add.isPending} disabled={name.trim().length < 2} onClick={() => add.mutate()}><Plus size={14} /> Add</Button>
        </div>
      </div>
      <QueryState query={q}>
        {(rows) => (
          <DataTable rows={rows} columns={[
            { key: 'name', label: 'Designation', sortable: true, render: (d) => (renaming?.id === d.id
              ? <input autoFocus value={renaming.name} onChange={(e) => setRenaming({ ...renaming, name: e.target.value })}
                  onKeyDown={(e) => { if (e.key === 'Enter') patch.mutate({ id: d.id, name: renaming.name.trim() }); if (e.key === 'Escape') setRenaming(null); }} />
              : <strong>{d.name}</strong>) },
            { key: 'employees', label: 'Employees', align: 'right', render: (d) => d._count?.employees ?? 0 },
            { key: 'isActive', label: 'Status', render: (d) => <StatusStamp status={d.isActive ? 'ACTIVE' : 'INACTIVE'} /> },
            { key: 'act', label: '', align: 'right', render: (d) => (
              <div className="row-actions">
                {renaming?.id === d.id
                  ? <Button size="sm" onClick={() => patch.mutate({ id: d.id, name: renaming.name.trim() })}>Save</Button>
                  : <button className="icon-action" title="Rename" onClick={() => setRenaming({ id: d.id, name: d.name })}><Pencil size={13} /></button>}
                <Button variant="ghost" size="sm" onClick={() => patch.mutate({ id: d.id, isActive: !d.isActive })}>{d.isActive ? 'Deactivate' : 'Activate'}</Button>
              </div>
            ) },
          ]} />
        )}
      </QueryState>
    </>
  );
}
