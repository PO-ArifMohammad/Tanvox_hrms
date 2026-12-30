import { useQueryClient } from '@tanstack/react-query';
import { KeyRound, Megaphone, Pencil, UserMinus, UserX, UserCheck } from 'lucide-react';
import { useState } from 'react';
import { useAuth } from '../../auth/auth-context';
import { P } from '../../auth/permissions';
import ConfirmDialog from '../../components/ui/ConfirmDialog';
import { Button, Field, Select } from '../../components/ui/Controls';
import CredentialsModal from '../../components/ui/CredentialsModal';
import Modal from '../../components/ui/Modal';
import { useToast } from '../../components/ui/toast-context';
import { api } from '../../lib/api';
import { date, fullName, isoDay, todayIso } from '../../lib/format';
import { canCreateLogin, label, ROLES_THAT_PUBLISH, rolesToMoveTo } from '../../lib/labels';
import { useSave } from '../../lib/use-save';
import EmployeeFormModal from './EmployeeFormModal';

/** HR edits profiles; whoever creates a kind of login also changes its role, email, status and exit. */
export default function EmployeeActions({ e }) {
  const { user, can } = useAuth();
  const manage = can(P.EmployeesManage);
  const qc = useQueryClient();
  const toast = useToast();
  const [modal, setModal] = useState(null);
  const [creds, setCreds] = useState(null);
  const refresh = () => qc.invalidateQueries({ queryKey: ['employees'] });
  const exited = e.status === 'EXITED';
  const isMe = e.id === user?.employee?.id;
  const controlsLogin = !isMe && (e.account ? canCreateLogin(user?.role, e.account.role) : manage);
  const canMove = !isMe && !!e.account && rolesToMoveTo(user?.role, e.account.role).length > 0;

  return (
    <>
      {!exited && manage && <Button variant="ghost" size="sm" onClick={() => setModal('edit')}><Pencil size={13} /> Edit</Button>}
      {!exited && !manage && canMove && <Button variant="ghost" size="sm" onClick={() => setModal('login')}><Pencil size={13} /> Role &amp; login</Button>}
      {!exited && e.account && canCreateLogin(user?.role, e.account.role) && <Button variant="ghost" size="sm" onClick={() => setModal('reset')}><KeyRound size={13} /> Reset password</Button>}
      {manage && !exited && e.account && !ROLES_THAT_PUBLISH.includes(e.account.role) && (
        <Button variant="ghost" size="sm" onClick={async () => {
          const enable = !e.account.extraPermissions?.includes('announcements.publish');
          try {
            await api.post(`/employees/${e.id}/announcement-access`, { enabled: enable });
            refresh();
            toast.success(enable ? 'They can now post announcements' : 'Announcement posting removed');
          } catch (err) { toast.error(err); }
        }}><Megaphone size={13} /> {e.account.extraPermissions?.includes('announcements.publish') ? 'Remove announcement access' : 'Allow announcements'}</Button>
      )}
      {controlsLogin && e.status === 'ACTIVE' && <Button variant="ghost" size="sm" onClick={() => setModal('deactivate')}><UserX size={13} /> Deactivate</Button>}
      {controlsLogin && e.status === 'INACTIVE' && <Button variant="ghost" size="sm" onClick={() => setModal('activate')}><UserCheck size={13} /> Activate</Button>}
      {!exited && controlsLogin && <Button variant="danger" size="sm" onClick={() => setModal('exit')}><UserMinus size={13} /> {e.exitedOn ? 'Change exit' : 'Record exit'}</Button>}
      {!exited && controlsLogin && e.exitedOn && <Button variant="ghost" size="sm" onClick={() => setModal('cancelExit')}>Cancel exit</Button>}

      {modal === 'edit' && <EmployeeFormModal employee={e} onClose={() => setModal(null)} />}
      {modal === 'reset' && (
        <ConfirmDialog title="Reset password" message={`Issue a new temporary password for ${e.email}? Their current sessions will be signed out.`} confirmLabel="Reset password"
          onConfirm={async () => { const r = await api.post(`/employees/${e.id}/reset-password`); setCreds(r); }} onClose={() => setModal(null)} />
      )}
      {(modal === 'deactivate' || modal === 'activate') && (
        <ConfirmDialog
          title={modal === 'deactivate' ? 'Deactivate employee' : 'Activate employee'}
          message={modal === 'deactivate' ? 'They will no longer be able to sign in and will be left out of payroll until reactivated.' : 'Restores sign-in and includes them in payroll again.'}
          danger={modal === 'deactivate'}
          confirmLabel={modal === 'deactivate' ? 'Deactivate' : 'Activate'}
          onConfirm={async () => { await api.post(`/employees/${e.id}/status`, { status: modal === 'deactivate' ? 'INACTIVE' : 'ACTIVE' }); refresh(); toast.success('Status updated'); }}
          onClose={() => setModal(null)}
        />
      )}
      {modal === 'cancelExit' && (
        <ConfirmDialog title="Cancel exit" message={`${fullName(e)} stays with the company and keeps their login. The last working day (${date(e.exitedOn)}) is removed.`} confirmLabel="Cancel the exit"
          onConfirm={async () => { await api.post(`/employees/${e.id}/exit/cancel`); refresh(); toast.success('Exit cancelled'); }} onClose={() => setModal(null)} />
      )}
      {modal === 'login' && <LoginDetailsModal e={e} onClose={() => setModal(null)} />}
      {modal === 'exit' && <ExitModal e={e} onClose={() => setModal(null)} />}
      {creds && <CredentialsModal title="Temporary password issued" email={creds.email} password={creds.tempPassword} onClose={() => setCreds(null)} />}
    </>
  );
}

/** For the CEO and COO: the role and login email of the people whose logins they create. */
function LoginDetailsModal({ e, onClose }) {
  const { user } = useAuth();
  const ownsLogin = canCreateLogin(user?.role, e.account.role);
  const [role, setRole] = useState(e.account.role);
  const [email, setEmail] = useState(e.email);
  const [error, setError] = useState(null);
  const changes = { ...(role !== e.account.role ? { role } : {}), ...(email.trim() !== e.email ? { email: email.trim() } : {}) };
  const save = useSave(() => api.patch(`/employees/${e.id}`, changes), {
    refresh: [['employees']],
    message: 'Login details updated',
    onDone: onClose,
    onError: (err) => setError(err.message),
  });
  return (
    <Modal title={`Role & login — ${fullName(e)}`} onClose={onClose} footer={<>
      <Button variant="ghost" onClick={onClose}>Cancel</Button>
      <Button loading={save.isPending} disabled={!Object.keys(changes).length} onClick={() => save.mutate()}>Save</Button>
    </>}>
      {error && <div className="form-error" role="alert">{error}</div>}
      <div className="form-grid">
        <Field label="Portal role" hint="A new role signs them out so it takes effect."><Select value={role} onChange={setRole} options={[e.account.role, ...rolesToMoveTo(user?.role, e.account.role)].map((r) => ({ value: r, label: label(r) }))} /></Field>
        <Field label="Login email" hint={ownsLogin ? undefined : 'Changed by HR for this role.'}><input type="email" value={email} onChange={(ev) => setEmail(ev.target.value)} disabled={!ownsLogin} /></Field>
      </div>
    </Modal>
  );
}

function ExitModal({ e, onClose }) {
  const [f, setF] = useState({ exitedOn: isoDay(e.exitedOn) || todayIso(), reason: e.exitReason ?? '' });
  const leavesLater = f.exitedOn >= todayIso();
  const [error, setError] = useState(null);
  const save = useSave(() => api.post(`/employees/${e.id}/exit`, f), {
    refresh: [['employees']],
    message: leavesLater ? `Last working day of ${fullName(e)} recorded` : `${fullName(e)} marked as exited`,
    onDone: onClose,
    onError: (err) => setError(err.message),
  });
  return (
    <Modal title={`Record exit — ${fullName(e)}`} onClose={onClose} footer={<>
      <Button variant="ghost" onClick={onClose}>Cancel</Button>
      <Button variant="danger" loading={save.isPending} onClick={() => save.mutate()}>Confirm exit</Button>
    </>}>
      {error && <div className="form-error">{error}</div>}
      <p style={{ marginTop: 0, fontSize: 13.5 }}>{leavesLater ? 'They keep their login until the last working day has passed. After that it is disabled' : 'Their login is disabled now'}, direct reports move to their manager, and the final month’s salary is pro-rated to the last working day.</p>
      <div className="form-grid">
        <Field label="Last working day"><input type="date" value={f.exitedOn} onChange={(ev) => setF({ ...f, exitedOn: ev.target.value })} /></Field>
        <Field label="Reason" full><textarea rows={2} value={f.reason} onChange={(ev) => setF({ ...f, reason: ev.target.value })} placeholder="Resignation, end of contract…" /></Field>
      </div>
    </Modal>
  );
}
