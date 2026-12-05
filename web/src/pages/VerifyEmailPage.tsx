import { useEffect, useRef, useState } from 'react';
import { Link, useSearchParams } from 'react-router';

import { errorMessage, post, type MessageResponse } from '../api';

export function VerifyEmailPage() {
  const [searchParams] = useSearchParams();
  const token = searchParams.get('token');

  const [status, setStatus] = useState<'working' | 'done' | 'failed'>('working');
  const [message, setMessage] = useState('');

  // React StrictMode runs effects twice in development. The ref makes sure we send the
  // single-use token only once.
  const sent = useRef(false);

  useEffect(() => {
    if (!token || sent.current) return;
    sent.current = true;

    post<MessageResponse>('/verify-email', { token })
      .then((data) => {
        setStatus('done');
        setMessage(data.message);
      })
      .catch((err) => {
        setStatus('failed');
        setMessage(errorMessage(err));
      });
  }, [token]);

  if (!token) {
    return (
      <section className="card">
        <p className="error">This link is missing its token.</p>
      </section>
    );
  }

  return (
    <section className="card">
      <h1>Email verification</h1>

      {status === 'working' && <p className="muted">Verifying…</p>}
      {status === 'done' && <p className="success">{message}</p>}
      {status === 'failed' && <p className="error">{message}</p>}

      {status !== 'working' && <Link to="/login">Go to sign in</Link>}
    </section>
  );
}
