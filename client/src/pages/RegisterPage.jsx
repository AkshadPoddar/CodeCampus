import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { AuthCard } from '../components/AuthCard.jsx';
import { CollegePicker } from '../components/CollegePicker.jsx';
import { PasswordInput } from '../components/PasswordInput.jsx';
import { useAuth } from '../hooks/useAuth.js';
import { authRequestError, passwordError } from '../utils/auth.js';

export function RegisterPage() {
  const { register } = useAuth();
  const navigate = useNavigate();
  const [error, setError] = useState('');
  const [submitting, setSubmitting] = useState(false);

  async function submit(event) {
    event.preventDefault();
    const { fullName, email, password, confirmPassword, college, department, graduationYear } =
      Object.fromEntries(new FormData(event.currentTarget));
    const validationError = passwordError(password) || (password !== confirmPassword ? 'Passwords must match.' : '');
    setError(validationError);
    if (validationError) return;

    setSubmitting(true);
    try {
      await register({
        fullName, email, password, college: college.trim() || undefined, department: department.trim() || undefined,
        graduationYear: graduationYear ? Number(graduationYear) : undefined,
      });
      navigate('/login', { replace: true, state: { registered: true } });
    } catch (error) {
      setError(authRequestError(error, 'Could not create the account. Please try again.'));
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <AuthCard title="Create your student account" description="Use your email to get started with CodeCampus."
      footer="Already registered?" linkTo="/login" linkLabel="Sign in">
      <form className="auth-form" onSubmit={submit}>
        <div className="auth-field">
          <label htmlFor="fullName">Full name</label>
          <input id="fullName" name="fullName" autoComplete="name" minLength={2} maxLength={100} required />
        </div>
        <div className="auth-field">
          <label htmlFor="email">Email address</label>
          <input id="email" name="email" type="email" autoComplete="username" maxLength={254} required />
        </div>
        <PasswordInput autoComplete="new-password" hintId="password-hint" />
        <p id="password-hint" className="auth-hint">Use at least 8 characters. Passphrases are welcome.</p>
        <PasswordInput name="confirmPassword" label="Confirm password" autoComplete="new-password" />
        <fieldset className="profile-fields">
          <legend>Student profile (optional)</legend>
          <CollegePicker />
          <div className="auth-field">
            <label htmlFor="department">Department</label>
            <input id="department" name="department" maxLength={80} />
          </div>
          <div className="auth-field">
            <label htmlFor="graduationYear">Graduation year</label>
            <input id="graduationYear" name="graduationYear" type="number" min={1900} max={2100} />
          </div>
        </fieldset>
        {error && <p className="auth-message auth-error" role="alert">{error}</p>}
        <button className="button-primary" type="submit" disabled={submitting}>{submitting ? 'Creating account…' : 'Create account'}</button>
      </form>
    </AuthCard>
  );
}
