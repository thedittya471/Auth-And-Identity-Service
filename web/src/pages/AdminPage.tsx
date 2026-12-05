import { useCallback, useEffect, useState } from 'react';

import { errorMessage, get, post } from '../api';
import { useAuth } from '../auth';

type AdminUser = { id: string; email: string; roles: string[]; createdAt: string };

export function AdminPage() {
  const { user } = useAuth();

  const [users, setUsers] = useState<AdminUser[]>([]);
  const [error, setError] = useState('');

  const loadUsers = useCallback(async () => {
    const data = await get<{ users: AdminUser[] }>('/admin/users');
    setUsers(data.users);
  }, []);

  useEffect(() => {
    loadUsers().catch((err) => setError(errorMessage(err)));
  }, [loadUsers]);

  async function toggleAdmin(target: AdminUser) {
    setError('');

    const isAdmin = target.roles.includes('admin');
    const roles = isAdmin ? ['member'] : ['member', 'admin'];

    try {
      await post(`/admin/users/${target.id}/roles`, { roles });
      await loadUsers();
    } catch (err) {
      setError(errorMessage(err));
    }
  }

  return (
    <section className="card">
      <h1>Users</h1>

      {error && (
        <p className="error" role="alert">
          {error}
        </p>
      )}

      <table>
        <thead>
          <tr>
            <th>Email</th>
            <th>Roles</th>
            <th />
          </tr>
        </thead>
        <tbody>
          {users.map((target) => (
            <tr key={target.id}>
              <td>{target.email}</td>
              <td>{target.roles.join(', ')}</td>
              <td>
                {/* You cannot remove your own admin role, so the club never loses its last admin by accident. */}
                {target.id !== user?.id && (
                  <button className="secondary" onClick={() => toggleAdmin(target)}>
                    {target.roles.includes('admin') ? 'Remove admin' : 'Make admin'}
                  </button>
                )}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </section>
  );
}
