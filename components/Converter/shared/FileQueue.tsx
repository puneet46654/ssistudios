'use client';

import { useState, type ReactNode } from 'react';
import { AlertTriangle, ArrowDown, ArrowUp, CheckCircle2, Download, FileArchive, Trash2, X, type LucideIcon } from 'lucide-react';
import toast from 'react-hot-toast';
import { Button } from '@/components/ui/button';
import { Card, CardHeader } from '@/components/ui/card';
import { Badge, ProgressBar } from '@/components/ui/misc';
import { cn, formatBytes } from '@/lib/utils';
import { downloadOutputs, baseName } from './download';
import { errorMessage, type Job, type JobsApi } from './useJobs';

const STATUS: Record<Job['status'], { label: string; tone: 'neutral' | 'accent' | 'success' | 'danger' | 'warning' }> = {
  queued: { label: 'Ready', tone: 'neutral' },
  working: { label: 'Converting', tone: 'accent' },
  done: { label: 'Done', tone: 'success' },
  error: { label: 'Failed', tone: 'danger' },
  cancelled: { label: 'Cancelled', tone: 'warning' },
};

export function FileQueue({
  api,
  title = 'Files',
  zipName,
  icon: Icon,
  thumb,
  reorderable,
  hideOutputs,
  stale,
}: {
  api: JobsApi;
  title?: string;
  zipName: string;
  icon: LucideIcon;
  thumb?: (job: Job) => ReactNode;
  reorderable?: boolean;
  /** For "combine" tools: rows are inputs only. */
  hideOutputs?: boolean;
  /** Fingerprint of current options; done rows produced with other options show as "Ready" again. */
  stale?: string;
}) {
  const { jobs, running, remove, move, clear } = api;
  const [zipping, setZipping] = useState(false);
  if (!jobs.length) return null;

  const allOutputs = jobs.flatMap((j) => j.outputs);
  const doneCount = jobs.filter((j) => j.status === 'done').length;

  const save = async (job: Job | null) => {
    try {
      setZipping(true);
      if (job) await downloadOutputs(job.outputs, baseName(job.file.name));
      else await downloadOutputs(allOutputs, zipName);
    } catch (e) {
      toast.error(`Download failed: ${errorMessage(e)}`);
    } finally {
      setZipping(false);
    }
  };

  return (
    <Card className="overflow-hidden">
      <CardHeader
        title={`${title} (${jobs.length})`}
        description={!hideOutputs && doneCount ? `${doneCount} of ${jobs.length} converted` : undefined}
        actions={
          <>
            {!hideOutputs && allOutputs.length > 1 && (
              <Button variant="secondary" size="sm" onClick={() => save(null)} loading={zipping}>
                <FileArchive /> Download all (ZIP)
              </Button>
            )}
            <Button variant="danger-ghost" size="sm" onClick={clear} disabled={running}>
              <Trash2 /> Clear
            </Button>
          </>
        }
      />
      <ul className="divide-y divide-border-soft">
        {jobs.map((job, i) => {
          const isStale = stale !== undefined && job.status === 'done' && job.key !== stale;
          const st = isStale ? { label: 'Options changed', tone: 'neutral' as const } : STATUS[job.status];
          const outSize = job.outputs.reduce((s, o) => s + o.blob.size, 0);
          return (
            <li key={job.id} className="flex items-start gap-3 px-4 py-3 sm:px-5">
              <div className="grid size-10 shrink-0 place-items-center overflow-hidden rounded-xl border border-border-soft bg-surface-2 text-muted">
                {thumb?.(job) ?? <Icon className="size-[18px]" />}
              </div>
              <div className="min-w-0 flex-1">
                <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
                  <p className="min-w-0 max-w-full truncate text-sm font-medium text-fg" title={job.file.name}>
                    {job.file.name}
                  </p>
                  <Badge tone={st.tone} className="shrink-0">
                    {job.status === 'done' && !isStale && <CheckCircle2 className="size-3" />}
                    {st.label}
                    {job.status === 'working' && ` ${job.progress}%`}
                  </Badge>
                </div>
                <p className="mt-0.5 text-xs text-muted">
                  {formatBytes(job.file.size)}
                  {!hideOutputs && job.status === 'done' && job.outputs.length > 0 && (
                    <>
                      {' → '}
                      {job.outputs.length > 1 ? `${job.outputs.length} files, ` : ''}
                      {formatBytes(outSize)}
                    </>
                  )}
                </p>
                {job.status === 'working' && <ProgressBar value={job.progress} className="mt-2" />}
                {job.warning && job.status !== 'error' && (
                  <p className="mt-1 flex items-start gap-1 text-xs text-warning">
                    <AlertTriangle className="mt-px size-3.5 shrink-0" /> {job.warning}
                  </p>
                )}
                {job.status === 'error' && job.message && <p className="mt-1 break-words text-xs text-danger">{job.message}</p>}
              </div>
              <div className="flex shrink-0 items-center gap-1">
                {reorderable && (
                  <>
                    <Button variant="ghost" size="icon-sm" aria-label="Move up" disabled={running || i === 0} onClick={() => move(job.id, -1)}>
                      <ArrowUp />
                    </Button>
                    <Button
                      variant="ghost"
                      size="icon-sm"
                      aria-label="Move down"
                      disabled={running || i === jobs.length - 1}
                      onClick={() => move(job.id, 1)}
                    >
                      <ArrowDown />
                    </Button>
                  </>
                )}
                {!hideOutputs && job.outputs.length > 0 && (
                  <Button
                    variant="tool"
                    size="sm"
                    className={cn(job.outputs.length > 1 && 'gap-1.5')}
                    onClick={() => save(job)}
                    aria-label={`Download ${job.file.name}`}
                  >
                    <Download />
                    <span className="hidden sm:inline">{job.outputs.length > 1 ? 'ZIP' : 'Save'}</span>
                  </Button>
                )}
                <Button variant="ghost" size="icon-sm" aria-label="Remove" disabled={running} onClick={() => remove(job.id)}>
                  <X />
                </Button>
              </div>
            </li>
          );
        })}
      </ul>
    </Card>
  );
}
