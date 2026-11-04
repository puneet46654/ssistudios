import type { Metadata } from 'next';
import Link from 'next/link';
import { ArrowRight } from 'lucide-react';
import { SITE } from '@/lib/site';
import { buttonVariants } from '@/components/ui/button';
import { JsonLd, breadcrumbLd, organizationLd, websiteLd } from '@/components/seo/JsonLd';

export const metadata: Metadata = {
  title: 'About SSI Studios — SS Innovations (SSI)',
  description:
    'SSI Studios (SSIStudios) is an SSI Maya application by SS Innovations — Sudhir Srivastava Innovations Pvt. Ltd. Learn about SSI Studios, its free file tools and the SSI team.',
  alternates: { canonical: '/about' },
};

export default function AboutPage() {
  return (
    <article className="mx-auto max-w-3xl px-4 py-14 sm:px-6">
      <JsonLd
        data={{
          '@context': 'https://schema.org',
          '@graph': [
            organizationLd,
            websiteLd,
            { '@type': 'AboutPage', name: 'About SSI Studios', about: { '@id': organizationLd['@id'] } },
            breadcrumbLd([
              { name: 'SSI Studios', path: '/' },
              { name: 'About', path: '/about' },
            ]),
          ],
        }}
      />
      <nav aria-label="Breadcrumb" className="text-sm text-subtle">
        <Link href="/" className="hover:text-accent">SSI Studios</Link> / <span className="text-muted">About</span>
      </nav>
      <h1 className="mt-4 text-[34px] font-semibold leading-tight tracking-[-0.035em] text-fg sm:text-[44px]">About SSI Studios</h1>
      <div className="mt-6 space-y-4 text-[16px] leading-relaxed text-fg-2">
        <p>
          <strong>SSI Studios</strong> — also written <strong>SSIStudios</strong> — is {SITE.tagline.toLowerCase()} made by <strong>SS Innovations</strong> (
          <strong>SSI</strong>, also written <strong>SSInnovations</strong>), the trading name of {SITE.companyLegal}.
        </p>
        <p>
          SS Innovations develops the <strong>SSI Mantra surgical robotic system</strong> and trains surgeons and hospital teams around the world. SSI Studios began as the
          SSI team&apos;s internal workspace for training certificates and design assets, and now shares its everyday file tools with everyone for free.
        </p>
        <h2 className="pt-4 text-[24px] font-semibold tracking-[-0.03em] text-fg">What you can do with SSI Studios</h2>
        <ul className="list-disc space-y-1.5 pl-5">
          <li>
            Convert, <Link href="/compress-pdf" className="text-accent hover:underline">compress</Link>,{' '}
            <Link href="/merge-pdf" className="text-accent hover:underline">merge</Link> and{' '}
            <Link href="/split-pdf" className="text-accent hover:underline">split PDFs</Link>
          </li>
          <li>
            Turn <Link href="/jpg-to-pdf" className="text-accent hover:underline">JPG into PDF</Link> and{' '}
            <Link href="/pdf-to-jpg" className="text-accent hover:underline">PDF into JPG</Link>
          </li>
          <li>
            <Link href="/image-converter" className="text-accent hover:underline">Convert</Link> and{' '}
            <Link href="/compress-image" className="text-accent hover:underline">compress images</Link>, including iPhone HEIC photos
          </li>
          <li>
            <Link href="/video-converter" className="text-accent hover:underline">Convert</Link> and{' '}
            <Link href="/compress-video" className="text-accent hover:underline">compress videos</Link>, or{' '}
            <Link href="/extract-audio" className="text-accent hover:underline">extract audio to MP3</Link>
          </li>
        </ul>
        <h2 className="pt-4 text-[24px] font-semibold tracking-[-0.03em] text-fg">Private by design</h2>
        <p>
          Every SSI Studios converter runs inside your web browser. Your files are never uploaded to SSI or anyone else, which keeps confidential documents confidential and
          makes conversions fast.
        </p>
        <h2 className="pt-4 text-[24px] font-semibold tracking-[-0.03em] text-fg">Official SSI links</h2>
        <ul className="list-disc space-y-1.5 pl-5">
          <li>
            SS Innovations company website:{' '}
            <a href={SITE.companyUrl} className="text-accent hover:underline" rel="noopener">
              ssinnovations.com
            </a>
          </li>
          <li>
            SSI Events (conferences, CME and SSI Mantra visits):{' '}
            <a href="https://events.ssistudios.com" className="text-accent hover:underline" rel="noopener">
              events.ssistudios.com
            </a>
          </li>
        </ul>
      </div>
      <Link href="/pdf-converter" className={buttonVariants({ className: 'mt-10' })}>
        Try the free PDF converter <ArrowRight />
      </Link>
    </article>
  );
}
