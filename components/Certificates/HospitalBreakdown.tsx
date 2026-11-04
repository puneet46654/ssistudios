'use client';

import { useState } from 'react';
import { Building2, X } from 'lucide-react';
import { Card, CardBody, CardHeader } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { EmptyState, Skeleton } from '@/components/ui/misc';
import { cn } from '@/lib/utils';
import { fmtNumber, type CertificateStats } from './types';

const COLLAPSED = 8;

/** Ranked bar list of certificates per hospital. Each row filters the table. */
export default function HospitalBreakdown({
  stats,
  loading,
  active,
  onSelect,
}: {
  stats: CertificateStats | null;
  loading: boolean;
  active: string;
  onSelect: (hospital: string) => void;
}) {
  const [expanded, setExpanded] = useState(false);
  const rows = stats?.byHospital ?? [];
  const total = stats?.totalRecords ?? 0;
  const max = rows[0]?.count ?? 0;
  const visible = expanded ? rows : rows.slice(0, COLLAPSED);
  const rest = rows.slice(COLLAPSED).reduce((s, r) => s + r.count, 0);

  return (
    <Card>
      <CardHeader
        title="Certificates by hospital"
        description={stats ? `${fmtNumber(rows.length)} hospital${rows.length === 1 ? '' : 's'} · select one to filter the table` : 'Share of all issued certificates'}
        actions={
          active ? (
            <Button variant="ghost" size="sm" onClick={() => onSelect('')}>
              <X /> Clear filter
            </Button>
          ) : null
        }
      />
      <CardBody className="pt-3 sm:pt-4">
        {loading && !stats ? (
          <div className="space-y-4">
            {Array.from({ length: 5 }, (_, i) => (
              <div key={i} className="space-y-2">
                <Skeleton className="h-3.5 w-1/2" />
                <Skeleton className="h-2 w-full" />
              </div>
            ))}
          </div>
        ) : rows.length === 0 ? (
          <EmptyState icon={<Building2 />} title="No hospitals yet" description="Hospitals appear here once certificates are added." className="py-8" />
        ) : (
          <>
            <ul className="space-y-1">
              {visible.map((r) => {
                const pct = total ? (r.count / total) * 100 : 0;
                const isActive = r.hospital === active;
                return (
                  <li key={r.hospital}>
                    <button
                      type="button"
                      onClick={() => onSelect(isActive ? '' : r.hospital)}
                      aria-pressed={isActive}
                      title={`${r.hospital}: ${fmtNumber(r.count)} certificates (${pct.toFixed(1)}%)`}
                      className={cn(
                        'group w-full rounded-xl px-2.5 py-2 text-left transition-colors focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-ring',
                        isActive ? 'bg-accent/[0.07]' : 'hover:bg-surface-2',
                      )}
                    >
                      <span className="flex items-baseline justify-between gap-3 text-[13px]">
                        <span className={cn('min-w-0 truncate font-medium', isActive ? 'text-accent' : 'text-fg-2')}>{r.hospital}</span>
                        <span className="shrink-0 tabular-nums text-fg">
                          {fmtNumber(r.count)}
                          <span className="ml-1.5 inline-block w-11 text-right text-xs text-subtle">{pct.toFixed(1)}%</span>
                        </span>
                      </span>
                      <span className="mt-1.5 block h-2 w-full overflow-hidden rounded-full bg-surface-2">
                        <span
                          className={cn('block h-full rounded-full transition-[width] duration-500', isActive ? 'bg-accent' : 'bg-accent/70 group-hover:bg-accent')}
                          style={{ width: `${max ? Math.max(2, (r.count / max) * 100) : 0}%` }}
                        />
                      </span>
                    </button>
                  </li>
                );
              })}
            </ul>
            {rows.length > COLLAPSED && (
              <div className="mt-3 flex items-center justify-between gap-3 border-t border-border-soft pt-3 text-xs text-muted">
                {!expanded && (
                  <span>
                    {rows.length - COLLAPSED} more · {fmtNumber(rest)} certificates
                  </span>
                )}
                <Button variant="ghost" size="sm" className="ml-auto" onClick={() => setExpanded((v) => !v)} aria-expanded={expanded}>
                  {expanded ? 'Show fewer' : 'Show all'}
                </Button>
              </div>
            )}
          </>
        )}
      </CardBody>
    </Card>
  );
}
