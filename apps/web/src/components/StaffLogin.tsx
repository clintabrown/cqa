import { type FormEvent, useState } from 'react';
import { signIn } from '../api/staff-auth';

interface StaffLoginProps {
  onSignedIn: (authorization: string) => void;
  /** A message from the app, for example after the edge rejects a stored sign-in. */
  notice?: string;
}

type FieldErrors = Partial<Record<'user' | 'password', string>>;

export function StaffLogin({ onSignedIn, notice }: StaffLoginProps) {
  const [user, setUser] = useState('');
  const [password, setPassword] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [errorMessage, setErrorMessage] = useState('');
  const [fieldErrors, setFieldErrors] = useState<FieldErrors>({});

  async function handleSubmit(event: FormEvent<HTMLFormElement>): Promise<void> {
    event.preventDefault();
    if (submitting) {
      return;
    }

    const errors: FieldErrors = {};
    if (user.trim() === '') {
      errors.user = 'Enter your username.';
    }
    if (password === '') {
      errors.password = 'Enter your password.';
    }
    setFieldErrors(errors);
    if (Object.keys(errors).length > 0) {
      return;
    }

    setErrorMessage('');
    setSubmitting(true);
    const result = await signIn(user.trim(), password);
    setSubmitting(false);

    if (result.ok) {
      onSignedIn(result.authorization);
      return;
    }
    setErrorMessage(
      result.reason === 'invalid'
        ? 'The user name or password is not correct.'
        : 'The sign-in service could not be reached. Try again.',
    );
  }

  return (
    <main className="page">
      <h1>Commission quote</h1>
      <p className="intro">Sign in with your staff account to generate commission quotes.</p>

      {notice !== undefined && notice !== '' && (
        <output className="sign-in-notice">{notice}</output>
      )}

      <form className="staff-login" method="post" onSubmit={handleSubmit} noValidate>
        <div className="field">
          <label htmlFor="staffUser">Username</label>
          <input
            id="staffUser"
            name="username"
            type="text"
            autoComplete="username"
            value={user}
            onChange={(event) => setUser(event.target.value)}
            aria-describedby={fieldErrors.user !== undefined ? 'staffUser-error' : undefined}
            aria-invalid={fieldErrors.user !== undefined}
          />
          {fieldErrors.user !== undefined && (
            <p className="field-error" id="staffUser-error">
              {fieldErrors.user}
            </p>
          )}
        </div>

        <div className="field">
          <label htmlFor="staffPassword">Password</label>
          <input
            id="staffPassword"
            name="password"
            type="password"
            autoComplete="current-password"
            value={password}
            onChange={(event) => setPassword(event.target.value)}
            aria-describedby={
              fieldErrors.password !== undefined ? 'staffPassword-error' : undefined
            }
            aria-invalid={fieldErrors.password !== undefined}
          />
          {fieldErrors.password !== undefined && (
            <p className="field-error" id="staffPassword-error">
              {fieldErrors.password}
            </p>
          )}
        </div>

        {errorMessage !== '' && (
          <section className="error-banner sign-in-error" role="alert">
            <h3>Sign-in failed</h3>
            <p>{errorMessage}</p>
          </section>
        )}

        <button type="submit" disabled={submitting}>
          {submitting ? 'Signing in...' : 'Sign in'}
        </button>
      </form>
    </main>
  );
}
