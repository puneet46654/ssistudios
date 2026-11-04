import type { Metadata } from 'next';
import Link from 'next/link';
import { ArrowRight, FileText, Film, ImageIcon, Lock, ShieldCheck, Sparkles, Zap } from 'lucide-react';
import { SEO_TOOLS, TOOL_GROUPS } from '@/lib/seoTools';
import { SITE } from '@/lib/site';
import { buttonVariants } from '@/components/ui/button';
import { JsonLd, faqLd, organizationLd, websiteLd } from '@/components/seo/JsonLd';

export const metadata: Metadata = {
  title: { absolute: 'SSI Studios by SS Innovations (SSI) — Free PDF Converter & File Tools' },
  description: SITE.description,
  alternates: { canonical: '/' },
};

const HOME_FAQS = [
  { q: 'What is SSI Studios?', a: 'SSI Studios is a free online toolkit by SS Innovations (SSI) — an SSI Maya application — with a PDF converter, image converter and video converter that run right in your browser.' },
  { q: 'Who makes SSI Studios?', a: 'SSI Studios is built by SS Innovations (Sudhir Srivastava Innovations Pvt. Ltd.), the company behind the SSI Mantra surgical robotic system.' },
  { q: 'Is the SSI Studios PDF converter free?', a: 'Yes. Compress, merge, split and convert PDFs and images for free, with no sign-up, no watermark and no upload — files stay on your device.' },
  { q: 'Are my files safe?', a: 'Your files are processed locally in your browser and are never uploaded to a server.' },
];

const GROUP_ICON = { pdf: FileText, image: ImageIcon, media: Film } as const;

export default function HomePage() {
  return (
    <>
      <JsonLd data={{ '@context': 'https://schema.org', '@graph': [organizationLd, websiteLd, faqLd(HOME_FAQS)] }} />

      {/* Hero */}
      <section className="relative overflow-hidden border-b border-border bg-surface">
        <div aria-hidden className="pointer-events-none absolute -right-40 -top-40 size-[520px] rounded-full bg-[#23879A]/10 blur-3xl" />
        <div aria-hidden className="pointer-events-none absolute -bottom-48 -left-40 size-[520px] rounded-full bg-accent/10 blur-3xl" />
        <div className="relative mx-auto max-w-6xl px-4 py-16 sm:px-6 sm:py-24">
          <p className="inline-flex items-center gap-2 rounded-full border border-accent/15 bg-accent/[0.05] px-3 py-1 text-xs font-medium text-accent">
            <Sparkles className="size-3.5" /> {SITE.tagline} · by SS Innovations
          </p>
          <h1 className="mt-5 max-w-3xl text-[38px] font-semibold leading-[1.08] tracking-[-0.04em] text-fg sm:text-[56px]">
            <span className="ssi-highlight">SSI Studios</span> — free PDF, image &amp; video converter by SS Innovations
          </h1>
          <p className="mt-5 max-w-2xl text-[17px] leading-relaxed text-muted">
            SSI Studios is the free online file toolkit from <strong className="font-semibold text-fg">SS Innovations (SSI)</strong>. Compress and merge PDFs, convert JPG to PDF and
            PDF to JPG, shrink images and videos — fast, at full quality, and private: your files never leave your device.
          </p>
          <div className="mt-8 flex flex-wrap gap-3">
            <Link href="/pdf-converter" className={buttonVariants({ size: 'lg' })}>
              Open the PDF converter <ArrowRight />
            </Link>
            <Link href="#tools" className={buttonVariants({ variant: 'secondary', size: 'lg' })}>
              See all tools
            </Link>
          </div>
          <ul className="mt-10 grid max-w-3xl gap-3 text-sm text-fg-2 sm:grid-cols-3">
            {[
              [Lock, 'Private — nothing is uploaded'],
              [Zap, 'Fast — runs in your browser'],
              [ShieldCheck, 'Free — no sign-up, no watermark'],
            ].map(([Icon, text]) => {
              const I = Icon as typeof Lock;
              return (
                <li key={text as string} className="flex items-center gap-2">
                  <I className="size-4 text-accent" /> {text as string}
                </li>
              );
            })}
          </ul>
        </div>
      </section>

      {/* Tools */}
      <section id="tools" className="mx-auto max-w-6xl scroll-mt-20 px-4 py-14 sm:px-6">
        <h2 className="text-[28px] font-semibold tracking-[-0.03em] text-fg">Free online converters by SSI Studios</h2>
        <p className="mt-2 max-w-2xl text-muted">Pick a tool to get started. Every converter works on desktop and mobile.</p>
        <div className="mt-8 space-y-10">
          {TOOL_GROUPS.map((g) => {
            const Icon = GROUP_ICON[g.id];
            return (
              <div key={g.id}>
                <h3 className="flex items-center gap-2 text-[13px] font-semibold uppercase tracking-[0.1em] text-subtle">
                  <Icon className="size-4" /> {g.label}
                </h3>
                <ul className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
                  {SEO_TOOLS.filter((t) => t.group === g.id).map((t) => (
                    <li key={t.slug}>
                      <Link
                        href={`/${t.slug}`}
                        className="group flex h-full flex-col rounded-2xl border border-border bg-surface p-5 shadow-[0_6px_24px_rgba(15,23,41,0.045)] transition-all hover:-translate-y-0.5 hover:border-accent/30"
                      >
                        <span className="flex items-center justify-between gap-2 text-[15px] font-semibold text-fg">
                          {t.h1.replace(/^Free online /, '').replace(/^./, (c) => c.toUpperCase())}
                          <ArrowRight className="size-4 text-accent opacity-0 transition-opacity group-hover:opacity-100" />
                        </span>
                        <span className="mt-1.5 text-sm leading-relaxed text-muted">{t.description}</span>
                      </Link>
                    </li>
                  ))}
                </ul>
              </div>
            );
          })}
        </div>
      </section>

      {/* About the brand */}
      <section className="border-y border-border bg-surface">
        <div className="mx-auto grid max-w-6xl gap-8 px-4 py-14 sm:px-6 md:grid-cols-2">
          <div>
            <h2 className="text-[28px] font-semibold tracking-[-0.03em] text-fg">About SSI Studios and SS Innovations</h2>
            <p className="mt-4 leading-relaxed text-muted">
              <strong className="font-semibold text-fg">SSI Studios</strong> (also written SSIStudios) is {SITE.tagline.toLowerCase()} built by{' '}
              <strong className="font-semibold text-fg">SS Innovations</strong> — Sudhir Srivastava Innovations Pvt. Ltd., known as SSI — the company behind the SSI Mantra
              surgical robotic system. It started as the internal design and document workspace of the SSI team and now offers its file converters free to everyone.
            </p>
            <p className="mt-3 leading-relaxed text-muted">
              Looking for the SS Innovations company website? Visit{' '}
              <a href={SITE.companyUrl} className="font-medium text-accent hover:underline" rel="noopener">
                ssinnovations.com
              </a>
              . For SSI events and CME programmes, see{' '}
              <a href="https://events.ssistudios.com" className="font-medium text-accent hover:underline" rel="noopener">
                SSI Events
              </a>
              .
            </p>
            <Link href="/about" className={buttonVariants({ variant: 'tool', className: 'mt-6' })}>
              More about SSI Studios <ArrowRight />
            </Link>
          </div>
          <div className="rounded-2xl border border-border bg-bg p-6">
            <h3 className="text-[15px] font-semibold text-fg">Frequently asked questions</h3>
            <dl className="mt-4 space-y-4">
              {HOME_FAQS.map((f) => (
                <div key={f.q}>
                  <dt className="text-sm font-semibold text-fg">{f.q}</dt>
                  <dd className="mt-1 text-sm leading-relaxed text-muted">{f.a}</dd>
                </div>
              ))}
            </dl>
          </div>
        </div>
      </section>

      <section className="mx-auto max-w-6xl px-4 py-14 text-center sm:px-6">
        <h2 className="text-[24px] font-semibold tracking-[-0.03em] text-fg">Part of the SSI team?</h2>
        <p className="mx-auto mt-2 max-w-xl text-muted">Sign in to SSI Studios to manage training certificates and use the full workspace.</p>
        <Link href="/login" className={buttonVariants({ className: 'mt-6' })}>
          Team sign in
        </Link>
      </section>
    </>
  );
}
