import type { ReactNode } from 'react';
import Image from 'next/image';
import Link from 'next/link';
import { SEO_TOOLS, TOOL_GROUPS } from '@/lib/seoTools';
import { SITE } from '@/lib/site';
import { buttonVariants } from '@/components/ui/button';

/** Header + footer for public (indexable) pages: home, about and the tool pages. */
export default function PublicShell({ children }: { children: ReactNode }) {
  return (
    <div className="flex min-h-dvh flex-col bg-bg">
      <header className="sticky top-0 z-40 border-b border-border bg-surface/90 backdrop-blur-xl">
        <div className="mx-auto flex h-16 w-full max-w-6xl items-center gap-4 px-4 sm:px-6">
          <Link href="/" className="flex items-center gap-2.5" aria-label="SSI Studios home">
            <span className="grid size-9 place-items-center rounded-xl border border-accent/15 bg-accent/[0.05]">
              <Image src="/logos/ssilogo.png" alt="SSI Studios logo" width={24} height={24} priority className="size-6 object-contain" />
            </span>
            <span className="leading-tight">
              <span className="block text-[15px] font-semibold tracking-[-0.02em] text-fg">{SITE.name}</span>
              <span className="hidden text-[11px] font-medium text-subtle sm:block">{SITE.tagline}</span>
            </span>
          </Link>
          <nav aria-label="Primary" className="ml-auto hidden items-center gap-1 text-sm font-medium md:flex">
            <Link href="/pdf-converter" className="rounded-lg px-3 py-2 text-muted hover:bg-surface-2 hover:text-fg">PDF tools</Link>
            <Link href="/image-converter" className="rounded-lg px-3 py-2 text-muted hover:bg-surface-2 hover:text-fg">Image tools</Link>
            <Link href="/video-converter" className="rounded-lg px-3 py-2 text-muted hover:bg-surface-2 hover:text-fg">Video tools</Link>
            <Link href="/about" className="rounded-lg px-3 py-2 text-muted hover:bg-surface-2 hover:text-fg">About</Link>
          </nav>
          <Link href="/login" className={buttonVariants({ variant: 'secondary', size: 'sm', className: 'ml-auto md:ml-2' })}>
            Team sign in
          </Link>
        </div>
      </header>

      <main className="flex-1">{children}</main>

      <footer className="border-t border-border bg-surface">
        <div className="mx-auto grid w-full max-w-6xl gap-8 px-4 py-10 sm:px-6 md:grid-cols-4">
          <div>
            <p className="text-[15px] font-semibold text-fg">{SITE.name}</p>
            <p className="mt-1 text-sm text-muted">
              {SITE.tagline} by{' '}
              <a href={SITE.companyUrl} className="text-accent hover:underline" rel="noopener">
                {SITE.company}
              </a>{' '}
              (SSI).
            </p>
            <p className="mt-3 text-xs text-subtle">Free, private file tools that run in your browser.</p>
          </div>
          {TOOL_GROUPS.map((g) => (
            <nav key={g.id} aria-label={g.label}>
              <p className="text-[12px] font-semibold uppercase tracking-[0.1em] text-subtle">{g.label}</p>
              <ul className="mt-3 space-y-1.5 text-sm">
                {SEO_TOOLS.filter((t) => t.group === g.id).map((t) => (
                  <li key={t.slug}>
                    <Link href={`/${t.slug}`} className="text-muted hover:text-accent">
                      {t.h1.replace(/^Free online /, '').replace(/^./, (c) => c.toUpperCase())}
                    </Link>
                  </li>
                ))}
              </ul>
            </nav>
          ))}
        </div>
        <div className="border-t border-border-soft">
          <p className="mx-auto w-full max-w-6xl px-4 py-4 text-xs text-subtle sm:px-6">
            © {new Date().getFullYear()} {SITE.companyLegal} (SS Innovations / SSI). SSI Studios is {SITE.tagline.toLowerCase()}.
          </p>
        </div>
      </footer>
    </div>
  );
}
