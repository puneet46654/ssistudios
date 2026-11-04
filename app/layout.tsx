import './globals.css';
import type { Metadata, Viewport } from 'next';
import { Figtree } from 'next/font/google';
import NextTopLoader from 'nextjs-toploader';
import { getSession } from '@/lib/auth';
import Providers from '@/components/layout/Providers';
import AppShell from '@/components/layout/AppShell';

// The SS Innovations typeface (self-hosted by Next.js).
const figtree = Figtree({ subsets: ['latin'], weight: ['400', '500', '600'], variable: '--font-figtree', display: 'swap' });

export const metadata: Metadata = {
  title: { default: 'SSI Studios', template: '%s · SSI Studios' },
  description: 'Certificate management and file conversion tools for the SS Innovations team.',
  icons: { icon: '/logos/ssilogo.png', apple: '/logos/ssilogo.png' },
};

export const viewport: Viewport = {
  width: 'device-width',
  initialScale: 1,
  viewportFit: 'cover',
  themeColor: '#ffffff',
};

export default async function RootLayout({ children }: { children: React.ReactNode }) {
  const user = await getSession();

  return (
    <html lang="en" className={`${figtree.variable} h-full antialiased`} suppressHydrationWarning>
      <body className="min-h-full" suppressHydrationWarning>
        <NextTopLoader color="#283F8F" height={2} showSpinner={false} shadow={false} />
        <Providers initialUser={user}>
          <AppShell>{children}</AppShell>
        </Providers>
      </body>
    </html>
  );
}
