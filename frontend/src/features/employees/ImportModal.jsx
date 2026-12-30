import { Download } from 'lucide-react';
import { useState } from 'react';
import DataTable from '../../components/DataTable';
import StatusStamp from '../../components/StatusStamp';
import { Button, Field } from '../../components/ui/Controls';
import Modal from '../../components/ui/Modal';
import { api, download } from '../../lib/api';
import { useSave } from '../../lib/use-save';

export default function ImportModal({ onClose }) {
  const [file, setFile] = useState(null);
  const [error, setError] = useState(null);
  const run = useSave(() => {
    const form = new FormData();
    form.append('file', file);
    return api.upload('/employees/import', form);
  }, {
    refresh: [['employees']],
    onError: (e) => setError(e.message),
  });
  const result = run.data;

  return (
    <Modal title="Import employees from CSV" size="wide" onClose={onClose} footer={
      result ? <Button onClick={onClose}>Done</Button> : <>
        <Button variant="ghost" onClick={onClose}>Cancel</Button>
        <Button loading={run.isPending} disabled={!file} onClick={() => run.mutate()}>Import</Button>
      </>
    }>
      {error && <div className="form-error">{error}</div>}
      {!result ? (
        <div className="stack">
          <p style={{ margin: 0, fontSize: 13.5 }}>
            Upload a CSV with one employee per row. Departments and designations must match existing names; managers are matched by e-mail. The role column takes PROJECT_MANAGER, PROJECT_LEAD, TEAM_LEAD, BDM, BDE, MARKETING, DIGITAL_MARKETING, SALES, PRODUCTION_OFFICER or EMPLOYEE.
            Each row is created independently — rows with errors are reported and skipped.
          </p>
          <div><button className="btn btn--ghost btn--sm" onClick={() => download('/employees/import/template', 'employee-import-template.csv')}><Download size={13} /> Download template</button></div>
          <Field label="CSV file (max 2 MB)"><input type="file" accept=".csv,text/csv" onChange={(e) => setFile(e.target.files?.[0] ?? null)} /></Field>
        </div>
      ) : (
        <div className="stack">
          <div className="banner banner--ledger">{result.created} created · {result.failed} failed. Temporary passwords are shown once — copy them now.</div>
          <DataTable
            rowKey="row"
            rows={result.results}
            columns={[
              { key: 'row', label: 'Row', mono: true },
              { key: 'email', label: 'Email' },
              { key: 'ok', label: 'Result', render: (r) => <StatusStamp tone={r.ok ? 'approved' : 'clay'}>{r.ok ? r.code : 'Failed'}</StatusStamp> },
              { key: 'detail', label: 'Temp password / error', render: (r) => (r.ok ? <span className="mono">{r.tempPassword}</span> : <span className="text-clay">{r.error}</span>) },
            ]}
          />
        </div>
      )}
    </Modal>
  );
}
