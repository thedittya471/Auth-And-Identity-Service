import { createContext, useContext, useEffect, useState, type ReactNode } from 'react';

import { get, post, refreshAccessToken, setAccessToken, type User } from './api';

type AuthState = {
  user: User | null;
  loading: boolean;
  signIn: (accessToken: string) => Promise<void>;
  signOut: (everywhere?: boolean) => Promise<void>;
  reloadUser: () => Promise<void>;
};

const AuthContext = createContext<AuthState | null>(null);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [loading, setLoading] = useState(true);

  // On page load: try to resume the session with the refresh cookie.
  useEffect(() => {
    refreshAccessToken()
      .then(async (ok) => {
        if (ok) setUser(await get<User>('/me'));
      })
      .catch(() => setUser(null))
      .finally(() => setLoading(false));
  }, []);

  async function reloadUser() {
    setUser(await get<User>('/me'));
  }

  async function signIn(accessToken: string) {
    setAccessToken(accessToken);
    await reloadUser();
  }

  async function signOut(everywhere = false) {
    try {
      await post(everywhere ? '/logout-all' : '/logout');
    } finally {
      // Even if the server call fails, forget the session locally.
      setAccessToken(null);
      setUser(null);
    }
  }

  return (
    <AuthContext.Provider value={{ user, loading, signIn, signOut, reloadUser }}>
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth(): AuthState {
  const context = useContext(AuthContext);
  if (!context) throw new Error('useAuth must be used inside <AuthProvider>');
  return context;
}
