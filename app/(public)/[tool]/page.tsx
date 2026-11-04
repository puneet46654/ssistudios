import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { ArrowRight, Check, Lock } from 'lucide-react';
import { SEO_TOOLS, SEO_TOOL_MAP } from '@/lib/seoTools';
import { SITE, absoluteUrl } from '@/lib/site';
import { JsonLd, breadcrumbLd, faqLd, organizationLd } from '@/components/seo/JsonLd';
import ConverterTask from '@/components/Converter/ConverterTask';
import { isTaskSlug } from '@/components/Converter/tasks';

export const dynamicParams = false;
export function generateStaticParams() {
  return SEO_TOOLS.map((t) => ({ tool: t.slug }));
}

export async function generateMetadata({ params }: { params: Promise<{ tool: string }> }): Promise<Metadata> {
  const t = SEO_TOOL_MAP.get((await params).tool);
  if (!t) return {};
  return {
    title: `${t.title} — Free`,
    description: t.description,
    keywords: [...t.keywords, 'SSI Studios', 'SS Innovations', 'SSI'],
    alternates: { canonical: `/${t.slug}` },
    openGraph: { title: `${t.title} | SSI Studios`, description: t.description, url: `/${t.slug}` },
    twitter: { title: `${t.title} | SSI Studios`, description: t.description },
  };
}

const niceName = (h1: string) => h1.replace(/^Free online /, '').replace(/^./, (c) => c.toUpperCase());

export default async function ToolPage({ params }: { params: Promise<{ tool: string }> }) {
  const t = SEO_TOOL_MAP.get((await params).tool);
  if (!t) notFound();
  const related = t.related.map((s) => SEO_TOOL_MAP.get(s)).filter((x): x is NonNullable<typeof x> => !!x);

  return (
    <>
      <JsonLd
        data={{
          '@context': 'https://schema.org',
          '@graph': [
            organizationLd,
            {
              '@type': 'WebApplication',
              name: `${niceName(t.h1)} — SSI Studios`,
              url: absoluteUrl(`/${t.slug}`),
              description: t.description,
              applicationCategory: 'UtilitiesApplication',
              operatingSystem: 'Any (web browser)',
              offers: { '@type': 'Offer', price: '0', priceCurrency: 'USD' },
              publisher: { '@id': organizationLd['@id'] },
            },
            {
              '@type': 'HowTo',
              name: `How to ${t.h1.toLowerCase().replace(/^free online /, 'use the ')} with SSI Studios`,
              step: t.steps.map((s, i) => ({ '@type': 'HowToStep', position: i + 1, text: s })),
            },
            faqLd(t.faqs),
            breadcrumbLd([
              { name: 'SSI Studios', path: '/' },
              { name: niceName(t.h1), path: `/${t.slug}` },
            ]),
          ],
        }}
      />

      <section className="border-b border-border bg-surface">
        <div className="mx-auto max-w-6xl px-4 py-12 sm:px-6 sm:py-16">
          <nav aria-label="Breadcrumb" className="text-sm text-subtle">
            <Link href="/" className="hover:text-accent">SSI Studios</Link> / <span className="text-muted">{niceName(t.h1)}</span>
          </nav>
          <h1 className="mt-4 max-w-3xl text-[34px] font-semibold leading-[1.1] tracking-[-0.035em] text-fg sm:text-[48px]">{t.h1}</h1>
          <p className="mt-4 max-w-2xl text-[17px] leading-relaxed text-muted">{t.intro}</p>
          <p className="mt-5 inline-flex items-center gap-1.5 text-sm text-muted">
            <Lock className="size-4 text-accent" /> Free · no sign-up · files stay on your device
          </p>
        </div>
      </section>

      {/* The working tool, right on the page */}
      <section id="tool" aria-label={niceName(t.h1)} className="mx-auto max-w-6xl scroll-mt-20 px-4 pt-10 sm:px-6">
        {isTaskSlug(t.slug) ? (
          <ConverterTask slug={t.slug} embedded />
        ) : (
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            {SEO_TOOLS.filter((x) => x.group === t.group && x.slug !== t.slug).map((x) => (
              <Link
                key={x.slug}
                href={`/${x.slug}`}
                className="group rounded-2xl border border-border bg-surface p-5 shadow-[0_6px_24px_rgba(15,23,41,0.045)] transition-all hover:-translate-y-0.5 hover:border-accent/30"
              >
                <span className="flex items-center justify-between text-[15px] font-semibold text-fg">
                  {niceName(x.h1)} <ArrowRight className="size-4 text-accent opacity-0 transition-opacity group-hover:opacity-100" />
                </span>
                <span className="mt-1 block text-sm text-muted">{x.intro.split('. ')[0]}.</span>
              </Link>
            ))}
          </div>
        )}
      </section>

      <div className="mx-auto grid max-w-6xl gap-10 px-4 py-12 sm:px-6 lg:grid-cols-[1fr_340px]">
        <div className="space-y-10">
          <section>
            <h2 className="text-[24px] font-semibold tracking-[-0.03em] text-fg">How to {t.h1.toLowerCase().replace(/^free online /, 'use the ')}</h2>
            <ol className="mt-5 grid gap-3 sm:grid-cols-3">
              {t.steps.map((s, i) => (
                <li key={s} className="rounded-2xl border border-border bg-surface p-5">
                  <span className="grid size-8 place-items-center rounded-full bg-[image:var(--ssi-gradient-45)] text-sm font-semibold text-white">{i + 1}</span>
                  <p className="mt-3 text-sm leading-relaxed text-fg-2">{s}</p>
                </li>
              ))}
            </ol>
          </section>

          <section>
            <h2 className="text-[24px] font-semibold tracking-[-0.03em] text-fg">Why use SSI Studios</h2>
            <ul className="mt-4 grid gap-2 text-sm text-fg-2 sm:grid-cols-2">
              {[
                'Free — no sign-up, no watermark, no limits',
                'Private — processed in your browser, never uploaded',
                'Full quality by default',
                'Batch processing with one-click ZIP download',
                'Works on Windows, Mac, Android and iPhone',
                `Made by ${SITE.company} (SSI)`,
              ].map((x) => (
                <li key={x} className="flex items-start gap-2">
                  <Check className="mt-0.5 size-4 shrink-0 text-success" /> {x}
                </li>
              ))}
            </ul>
          </section>

          <section>
            <h2 className="text-[24px] font-semibold tracking-[-0.03em] text-fg">Frequently asked questions</h2>
            <dl className="mt-4 divide-y divide-border-soft rounded-2xl border border-border bg-surface">
              {t.faqs.map((f) => (
                <div key={f.q} className="p-5">
                  <dt className="text-[15px] font-semibold text-fg">{f.q}</dt>
                  <dd className="mt-1.5 text-sm leading-relaxed text-muted">{f.a}</dd>
                </div>
              ))}
            </dl>
          </section>
        </div>

        <aside className="space-y-4">
          <div className="rounded-2xl border border-border bg-surface p-5">
            <p className="text-[13px] font-semibold uppercase tracking-[0.1em] text-subtle">Related tools</p>
            <ul className="mt-3 space-y-1">
              {related.map((r) => (
                <li key={r.slug}>
                  <Link href={`/${r.slug}`} className="flex items-center justify-between rounded-lg px-2 py-2 text-sm font-medium text-fg hover:bg-surface-2 hover:text-accent">
                    {niceName(r.h1)} <ArrowRight className="size-4" />
                  </Link>
                </li>
              ))}
            </ul>
          </div>
          <div className="rounded-2xl border border-border bg-surface p-5 text-sm text-muted">
            <p className="font-semibold text-fg">About SSI Studios</p>
            <p className="mt-1.5 leading-relaxed">
              SSI Studios is {SITE.tagline.toLowerCase()} by SS Innovations (SSI).{' '}
              <Link href="/about" className="text-accent hover:underline">
                Learn more
              </Link>
            </p>
          </div>
        </aside>
      </div>
    </>
  );
}
