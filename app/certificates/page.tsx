import type { Metadata } from 'next';
import CertificatesClient from '@/components/Certificates/CertificatesClient';
import { listCertificates } from '@/components/Certificates/server';
import { parseListParams, type ListResult } from '@/components/Certificates/types';

export const metadata: Metadata = { title: 'Certificates', robots: { index: false, follow: false } };
export const dynamic = 'force-dynamic';

type SearchParams = Promise<Record<string, string | string[] | undefined>>;

export default async function CertificatesPage({ searchParams }: { searchParams: SearchParams }) {
  const sp = await searchParams;
  const params = parseListParams((k) => {
    const v = sp[k];
    return Array.isArray(v) ? v[0] : v;
  });

  let initial: ListResult | null = null;
  let initialError: string | null = null;
  try {
    initial = await listCertificates(params);
    params.page = initial.page;
  } catch (error) {
    console.error('Certificates page load failed:', error);
    initialError = error instanceof Error ? error.message : 'Database unavailable.';
  }

  return <CertificatesClient initialParams={params} initial={initial} initialError={initialError} />;
}
