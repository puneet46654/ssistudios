'use client';

/**
 * Public, embeddable converter tool: drop zone + file list + settings + actions for one task.
 * No auth, sidebar or /api dependencies. Everything runs in the browser.
 *
 *   import ConverterTask from '@/components/Converter/ConverterTask';
 *   <ConverterTask slug="compress-pdf" embedded />
 *
 * Without `embedded` it also renders the page header and a link back to /converter.
 */
import dynamic from 'next/dynamic';
import Link from 'next/link';
import { ArrowLeft } from 'lucide-react';
import { Card } from '@/components/ui/card';
import { EmptyState, PageHeader, Skeleton } from '@/components/ui/misc';
import { TASK_BY_SLUG, isTaskSlug } from './tasks';

function WorkspaceSkeleton() {
  return (
    <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_360px] lg:gap-5">
      <Skeleton className="h-44 rounded-2xl" />
      <Card className="space-y-3 p-5">
        <Skeleton className="h-4 w-32" />
        <Skeleton className="h-16" />
        <Skeleton className="h-16" />
        <Skeleton className="h-12 rounded-full" />
      </Card>
    </div>
  );
}

// Client-only and code-split: engines (pdf-lib, pdf.js, ffmpeg.wasm, SheetJS) load on demand.
const TaskView = dynamic(() => import('./TaskView'), { ssr: false, loading: WorkspaceSkeleton });

const none = () => [] as File[];

export default function ConverterTask({
  slug,
  embedded = false,
  takeInitial = none,
}: {
  slug: string;
  embedded?: boolean;
  /** Files to start with (used by /converter when files are dropped on its home page). */
  takeInitial?: () => File[];
}) {
  if (!isTaskSlug(slug)) {
    return <EmptyState title="Tool not found" description={`There’s no converter tool called “${slug}”.`} />;
  }
  const t = TASK_BY_SLUG[slug];
  return (
    <div className="ssi-rise min-w-0">
      {!embedded && (
        <>
          <Link
            href="/converter"
            className="mb-2 inline-flex items-center gap-1.5 rounded-lg py-1 text-[13px] font-medium text-muted transition-colors hover:text-accent focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-ring"
          >
            <ArrowLeft className="size-4" /> All converter tools
          </Link>
          <PageHeader title={t.title} description={t.blurb} />
        </>
      )}
      <TaskView key={slug} slug={slug} takeInitial={takeInitial} />
    </div>
  );
}
