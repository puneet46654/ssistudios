import './globals.css';
import type { Metadata, Viewport } from 'next';
import { Figtree } from 'next/font/google';
import NextTopLoader from 'nextjs-toploader';
import { SITE, SITE_URL } from '@/lib/site';
import Providers from '@/components/layout/Providers';

// The SS Innovations typeface (self-hosted by Next.js).
const figtree = Figtree({ subsets: ['latin'], weight: ['400', '500', '600'], variable: '--font-figtree', display: 'swap' });

export const metadata: Metadata = {
  metadataBase: new URL(SITE_URL),
  title: { default: 'SSI Studios by SS Innovations (SSI)', template: '%s | SSI Studios' },
  description: SITE.description,
  applicationName: SITE.name,
  keywords: [...SITE.keywords],
  authors: [{ name: SITE.company, url: SITE.companyUrl }],
  creator: SITE.company,
  publisher: SITE.companyLegal,
  icons: { icon: '/logos/ssilogo.png', apple: '/logos/ssilogo.png' },
  openGraph: {
    type: 'website',
    siteName: 'SSI Studios',
    title: 'SSI Studios by SS Innovations (SSI)',
    description: SITE.description,
    url: '/',
    locale: 'en_IN',
  },
  twitter: { card: 'summary_large_image', title: 'SSI Studios by SS Innovations (SSI)', description: SITE.description },
  robots: { index: true, follow: true, googleBot: { index: true, follow: true, 'max-image-preview': 'large', 'max-snippet': -1 } },
  // Paste the code from Google Search Console (HTML tag method) into GOOGLE_SITE_VERIFICATION.
  // Google Search Console ownership tag (public by design). GOOGLE_SITE_VERIFICATION overrides it.
  verification: { google: process.env.GOOGLE_SITE_VERIFICATION || 'FlBuroAkdF4oo_xlXlaJy3jo3SK-94gruA_eyXYI5Wc' },
  formatDetection: { telephone: false },
};

export const viewport: Viewport = {
  width: 'device-width',
  initialScale: 1,
  viewportFit: 'cover',
  themeColor: '#ffffff',
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" className={`${figtree.variable} h-full antialiased`} suppressHydrationWarning>
      <body className="min-h-full" suppressHydrationWarning>
        <NextTopLoader color="#283F8F" height={2} showSpinner={false} shadow={false} />
        <Providers>{children}</Providers>
      </body>
    </html>
  );
}
