import { Lock } from 'lucide-react';
import { useState } from 'react';
import { Button, Field } from '../../components/ui/Controls';
import Modal from '../../components/ui/Modal';
import { api } from '../../lib/api';

import { rememberPin } from './project-pins';

/** Asks for a project's PIN, checks it with the server and remembers it on success. */
export function PinPrompt({ project, onUnlocked, onClose }) {
  const [pin, setPin] = useState('');
  const [error, setError] = useState(null);
  const [busy, setBusy] = useState(false);
  const submit = async () => {
    setBusy(true);
    setError(null);
    try {
      await api.post(`/projects/${project.id}/unlock`, { pin });
      rememberPin(project.id, pin);
      onUnlocked();
    } catch (e) {
      setError(e.message);
    } finally {
      setBusy(false);
    }
  };
  return (
    <Modal title={<><Lock size={14} /> {project.code} · {project.name}</>} onClose={onClose} footer={<>
      <Button variant="ghost" onClick={onClose}>Cancel</Button>
      <Button loading={busy} disabled={!/^\d{4,8}$/.test(pin)} onClick={submit}>Unlock</Button>
    </>}>
      <p className="muted" style={{ marginTop: 0 }}>
        You’re not on this project. Enter its security PIN to see its tasks{project.pinSet === false ? ' — no PIN has been set yet, so ask the project lead to set one' : ''}.
      </p>
      {error && <div className="form-error" role="alert">{error}</div>}
      <form onSubmit={(e) => { e.preventDefault(); if (/^\d{4,8}$/.test(pin)) submit(); }}>
        <Field label="Security PIN">
          <input type="password" inputMode="numeric" autoComplete="off" maxLength={8} value={pin} onChange={(e) => setPin(e.target.value.replace(/\D/g, ''))} autoFocus />
        </Field>
      </form>
    </Modal>
  );
}

/** Lets the project lead / a manager on the project set the PIN outsiders must enter. */
export function SetPinModal({ project, onClose, onDone }) {
  const [pin, setPin] = useState('');
  const [confirm, setConfirm] = useState('');
  const [error, setError] = useState(null);
  const [busy, setBusy] = useState(false);
  const valid = /^\d{4,8}$/.test(pin) && pin === confirm;
  const save = async () => {
    setBusy(true);
    setError(null);
    try {
      await api.put(`/projects/${project.id}/pin`, { pin });
      onDone?.();
      onClose();
    } catch (e) {
      setError(e.message);
    } finally {
      setBusy(false);
    }
  };
  return (
    <Modal title={`${project.pinSet ? 'Change' : 'Set'} security PIN · ${project.code}`} onClose={onClose} footer={<>
      <Button variant="ghost" onClick={onClose}>Cancel</Button>
      <Button loading={busy} disabled={!valid} onClick={save}>Save PIN</Button>
    </>}>
      <p className="muted" style={{ marginTop: 0 }}>People who are not on this project must enter this PIN to see its tasks. Share it only with people who need it.</p>
      {error && <div className="form-error" role="alert">{error}</div>}
      <div className="form-grid">
        <Field label="New PIN (4–8 digits)"><input type="password" inputMode="numeric" autoComplete="new-password" maxLength={8} value={pin} onChange={(e) => setPin(e.target.value.replace(/\D/g, ''))} /></Field>
        <Field label="Confirm PIN"><input type="password" inputMode="numeric" autoComplete="new-password" maxLength={8} value={confirm} onChange={(e) => setConfirm(e.target.value.replace(/\D/g, ''))} /></Field>
      </div>
      {confirm && pin !== confirm && <p className="muted">PINs don’t match.</p>}
    </Modal>
  );
}
