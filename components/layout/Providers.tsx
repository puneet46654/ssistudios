'use client';

import type { ReactNode } from 'react';
import { Toaster } from 'react-hot-toast';
import { AuthProvider, type User } from '@/contexts/AuthContext';

export default function Providers({ initialUser, children }: { initialUser: User | null; children: ReactNode }) {
  return (
    <AuthProvider initialUser={initialUser}>
      {children}
      <Toaster
        position="bottom-right"
        toastOptions={{
          style: {
            background: '#fff',
            color: '#0F1729',
            border: '1px solid #DDE2E7',
            borderRadius: '14px',
            fontSize: '14px',
            boxShadow: '0 12px 40px rgba(40, 63, 143, 0.12)',
          },
          success: { iconTheme: { primary: '#1F8F6E', secondary: '#fff' } },
          error: { iconTheme: { primary: '#C0352B', secondary: '#fff' } },
        }}
      />
    </AuthProvider>
  );
}
