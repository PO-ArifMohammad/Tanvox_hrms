import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Plus, Trash2 } from 'lucide-react';
import { useState } from 'react';
import DataTable from '../../components/DataTable';
import StatusStamp from '../../components/StatusStamp';
import ConfirmDialog from '../../components/ui/ConfirmDialog';
import { Button } from '../../components/ui/Controls';
import { QueryState } from '../../components/ui/States';
import { useToast } from '../../components/ui/toast-context';
import { api } from '../../lib/api';
import { date } from '../../lib/format';
import { dropRow, showEarly } from '../../lib/optimistic';
import { useSave } from '../../lib/use-save';

export default function HolidaysTab() {
  const qc = useQueryClient();
  const toast = useToast();
  const [year, setYear] = useState(new Date().getFullYear());
  const [f, setF] = useState({ date: '', name: '', optional: false });
  const [deleting, setDeleting] = useState(null);
  const q = useQuery({ queryKey: ['org', 'holidays', year], queryFn: () => api.get('/organization/holidays', { year }) });
  const add = useSave(() => api.post('/organization/holidays', { ...f, name: f.name.trim() }), {
    refresh: [['org', 'holidays']],
    message: 'Holiday added',
    onDone: () => setF({ date: '', name: '', optional: false }),
  });
  return (
    <>
      <div className="page-toolbar">
        <div className="inline">
          {[year - 1, year, year + 1].map((y) => <button key={y} className={`chip-filter ${y === year ? 'is-active' : ''}`} onClick={() => setYear(y)}>{y}</button>)}
        </div>
        <div className="inline">
          <input type="date" value={f.date} onChange={(e) => setF({ ...f, date: e.target.value })} aria-label="Date" />
          <input placeholder="Holiday name" value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} maxLength={80} />
          <label className="check-row"><input type="checkbox" checked={f.optional} onChange={(e) => setF({ ...f, optional: e.target.checked })} /> Optional</label>
          <Button loading={add.isPending} disabled={!f.date || f.name.trim().length < 2} onClick={() => add.mutate()}><Plus size={14} /> Add</Button>
        </div>
      </div>
      <QueryState query={q} empty={(d) => !d.length} emptyTitle={`No holidays for ${year}`} emptyBody="Add the company’s holiday calendar — holidays are excluded from leave counts and attendance.">
        {(rows) => (
          <DataTable rows={rows} columns={[
            { key: 'date', label: 'Date', render: (h) => date(h.date), sortable: true },
            { key: 'day', label: 'Day', render: (h) => new Date(h.date).toLocaleDateString('en-IN', { weekday: 'long', timeZone: 'UTC' }) },
            { key: 'name', label: 'Holiday', render: (h) => <strong>{h.name}</strong> },
            { key: 'optional', label: 'Type', render: (h) => (h.optional ? <StatusStamp tone="ochre">Optional</StatusStamp> : <StatusStamp tone="approved">Mandatory</StatusStamp>) },
            { key: 'act', label: '', align: 'right', render: (h) => <button className="icon-action icon-action--reject" title="Delete" onClick={() => setDeleting(h)}><Trash2 size={13} /></button> },
          ]} />
        )}
      </QueryState>
      {deleting && (
        <ConfirmDialog title="Remove holiday" message={`Remove ${deleting.name} (${date(deleting.date)})?`} danger confirmLabel="Remove"
          onConfirm={async () => {
            const early = await showEarly(qc, [[['org', 'holidays'], dropRow(deleting.id)]]);
            try {
              await api.del(`/organization/holidays/${deleting.id}`);
              toast.success('Holiday removed');
            } catch (e) {
              early.undo();
              throw e;
            } finally {
              qc.invalidateQueries({ queryKey: ['org', 'holidays'] });
            }
          }}
          onClose={() => setDeleting(null)} />
      )}
    </>
  );
}
