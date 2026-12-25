// src/contexts/AuthContext.tsx
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useState,
  type ReactNode,
} from 'react';
import { onAuthStateChanged, type User as FirebaseUser } from 'firebase/auth';
import { auth, logOut, signInWithGoogle } from '../lib/firebase.ts';
import { fetchSession, switchWorkspace } from '../services/api.ts';
import type { SessionInfo } from '../types/index.ts';

interface AuthContextValue {
  firebaseUser: FirebaseUser | null;
  session: SessionInfo | null;
  loading: boolean;
  error: string | null;
  signIn: () => Promise<void>;
  signOutUser: () => Promise<void>;
  refreshSession: () => Promise<void>;
  changeWorkspace: (organizationId: string) => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [firebaseUser, setFirebaseUser] = useState<FirebaseUser | null>(null);
  const [session, setSession] = useState<SessionInfo | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const loadSession = useCallback(async () => {
    try {
      setError(null);
      const info = await fetchSession();
      setSession(info);
    } catch (err) {
      console.error('Session load failed:', err);
      setError(err instanceof Error ? err.message : 'Unable to load workspace session.');
      setSession(null);
    }
  }, []);

  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, async (user) => {
      setFirebaseUser(user);
      if (user) {
        setLoading(true);
        await loadSession();
        setLoading(false);
      } else {
        setSession(null);
        setError(null);
        setLoading(false);
      }
    });
    return () => unsubscribe();
  }, [loadSession]);

  const signIn = useCallback(async () => {
    setError(null);
    try {
      await signInWithGoogle();
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Sign-in was cancelled or failed.';
      setError(msg);
      throw err;
    }
  }, []);

  const signOutUser = useCallback(async () => {
    setError(null);
    await logOut();
    setSession(null);
  }, []);

  const refreshSession = useCallback(async () => {
    if (!auth.currentUser) return;
    await loadSession();
  }, [loadSession]);

  const changeWorkspace = useCallback(
    async (organizationId: string) => {
      await switchWorkspace(organizationId);
      await loadSession();
    },
    [loadSession],
  );

  return (
    <AuthContext.Provider
      value={{
        firebaseUser,
        session,
        loading,
        error,
        signIn,
        signOutUser,
        refreshSession,
        changeWorkspace,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) {
    throw new Error('useAuth must be used inside AuthProvider');
  }
  return ctx;
}
