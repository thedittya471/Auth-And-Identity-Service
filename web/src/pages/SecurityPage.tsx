import { useState, type FormEvent } from 'react';

import { errorMessage, post } from '../api';
import { useAuth } from '../auth';

type SetupResponse = { secret: string; otpauthUrl: string; qrCode: string };

export function SecurityPage() {
  const { user, reloadUser } = useAuth();

  const [setup, setSetup] = useState<SetupResponse | null>(null);
  const [recoveryCodes, setRecoveryCodes] = useState<string[] | null>(null);
  const [code, setCode] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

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

  function startSetup() {
    run(async () => {
      setSetup(await post<SetupResponse>('/mfa/setup'));
    });
  }

  function confirmSetup(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();

    run(async () => {
      const data = await post<{ recoveryCodes: string[] }>('/mfa/enable', { code: code.trim() });
      setRecoveryCodes(data.recoveryCodes);
      setSetup(null);
      setCode('');
    });
  }

  function finishSetup() {
    setRecoveryCodes(null);
    run(reloadUser);
  }

  function disable(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();

    run(async () => {
      await post('/mfa/disable', { password, code: code.trim() });
      setPassword('');
      setCode('');
      await reloadUser();
    });
  }

  if (!user) return null;

  const errorLine = error && (
    <p className="error" role="alert">
      {error}
    </p>
  );

  // ---------- Just enabled: show recovery codes once ----------
  if (recoveryCodes) {
    return (
      <section className="card">
        <h1>Save your recovery codes</h1>
        <p>
          Each code works once if you lose your phone. Store them somewhere safe.{' '}
          <strong>They will not be shown again.</strong>
        </p>

        <div className="codes">
          {recoveryCodes.map((recoveryCode) => (
            <span key={recoveryCode}>{recoveryCode}</span>
          ))}
        </div>

        <p>
          <button onClick={finishSetup}>I have saved them</button>
        </p>
      </section>
    );
  }

  // ---------- Setting up: scan QR and confirm ----------
  if (setup) {
    return (
      <section className="card">
        <h1>Set up two-factor authentication</h1>
        <p>Scan this QR code with an authenticator app (Google Authenticator, 1Password…).</p>

        <img src={setup.qrCode} alt="QR code for your authenticator app" width={200} />

        <p className="muted">
          Can't scan? Enter this key manually: <code>{setup.secret}</code>
        </p>

        <form onSubmit={confirmSetup}>
          <label>
            6-digit code from the app
            <input
              required
              inputMode="numeric"
              pattern="\d{6}"
              autoComplete="one-time-code"
              value={code}
              onChange={(e) => setCode(e.target.value)}
            />
          </label>

          {errorLine}

          <button disabled={busy}>Turn on</button>
        </form>
      </section>
    );
  }

  // ---------- 2FA on: offer to turn it off ----------
  if (user.totpEnabled) {
    return (
      <section className="card">
        <h1>Two-factor authentication is on</h1>

        <form onSubmit={disable}>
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

          <label>
            6-digit code from the app
            <input
              required
              inputMode="numeric"
              pattern="\d{6}"
              autoComplete="one-time-code"
              value={code}
              onChange={(e) => setCode(e.target.value)}
            />
          </label>

          {errorLine}

          <button className="danger" disabled={busy}>
            Turn off two-factor
          </button>
        </form>
      </section>
    );
  }

  // ---------- 2FA off ----------
  return (
    <section className="card">
      <h1>Two-factor authentication</h1>
      <p>Add a second step to sign-in with a code from an authenticator app.</p>

      {errorLine}

      <button onClick={startSetup} disabled={busy}>
        Set up two-factor
      </button>
    </section>
  );
}
