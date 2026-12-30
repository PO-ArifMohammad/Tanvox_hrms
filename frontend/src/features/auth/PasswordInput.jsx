import { Eye, EyeOff } from 'lucide-react';
import { useState } from 'react';
import { PASSWORD_RULES } from './password-rules';

export default function PasswordInput(props) {
  const [show, setShow] = useState(false);
  return (
    <div className="pw-wrap">
      <input type={show ? 'text' : 'password'} {...props} />
      <button type="button" className="pw-toggle" onClick={() => setShow((s) => !s)} aria-label={show ? 'Hide password' : 'Show password'}>
        {show ? <EyeOff size={15} /> : <Eye size={15} />}
      </button>
    </div>
  );
}

export function PasswordRules({ value }) {
  return (
    <ul className="pw-rules">
      {PASSWORD_RULES.map((r) => <li key={r.label} className={r.test(value) ? 'ok' : ''}>{r.test(value) ? '✓' : '○'} {r.label}</li>)}
    </ul>
  );
}

