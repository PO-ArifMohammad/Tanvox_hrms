import { Copy } from 'lucide-react';
import Modal from './Modal';
import { useToast } from './toast-context';

/** Shows a one-time temporary password. It is never retrievable again. */
export default function CredentialsModal({ title = 'Login created', email, password, note, onClose }) {
  const toast = useToast();
  const copy = async () => {
    await navigator.clipboard.writeText(`Email: ${email}\nTemporary password: ${password}`);
    toast.success('Copied to clipboard');
  };
  return (
    <Modal title={title} onClose={onClose} footer={<button className="btn btn--primary" onClick={onClose}>Done</button>}>
      <p style={{ marginTop: 0, fontSize: 13.5 }}>{note ?? 'Share these credentials securely. The user must choose a new password at first sign-in.'}</p>
      <dl className="kv-grid" style={{ marginBottom: 14 }}>
        <div><dt>Email</dt><dd>{email}</dd></div>
      </dl>
      <div className="secret-box">
        <span>{password}</span>
        <button className="btn btn--ghost btn--sm" onClick={copy}><Copy size={13} /> Copy</button>
      </div>
      <p className="muted">This password is shown only once. A welcome e-mail has also been sent if e-mail is configured.</p>
    </Modal>
  );
}
