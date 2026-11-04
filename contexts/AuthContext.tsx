'use client';

import { createContext, useCallback, useContext, useState, type ReactNode } from 'react';
import { useRouter } from 'next/navigation';
import type { SessionUser, UserAccess } from '@/lib/auth';

export type { UserAccess };
export type User = SessionUser;

interface AuthContextType {
  user: User | null;
  isAuthenticated: boolean;
  /** Returns an error message on failure, or null on success. */
  login: (username: string, password: string) => Promise<string | null>;
  logout: () => Promise<void>;
  hasAccess: (key?: keyof UserAccess | string) => boolean;
}

const AuthContext = createContext<AuthContextType | undefined>(undefined);

export function AuthProvider({ initialUser, children }: { initialUser: User | null; children: ReactNode }) {
  const [user, setUser] = useState<User | null>(initialUser);
  const router = useRouter();

  const login = useCallback(async (username: string, password: string) => {
    try {
      const res = await fetch('/api/auth/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ username, password }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) return data.message || 'Login failed.';
      setUser(data.user);
      return null;
    } catch {
      return 'Network error. Check your connection and try again.';
    }
  }, []);

  const logout = useCallback(async () => {
    await fetch('/api/auth/logout', { method: 'POST' }).catch(() => {});
    setUser(null);
    router.replace('/login');
    router.refresh();
  }, [router]);

  // Missing flags count as allowed except for gated tools, which must be explicitly true.
  const hasAccess = useCallback(
    (key?: keyof UserAccess | string) => {
      if (!key) return true;
      if (!user) return false;
      const v = user.access?.[key];
      if (key === 'dashboard' || key === 'settings') return v !== false;
      return v === true;
    },
    [user],
  );

  return (
    <AuthContext.Provider value={{ user, isAuthenticated: !!user, login, logout, hasAccess }}>
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used within an AuthProvider');
  return ctx;
}
