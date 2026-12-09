import { useState } from 'react';
import { useLocation } from 'react-router-dom';
import { AuthCard } from '../components/AuthCard.jsx';
import { PasswordInput } from '../components/PasswordInput.jsx';
import { useAuth } from '../hooks/useAuth.js';
import { authRequestError, passwordError } from '../utils/auth.js';

export function LoginPage() {
  const { login, authError } = useAuth();
  const { state } = useLocation();
  const [error, setError] = useState('');
  const [submitting, setSubmitting] = useState(false);

  async function submit(event) {
    event.preventDefault();
    const { email, password } = Object.fromEntries(new FormData(event.currentTarget));
    const validationError = passwordError(password);
    setError(validationError);
    if (validationError) return;

    setSubmitting(true);
    try {
      await login({ email, password });
    } catch (error) {
      setError(authRequestError(error, 'Could not sign in. Please try again.'));
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <AuthCard title="Sign in" description="Use your CodeCampus account to open your dashboard."
      footer="New to CodeCampus?" linkTo="/register" linkLabel="Create a student account">
      {state?.registered && <p className="auth-message" role="status">Account created. Sign in to continue.</p>}
      <form className="auth-form" onSubmit={submit}>
        <div className="auth-field">
          <label htmlFor="email">Email address</label>
          <input id="email" name="email" type="email" autoComplete="username" maxLength={254} required />
        </div>
        <PasswordInput autoComplete="current-password" />
        {(error || authError) && <p className="auth-message auth-error" role="alert">{error || authError}</p>}
        <button className="button-primary" type="submit" disabled={submitting}>{submitting ? 'Signing in…' : 'Sign in'}</button>
      </form>
    </AuthCard>
  );
}
