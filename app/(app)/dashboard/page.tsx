import type { Metadata } from 'next';
import Link from 'next/link';
import { AlertTriangle, ArrowRight, Award, Building2, FileText, Film, ImageIcon, QrCode, Stethoscope, Users, type LucideIcon } from 'lucide-react';
import { getCertificateStats, getDuplicateGroups, getRecentCertificates } from '@/components/Certificates/server';
import { getSession } from '@/lib/auth';
import { Card, CardHeader, StatCard } from '@/components/ui/card';
import { EmptyState, PageHeader } from '@/components/ui/misc';
import { buttonVariants } from '@/components/ui/button';

export const metadata: Metadata = { title: 'Dashboard', robots: { index: false, follow: false } };
export const dynamic = 'force-dynamic';

// Both reads are cached server-side and refreshed instantly whenever a certificate changes.
async function loadDashboard() {
  try {
    const [stats, recent, duplicates] = await Promise.all([
      getCertificateStats(),
      getRecentCertificates(7),
      getDuplicateGroups().catch(() => []),
    ]);
    return {
      ok: true as const,
      total: stats.totalRecords,
      doctors: stats.doctorsCount,
      staff: stats.staffCount,
      hospitals: stats.hospitalCount,
      recent,
      duplicates: duplicates.length,
      topHospitals: stats.byHospital.slice(0, 6).map((h) => ({ _id: h.hospital, count: h.count })),
    };
  } catch (error) {
    console.error('Dashboard load failed:', error);
    return { ok: false as const, message: error instanceof Error ? error.message : 'Database unavailable.' };
  }
}

const QUICK_ACTIONS: { href: string; title: string; description: string; icon: LucideIcon }[] = [
  { href: '/certificates', title: 'Certificates', description: 'Search, add, upload and download certificates.', icon: Award },
  { href: '/converter?tab=image', title: 'Image Converter', description: 'PNG, JPEG, WebP, ICO and PDF.', icon: ImageIcon },
  { href: '/converter?tab=video', title: 'Video & Audio', description: 'Convert, trim and extract audio.', icon: Film },
  { href: '/converter?tab=docs', title: 'Document Tools', description: 'Merge, split and convert PDFs and sheets.', icon: FileText },
  { href: '/qr-code', title: 'QR Code Generator', description: 'Paste a link, download a QR code.', icon: QrCode },
];

function greeting() {
  const h = Number(new Intl.DateTimeFormat('en-IN', { hour: 'numeric', hour12: false, timeZone: 'Asia/Kolkata' }).format(new Date()));
  return h < 12 ? 'Good morning' : h < 17 ? 'Good afternoon' : 'Good evening';
}

export default async function DashboardPage() {
  const [session, data] = await Promise.all([getSession(), loadDashboard()]);
  const name = session?.username ? session.username.charAt(0).toUpperCase() + session.username.slice(1) : '';
  const fmt = (n: number) => n.toLocaleString('en-IN');

  return (
    <div className="ssi-rise space-y-4 sm:space-y-5 lg:space-y-6">
      <PageHeader
        title={`${greeting()}, ${name}`}
        description="An overview of your certificate records, with quick access to every tool."
      />

      {/* Quick actions */}
      <Card className="overflow-hidden">
        <CardHeader title="Quick Actions" />
        <div className="grid grid-cols-1 divide-y divide-border-soft min-[450px]:grid-cols-2 min-[450px]:divide-y-0 xl:grid-cols-5 xl:divide-x">
          {QUICK_ACTIONS.map(({ href, title, description, icon: Icon }) => (
            <Link key={href} href={href} className="group flex items-start gap-3 p-4 transition-colors hover:bg-accent/[0.03] last:min-[450px]:max-xl:col-span-2 sm:p-5">
              <span className="grid size-10 shrink-0 place-items-center rounded-xl border border-accent/15 bg-accent/[0.05] text-accent transition-colors group-hover:bg-accent/[0.09]">
                <Icon className="size-[18px]" strokeWidth={1.9} />
              </span>
              <span className="min-w-0 flex-1">
                <span className="flex items-center gap-1.5 text-[14px] font-semibold text-fg">
                  {title}
                  <ArrowRight className="size-3.5 -translate-x-1 text-accent opacity-0 transition-all group-hover:translate-x-0 group-hover:opacity-100" />
                </span>
                <span className="mt-0.5 block text-[13px] leading-[18px] text-muted">{description}</span>
              </span>
            </Link>
          ))}
        </div>
      </Card>

      {!data.ok ? (
        <div role="alert" className="rounded-xl border border-red-200 bg-red-50 px-4 py-3">
          <p className="text-[13px] font-semibold text-red-700">Unable to load dashboard data</p>
          <p className="mt-0.5 text-[12px] text-red-600">{data.message}</p>
        </div>
      ) : (
        <>
          {data.duplicates > 0 && (
            <Link
              href="/certificates?review=duplicates"
              className="group flex items-center gap-3 rounded-2xl border border-warning/40 bg-surface p-4 transition-colors hover:bg-warning-soft"
            >
              <span className="grid size-9 shrink-0 place-items-center rounded-xl bg-warning-soft text-warning">
                <AlertTriangle className="size-4" />
              </span>
              <span className="min-w-0 flex-1">
                <span className="block text-[14px] font-semibold text-fg">
                  {fmt(data.duplicates)} possible duplicate{data.duplicates === 1 ? '' : 's'} found
                </span>
                <span className="block text-[13px] text-muted">Same name and hospital on more than one certificate. Review them.</span>
              </span>
              <ArrowRight className="size-4 shrink-0 text-warning transition-transform group-hover:translate-x-0.5" />
            </Link>
          )}
          <div className="grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-4">
            <StatCard label="Total certificates" value={fmt(data.total)} icon={<Award />} />
            <StatCard label="Doctors" value={fmt(data.doctors)} icon={<Stethoscope />} hint="Names starting with “Dr”" />
            <StatCard label="Staff" value={fmt(data.staff)} icon={<Users />} />
            <StatCard label="Hospitals" value={fmt(data.hospitals)} icon={<Building2 />} />
          </div>

          <div className="grid gap-4 lg:grid-cols-5 lg:gap-6">
            <Card className="overflow-hidden lg:col-span-3">
              <CardHeader
                title="Recent certificates"
                description="The latest records added to the database."
                actions={
                  <Link href="/certificates" className={buttonVariants({ variant: 'tool', size: 'sm' })}>
                    View all
                  </Link>
                }
              />
              {data.recent.length === 0 ? (
                <EmptyState icon={<Award />} title="No certificates yet" description="Add one or upload an Excel sheet from the Certificates page." />
              ) : (
                <ul className="divide-y divide-border-soft">
                  {data.recent.map((c) => (
                    <li key={c._id} className="flex items-center gap-3 px-4 py-3 sm:px-5">
                      <div className="min-w-0 flex-1">
                        <p className="truncate text-[14px] font-medium text-fg">{c.name}</p>
                        <p className="truncate text-[12px] text-muted">{c.hospital}</p>
                      </div>
                      <div className="shrink-0 text-right">
                        <p className="font-mono text-[12px] text-fg-2">{c.certificateNo}</p>
                        <p className="text-[12px] text-subtle">{c.doi}</p>
                      </div>
                    </li>
                  ))}
                </ul>
              )}
            </Card>

            <Card className="overflow-hidden lg:col-span-2">
              <CardHeader title="Top hospitals" description="By number of certificates issued." />
              {data.topHospitals.length === 0 ? (
                <EmptyState icon={<Building2 />} title="No hospital data yet" />
              ) : (
                <ul className="space-y-4 p-4 sm:p-5">
                  {data.topHospitals.map((h) => {
                    const pct = data.total ? Math.round((h.count / data.total) * 100) : 0;
                    return (
                      <li key={h._id}>
                        <div className="mb-1.5 flex items-baseline justify-between gap-3">
                          <Link
                            href={`/certificates?hospital=${encodeURIComponent(h._id)}`}
                            className="truncate text-[13px] font-medium text-fg hover:text-accent"
                          >
                            {h._id}
                          </Link>
                          <span className="shrink-0 text-[12px] tabular-nums text-muted">
                            {fmt(h.count)} · {pct}%
                          </span>
                        </div>
                        <div className="h-1.5 overflow-hidden rounded-full bg-surface-3">
                          <div className="h-full rounded-full bg-[image:var(--ssi-gradient-90)]" style={{ width: `${Math.max(pct, 2)}%` }} />
                        </div>
                      </li>
                    );
                  })}
                </ul>
              )}
            </Card>
          </div>
        </>
      )}
    </div>
  );
}
