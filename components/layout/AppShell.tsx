'use client';

import { useEffect, useState, type ReactNode } from 'react';
import Image from 'next/image';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { LogOut, Menu, X } from 'lucide-react';
import { useAuth } from '@/contexts/AuthContext';
import { cn } from '@/lib/utils';
import { Button } from '@/components/ui/button';
import { ConfirmDialog } from '@/components/ui/dialog';
import { NAV_ITEMS } from './nav';
import PublicShell from './PublicShell';
import { PUBLIC_TOOL_PATHS } from '@/lib/seoTools';

function Brand({ onNavigate }: { onNavigate?: () => void }) {
  return (
    <Link
      href="/dashboard"
      onClick={onNavigate}
      className="group flex items-center gap-3 rounded-xl px-2 py-2 transition-colors hover:bg-surface-2"
    >
      <span className="grid size-10 shrink-0 place-items-center rounded-xl border border-accent/15 bg-accent/[0.05] transition-colors group-hover:border-accent/25 group-hover:bg-accent/[0.08]">
        <Image src="/logos/ssilogo.png" alt="SSI" width={28} height={28} priority className="size-7 object-contain" />
      </span>
      <span className="min-w-0">
        <span className="block truncate text-[14px] font-semibold tracking-[-0.02em] text-fg">SSI Studios</span>
        <span className="block truncate text-[12px] font-medium text-subtle">An SSI Maya application</span>
      </span>
    </Link>
  );
}

function SidebarContent({ mobile, onNavigate }: { mobile?: boolean; onNavigate?: () => void }) {
  const pathname = usePathname();
  const { user, logout, hasAccess } = useAuth();
  const [confirmLogout, setConfirmLogout] = useState(false);
  const [loggingOut, setLoggingOut] = useState(false);
  const items = NAV_ITEMS.filter((i) => hasAccess(i.access));
  const name = user?.username ? user.username.charAt(0).toUpperCase() + user.username.slice(1) : '';

  return (
    <div className="flex h-full min-h-0 flex-col bg-surface">
      <div className={cn('shrink-0 px-4 pb-4', mobile ? 'pr-14 pt-4' : 'pt-5 lg:px-5 lg:pt-6')}>
        <Brand onNavigate={onNavigate} />
      </div>
      <div className="mx-4 h-px shrink-0 bg-border-soft lg:mx-5" />

      <nav className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-3 py-4 lg:px-4 lg:py-5" aria-label="Main">
        <div className="space-y-1 lg:space-y-1.5">
          {items.map(({ href, label, icon: Icon }) => {
            const active = pathname === href || pathname.startsWith(`${href}/`);
            return (
              <Link
                key={href}
                href={href}
                onClick={onNavigate}
                aria-current={active ? 'page' : undefined}
                className={cn(
                  'group relative flex items-center gap-2.5 overflow-hidden rounded-xl px-3 py-2.5 text-[14px] font-medium transition-all duration-200 lg:gap-3 lg:px-3.5 lg:py-3 lg:text-sm',
                  active ? 'bg-accent/[0.07] text-accent' : 'text-muted hover:bg-surface-2 hover:text-fg',
                )}
              >
                <span
                  className={cn(
                    'absolute bottom-2 left-0 top-2 w-[3px] rounded-r-full bg-accent transition-all duration-200',
                    active ? 'scale-y-100 opacity-100' : 'scale-y-50 opacity-0',
                  )}
                />
                <span
                  className={cn(
                    'grid size-8 shrink-0 place-items-center rounded-lg transition-colors',
                    active ? 'text-accent' : 'text-subtle group-hover:text-fg',
                  )}
                >
                  <Icon className="size-[18px]" strokeWidth={1.9} />
                </span>
                <span className="min-w-0 flex-1 truncate">{label}</span>
              </Link>
            );
          })}
        </div>
      </nav>

      <div className="shrink-0 border-t border-border-soft p-3 lg:p-4">
        <div className="flex items-center gap-3 rounded-xl border border-border-soft bg-surface-2/60 p-2.5">
          <span className="grid size-9 shrink-0 place-items-center rounded-full bg-[image:var(--ssi-gradient-45)] text-[12px] font-semibold uppercase text-white">
            {user?.username?.slice(0, 2)}
          </span>
          <div className="min-w-0 flex-1">
            <p className="truncate text-[13px] font-semibold text-fg">{name}</p>
            <p className="truncate text-[12px] text-subtle">Signed in</p>
          </div>
          <Button variant="ghost" size="icon-sm" onClick={() => setConfirmLogout(true)} aria-label="Log out" title="Log out">
            <LogOut />
          </Button>
        </div>
      </div>

      <ConfirmDialog
        open={confirmLogout}
        onClose={() => !loggingOut && setConfirmLogout(false)}
        title="Log out?"
        description="You'll need to sign in again to use SSI Studios."
        confirmLabel="Log out"
        danger
        loading={loggingOut}
        onConfirm={async () => {
          setLoggingOut(true);
          await logout();
        }}
      />
    </div>
  );
}

export default function AppShell({ children }: { children: ReactNode }) {
  const pathname = usePathname();
  const { isAuthenticated } = useAuth();
  const [mobileOpen, setMobileOpen] = useState(false);
  // Close the drawer whenever the route changes (incl. back/forward).
  const [lastPath, setLastPath] = useState(pathname);
  if (lastPath !== pathname) {
    setLastPath(pathname);
    setMobileOpen(false);
  }
  useEffect(() => {
    if (!mobileOpen) return;
    document.body.style.overflow = 'hidden';
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && setMobileOpen(false);
    window.addEventListener('keydown', onKey);
    return () => {
      document.body.style.overflow = '';
      window.removeEventListener('keydown', onKey);
    };
  }, [mobileOpen]);

  // Public pages (home, about, SEO tool pages) bring their own PublicShell via the (public) layout.
  if (pathname === '/login' || pathname === '/' || pathname === '/about' || PUBLIC_TOOL_PATHS.includes(pathname)) return <>{children}</>;
  // Logged-out visitors on the converter and QR page get the public header/footer.
  if (!isAuthenticated) return pathname === '/converter' || pathname === '/qr-code' ? <PublicShell>{children}</PublicShell> : <>{children}</>;

  return (
    <div className="min-h-dvh w-full bg-bg">
      {/* Desktop sidebar */}
      <aside className="fixed inset-y-0 left-0 z-40 hidden w-[248px] border-r border-border lg:block xl:w-[256px]">
        <SidebarContent />
      </aside>

      {/* Mobile / tablet header */}
      <header className="fixed inset-x-0 top-0 z-50 flex h-16 items-center justify-between border-b border-border bg-surface/95 px-3 shadow-[0_1px_8px_rgba(15,23,41,0.035)] backdrop-blur-xl sm:px-5 lg:hidden">
        <Brand />
        <button
          type="button"
          aria-label="Open navigation"
          aria-expanded={mobileOpen}
          onClick={() => setMobileOpen(true)}
          className="grid size-10 shrink-0 place-items-center rounded-lg border border-border bg-surface text-fg shadow-card transition-all hover:border-accent/30 hover:bg-accent/[0.04] active:scale-95"
        >
          <Menu className="size-5" />
        </button>
      </header>

      {/* Mobile drawer */}
      <div className={cn('fixed inset-0 z-[70] lg:hidden', mobileOpen ? '' : 'pointer-events-none')} aria-hidden={!mobileOpen}>
        <button
          type="button"
          tabIndex={-1}
          aria-label="Close navigation"
          onClick={() => setMobileOpen(false)}
          className={cn('absolute inset-0 cursor-default bg-fg/25 backdrop-blur-[2px] transition-opacity duration-200', mobileOpen ? 'opacity-100' : 'opacity-0')}
        />
        <aside
          role="dialog"
          aria-label="Navigation"
          className={cn(
            'absolute inset-y-0 left-0 w-[min(86vw,310px)] overflow-hidden border-r border-border bg-surface shadow-[18px_0_45px_rgba(15,23,41,0.16)] transition-transform duration-300 ease-[cubic-bezier(.16,1,.3,1)]',
            mobileOpen ? 'translate-x-0' : '-translate-x-full',
          )}
        >
          <button
            type="button"
            aria-label="Close navigation"
            onClick={() => setMobileOpen(false)}
            className="absolute right-3 top-3 z-10 grid size-9 place-items-center rounded-lg border border-border bg-surface text-muted shadow-card transition-all hover:bg-surface-2 hover:text-fg active:scale-95"
          >
            <X className="size-4" />
          </button>
          <SidebarContent mobile onNavigate={() => setMobileOpen(false)} />
        </aside>
      </div>

      <main className="min-h-dvh min-w-0 pt-16 lg:ml-[248px] lg:pt-0 xl:ml-[256px]">
        <div className="mx-auto w-full max-w-[1600px] px-3 py-4 min-[390px]:px-4 sm:px-5 sm:py-5 md:px-6 md:py-6 lg:px-7 lg:py-7 xl:px-9 xl:py-8 2xl:px-10">
          {children}
        </div>
      </main>
    </div>
  );
}
