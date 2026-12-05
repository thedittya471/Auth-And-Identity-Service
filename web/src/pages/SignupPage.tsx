import { useState, type FormEvent } from 'react';
import { Link } from 'react-router';

import { errorMessage, post, type MessageResponse } from '../api';

export function SignupPage() {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [doneMessage, setDoneMessage] = useState('');
  const [busy, setBusy] = useState(false);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError('');
    setBusy(true);

    try {
      const data = await post<MessageResponse>('/signup', { email: email.trim(), password });
      setDoneMessage(data.message);
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setBusy(false);
    }
  }

  if (doneMessage) {
    return (
      <section className="card">
        <h1>Check your email</h1>
        <p>{doneMessage}</p>
      </section>
    );
  }

  return (
    <section className="card">
      <h1>Create account</h1>

      <form onSubmit={handleSubmit}>
        <label>
          Email
          <input
            type="email"
            required
            autoComplete="email"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
          />
        </label>

        <label>
          Password
          <input
            type="password"
            required
            minLength={12}
            maxLength={128}
            autoComplete="new-password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
          />
          <small>At least 12 characters. A short sentence works well.</small>
        </label>

        {error && (
          <p className="error" role="alert">
            {error}
          </p>
        )}

        <button disabled={busy}>{busy ? 'Creating…' : 'Create account'}</button>
      </form>

      <p>
        Already have an account? <Link to="/login">Sign in</Link>
      </p>
    </section>
  );
}
