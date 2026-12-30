import { useState } from 'react';
import { Link } from 'react-router-dom';
import { Button, Field } from '../../components/ui/Controls';
import { api } from '../../lib/api';
import { AuthShell } from './LoginPage';
import './Login.css';
import './AuthPages.css';

export default function ForgotPasswordPage() {
  const [email, setEmail] = useState('');
  const [sent, setSent] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(null);

  const submit = async (e) => {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      await api.post('/auth/forgot-password', { email: email.trim() });
      setSent(true);
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <AuthShell>
      <div className="ledger-card auth-card auth-single">
        <h3>Reset your password</h3>
        {sent ? (
          <>
            <p className="lead">If an account exists for <strong>{email}</strong>, we’ve sent a reset link. It expires in 30 minutes.</p>
            <Link className="btn btn--ghost" to="/login">Back to sign in</Link>
          </>
        ) : (
          <>
            <p className="lead">Enter your work email and we’ll send you a link to choose a new password.</p>
            {error && <div className="form-error" role="alert">{error}</div>}
            <form onSubmit={submit}>
              <Field label="Work email" htmlFor="email">
                <input id="email" type="email" required autoComplete="username" value={email} onChange={(e) => setEmail(e.target.value)} />
              </Field>
              <Button type="submit" loading={busy}>Send reset link</Button>
              <div className="auth-links"><Link to="/login">Back to sign in</Link></div>
            </form>
          </>
        )}
      </div>
    </AuthShell>
  );
}
