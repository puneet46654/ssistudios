import type { ReactNode } from 'react';
import { getSession } from '@/lib/auth';
import { AuthProvider } from '@/contexts/AuthContext';
import AppShell from './AppShell';

/**
 * Session-aware frame for the team workspace (dashboard, certificates, profile, converter, login).
 * Reading the session cookie here, instead of in the root layout, keeps the public
 * marketing and tool pages fully static and fast for search engines.
 */
export default async function AppFrame({ children }: { children: ReactNode }) {
  const user = await getSession();
  return (
    <AuthProvider initialUser={user}>
      <AppShell>{children}</AppShell>
    </AuthProvider>
  );
}
