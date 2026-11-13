import type { Metadata } from 'next';
import CertificatesClient from '@/components/Certificates/CertificatesClient';
import { getCertificateStats, getDuplicateGroups, getTemplateSettings, listCertificates } from '@/components/Certificates/server';
import { parseListParams, type CertificateStats, type DuplicateGroup, type ListResult } from '@/components/Certificates/types';
import type { TemplateSettings } from '@/components/Certificates/templates';

export const metadata: Metadata = { title: 'Certificates', robots: { index: false, follow: false } };
export const dynamic = 'force-dynamic';

type SearchParams = Promise<Record<string, string | string[] | undefined>>;

export default async function CertificatesPage({ searchParams }: { searchParams: SearchParams }) {
  const sp = await searchParams;
  const params = parseListParams((k) => {
    const v = sp[k];
    return Array.isArray(v) ? v[0] : v;
  });

  // List, stats and template layouts load together, so the page arrives complete
  // instead of firing two more requests after it opens.
  const [list, stats, templates, duplicates] = await Promise.allSettled([
    listCertificates(params),
    getCertificateStats(),
    getTemplateSettings(),
    getDuplicateGroups(),
  ]);

  let initial: ListResult | null = null;
  let initialError: string | null = null;
  if (list.status === 'fulfilled') {
    initial = list.value;
    params.page = initial.page;
  } else {
    console.error('Certificates page load failed:', list.reason);
    initialError = list.reason instanceof Error ? list.reason.message : 'Database unavailable.';
  }
  const initialStats: CertificateStats | null = stats.status === 'fulfilled' ? stats.value : null;
  const initialTemplates: TemplateSettings | null = templates.status === 'fulfilled' ? templates.value : null;
  const initialDuplicates: DuplicateGroup[] | null = duplicates.status === 'fulfilled' ? duplicates.value : null;

  return (
    <CertificatesClient
      initialParams={params}
      initial={initial}
      initialError={initialError}
      initialStats={initialStats}
      initialTemplates={initialTemplates}
      initialDuplicates={initialDuplicates}
    />
  );
}
