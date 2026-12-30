import { useQuery, useQueryClient } from '@tanstack/react-query';
import { KeyRound, Plus } from 'lucide-react';
import { useState } from 'react';
import DataTable from '../../components/DataTable';
import StatusStamp from '../../components/StatusStamp';
import ConfirmDialog from '../../components/ui/ConfirmDialog';
import { Button, Field } from '../../components/ui/Controls';
import CredentialsModal from '../../components/ui/CredentialsModal';
import Modal from '../../components/ui/Modal';
import { QueryState } from '../../components/ui/States';
import { api } from '../../lib/api';
import { relative } from '../../lib/format';
import { label } from '../../lib/labels';
import { useSave } from '../../lib/use-save';

const EMPTY_CEO = { firstName: '', lastName: '', email: '', mobile: '' };

function lastSignIn(u) {
  if (u.lastLoginAt) return relative(u.lastLoginAt);
  return u.mustChangePassword ? 'Not yet (temporary password)' : 'Never';
}

/** The Super Admin creates (and resets) CEO logins only; the rest of leadership is created down the chain. */
export default function LeadershipLogins({ companyId }) {
  const qc = useQueryClient();
  const [adding, setAdding] = useState(false);
  const [resetting, setResetting] = useState(null);
  const [credentials, setCredentials] = useState(null);
  const key = ['platform', 'company', companyId, 'leadership'];
  const q = useQuery({ queryKey: key, queryFn: () => api.get(`/platform/companies/${companyId}/leadership`) });

  return (
    <>
      <div className="inline" style={{ marginBottom: 10 }}>
        <span className="muted">You create the CEO. CEO → CFO, COO, CTO, CIO · COO → HR Manager · HR → everyone else.</span>
        <div className="spacer" />
        <Button size="sm" onClick={() => setAdding(true)}><Plus size={13} /> Add CEO login</Button>
      </div>
      <QueryState query={q}>
        {(rows) => (
          <DataTable rows={rows} empty="No leadership logins yet." columns={[
            { key: 'name', label: 'Name', render: (u) => (u.employee ? <><strong>{u.employee.firstName} {u.employee.lastName}</strong><div className="muted mono">{u.employee.code}</div></> : '—') },
            { key: 'email', label: 'Email' },
            { key: 'role', label: 'Role', render: (u) => label(u.role) },
            { key: 'lastLoginAt', label: 'Last sign-in', render: lastSignIn },
            { key: 'isActive', label: 'Status', render: (u) => <StatusStamp status={u.isActive ? 'ACTIVE' : 'INACTIVE'} /> },
            { key: 'actions', label: '', render: (u) => u.role === 'CEO' && <Button size="sm" variant="ghost" onClick={(ev) => { ev.stopPropagation(); setResetting(u); }}><KeyRound size={13} /> Reset password</Button> },
          ]} />
        )}
      </QueryState>
      {adding && (
        <AddCeoModal companyId={companyId} onClose={() => setAdding(false)} onDone={(res) => {
          setAdding(false);
          qc.invalidateQueries({ queryKey: ['platform'] });
          setCredentials({ title: 'CEO login created', email: res.email, password: res.tempPassword, note: `${res.employeeCode} must change this password at first sign-in. Share it securely — it is not shown again.` });
        }} />
      )}
      {resetting && (
        <ConfirmDialog title="Reset CEO password" message={`Issue a new temporary password for ${resetting.email}? Their current sessions will be signed out.`} confirmLabel="Reset password"
          onConfirm={async () => {
            const r = await api.post(`/platform/companies/${companyId}/leadership/${resetting.id}/reset-password`);
            qc.invalidateQueries({ queryKey: key });
            setCredentials({ title: 'Temporary password issued', email: r.email, password: r.tempPassword });
          }}
          onClose={() => setResetting(null)} />
      )}
      {credentials && <CredentialsModal {...credentials} onClose={() => setCredentials(null)} />}
    </>
  );
}

function AddCeoModal({ companyId, onClose, onDone }) {
  const [f, setF] = useState(EMPTY_CEO);
  const [error, setError] = useState(null);
  const set = (k) => (e) => setF({ ...f, [k]: e.target.value });
  const save = useSave(() => api.post(`/platform/companies/${companyId}/ceo`, {
      firstName: f.firstName.trim(), lastName: f.lastName.trim(), email: f.email.trim(), mobile: f.mobile.trim(),
    }), {
    onDone: onDone,
    onError: (e) => setError(e.message),
  });
  const valid = f.firstName.trim() && f.lastName.trim() && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(f.email.trim()) && /^\+?[\d\s-]{8,20}$/.test(f.mobile.trim());

  return (
    <Modal title="Add CEO login" onClose={onClose} footer={<>
      <Button variant="ghost" onClick={onClose}>Cancel</Button>
      <Button loading={save.isPending} disabled={!valid} onClick={() => save.mutate()}>Create login</Button>
    </>}>
      {error && <div className="form-error" role="alert">{error}</div>}
      <p className="muted" style={{ marginTop: 0 }}>Creates the CEO’s employee record and a login with a temporary password.</p>
      <div className="form-grid">
        <Field label="First name *"><input value={f.firstName} onChange={set('firstName')} /></Field>
        <Field label="Last name *"><input value={f.lastName} onChange={set('lastName')} /></Field>
        <Field label="Work email *" hint="Used as the login."><input type="email" value={f.email} onChange={set('email')} /></Field>
        <Field label="Mobile *" hint="e.g. +91 98450 12345"><input value={f.mobile} onChange={set('mobile')} maxLength={20} /></Field>
      </div>
    </Modal>
  );
}
