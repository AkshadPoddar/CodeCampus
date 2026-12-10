import { useState } from 'react';
import { Eye, EyeOff } from 'lucide-react';

export function PasswordInput({ name = 'password', label = 'Password', autoComplete, hintId }) {
  const [visible, setVisible] = useState(false);
  const Icon = visible ? EyeOff : Eye;

  return (
    <div className="auth-field">
      <label htmlFor={name}>{label}</label>
      <div className="password-field">
        <input name={name} id={name} type={visible ? 'text' : 'password'} required minLength={8}
          autoComplete={autoComplete} aria-describedby={hintId} />
        <button type="button" aria-label={`${visible ? 'Hide' : 'Show'} ${label.toLowerCase()}`}
          onClick={() => setVisible(!visible)}>
          <Icon size={18} aria-hidden="true" />
        </button>
      </div>
    </div>
  );
}
