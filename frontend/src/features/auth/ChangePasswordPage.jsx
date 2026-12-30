import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '../../auth/auth-context';
import Page from '../../components/Page';
import { Button, Field } from '../../components/ui/Controls';
import { useToast } from '../../components/ui/toast-context';
import { api, setAccessToken } from '../../lib/api';
import { isStrong } from './password-rules';
import PasswordInput, { PasswordRules } from './PasswordInput';
import './AuthPages.css';

export default function ChangePasswordPage() {
  const { user, reload } = useAuth();
  const toast = useToast();
  const navigate = useNavigate();
  const [current, setCurrent] = useState('');
  const [password, setPassword] = useState('');
  const [confirm, setConfirm] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(null);
  const forced = user?.mustChangePassword;

  const submit = async (e) => {
    e.preventDefault();
    if (password !== confirm) return setError('The two passwords do not match.');
    setBusy(true);
    setError(null);
    try {
      const res = await api.post('/auth/change-password', { currentPassword: current, newPassword: password });
      if (res?.accessToken) setAccessToken(res.accessToken);
      await reload();
      toast.success('Password changed. Other devices have been signed out.');
      navigate('/dashboard', { replace: true });
    } catch (err) {
      setError(err.message);
      setBusy(false);
    }
  };

  return (
    <Page title="Change password" eyebrow="Account security">
      <div className="ledger-card auth-card" style={{ maxWidth: 460 }}>
        {forced && <div className="banner banner--ochre">You’re signed in with a temporary password. Choose your own to continue.</div>}
        {error && <div className="form-error" role="alert">{error}</div>}
        <form onSubmit={submit}>
          <Field label={forced ? 'Temporary password' : 'Current password'} htmlFor="cur">
            <PasswordInput id="cur" autoComplete="current-password" required value={current} onChange={(e) => setCurrent(e.target.value)} />
          </Field>
          <Field label="New password" htmlFor="pw">
            <PasswordInput id="pw" autoComplete="new-password" required value={password} onChange={(e) => setPassword(e.target.value)} />
          </Field>
          <PasswordRules value={password} />
          <Field label="Confirm new password" htmlFor="pw2">
            <PasswordInput id="pw2" autoComplete="new-password" required value={confirm} onChange={(e) => setConfirm(e.target.value)} />
          </Field>
          <Button type="submit" loading={busy} disabled={!isStrong(password) || password === current}>Change password</Button>
        </form>
      </div>
    </Page>
  );
}
