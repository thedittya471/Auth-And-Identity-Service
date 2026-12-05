import { Link, Outlet, useNavigate } from 'react-router';

import { useAuth } from '../auth';

export function Layout() {
  const { user, signOut } = useAuth();
  const navigate = useNavigate();

  async function handleSignOut() {
    await signOut();
    navigate('/login');
  }

  return (
    <>
      <header>
        <strong>Club Auth</strong>

        <nav>
          {user ? (
            <>
              <Link to="/">Dashboard</Link>
              <Link to="/security">Security</Link>
              {user.roles.includes('admin') && <Link to="/admin">Admin</Link>}
              <button className="secondary" onClick={handleSignOut}>
                Sign out
              </button>
            </>
          ) : (
            <>
              <Link to="/login">Sign in</Link>
              <Link to="/signup">Create account</Link>
            </>
          )}
        </nav>
      </header>

      <main>
        <Outlet />
      </main>
    </>
  );
}
