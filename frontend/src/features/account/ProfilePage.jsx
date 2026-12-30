import { useQuery } from '@tanstack/react-query';
import { KeyRound } from 'lucide-react';
import { useState } from 'react';
import { Link } from 'react-router-dom';
import { useAuth } from '../../auth/auth-context';
import Page from '../../components/Page';
import { Card, SectionLabel } from '../../components/Primitives';
import StatusStamp from '../../components/StatusStamp';
import { Button, Field, Person } from '../../components/ui/Controls';
import { QueryState } from '../../components/ui/States';
import { api } from '../../lib/api';
import { date, dateTime, fullName } from '../../lib/format';
import { label } from '../../lib/labels';
import { useSave } from '../../lib/use-save';

const mask = (v) => (v ? `•••• ${String(v).slice(-4)}` : '—');

export default function ProfilePage() {
  const { user } = useAuth();
  return (
    <Page title="My profile" eyebrow="Account">
      <div className="inline mb-24">
        <Person name={user.name} sub={`${user.roleLabel} · ${user.email}`} />
        <div className="spacer" />
        <Link className="btn btn--ghost" to="/change-password"><KeyRound size={14} /> Change password</Link>
      </div>
      {user.employee ? <EmployeeProfile /> : (
        <Card className="card-pad"><p className="muted" style={{ margin: 0 }}>Platform administrator account — not linked to a company employee record.</p></Card>
      )}
    </Page>
  );
}

function EmployeeProfile() {
  const q = useQuery({ queryKey: ['employees', 'me'], queryFn: () => api.get('/employees/me') });
  return <QueryState query={q}>{(e) => <ProfileDetails e={e} />}</QueryState>;
}

function ProfileDetails({ e }) {
  const [form, setForm] = useState({ mobile: e.mobile ?? '', address: e.address ?? '' });
  const save = useSave(() => api.patch('/employees/me', { mobile: form.mobile.trim(), address: form.address.trim() || null }), {
    refresh: [['employees']],
    message: 'Contact details updated',
  });
  const dirty = form.mobile !== (e.mobile ?? '') || form.address !== (e.address ?? '');

  return (
    <div className="dash-grid-2">
      <Card className="card-pad">
        <SectionLabel index="01">Employment</SectionLabel>
        <dl className="kv-grid">
          <div><dt>Employee ID</dt><dd className="mono">{e.code}</dd></div>
          <div><dt>Status</dt><dd><StatusStamp status={e.status} /></dd></div>
          <div><dt>Department</dt><dd>{e.department?.name}</dd></div>
          <div><dt>Designation</dt><dd>{e.designation?.name}</dd></div>
          <div><dt>Reports to</dt><dd>{e.manager ? fullName(e.manager) : '—'}</dd></div>
          <div><dt>Joined on</dt><dd>{date(e.joinedOn)}</dd></div>
          <div><dt>Employment type</dt><dd>{label(e.employmentType)}</dd></div>
          <div><dt>Tax regime</dt><dd>{label(e.taxRegime)} <Link className="link-btn" to="/payslip?tab=tax">change</Link></dd></div>
          <div><dt>Last sign-in</dt><dd>{dateTime(e.account?.lastLoginAt)}</dd></div>
          <div><dt>Direct reports</dt><dd>{e.reports?.length ? e.reports.map(fullName).join(', ') : '—'}</dd></div>
        </dl>
      </Card>
      <div className="stack">
        <Card className="card-pad">
          <SectionLabel index="02">Contact details</SectionLabel>
          <div className="form-grid">
            <Field label="Work email" full><input value={e.email} disabled /></Field>
            <Field label="Mobile" full><input value={form.mobile} onChange={(ev) => setForm({ ...form, mobile: ev.target.value })} /></Field>
            <Field label="Address" full><textarea rows={3} value={form.address} onChange={(ev) => setForm({ ...form, address: ev.target.value })} /></Field>
          </div>
          <div className="inline" style={{ marginTop: 14, justifyContent: 'flex-end' }}>
            <Button loading={save.isPending} disabled={!dirty} onClick={() => save.mutate()}>Save changes</Button>
          </div>
        </Card>
        <Card className="card-pad">
          <SectionLabel index="03">Statutory &amp; bank</SectionLabel>
          <dl className="kv-grid">
            <div><dt>PAN</dt><dd className="mono">{mask(e.pan)}</dd></div>
            <div><dt>UAN</dt><dd className="mono">{mask(e.uan)}</dd></div>
            <div><dt>Bank</dt><dd>{e.bankName ?? '—'}</dd></div>
            <div><dt>Account</dt><dd className="mono">{mask(e.bankAccount)}</dd></div>
          </dl>
          <p className="muted" style={{ marginBottom: 0 }}>To change statutory or bank details, contact HR — they are verified before payroll.</p>
        </Card>
      </div>
    </div>
  );
}
