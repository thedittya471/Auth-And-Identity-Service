import { useAuth } from '../auth';

export function DashboardPage() {
  const { user } = useAuth();

  return (
    <section className="card">
      <h1>Welcome</h1>
      <p>Signed in as {user?.email}</p>
    </section>
  );
}
