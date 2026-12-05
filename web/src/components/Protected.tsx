import type { ReactNode } from 'react';
import { Navigate } from 'react-router';

import { useAuth } from '../auth';

type Props = {
  children: ReactNode;
  adminOnly?: boolean;
};

export function Protected({ children, adminOnly = false }: Props) {
  const { user, loading } = useAuth();

  if (loading) return <p className="muted">Loading…</p>;
  if (!user) return <Navigate to="/login" replace />;
  if (adminOnly && !user.roles.includes('admin')) return <Navigate to="/" replace />;

  return children;
}
