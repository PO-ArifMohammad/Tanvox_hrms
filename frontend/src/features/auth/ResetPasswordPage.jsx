import { useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { Button, Field } from '../../components/ui/Controls';
import { api } from '../../lib/api';
import { AuthShell } from './LoginPage';
import { isStrong } from './password-rules';
import PasswordInput, { PasswordRules } from './PasswordInput';
import './Login.css';
import './AuthPages.css';

export default function ResetPasswordPage() {
  const [params] = useSearchParams();
  const token = params.get('token') ?? '';
  const [password, setPassword] = useState('');
  const [confirm, setConfirm] = useState('');
  const [done, setDone] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(null);

  const submit = async (e) => {
    e.preventDefault();
    if (password !== confirm) return setError('The two passwords do not match.');
    setBusy(true);
    setError(null);
    try {
      await api.post('/auth/reset-password', { token, newPassword: password });
      setDone(true);
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <AuthShell>
      <div className="ledger-card auth-card auth-single">
        <h3>Choose a new password</h3>
        {!token && (
          <p className="lead">This reset link is incomplete. <Link to="/forgot-password">Request a new one</Link>.</p>
        )}
        {token && done && (
          <>
            <p className="lead">Your password has been changed and you’ve been signed out of other devices.</p>
            <Link className="btn btn--primary" to="/login">Sign in</Link>
          </>
        )}
        {token && !done && (
          <form onSubmit={submit}>
            {error && <div className="form-error" role="alert">{error}</div>}
            <Field label="New password" htmlFor="pw">
              <PasswordInput id="pw" autoComplete="new-password" required value={password} onChange={(e) => setPassword(e.target.value)} />
            </Field>
            <PasswordRules value={password} />
            <Field label="Confirm new password" htmlFor="pw2">
              <PasswordInput id="pw2" autoComplete="new-password" required value={confirm} onChange={(e) => setConfirm(e.target.value)} />
            </Field>
            <Button type="submit" loading={busy} disabled={!isStrong(password)}>Set password</Button>
          </form>
        )}
      </div>
    </AuthShell>
  );
}
