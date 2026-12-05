import { useState, type FormEvent } from 'react';
import { Link, Navigate, useNavigate } from 'react-router';

import { errorMessage, post, type LoginResponse, type TokenResponse } from '../api';
import { useAuth } from '../auth';

export function LoginPage() {
  const { user, signIn } = useAuth();
  const navigate = useNavigate();

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [mfaToken, setMfaToken] = useState<string | null>(null);
  const [code, setCode] = useState('');
  const [useRecoveryCode, setUseRecoveryCode] = useState(false);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  if (user) return <Navigate to="/" replace />;

  async function finishSignIn(tokens: TokenResponse) {
    await signIn(tokens.accessToken);
    navigate('/');
  }

  async function run(action: () => Promise<void>) {
    setError('');
    setBusy(true);
    try {
      await action();
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setBusy(false);
    }
  }

  function handlePasswordStep(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();

    run(async () => {
      const data = await post<LoginResponse>('/login', { email: email.trim(), password });

      if ('mfaRequired' in data) {
        setMfaToken(data.mfaToken);
      } else {
        await finishSignIn(data);
      }
    });
  }

  function handleCodeStep(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();

    run(async () => {
      const body = useRecoveryCode
        ? { mfaToken, recoveryCode: code.trim() }
        : { mfaToken, code: code.trim() };

      await finishSignIn(await post<TokenResponse>('/login/mfa', body));
    });
  }

  // ---------- Step 2: two-factor code ----------
  if (mfaToken) {
    return (
      <section className="card">
        <h1>Two-factor authentication</h1>

        <form onSubmit={handleCodeStep}>
          <label>
            {useRecoveryCode ? 'Recovery code' : '6-digit code from your authenticator app'}
            <input
              required
              autoFocus
              autoComplete="one-time-code"
              inputMode={useRecoveryCode ? 'text' : 'numeric'}
              pattern={useRecoveryCode ? undefined : '\\d{6}'}
              value={code}
              onChange={(e) => setCode(e.target.value)}
            />
          </label>

          {error && (
            <p className="error" role="alert">
              {error}
            </p>
          )}

          <button disabled={busy}>{busy ? 'Checking…' : 'Verify'}</button>

          <button
            type="button"
            className="secondary"
            onClick={() => {
              setUseRecoveryCode(!useRecoveryCode);
              setCode('');
            }}
          >
            {useRecoveryCode ? 'Use authenticator app instead' : 'Use a recovery code instead'}
          </button>
        </form>
      </section>
    );
  }

  // ---------- Step 1: email and password ----------
  return (
    <section className="card">
      <h1>Sign in</h1>

      <form onSubmit={handlePasswordStep}>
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
            autoComplete="current-password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
          />
        </label>

        {error && (
          <p className="error" role="alert">
            {error}
          </p>
        )}

        <button disabled={busy}>{busy ? 'Signing in…' : 'Sign in'}</button>
      </form>

      <p>
        <Link to="/forgot-password">Forgot your password?</Link>
      </p>
      <p>
        New here? <Link to="/signup">Create an account</Link>
      </p>
    </section>
  );
}
