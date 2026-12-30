import { useState } from 'react';
import Modal from './Modal';
import { Button, Field } from './Controls';

/** Confirmation with optional required note (e.g. rejection reason). */
export default function ConfirmDialog({ title, message, confirmLabel = 'Confirm', danger, noteLabel, noteRequired, onConfirm, onClose }) {
  const [note, setNote] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(null);
  const submit = async () => {
    if (noteRequired && note.trim().length < 3) return setError('Please add a short note.');
    setBusy(true);
    setError(null);
    try {
      await onConfirm(note.trim() || undefined);
      onClose();
    } catch (e) {
      setError(e.message);
      setBusy(false);
    }
  };
  return (
    <Modal
      title={title}
      onClose={onClose}
      footer={<>
        <Button variant="ghost" onClick={onClose}>Cancel</Button>
        <Button variant={danger ? 'danger' : 'primary'} loading={busy} onClick={submit}>{confirmLabel}</Button>
      </>}
    >
      {error && <div className="form-error">{error}</div>}
      {message && <p style={{ marginTop: 0, fontSize: 13.5 }}>{message}</p>}
      {noteLabel && (
        <Field label={noteLabel} full>
          <textarea rows={3} value={note} onChange={(e) => setNote(e.target.value)} maxLength={500} />
        </Field>
      )}
    </Modal>
  );
}
