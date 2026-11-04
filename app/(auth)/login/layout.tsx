import type { Metadata } from 'next';
import AppFrame from '@/components/layout/AppFrame';

export const metadata: Metadata = {
  title: 'Team sign in',
  description: 'Sign in to the SSI Studios team workspace by SS Innovations.',
  robots: { index: false, follow: true },
};

export default function Layout({ children }: { children: React.ReactNode }) {
  return <AppFrame>{children}</AppFrame>;
}
