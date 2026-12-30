import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Download, Trash2, Upload } from 'lucide-react';
import { useState } from 'react';
import DataTable from '../../components/DataTable';
import ConfirmDialog from '../../components/ui/ConfirmDialog';
import { Button, Select } from '../../components/ui/Controls';
import { QueryState } from '../../components/ui/States';
import { api, download } from '../../lib/api';
import { bytes, dateTime } from '../../lib/format';
import { useSave } from '../../lib/use-save';

const DOC_TYPES = ['Offer Letter', 'Appointment Letter', 'ID Proof', 'Address Proof', 'PAN Card', 'Educational Certificate', 'Experience Letter', 'Relieving Letter', 'Other'];

export function Documents({ employee }) {
  const qc = useQueryClient();
  const [type, setType] = useState(DOC_TYPES[0]);
  const [file, setFile] = useState(null);
  const [removing, setRemoving] = useState(null);
  const key = ['employees', employee.id, 'documents'];
  const q = useQuery({ queryKey: key, queryFn: () => api.get(`/employees/${employee.id}/documents`) });
  const upload = useSave(() => {
    const form = new FormData();
    form.append('type', type);
    form.append('file', file);
    return api.upload(`/employees/${employee.id}/documents`, form);
  }, {
    refresh: [key],
    message: 'Document uploaded',
    onDone: () => setFile(null),
  });
  return (
    <div className="stack">
      <div className="inline">
        <Select className="select-sm" value={type} onChange={setType} options={DOC_TYPES} />
        <input type="file" accept=".pdf,.png,.jpg,.jpeg,.doc,.docx" onChange={(e) => setFile(e.target.files?.[0] ?? null)} key={upload.isSuccess ? upload.submittedAt : 'f'} />
        <Button size="sm" loading={upload.isPending} disabled={!file} onClick={() => upload.mutate()}><Upload size={13} /> Upload</Button>
        <span className="muted">PDF, images or Word, up to 10 MB</span>
      </div>
      <QueryState query={q}>
        {(docs) => (
          <DataTable
            rows={docs}
            empty="No documents uploaded."
            columns={[
              { key: 'type', label: 'Type', render: (d) => <strong>{d.type}</strong> },
              { key: 'fileName', label: 'File' },
              { key: 'size', label: 'Size', mono: true, render: (d) => bytes(d.size) },
              { key: 'createdAt', label: 'Uploaded', render: (d) => dateTime(d.createdAt) },
              { key: 'act', label: '', align: 'right', render: (d) => (
                <div className="row-actions">
                  <button className="icon-action" title="Download" onClick={() => download(`/employees/${employee.id}/documents/${d.id}/download`, d.fileName)}><Download size={13} /></button>
                  <button className="icon-action icon-action--reject" title="Delete" onClick={() => setRemoving(d)}><Trash2 size={13} /></button>
                </div>
              ) },
            ]}
          />
        )}
      </QueryState>
      {removing && (
        <ConfirmDialog title="Delete document" message={`Delete “${removing.fileName}”? This cannot be undone.`} danger confirmLabel="Delete"
          onConfirm={async () => { await api.del(`/employees/${employee.id}/documents/${removing.id}`); qc.invalidateQueries({ queryKey: key }); }} onClose={() => setRemoving(null)} />
      )}
    </div>
  );
}
