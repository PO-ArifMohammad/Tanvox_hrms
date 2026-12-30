import { useState } from 'react';
import { Link, Navigate, useLocation, useNavigate } from 'react-router-dom';
import { useAuth } from '../../auth/auth-context';
import { Button, Field } from '../../components/ui/Controls';
import { Loading } from '../../components/ui/States';
import PasswordInput from './PasswordInput';
import './Login.css';
import './AuthPages.css';

export function AuthShell({ children }) {
  return (
    <div className="login">
      <div className="login__masthead">
        <div className="login__masthead-mark">H</div>
        <div>
          <h1>HRM Portal</h1>
          <p>Multi-Company HR Management System</p>
        </div>
      </div>
      {children}
    </div>
  );
}

export default function LoginPage() {
  const { status, login } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState(null);
  const [busy, setBusy] = useState(false);

  // Go back to the exact page that asked for a sign-in, including its tab or filter.
  const from = location.state?.from;
  const target = from ? `${from.pathname}${from.search ?? ''}` : '/dashboard';

  if (status === 'loading') return <Loading label="Checking your session…" />;
  if (status === 'authenticated') return <Navigate to={target} replace />;

  const submit = async (e) => {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      const data = await login(email.trim(), password);
      navigate(data.user.mustChangePassword ? '/change-password' : target, { replace: true });
    } catch (err) {
      setError(err.message);
      setBusy(false);
    }
  };

  return (
    <AuthShell>
      <div className="login__split">
      <div className="login__intro">
        <p className="login__intro-eyebrow">Secure sign-in</p>
        <h2>Every company’s records, one careful ledger.</h2>
        <p className="login__intro-body">
          Attendance, leave, payroll with Indian statutory compliance, projects and people — each role sees exactly
          the pages of the record it is entitled to, enforced by the server.
        </p>
      </div>

      <div>
        <div className="ledger-card auth-card">
          <h3>Sign in</h3>
          <p className="lead">Use the email address your HR team registered for you.</p>
          {error && <div className="form-error" role="alert">{error}</div>}
          <form onSubmit={submit}>
            <Field label="Work email" htmlFor="email">
              <input id="email" type="email" autoComplete="username" required value={email} onChange={(e) => setEmail(e.target.value)} />
            </Field>
            <Field label="Password" htmlFor="password">
              <PasswordInput id="password" autoComplete="current-password" required value={password} onChange={(e) => setPassword(e.target.value)} />
            </Field>
            <Button type="submit" loading={busy}>Sign in</Button>
            <div className="auth-links">
              <Link to="/forgot-password">Forgot password?</Link>
            </div>
          </form>
        </div>
      </div>
      </div>
    </AuthShell>
  );
}
