import type { Metadata } from 'next';
import AppFrame from '@/components/layout/AppFrame';

export const metadata: Metadata = { title: 'Profile', robots: { index: false, follow: false } };

export default function Layout({ children }: { children: React.ReactNode }) {
  return <AppFrame>{children}</AppFrame>;
}
