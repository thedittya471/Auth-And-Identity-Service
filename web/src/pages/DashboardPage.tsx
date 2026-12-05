import { useCallback, useEffect, useState } from 'react';
import { useNavigate } from 'react-router';

import { del, errorMessage, get } from '../api';
import { useAuth } from '../auth';

type Session = {
  id: string;
  userAgent: string | null;
  ip: string | null;
  createdAt: string;
  lastSeenAt: string;
  current: boolean;
};

function formatDate(value: string): string {
  return new Date(value).toLocaleString();
}

export function DashboardPage() {
  const { user, signOut } = useAuth();
  const navigate = useNavigate();

  const [sessions, setSessions] = useState<Session[]>([]);
  const [error, setError] = useState('');

  const loadSessions = useCallback(async () => {
    const data = await get<{ sessions: Session[] }>('/sessions');
    setSessions(data.sessions);
  }, []);

  useEffect(() => {
    loadSessions().catch((err) => setError(errorMessage(err)));
  }, [loadSessions]);

  async function handleRevoke(session: Session) {
    setError('');

    try {
      if (session.current) {
        await signOut();
        navigate('/login');
        return;
      }

      await del(`/sessions/${session.id}`);
      await loadSessions();
    } catch (err) {
      setError(errorMessage(err));
    }
  }

  async function handleSignOutEverywhere() {
    await signOut(true);
    navigate('/login');
  }

  if (!user) return null;

  return (
    <>
      <section className="card">
        <h1>Your account</h1>
        <p>
          <strong>Email:</strong> {user.email}
        </p>
        <p>
          <strong>Roles:</strong> {user.roles.join(', ')}
        </p>
        <p>
          <strong>Two-factor:</strong> {user.totpEnabled ? 'On' : 'Off'}
        </p>
      </section>

      <section className="card">
        <h2>Active sessions</h2>

        {error && (
          <p className="error" role="alert">
            {error}
          </p>
        )}

        <table>
          <thead>
            <tr>
              <th>Device</th>
              <th>IP</th>
              <th>Last active</th>
              <th />
            </tr>
          </thead>
          <tbody>
            {sessions.map((session) => (
              <tr key={session.id}>
                <td>
                  {session.userAgent ?? 'Unknown device'}
                  {session.current && <strong> (this device)</strong>}
                </td>
                <td>{session.ip ?? '-'}</td>
                <td>{formatDate(session.lastSeenAt)}</td>
                <td>
                  <button className="secondary" onClick={() => handleRevoke(session)}>
                    Sign out
                  </button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>

        <p>
          <button className="danger" onClick={handleSignOutEverywhere}>
            Sign out everywhere
          </button>
        </p>
      </section>
    </>
  );
}
