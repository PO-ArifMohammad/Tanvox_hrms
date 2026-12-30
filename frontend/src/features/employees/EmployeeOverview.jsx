import { date, dateTime, fullName } from '../../lib/format';
import { label } from '../../lib/labels';

export function Overview({ e }) {
  const sensitive = 'bankAccount' in e;
  return (
    <dl className="kv-grid">
      <div><dt>Work email</dt><dd>{e.email}</dd></div>
      <div><dt>Mobile</dt><dd>{e.mobile}</dd></div>
      <div><dt>Reports to</dt><dd>{e.manager ? `${fullName(e.manager)} (${e.manager.code})` : '—'}</dd></div>
      <div><dt>Direct reports</dt><dd>{e.reports?.length ? e.reports.map(fullName).join(', ') : '—'}</dd></div>
      <div><dt>Joined on</dt><dd>{date(e.joinedOn)}</dd></div>
      <div><dt>Employment type</dt><dd>{label(e.employmentType)}</dd></div>
      <div><dt>Shift</dt><dd>{label(e.shift)}</dd></div>
      {e.exitedOn && <div><dt>{e.status === 'EXITED' ? 'Exited on' : 'Last working day'}</dt><dd>{date(e.exitedOn)} — {e.exitReason}</dd></div>}
      <div><dt>Gender</dt><dd>{e.gender ?? '—'}</dd></div>
      {sensitive && (
        <>
          <div><dt>Date of birth</dt><dd>{date(e.dateOfBirth)}</dd></div>
          <div><dt>Address</dt><dd>{e.address ?? '—'}</dd></div>
          {e.employmentType === 'FULL_TIME' && <div><dt>Aadhaar</dt><dd className="mono">{e.aadhaar ? `XXXX XXXX ${e.aadhaar.slice(-4)}` : '—'}</dd></div>}
          <div><dt>PAN</dt><dd className="mono">{e.pan ?? '—'}</dd></div>
          <div><dt>UAN</dt><dd className="mono">{e.uan ?? '—'}</dd></div>
          <div><dt>ESI number</dt><dd className="mono">{e.esiNumber ?? '—'}</dd></div>
          <div><dt>Tax regime</dt><dd>{label(e.taxRegime)}</dd></div>
          <div><dt>Bank</dt><dd>{e.bankName ?? '—'}</dd></div>
          <div><dt>Account / IFSC</dt><dd className="mono">{e.bankAccount ?? '—'} / {e.ifsc ?? '—'}</dd></div>
        </>
      )}
      {e.account && (
        <>
          <div><dt>Portal role</dt><dd>{label(e.account.role)}{e.account.extraPermissions?.includes('announcements.publish') ? ' · can post announcements' : ''}</dd></div>
          <div><dt>Login</dt><dd>{e.account.isActive ? 'Active' : 'Disabled'} · last sign-in {dateTime(e.account.lastLoginAt)}{e.account.mustChangePassword ? ' · temporary password' : ''}</dd></div>
        </>
      )}
    </dl>
  );
}
