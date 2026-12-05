import { useState, type FormEvent } from 'react';
import { Link, useSearchParams } from 'react-router';

import { errorMessage, post, type MessageResponse } from '../api';

export function ResetPasswordPage() {
  const [searchParams] = useSearchParams();
  const token = searchParams.get('token');

  const [password, setPassword] = useState('');
  const [confirm, setConfirm] = useState('');
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError('');

    if (password !== confirm) {
      setError('The two passwords do not match');
      return;
    }

    setBusy(true);
    try {
      const data = await post<MessageResponse>('/password/reset', { token, password });
      setMessage(data.message);
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setBusy(false);
    }
  }

  if (!token) {
    return (
      <section className="card">
        <p className="error">This link is missing its token.</p>
      </section>
    );
  }

  if (message) {
    return (
      <section className="card">
        <p className="success">{message}</p>
        <Link to="/login">Go to sign in</Link>
      </section>
    );
  }

  return (
    <section className="card">
      <h1>Choose a new password</h1>

      <form onSubmit={handleSubmit}>
        <label>
          New password
          <input
            type="password"
            required
            minLength={12}
            maxLength={128}
            autoComplete="new-password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
          />
        </label>

        <label>
          Repeat new password
          <input
            type="password"
            required
            autoComplete="new-password"
            value={confirm}
            onChange={(e) => setConfirm(e.target.value)}
          />
        </label>

        <small>This signs you out on every device.</small>

        {error && (
          <p className="error" role="alert">
            {error}
          </p>
        )}

        <button disabled={busy}>{busy ? 'Saving…' : 'Save new password'}</button>
      </form>
    </section>
  );
}
